// A small seeded random number generator (mulberry32): the same seed gives the
// same valley, rings and trees, which is what makes the screenshot scenes
// repeatable. Nothing here touches the network or the clock.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise in one dimension: random control points every `step`
// metres, blended with a cosine curve so the terrain never has a sharp edge.
export function makeNoise1D(random, step) {
  const points = new Map();
  function at(index) {
    if (!points.has(index)) points.set(index, random() * 2 - 1);
    return points.get(index);
  }
  return function noise(x) {
    const base = Math.floor(x / step);
    const frac = x / step - base;
    const blend = (1 - Math.cos(frac * Math.PI)) / 2;
    return at(base) * (1 - blend) + at(base + 1) * blend;
  };
}

// The same idea in two dimensions, for the lumps and dips of the valley floor.
export function makeNoise2D(random, step) {
  const points = new Map();
  function at(ix, iz) {
    const key = `${ix},${iz}`;
    if (!points.has(key)) points.set(key, random() * 2 - 1);
    return points.get(key);
  }
  return function noise(x, z) {
    const bx = Math.floor(x / step);
    const bz = Math.floor(z / step);
    const fx = x / step - bx;
    const fz = z / step - bz;
    const sx = (1 - Math.cos(fx * Math.PI)) / 2;
    const sz = (1 - Math.cos(fz * Math.PI)) / 2;
    const top = at(bx, bz) * (1 - sx) + at(bx + 1, bz) * sx;
    const bottom = at(bx, bz + 1) * (1 - sx) + at(bx + 1, bz + 1) * sx;
    return top * (1 - sz) + bottom * sz;
  };
}
