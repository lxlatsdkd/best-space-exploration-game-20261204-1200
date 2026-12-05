// The screenshot scenes behind ?shot=start|play|survey|end. Each one plays the real rules
// forward from a fresh world, steered by the same waypoint autopilot a player gets from
// clicking a world, so the frame is what a real game looks like and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 34;
const END_LIMIT_SECONDS = 600;

/**
 * Fly the ship to the nearest unsurveyed world and scan it: set the waypoint, step the
 * real rules, and keep going until the world is surveyed or the step budget runs out.
 * Returns true when a survey completed.
 */
function surveyNext(world, maxSteps) {
  const target = world.nearestUnsurveyed();
  if (target === null) return false;
  world.setWaypoint(target.x, target.y);
  for (let index = 0; index < maxSteps; index += 1) {
    const events = world.step(STEP, { thrust: false, turn: 0, waypoint: world.state.waypoint }, false);
    if (events & EVENT_WIN) return true;
    if (events & EVENT_OVER) return false;
    if (target.surveyed) return true;
  }
  return target.surveyed;
}

/**
 * Set `world` to the named scene (start, play, survey or end; any other name is start)
 * and return the screen to draw over it and the best total to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'survey' && name !== 'end') {
    // Title: the ship idles by the station while the asteroids drift.
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { thrust: false, turn: 0, waypoint: null }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'survey') {
    // Mid-scan: fly to the nearest world and stop part-way through its survey, so the
    // progress ring and the SURVEYING label are on screen.
    const target = world.nearestUnsurveyed();
    world.setWaypoint(target.x, target.y);
    for (let index = 0; index < 600 / STEP; index += 1) {
      world.step(STEP, { thrust: false, turn: 0, waypoint: world.state.waypoint }, false);
      if (target.progress >= 0.55) break;
      if (world.state.over || world.state.won) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.minerals };
  }
  if (name === 'end') {
    // The full mission: survey every world until the win screen, or the step budget.
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.state.won || world.state.over) break;
      if (!surveyNext(world, 2400)) break;
    }
    const over = world.state.over;
    return { screen: over ? SCREEN_OVER : SCREEN_WIN, best: world.state.minerals };
  }
  // Play: survey the first two worlds, then hold the frame mid-flight to the third.
  surveyNext(world, 2400);
  surveyNext(world, 2400);
  const next = world.nearestUnsurveyed();
  if (next !== null) {
    world.setWaypoint(next.x, next.y);
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, { thrust: false, turn: 0, waypoint: world.state.waypoint }, false);
      if (events & (EVENT_WIN | EVENT_OVER)) break;
    }
  }
  return { screen: SCREEN_PLAY, best: world.state.minerals };
}
