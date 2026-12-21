// The plane and its flight model: throttle, speed, bank, pitch and heading,
// advanced one fixed step at a time. It knows nothing about drawing or input;
// it only takes a steering command (bank and pitch targets, throttle target)
// and moves the aircraft through the air.
import { PLANE, STEP } from './config.js';

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/** A steering command for one step: bank and pitch targets (-1..1) and a throttle target (0..1). */
export function createPlane() {
  const plane = {
    x: 0,
    y: PLANE.startAltitude,
    z: 140,
    heading: 0,
    speed: 0,
    throttle: 0,
    bank: 0,
    pitch: 0,
    fuel: PLANE.startFuel,
    onGround: true,
  };

  function reset() {
    plane.x = 0;
    plane.y = PLANE.startAltitude;
    plane.z = 140;
    plane.heading = 0;
    plane.speed = 0;
    plane.throttle = 0;
    plane.bank = 0;
    plane.pitch = 0;
    plane.fuel = PLANE.startFuel;
    plane.onGround = true;
  }

  // One fixed step. `command` carries bankTarget, pitchTarget and throttleTarget.
  // Returns the vertical speed, so the caller can tell a gentle touchdown from a crash.
  function step(command) {
    const targetThrottle = plane.fuel > 0 ? command.throttleTarget : 0;
    plane.throttle += clamp(targetThrottle - plane.throttle, -PLANE.throttleRate * STEP, PLANE.throttleRate * STEP);

    // Speed chases the throttle, with drag pulling it back down.
    const targetSpeed = plane.throttle * PLANE.maxSpeed;
    plane.speed += (targetSpeed - plane.speed) * 0.55 * STEP;
    if (plane.speed < 0) plane.speed = 0;

    const bankTarget = clamp(command.bankTarget, -1, 1) * PLANE.maxBank;
    plane.bank += clamp(bankTarget - plane.bank, -PLANE.bankRate * STEP, PLANE.bankRate * STEP);
    const pitchTarget = clamp(command.pitchTarget, -1, 1) * PLANE.maxPitch;
    plane.pitch += clamp(pitchTarget - plane.pitch, -PLANE.pitchRate * STEP, PLANE.pitchRate * STEP);

    // A banked wing turns the plane: the turn rate grows with the bank and
    // shrinks as the plane goes faster.
    if (plane.speed > 1) {
      plane.heading += (PLANE.turnG * Math.tan(plane.bank) / plane.speed) * STEP;
    }

    // Climb and sink come from the pitch, but only once the wings have enough
    // air over them: below about 12 m/s the plane cannot climb at all, and it
    // reaches full climb authority near 30 m/s. A descent never needs lift,
    // and below stall speed while airborne the nose drops and the plane sinks
    // hard, no matter what the pilot asks for.
    let pitch = plane.pitch;
    let sink = 0;
    if (plane.speed < PLANE.stallSpeed && !plane.onGround) {
      pitch = -0.2;
      sink = (PLANE.stallSpeed - plane.speed) * 0.3;
    }
    const lift = clamp((plane.speed - 12) / 18, 0, 1);
    let verticalSpeed = plane.speed * Math.sin(pitch);
    if (verticalSpeed > 0) verticalSpeed *= lift;
    verticalSpeed -= sink;
    const forward = plane.speed * Math.cos(pitch);
    plane.x += Math.sin(plane.heading) * forward * STEP;
    plane.z += Math.cos(plane.heading) * forward * STEP;
    plane.y += verticalSpeed * STEP;

    // Fuel burns with the throttle; an empty tank means a glide, not a fall.
    if (plane.throttle > 0) {
      plane.fuel -= plane.throttle * PLANE.fuelBurn * STEP;
      if (plane.fuel < 0) plane.fuel = 0;
    }
    return verticalSpeed;
  }

  return { plane, reset, step };
}
