// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (bank toward the next ring, pitch toward its height, full
// throttle on the straight, gentle on the landing), so the frame is what a
// real flight looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_LANDED, EVENT_OVER, MISSIONS } from './world.js';
import { SCREEN_LANDED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 200;
const SAMPLE = STEP;

/**
 * Steer toward a target point ahead of the plane: bank by the sideways error,
 * pitch by the height error, and ease the throttle off when close above the
 * runway. Returns the steering command for one step.
 */
function autopilot(world) {
  const plane = world.state.plane;
  const mission = MISSIONS[world.state.mission];
  let target;
  let throttleTarget = 0.72;
  if (mission && mission.rings > 0) {
    const ring = world.nextRing();
    target = ring === null ? { x: 0, y: 130, z: plane.z + 400 } : ring;
  } else {
    // Home Run: ride a steady glide slope down to the runway numbers, then
    // flatten out over the threshold and let the wheels find the ground. The
    // slope is steeper far out and flattens near the runway, so the touchdown
    // itself is gentle; over the last hundred metres the target is the ground
    // itself, so the plane settles instead of floating above it.
    const dz = Math.max(0, 2840 - plane.z);
    const glideY = dz > 300 ? 15 + (dz - 300) * 0.09 : dz > 100 ? dz * 0.1 : 1;
    target = { x: 0, y: glideY, z: 2840 };
    // Keep the speed up all the way to the numbers: a touchdown below stall
    // speed sinks hard and reads as a crash, not a landing.
    throttleTarget = dz > 120 ? 0.55 : dz > 20 ? 0.4 : 0.35;
  }
  const dx = target.x - plane.x;
  const dz = Math.max(30, target.z - plane.z);
  const wantHeading = Math.atan2(dx, dz);
  let headingError = wantHeading - plane.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;
  const bankTarget = Math.max(-1, Math.min(1, headingError * 3.0));
  const dy = target.y - plane.y;
  // The landing corrects twice as hard: a gentle gain chases the glide slope
  // forever and runs out of runway before it touches down.
  const gain = mission && mission.rings === 0 ? 20 : 45;
  const pitchTarget = Math.max(-1, Math.min(1, dy / gain));
  return { bankTarget, pitchTarget, throttleTarget };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // The title shot: the plane sits on the take-off runway, engine idling.
    for (let index = 0; index < START_SECONDS / SAMPLE; index += 1) {
      world.step({ bankTarget: 0, pitchTarget: 0, throttleTarget: 0.12 });
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let events = 0;
  for (let index = 0; index < limit / SAMPLE; index += 1) {
    events = world.step(autopilot(world));
    if (events & EVENT_OVER) break;
  }
  const over = world.state.status === 'crashed';
  const landed = world.state.status === 'landed';
  const screen = landed ? SCREEN_LANDED : over ? SCREEN_OVER : SCREEN_PLAY;
  return { screen, best: world.state.score };
}
