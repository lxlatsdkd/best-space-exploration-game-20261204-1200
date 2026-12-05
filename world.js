// The game's rules and state, with no drawing and no browser in it: the ship and its fuel
// and hull, the seven worlds to survey, the drifting asteroids, the home station, and the
// discovery log. step() advances one fixed step and returns what happened as bit flags, so
// the caller can react without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns, except the log's short strings.

import { ASTEROIDS, FUEL, HULL, PLANETS, SHIP, STATION, SURVEY, WORLD } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_SURVEY = 2;
export const EVENT_OVER = 4;
export const EVENT_WIN = 8;
export const EVENT_LOW_FUEL = 16;

const TAU = Math.PI * 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Smallest signed turn from `from` to `to`, in (-PI, PI]. */
function angleDiff(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

export function createWorld(random) {
  const station = { x: STATION.x, y: STATION.y, radius: STATION.radius };

  // Worlds on a loose ring around the map's centre, far enough apart to read as
  // separate destinations and far enough from the station to be worth the trip.
  const planets = PLANETS.map((def, index) => {
    const angle = (index / PLANETS.length) * TAU + (random() - 0.5) * 0.5;
    const radius = 520 + random() * 560;
    const x = WORLD.width / 2 + Math.cos(angle) * radius;
    const y = WORLD.height / 2 + Math.sin(angle) * radius * 0.82;
    return {
      name: def.name,
      color: def.color,
      radius: def.radius,
      minerals: def.minerals,
      x: Math.min(WORLD.width - 160, Math.max(160, x)),
      y: Math.min(WORLD.height - 160, Math.max(160, y)),
      surveyed: false,
      progress: 0,
      ring: random() * TAU,
    };
  });

  // Asteroids scattered across the map, kept clear of the station and the worlds.
  const asteroids = [];
  for (let index = 0; index < ASTEROIDS.count; index += 1) {
    let x = 0;
    let y = 0;
    let clear = false;
    while (!clear) {
      x = 140 + random() * (WORLD.width - 280);
      y = 140 + random() * (WORLD.height - 280);
      clear = distance(x, y, station.x, station.y) > 320
        && planets.every((p) => distance(x, y, p.x, p.y) > p.radius + 220);
    }
    const heading = random() * TAU;
    const speed = 6 + random() * (ASTEROIDS.maxSpeed - 6);
    asteroids.push({
      x, y,
      radius: ASTEROIDS.minRadius + random() * (ASTEROIDS.maxRadius - ASTEROIDS.minRadius),
      vx: Math.cos(heading) * speed,
      vy: Math.sin(heading) * speed,
      spin: (random() - 0.5) * 1.2,
      angle: random() * TAU,
      // A fixed lumpy outline, so each rock keeps its shape while it drifts.
      bumps: [0.85, 1.1, 0.9, 1.15, 0.8, 1.05, 0.92, 1.08].map((b) => b * (0.9 + random() * 0.2)),
    });
  }

  // Two star layers for the backdrop, placed once and never moved.
  const stars = [];
  for (let index = 0; index < 260; index += 1) {
    stars.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      size: 0.6 + random() * 1.6,
      layer: index < 170 ? 0 : 1,
      twinkle: random() * TAU,
    });
  }

  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, fuel: FUEL.max, hull: HULL.max, invulnerable: 0, thrusting: false };
  const state = {
    ship, station, planets, asteroids, stars,
    minerals: 0,
    surveyed: 0,
    elapsed: 0,
    log: [],
    waypoint: null,
    reserveUsed: false,
    lowFuelWarned: false,
    over: false,
    won: false,
    overReason: '',
  };

  function log(text) {
    state.log.push({ time: state.elapsed, text });
    if (state.log.length > 40) state.log.shift();
  }

  function reset() {
    ship.x = station.x + 110;
    ship.y = station.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.fuel = FUEL.max;
    ship.hull = HULL.max;
    ship.invulnerable = 0;
    ship.thrusting = false;
    state.minerals = 0;
    state.surveyed = 0;
    state.elapsed = 0;
    state.log.length = 0;
    state.waypoint = null;
    state.reserveUsed = false;
    state.lowFuelWarned = false;
    state.over = false;
    state.won = false;
    state.overReason = '';
    for (const planet of planets) {
      planet.surveyed = false;
      planet.progress = 0;
    }
    log('Welcome, pilot. Survey all 7 worlds and bring the minerals home.');
    log('Meridian Station refuels and repairs your ship. Fly safe.');
  }

  /** Point the autopilot at a world (or null to clear it). */
  function setWaypoint(x, y) {
    state.waypoint = x === null ? null : { x, y };
  }

  /** The nearest world not surveyed yet, or null when the map is done. */
  function nearestUnsurveyed() {
    let best = null;
    let bestDistance = Infinity;
    for (const planet of planets) {
      if (planet.surveyed) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = planet;
      }
    }
    return best;
  }

  /**
   * One fixed step. `input` is { thrust, turn, waypoint } where turn is -1, 0 or 1 and
   * waypoint is { x, y } or null. Held keys steer by hand; a waypoint steers itself when
   * the pilot is not holding a key. With `harmless` set (the title screen's backdrop)
   * the ship drifts, nothing is surveyed and nothing is hit.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.over || state.won) return events;
    state.elapsed += dt;

    // Steering: hand-flown keys win; otherwise the waypoint autopilot takes over.
    // The autopilot caps its speed by distance, so it can actually stop at a world.
    let thrusting = input.thrust;
    let turn = input.turn;
    if (turn === 0 && !thrusting && input.waypoint) {
      const target = input.waypoint;
      const d = distance(ship.x, ship.y, target.x, target.y);
      if (d < 60) {
        state.waypoint = null;
      } else {
        const want = Math.atan2(target.y - ship.y, target.x - ship.x);
        const diff = angleDiff(ship.angle, want);
        turn = diff > 0.08 ? 1 : diff < -0.08 ? -1 : 0;
        const speedNow = Math.hypot(ship.vx, ship.vy);
        const desired = Math.min(320, d * 0.7 + 60);
        thrusting = Math.abs(diff) < 0.6 && speedNow < desired;
      }
    }

    if (thrusting && ship.fuel > 0 && !harmless) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
      ship.thrusting = true;
    } else {
      ship.thrusting = false;
    }
    ship.angle += turn * SHIP.turn * dt;

    // No thrust means the retro dampers bite: the ship can actually stop.
    const drag = Math.max(0, 1 - (ship.thrusting ? SHIP.drag : SHIP.brake) * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = Math.min(WORLD.width - SHIP.radius, Math.max(SHIP.radius, ship.x + ship.vx * dt));
    ship.y = Math.min(WORLD.height - SHIP.radius, Math.max(SHIP.radius, ship.y + ship.vy * dt));
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    // The tank running dry: a one-time emergency reserve, then a warning.
    if (ship.fuel <= 0 && !state.reserveUsed) {
      state.reserveUsed = true;
      ship.fuel = FUEL.reserve;
      log('Emergency reserve engaged — 15 fuel. Get to the station.');
    } else if (ship.fuel <= FUEL.lowAt && !state.lowFuelWarned) {
      state.lowFuelWarned = true;
      events |= EVENT_LOW_FUEL;
      log('Fuel low — return to Meridian Station to refuel.');
    } else if (ship.fuel > FUEL.lowAt + 10) {
      state.lowFuelWarned = false;
    }

    // Docked at the station: refuel and repair.
    if (distance(ship.x, ship.y, station.x, station.y) < STATION.dockRadius) {
      ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.stationRate * dt);
      ship.hull = Math.min(HULL.max, ship.hull + STATION.repairRate * dt);
    }

    // Surveying: hold still and close inside a world's ring until the scan completes.
    if (!harmless) {
      for (const planet of planets) {
        if (planet.surveyed) continue;
        const d = distance(ship.x, ship.y, planet.x, planet.y);
        const inRange = d < planet.radius + 70;
        if (inRange && speed < SURVEY.maxSpeed) {
          planet.progress += dt / SURVEY.time;
          if (planet.progress >= 1) {
            planet.progress = 1;
            planet.surveyed = true;
            state.surveyed += 1;
            state.minerals += planet.minerals;
            ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.surveyBonus);
            events |= EVENT_SURVEY;
            log(`Surveyed ${planet.name} — +${planet.minerals} minerals, +${FUEL.surveyBonus} fuel.`);
            if (state.surveyed === planets.length) {
              state.won = true;
              events |= EVENT_WIN;
              log('All 7 worlds surveyed. Mission complete — outstanding flying.');
            }
          }
        } else if (!inRange) {
          planet.progress = Math.max(0, planet.progress - dt / SURVEY.time);
        }
      }
    }

    // Asteroids drift, wrap around the map, and hurt on contact.
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < -40) rock.x = WORLD.width + 40;
      else if (rock.x > WORLD.width + 40) rock.x = -40;
      if (rock.y < -40) rock.y = WORLD.height + 40;
      else if (rock.y > WORLD.height + 40) rock.y = -40;
      if (harmless || ship.invulnerable > 0) continue;
      if (distance(ship.x, ship.y, rock.x, rock.y) < rock.radius + SHIP.radius - 4) {
        ship.hull -= SHIP.hitDamage;
        ship.invulnerable = SHIP.invulnerable;
        // A glancing bounce off the rock.
        const push = Math.atan2(ship.y - rock.y, ship.x - rock.x);
        ship.vx += Math.cos(push) * 160;
        ship.vy += Math.sin(push) * 160;
        events |= EVENT_HIT;
        log(`Asteroid strike — hull ${Math.max(0, Math.round(ship.hull))}%.`);
        if (ship.hull <= 0) {
          ship.hull = 0;
          state.over = true;
          state.overReason = 'hull destroyed';
          events |= EVENT_OVER;
          log('Hull destroyed. The survey ends here.');
        }
      }
    }

    return events;
  }

  reset();
  return { state, reset, step, setWaypoint, nearestUnsurveyed };
}
