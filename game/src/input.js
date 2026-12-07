// input.js — keyboard and mouse state. Held keys are polled each frame;
// one-shot actions (pass, switch, pause...) are queued as "pressed" flags
// that match.js consumes exactly once.

const KEY_BINDINGS = {
  moveUp: ["KeyW", "ArrowUp"],
  moveDown: ["KeyS", "ArrowDown"],
  moveLeft: ["KeyA", "ArrowLeft"],
  moveRight: ["KeyD", "ArrowRight"],
  sprint: ["ShiftLeft", "ShiftRight"],
  pass: ["KeyJ", "KeyZ"],
  shoot: ["KeyK", "KeyX"],
  throughOrTackle: ["KeyL", "KeyC"],
  switchPlayer: ["Space"],
  pause: ["KeyP"],
  restart: ["KeyR"],
  mute: ["KeyM"],
  confirm: ["Enter"],
  difficulty1: ["Digit1"],
  difficulty2: ["Digit2"],
  difficulty3: ["Digit3"],
};

export function createInput(canvas) {
  const held = new Set();
  const pressedQueue = new Set();
  const releasedQueue = new Set();
  const mouse = { x: 640, y: 360, down: false, clicked: false };

  function actionForCode(code) {
    for (const [action, codes] of Object.entries(KEY_BINDINGS)) {
      if (codes.includes(code)) return action;
    }
    return null;
  }

  window.addEventListener("keydown", (event) => {
    const action = actionForCode(event.code);
    if (!action) return;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat && !held.has(action)) pressedQueue.add(action);
    held.add(action);
  });

  window.addEventListener("keyup", (event) => {
    const action = actionForCode(event.code);
    if (!action) return;
    held.delete(action);
    releasedQueue.add(action);
  });

  window.addEventListener("blur", () => {
    held.clear();
    mouse.down = false;
  });

  function updateMousePosition(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }

  canvas.addEventListener("mousemove", updateMousePosition);
  canvas.addEventListener("mousedown", (event) => {
    updateMousePosition(event);
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener("mouseup", () => {
    mouse.down = false;
  });

  return {
    mouse,
    isHeld(action) {
      return held.has(action);
    },
    // True once per physical press; consuming clears it.
    wasPressed(action) {
      if (!pressedQueue.has(action)) return false;
      pressedQueue.delete(action);
      return true;
    },
    wasReleased(action) {
      if (!releasedQueue.has(action)) return false;
      releasedQueue.delete(action);
      return true;
    },
    consumeClick() {
      const clicked = mouse.clicked;
      mouse.clicked = false;
      return clicked;
    },
    // Movement vector from WASD/arrows, normalised so diagonals are not
    // faster. Returns {x, y, active}.
    moveVector() {
      let x = 0;
      let y = 0;
      if (held.has("moveLeft")) x -= 1;
      if (held.has("moveRight")) x += 1;
      if (held.has("moveUp")) y -= 1;
      if (held.has("moveDown")) y += 1;
      const len = Math.hypot(x, y);
      if (len === 0) return { x: 0, y: 0, active: false };
      return { x: x / len, y: y / len, active: true };
    },
    // Drop stale one-shot flags (e.g. after a state change) so an old press
    // does not fire in the new state.
    clearQueues() {
      pressedQueue.clear();
      releasedQueue.clear();
      mouse.clicked = false;
    },
  };
}
