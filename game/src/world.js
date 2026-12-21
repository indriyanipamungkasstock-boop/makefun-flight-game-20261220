// The game's rules and state, with no drawing and no browser in it: the plane,
// the rings, the missions, fuel, score and what ends a flight. step() advances
// one fixed step and returns what happened as bit flags, so the caller can
// react (sounds, screens) without the world knowing about either.
import { FIELD, PLANE, RINGS, RUNWAY, SCORE, STEP } from './config.js';
import { createPlane } from './plane.js';
import { createTerrain, onRunway } from './terrain.js';

export const EVENT_RING = 1;
export const EVENT_CRASH = 2;
export const EVENT_LANDED = 4;
export const EVENT_MISSION = 8;
export const EVENT_FUEL_LOW = 16;
export const EVENT_OVER = 32;

export const MISSIONS = [
  { name: 'Ring Run', goal: 'Fly through 5 rings', rings: 5 },
  { name: 'Valley Dash', goal: 'Fly through 5 more rings', rings: 5 },
  { name: 'Home Run', goal: 'Land on the far runway', rings: 0 },
];

export function createWorld(random) {
  const terrain = createTerrain(random);
  const { plane, reset: resetPlane, step: stepPlane } = createPlane();
  const state = {
    plane,
    rings: terrain.rings,
    mission: 0,
    ringsTaken: 0,
    score: 0,
    elapsed: 0,
    status: 'ready',
    message: '',
    fuelWarned: false,
    landedAt: null,
  };

  function reset() {
    resetPlane();
    for (const ring of terrain.rings) ring.taken = false;
    state.mission = 0;
    state.ringsTaken = 0;
    state.score = 0;
    state.elapsed = 0;
    state.status = 'ready';
    state.message = 'Take off: full throttle, then pull up gently.';
    state.fuelWarned = false;
    state.landedAt = null;
  }

  /** The next ring the pilot should aim for, or null when the ring missions are done. */
  function nextRing() {
    for (const ring of terrain.rings) {
      if (!ring.taken) return ring;
    }
    return null;
  }

  // One fixed step. `command` is the steering command for the plane.
  function step(command) {
    if (state.status === 'crashed' || state.status === 'landed') return 0;
    let events = 0;
    const verticalSpeed = stepPlane(command);
    state.elapsed += STEP;

    const ground = terrain.heightAt(plane.x, plane.z);

    // Rotation speed: on the runway the plane keeps rolling until it is fast
    // enough to fly; only then may the nose come up and the wheels leave.
    if (plane.onGround && plane.speed < 30) {
      plane.y = ground + 1.5;
    }

    // Rings: the plane crosses a ring's plane while close to its centre.
    // A ring flown past without going through it is missed, not stuck: it
    // counts toward the mission with no points, so a flight can always go on.
    const ring = nextRing();
    if (ring !== null && plane.z > ring.z + 14 && !ring.taken) {
      ring.taken = true;
      ring.missed = true;
      state.ringsTaken += 1;
      const mission = MISSIONS[state.mission];
      if (mission && state.ringsTaken >= mission.rings) {
        state.score += SCORE.missionBonus;
        events |= EVENT_MISSION;
        if (state.mission < MISSIONS.length - 1) {
          state.mission += 1;
          state.ringsTaken = 0;
          state.message = `${MISSIONS[state.mission].name}: ${MISSIONS[state.mission].goal}`;
        }
      }
    }
    if (ring !== null && !ring.taken && Math.abs(plane.z - ring.z) < 14) {
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      if (dx * dx + dy * dy < ring.radius * ring.radius) {
        ring.taken = true;
        state.ringsTaken += 1;
        state.score += RINGS.points;
        events |= EVENT_RING;
        const mission = MISSIONS[state.mission];
        if (mission && state.ringsTaken >= mission.rings) {
          state.score += SCORE.missionBonus;
          events |= EVENT_MISSION;
          if (state.mission < MISSIONS.length - 1) {
            state.mission += 1;
            state.ringsTaken = 0;
            state.message = `${MISSIONS[state.mission].name}: ${MISSIONS[state.mission].goal}`;
          }
        }
      }
    }

    // Fuel: warn once when it runs low, so the pilot can head for the runway.
    if (!state.fuelWarned && plane.fuel <= 25 && plane.fuel > 0) {
      state.fuelWarned = true;
      events |= EVENT_FUEL_LOW;
    }

    // The ground: touching down on a runway slowly and level is a landing;
    // touching the ground anywhere else, or slamming into it, is a crash.
    if (plane.y <= ground + 1.5) {
      plane.y = ground + 1.5;
      const landingStrip = onRunway(plane.x, plane.z);
      const gentle = verticalSpeed > -3.5 && Math.abs(plane.bank) < 0.25 && plane.speed < 55;
      if (landingStrip && gentle && state.mission === MISSIONS.length - 1) {
        state.status = 'landed';
        state.landedAt = state.elapsed;
        state.score += SCORE.landing + Math.max(0, Math.round((100 - plane.fuel) * 0));
        events |= EVENT_LANDED | EVENT_OVER;
      } else if (landingStrip && gentle) {
        // A gentle touchdown on any runway is a touch-and-go, never a crash:
        // the plane rolls on, and the pilot can lift off again.
        plane.onGround = true;
      } else if (plane.speed < 8 && landingStrip) {
        plane.onGround = true;
      } else {
        state.status = 'crashed';
        state.message = plane.speed > 40 ? 'Crashed into the ridge.' : 'Stalled into the ground.';
        events |= EVENT_CRASH | EVENT_OVER;
      }
    } else if (plane.y > ground + 4) {
      plane.onGround = false;
    }

    // Out of the valley, sideways, the ridges end the flight.
    if (Math.abs(plane.x) > 560 || plane.z > RUNWAY.landing.z1 + 60 || plane.z < -80) {
      state.status = 'crashed';
      state.message = 'Flew out of the valley.';
      events |= EVENT_CRASH | EVENT_OVER;
    }
    return events;
  }

  return { state, terrain, reset, step, nextRing };
}

// The world is 1280 wide in the renderer's logical units; FIELD is exported
// for the renderer and the input, which both share it.
export { FIELD };
