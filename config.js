// Every tuning number, colour and name in one place. The playfield is a fixed 1280x720
// logical viewport; the world itself is a 3200x2400 star map and the camera follows the
// ship, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

export const WORLD = { width: 3200, height: 2400 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  /** Acceleration while the main engine burns, px per second squared. */
  thrust: 300,
  /** How fast the ship turns, radians per second. */
  turn: 3.8,
  /** Top speed, px per second. */
  maxSpeed: 460,
  /** Gentle drag so the ship settles instead of drifting forever. */
  drag: 0.12,
  /** Stronger damping when the engine is off, so the ship can actually stop. */
  brake: 0.9,
  /** Fuel burned per second of thrust. */
  fuelDrain: 2.4,
  /** Hull lost to one asteroid hit. */
  hitDamage: 14,
  /** Seconds of flashing protection after a hit. */
  invulnerable: 1.2,
};

export const FUEL = {
  max: 100,
  /** Fuel refilled per second while docked near the station. */
  stationRate: 30,
  /** Bonus fuel a surveyed world grants (solar scoop). */
  surveyBonus: 12,
  /** One-time emergency reserve that kicks in when the tank first runs dry. */
  reserve: 15,
  /** Warn the pilot below this level. */
  lowAt: 25,
};

export const HULL = { max: 100 };

/** How close and how slow the ship must be to survey a world, and how long a survey takes. */
export const SURVEY = { time: 2.5, maxSpeed: 140 };

/** The home station: docking ring radius, refuel and repair reach. */
export const STATION = { x: 500, y: 1200, radius: 46, dockRadius: 170, repairRate: 4 };

/** Worlds worth reaching: name, colour, mineral yield. Positions are seeded, see world.js. */
export const PLANETS = [
  { name: 'Kepler-442b', color: '#e07840', radius: 58, minerals: 120 },
  { name: 'TRAPPIST-1e', color: '#4fc3f7', radius: 46, minerals: 90 },
  { name: 'Proxima b', color: '#c95f5f', radius: 52, minerals: 110 },
  { name: 'LHS-1140b', color: '#7ec850', radius: 64, minerals: 150 },
  { name: 'TOI-700 d', color: '#d9a441', radius: 42, minerals: 80 },
  { name: 'Gliese-667 Cc', color: '#9b7ede', radius: 56, minerals: 130 },
  { name: 'HD-40307 g', color: '#4fd1c5', radius: 48, minerals: 100 },
];

export const ASTEROIDS = { count: 14, minRadius: 14, maxRadius: 30, maxSpeed: 20 };

/** Stars painted behind everything; the count is per layer, the layers drift at different rates. */
export const STARS = { far: 170, near: 90 };

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e1e',
  nebulaA: '#1b2a52',
  nebulaB: '#3a1f4d',
  star: '#dfe8ff',
  starDim: '#8b93a3',
  ship: '#ffd166',
  shipFlame: '#ff7b2f',
  station: '#9fb4d8',
  stationRing: '#4fc3f7',
  asteroid: '#8d94a6',
  asteroidDark: '#5d6373',
  waypoint: '#4fc3f7',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelBorder: '#2a3a5f',
  text: '#eef1f5',
  muted: '#8b93a3',
  fuel: '#ffb020',
  hull: '#4fd17e',
  hullLow: '#e5534b',
  minerals: '#4fd1c5',
  log: '#b9c4d6',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survey total is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-survey.best';
