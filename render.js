// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 logical
// viewport shows part of the 3200x2400 star map; the camera follows the ship. The HUD, the
// minimap and the discovery log are drawn in viewport space; the map itself in world space.
// Text that holds a number is rebuilt only when the number changes, so a frame allocates
// almost nothing.
import { FIELD, FONT, PALETTE, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** The panel's width; its height grows with its lines. */
const PANEL = { width: 660, top: 150, line: 34, bottom: 76 };
const MAP = { width: 196, height: 146, margin: 20 };
const LOG_LINES = 5;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const camera = { x: 0, y: 0 };
  // CSS pixels per logical pixel, and the letterbox offset, in CSS pixels.
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('FUEL ');
  const hullLabel = cachedLabel('HULL ');
  const mineralsLabel = cachedLabel('MINERALS ');
  const surveyLabel = cachedLabel('SURVEYED ');
  const timeLabel = cachedLabel('TIME ');
  const finalLabel = cachedLabel('Minerals ');
  const bestLabel = cachedLabel('Best ');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    view.scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    view.x = (rect.width - FIELD.width * view.scale) / 2;
    view.y = (rect.height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Turn a canvas CSS pixel into a point on the star map. */
  function toWorld(cssX, cssY) {
    return {
      x: camera.x + (cssX - view.x) / view.scale,
      y: camera.y + (cssY - view.y) / view.scale,
    };
  }

  /** Keep the viewport centred on the ship, clamped inside the map. */
  function follow(ship) {
    camera.x = Math.min(WORLD.width - FIELD.width, Math.max(0, ship.x - FIELD.width / 2));
    camera.y = Math.min(WORLD.height - FIELD.height, Math.max(0, ship.y - FIELD.height / 2));
  }

  function drawStars(state, elapsed) {
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of state.stars) {
      const parallax = star.layer === 0 ? 0.3 : 0.6;
      const sx = (((star.x - camera.x * parallax) % FIELD.width) + FIELD.width) % FIELD.width;
      const sy = (((star.y - camera.y * parallax) % FIELD.height) + FIELD.height) % FIELD.height;
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 1.7 + star.twinkle);
      context.globalAlpha = star.layer === 0 ? 0.55 * twinkle : 0.95 * twinkle;
      context.fillStyle = star.layer === 0 ? PALETTE.starDim : PALETTE.star;
      context.fillRect(sx, sy, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawNebula() {
    const blobs = [
      { x: 700, y: 500, r: 420, color: PALETTE.nebulaA },
      { x: 2500, y: 600, r: 480, color: PALETTE.nebulaB },
      { x: 1800, y: 1900, r: 460, color: PALETTE.nebulaA },
      { x: 2900, y: 2000, r: 380, color: PALETTE.nebulaB },
    ];
    for (const blob of blobs) {
      const gradient = context.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
      gradient.addColorStop(0, blob.color);
      gradient.addColorStop(1, 'rgba(10, 14, 30, 0)');
      context.globalAlpha = 0.5;
      context.fillStyle = gradient;
      context.fillRect(blob.x - blob.r, blob.y - blob.r, blob.r * 2, blob.r * 2);
    }
    context.globalAlpha = 1;
  }

  function drawStation(station, elapsed) {
    context.save();
    context.translate(station.x, station.y);
    context.rotate(elapsed * 0.25);
    context.strokeStyle = PALETTE.stationRing;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, station.radius + 12, 0, Math.PI * 2);
    context.stroke();
    context.rotate(-elapsed * 0.25);
    context.fillStyle = PALETTE.station;
    context.fillRect(-26, -8, 52, 16);
    context.fillRect(-8, -26, 16, 52);
    context.fillStyle = PALETTE.stationRing;
    context.beginPath();
    context.arc(0, 0, 10, 0, Math.PI * 2);
    context.fill();
    context.restore();
    text('MERIDIAN STATION', station.x, station.y + station.radius + 34, 16, PALETTE.muted, 'center');
  }

  function drawPlanet(planet) {
    const gradient = context.createRadialGradient(
      planet.x - planet.radius * 0.35, planet.y - planet.radius * 0.35, planet.radius * 0.1,
      planet.x, planet.y, planet.radius,
    );
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.25, planet.color);
    gradient.addColorStop(1, '#0a0e1e');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    context.fill();
    // A few darker patches for surface texture, placed by the planet's own ring angle.
    context.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let index = 0; index < 3; index += 1) {
      const a = planet.ring + index * 2.1;
      context.beginPath();
      context.arc(
        planet.x + Math.cos(a) * planet.radius * 0.45,
        planet.y + Math.sin(a) * planet.radius * 0.45,
        planet.radius * 0.16, 0, Math.PI * 2,
      );
      context.fill();
    }
    // A ring on the bigger worlds.
    if (planet.radius >= 54) {
      context.save();
      context.translate(planet.x, planet.y);
      context.rotate(-0.4);
      context.strokeStyle = planet.color;
      context.globalAlpha = 0.55;
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(0, 0, planet.radius * 1.5, planet.radius * 0.32, 0, 0, Math.PI * 2);
      context.stroke();
      context.restore();
      context.globalAlpha = 1;
    }
    // Survey progress arc, or a surveyed mark.
    if (planet.surveyed) {
      context.strokeStyle = PALETTE.minerals;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(planet.x, planet.y, planet.radius + 14, 0, Math.PI * 2);
      context.stroke();
      text('✓ SURVEYED', planet.x, planet.y - planet.radius - 24, 16, PALETTE.minerals, 'center');
    } else if (planet.progress > 0) {
      context.strokeStyle = PALETTE.waypoint;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(planet.x, planet.y, planet.radius + 14, -Math.PI / 2, -Math.PI / 2 + planet.progress * Math.PI * 2);
      context.stroke();
      text('SURVEYING…', planet.x, planet.y - planet.radius - 24, 16, PALETTE.waypoint, 'center');
    }
    text(planet.name, planet.x, planet.y + planet.radius + 34, 17, PALETTE.text, 'center');
  }

  function drawAsteroid(rock) {
    context.save();
    context.translate(rock.x, rock.y);
    context.rotate(rock.angle);
    context.fillStyle = PALETTE.asteroid;
    context.beginPath();
    for (let index = 0; index < rock.bumps.length; index += 1) {
      const a = (index / rock.bumps.length) * Math.PI * 2;
      const r = rock.radius * rock.bumps[index];
      if (index === 0) context.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.asteroidDark;
    context.beginPath();
    context.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.22, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawShip(ship) {
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1) {
      if (ship.thrusting) {
        context.fillStyle = PALETTE.shipFlame;
        context.beginPath();
        context.moveTo(-12, 7);
        context.lineTo(-26 - Math.random() * 8, 0);
        context.lineTo(-12, -7);
        context.closePath();
        context.fill();
      }
      context.fillStyle = PALETTE.ship;
      context.beginPath();
      context.moveTo(20, 0);
      context.lineTo(-12, 11);
      context.lineTo(-6, 0);
      context.lineTo(-12, -11);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.space;
      context.beginPath();
      context.arc(4, 0, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawWaypoint(waypoint, elapsed) {
    const pulse = 10 + 4 * Math.sin(elapsed * 5);
    context.strokeStyle = PALETTE.waypoint;
    context.lineWidth = 2;
    context.setLineDash([8, 8]);
    context.beginPath();
    context.arc(waypoint.x, waypoint.y, 16 + pulse, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.moveTo(waypoint.x - 24, waypoint.y);
    context.lineTo(waypoint.x + 24, waypoint.y);
    context.moveTo(waypoint.x, waypoint.y - 24);
    context.lineTo(waypoint.x, waypoint.y + 24);
    context.stroke();
  }

  function drawBar(x, y, width, height, fraction, color, label) {
    context.fillStyle = 'rgba(255, 255, 255, 0.14)';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * width, height);
    text(label, x + width + 10, y + 1, 15, PALETTE.muted, 'left');
  }

  function drawHud(state) {
    const ship = state.ship;
    context.textBaseline = 'top';
    const fuelColor = ship.fuel <= 25 ? PALETTE.hullLow : PALETTE.fuel;
    drawBar(24, 20, 210, 14, ship.fuel / 100, fuelColor, fuelLabel(`${Math.round(ship.fuel)}%`));
    const hullColor = ship.hull <= 30 ? PALETTE.hullLow : PALETTE.hull;
    drawBar(24, 56, 210, 14, ship.hull / 100, hullColor, hullLabel(`${Math.round(ship.hull)}%`));
    text(mineralsLabel(state.minerals), FIELD.width / 2 - 130, 20, 24, PALETTE.minerals, 'left');
    text(surveyLabel(`${state.surveyed}/7`), FIELD.width / 2 + 40, 20, 24, PALETTE.text, 'left');
    text(timeLabel(formatTime(state.elapsed)), FIELD.width / 2 - 40, 52, 20, PALETTE.muted, 'center');
    drawMinimap(state);
    drawLog(state);
  }

  function drawMinimap(state) {
    const x = FIELD.width - MAP.margin - MAP.width;
    const y = MAP.margin;
    const sx = MAP.width / WORLD.width;
    const sy = MAP.height / WORLD.height;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, MAP.width, MAP.height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.strokeRect(x, y, MAP.width, MAP.height);
    context.fillStyle = PALETTE.stationRing;
    context.fillRect(x + state.station.x * sx - 3, y + state.station.y * sy - 3, 6, 6);
    for (const planet of state.planets) {
      context.fillStyle = planet.surveyed ? PALETTE.minerals : planet.color;
      context.beginPath();
      context.arc(x + planet.x * sx, y + planet.y * sy, planet.surveyed ? 3 : 4.5, 0, Math.PI * 2);
      context.fill();
    }
    const ship = state.ship;
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.arc(x + ship.x * sx, y + ship.y * sy, 4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(238, 241, 245, 0.5)';
    context.strokeRect(x + camera.x * sx, y + camera.y * sy, FIELD.width * sx, FIELD.height * sy);
    text('MAP', x + 6, y + MAP.height + 6, 13, PALETTE.muted, 'left');
  }

  function drawLog(state) {
    const lines = state.log.slice(-LOG_LINES);
    if (lines.length === 0) return;
    const width = 560;
    const height = 28 + lines.length * 22;
    const x = 24;
    const y = FIELD.height - height - 20;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'top';
    text('SHIP LOG', x + 12, y + 8, 14, PALETTE.muted, 'left');
    for (let index = 0; index < lines.length; index += 1) {
      const entry = lines[index];
      text(`${formatTime(entry.time)}  ${entry.text}`, x + 12, y + 30 + index * 22, 15, PALETTE.log, 'left');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Pilot a survey ship across a living star map.',
    'Visit all 7 worlds, scan them, bring the minerals home.',
    'Thrust with W or ↑, steer with A D or ← →.',
    'Click anywhere to fly there. Dock at Meridian Station to refuel.',
    'Watch the asteroids — and the fuel gauge.',
    '',
  ];
  const PAUSED_LINES = ['The stars will wait for you.'];
  const OVER_LINES = ['', ''];
  const WIN_LINES = ['', '', ''];

  /** Paint one frame: the map, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    const ratio = window.devicePixelRatio || 1;
    const ship = state.ship;
    follow(ship);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);

    // The backdrop stars, in viewport coordinates with parallax drift.
    context.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, ratio * view.x, ratio * view.y);
    drawStars(state, state.elapsed);

    // The map, in world coordinates.
    context.setTransform(
      ratio * view.scale, 0, 0, ratio * view.scale,
      ratio * (view.x - camera.x * view.scale), ratio * (view.y - camera.y * view.scale),
    );
    drawNebula();
    drawStation(state.station, state.elapsed);
    for (const planet of state.planets) drawPlanet(planet);
    for (const rock of state.asteroids) drawAsteroid(rock);
    if (state.waypoint) drawWaypoint(state.waypoint, state.elapsed);
    drawShip(ship);

    // The HUD and panels, in viewport coordinates.
    context.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, ratio * view.x, ratio * view.y);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('STARLIGHT SURVEY', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    if (muted) text('MUTED — press M for sound', FIELD.width - 24, FIELD.height - 28, 15, PALETTE.muted, 'right');
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `The survey ends here — ${state.overReason}.`;
      OVER_LINES[1] = finalLabel(`${state.minerals} · ${state.surveyed}/7 worlds`);
      drawPanel('SHIP LOST', OVER_LINES, 'Press Space or click to fly again');
    } else if (screen === SCREEN_WIN) {
      WIN_LINES[0] = finalLabel(`${state.minerals} · all 7 worlds surveyed`);
      WIN_LINES[1] = `Mission time ${formatTime(state.elapsed)}`;
      WIN_LINES[2] = bestLabel(best);
      drawPanel('MISSION COMPLETE', WIN_LINES, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toWorld };
}
