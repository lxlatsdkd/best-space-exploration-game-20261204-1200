// Keyboard and pointer input. Held keys give thrust and a turn direction; one-shot presses
// (start or restart, pause, mute) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. A click on the map sets a
// waypoint the ship flies to on its own; the pilot's keys always override it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const THRUST = new Set(['ArrowUp', 'KeyW']);
const TURN_LEFT = new Set(['ArrowLeft', 'KeyA']);
const TURN_RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

/** `toWorld` turns a canvas pixel into a point on the star map; main.js supplies it. */
export function createInput(canvas, toWorld) {
  let thrust = false;
  let left = false;
  let right = false;
  let actions = 0;
  let waypoint = null;

  window.addEventListener('keydown', (event) => {
    if (THRUST.has(event.code)) thrust = true;
    else if (TURN_LEFT.has(event.code)) left = true;
    else if (TURN_RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (THRUST.has(event.code)) thrust = false;
    else if (TURN_LEFT.has(event.code)) left = false;
    else if (TURN_RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    thrust = false;
    left = false;
    right = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    waypoint = toWorld(event.clientX - rect.left, event.clientY - rect.top);
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Whether the main engine is held open. */
    thrust() {
      return thrust;
    },
    /** -1 for left, 1 for right, 0 for neither or both. */
    turn() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The clicked map point since the last call, or null. */
    takeWaypoint() {
      const taken = waypoint;
      waypoint = null;
      return taken;
    },
  };
}
