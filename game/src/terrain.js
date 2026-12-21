// The valley itself: how high the ground is at any (x, z), where the river
// winds, where the two runways lie flat, and where the rings hang. Everything
// here is a pure function of position plus the seed, so the same seed always
// builds the same valley and the screenshot scenes can replay it exactly.
import { RINGS, RUNWAY, TERRAIN } from './config.js';
import { makeNoise1D, makeNoise2D } from './random.js';

/** The river's centre line meanders gently down the valley floor. */
export function riverX(z) {
  return 34 * Math.sin(z * 0.0038) + 12 * Math.sin(z * 0.0013 + 1.7);
}

/** True when (x, z) lies on one of the two runways. */
export function onRunway(x, z) {
  for (const strip of [RUNWAY.takeOff, RUNWAY.landing]) {
    if (z >= strip.z0 && z <= strip.z1 && Math.abs(x) <= strip.halfWidth) return true;
  }
  return false;
}

export function createTerrain(random) {
  const ridgeNoise = makeNoise1D(random, 260);
  const lumpNoise = makeNoise2D(random, 90);

  // The rings: ten of them, five per mission, marching down the valley with a
  // gentle slalom so the pilot has to bank left and right to collect them.
  const rings = [];
  for (let index = 0; index < RINGS.perMission * 2; index += 1) {
    const z = RINGS.firstZ + index * RINGS.spacing;
    rings.push({
      x: 34 * Math.sin(index * 0.9 + 0.6),
      // The rings start low, just above the take-off climb, and rise as the
      // valley opens up, so the first one is reachable right after lift-off.
      y: 78 + 55 * Math.sin(index * 0.55 + 1.2),
      z,
      radius: RINGS.radius,
      taken: false,
    });
  }

  // Trees: a few hundred, scattered on the valley floor and lower slopes, each
  // placed once at world creation so they never jump between frames.
  const trees = [];
  for (let index = 0; index < 420; index += 1) {
    const side = random() < 0.5 ? -1 : 1;
    const x = side * (60 + random() * 330);
    const z = random() * 3050;
    trees.push({ x, z, size: 7 + random() * 9 });
  }

  // How high the ground is at (x, z). The floor is flat near the centre line,
  // the ridges climb smoothly each side, and a little noise roughens both.
  // Both runways are graded flat so a landing reads as a landing.
  function heightAt(x, z) {
    if (onRunway(x, z)) return 0;
    const across = Math.abs(x);
    let height = 0;
    if (across > TERRAIN.valleyHalfWidth) {
      const climb = Math.min(1, (across - TERRAIN.valleyHalfWidth) / (TERRAIN.ridgeTop - TERRAIN.valleyHalfWidth));
      const smooth = climb * climb * (3 - 2 * climb);
      height = TERRAIN.ridgeHeight * smooth * (0.72 + 0.28 * ridgeNoise(z));
    }
    height += TERRAIN.noiseAmp * lumpNoise(x, z) * Math.min(1, across / 90);
    return Math.max(0, height);
  }

  return { heightAt, rings, trees };
}
