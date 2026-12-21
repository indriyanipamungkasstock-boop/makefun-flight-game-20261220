// Keyboard and mouse, read as one steering command. Keys: W/S throttle,
// A/D or the arrow keys bank and pitch, P pauses, M mutes, Enter confirms.
// The mouse steers too: where the pointer sits, relative to the centre of the
// screen, is where the plane banks and pitches toward.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false };
  let queued = 0;

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') queued |= ACTION_CONFIRM;
    if (event.code === 'KeyP') queued |= ACTION_PAUSE;
    if (event.code === 'KeyM') queued |= ACTION_MUTE;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  }
  function keyUp(event) {
    keys.delete(event.code);
  }
  function mouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  }
  function mouseDown() {
    queued |= ACTION_CONFIRM;
  }
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);

  // The steering command for this frame: bank and pitch targets (-1..1) and a
  // throttle target (0..1). The throttle holds where the pilot left it.
  let throttle = 0;
  function read() {
    const actions = queued;
    queued = 0;
    if (keys.has('KeyW')) throttle = Math.min(1, throttle + 0.02);
    if (keys.has('KeyS')) throttle = Math.max(0, throttle - 0.02);
    let bank = 0;
    let pitch = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) bank -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) bank += 1;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (bank === 0 && pitch === 0 && mouse.active) {
      // No keys held: the pointer steers, gently, toward where it sits.
      bank = Math.max(-1, Math.min(1, mouse.x * 1.4));
      pitch = Math.max(-1, Math.min(1, -mouse.y * 1.1));
    }
    return { bankTarget: bank, pitchTarget: pitch, throttleTarget: throttle, actions };
  }

  function resetThrottle() {
    throttle = 0;
  }

  return { read, resetThrottle };
}
