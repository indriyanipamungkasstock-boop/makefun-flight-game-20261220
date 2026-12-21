// Everything the player sees: the sky, the valley, the runway, the rings, the
// plane and the instruments. The renderer projects the 3D world onto the 2D
// canvas from a chase camera behind the plane, then paints the HUD and the
// title, pause, crash and landing screens on top. It never changes the world.
import { CAMERA, FIELD, PALETTE, RINGS, RUNWAY, TERRAIN } from './config.js';
import { riverX } from './terrain.js';
import { MISSIONS } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_LANDED = 4;

const SLICES = 26;
const SAMPLES = 26;
const LATERAL = 720;

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Parse a #rrggbb colour into [r, g, b] so terrain can be fogged toward the sky.
function rgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mix(c1, c2, t) {
  const a = rgb(c1);
  const b = rgb(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

// The ground's colour at a height: valley grass, then rock, then snowcaps.
function groundColour(height, fog) {
  let base;
  if (height < 3) base = PALETTE.valleyFloor;
  else if (height < 70) base = mix(PALETTE.valleyFloor, PALETTE.rock, height / 70);
  else if (height < 170) base = mix(PALETTE.rock, PALETTE.ridgeNear, (height - 70) / 100);
  else base = mix(PALETTE.ridgeNear, PALETTE.snow, clamp((height - 170) / 90, 0, 1));
  return mix(base, PALETTE.skyHorizon, fog);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const clouds = [];
  for (let index = 0; index < 14; index += 1) {
    clouds.push({ x: -900 + index * 140, y: 330 + (index % 4) * 45, z: 300 + (index % 5) * 260, size: 60 + (index % 3) * 34 });
  }

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale);
    canvas.height = Math.round(FIELD.height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  // Project a world point to the screen. Returns null when it is behind the camera.
  function project(cam, forward, right, point, focal, horizonY) {
    const vx = point.x - cam.x;
    const vy = point.y - cam.y;
    const vz = point.z - cam.z;
    const depth = vx * forward.x + vz * forward.z;
    if (depth < 6) return null;
    const lateral = vx * right.x + vz * right.z;
    return {
      x: FIELD.width / 2 + (lateral / depth) * focal,
      y: horizonY - (vy / depth) * focal,
      depth,
    };
  }

  function drawSky(plane) {
    const sky = ctx.createLinearGradient(0, 0, 0, CAMERA.horizonY + 60);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, CAMERA.horizonY + 60);
    // The sun, high on the right, with a soft halo.
    const sunX = FIELD.width - 210;
    const sunY = 92;
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 120);
    halo.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
    halo.addColorStop(0.35, 'rgba(255, 243, 196, 0.35)');
    halo.addColorStop(1, 'rgba(255, 243, 196, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawClouds(cam, forward, right, focal, horizonY) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const cloud of clouds) {
      const p = project(cam, forward, right, cloud, focal, horizonY);
      if (p === null || p.y > CAMERA.horizonY - 10) continue;
      const size = (cloud.size * focal) / p.depth;
      if (size < 6) continue;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, size, size * 0.36, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x - size * 0.7, p.y + size * 0.08, size * 0.62, size * 0.28, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x + size * 0.7, p.y + size * 0.06, size * 0.58, size * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The valley floor and ridges, painted slice by slice from far to near so
  // nearer ground covers farther ground. Each slice is one row of the ground
  // across the whole view.
  function drawTerrain(world, cam, forward, right, focal, horizonY) {
    const plane = world.state.plane;
    const slices = [];
    for (let index = 0; index <= SLICES; index += 1) {
      const t = index / SLICES;
      slices.push(55 + Math.pow(t, 1.7) * (TERRAIN.farDistance - 55));
    }
    for (let s = SLICES; s >= 1; s -= 1) {
      const dFar = slices[s];
      const dNear = slices[s - 1];
      const fogFar = clamp(dFar / TERRAIN.farDistance, 0, 1) * 0.72;
      const fogNear = clamp(dNear / TERRAIN.farDistance, 0, 1) * 0.72;
      for (let i = 0; i < SAMPLES; i += 1) {
        const l0 = -LATERAL + (i / SAMPLES) * LATERAL * 2;
        const l1 = -LATERAL + ((i + 1) / SAMPLES) * LATERAL * 2;
        const farA = groundPoint(world, cam, forward, right, dFar, l0);
        const farB = groundPoint(world, cam, forward, right, dFar, l1);
        const nearA = groundPoint(world, cam, forward, right, dNear, l0);
        const nearB = groundPoint(world, cam, forward, right, dNear, l1);
        if (!farA || !farB || !nearA || !nearB) continue;
        const pFarA = project(cam, forward, right, farA, focal, horizonY);
        const pFarB = project(cam, forward, right, farB, focal, horizonY);
        const pNearA = project(cam, forward, right, nearA, focal, horizonY);
        const pNearB = project(cam, forward, right, nearB, focal, horizonY);
        if (!pFarA || !pFarB || !pNearA || !pNearB) continue;
        const midH = (farA.y + nearA.y) / 2;
        let colour = groundColour(midH, (fogFar + fogNear) / 2);
        // The river winds blue down the valley floor; the runway is asphalt.
        const midX = (farA.x + nearA.x) / 2;
        const midZ = (farA.z + nearA.z) / 2;
        if (Math.abs(midX - riverX(midZ)) < 9 && midH < 4) {
          colour = mix(PALETTE.river, PALETTE.skyHorizon, (fogFar + fogNear) / 2);
        } else if (midH < 1.5 && Math.abs(midX) <= RUNWAY.landing.halfWidth) {
          const dash = Math.floor(midZ / 26) % 2 === 0;
          colour = Math.abs(midX) < 2 && dash ? mix(PALETTE.runwayLine, PALETTE.skyHorizon, fogNear) : mix(PALETTE.runway, PALETTE.skyHorizon, fogNear);
        }
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(pFarA.x, pFarA.y);
        ctx.lineTo(pFarB.x, pFarB.y);
        ctx.lineTo(pNearB.x, pNearB.y);
        ctx.lineTo(pNearA.x, pNearA.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    // The trees stand on the ground where the slices left them: draw the ones
    // near enough to see, far to near, as little dark pines.
    const trees = world.terrain.trees;
    for (let index = trees.length - 1; index >= 0; index -= 1) {
      const tree = trees[index];
      const dz = tree.z - cam.z;
      if (dz < 30 || dz > 900) continue;
      const base = { x: tree.x, y: world.terrain.heightAt(tree.x, tree.z), z: tree.z };
      const p = project(cam, forward, right, base, focal, horizonY);
      if (p === null) continue;
      const size = (tree.size * focal) / p.depth;
      if (size < 2.5 || size > 90) continue;
      ctx.fillStyle = mix('#2f5230', PALETTE.skyHorizon, clamp(p.depth / TERRAIN.farDistance, 0, 1) * 0.6);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - size * 1.9);
      ctx.lineTo(p.x - size * 0.62, p.y);
      ctx.lineTo(p.x + size * 0.62, p.y);
      ctx.closePath();
      ctx.fill();
    }
    void plane;
  }

  function groundPoint(world, cam, forward, right, depth, lateral) {
    const x = cam.x + forward.x * depth + right.x * lateral;
    const z = cam.z + forward.z * depth + right.z * lateral;
    return { x, y: world.terrain.heightAt(x, z), z };
  }

  // The next ring, drawn as a glowing circle floating over the valley.
  function drawRings(world, cam, forward, right, focal, horizonY) {
    for (const ring of world.state.rings) {
      if (ring.taken) continue;
      const p = project(cam, forward, right, ring, focal, horizonY);
      if (p === null) continue;
      const radius = (ring.radius * focal) / p.depth;
      if (radius < 3 || radius > 420) continue;
      ctx.lineWidth = Math.max(3, radius * 0.14);
      ctx.strokeStyle = 'rgba(255, 122, 26, 0.35)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(2, radius * 0.07);
      ctx.strokeStyle = PALETTE.ring;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, Math.min(9, radius * 0.08)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The plane itself, drawn big in the lower centre, banked with the turn and
  // tipped a little with the climb. The propeller is a spinning blur.
  function drawPlane(world, focal, horizonY, time) {
    const plane = world.state.plane;
    const cx = FIELD.width / 2;
    const cy = horizonY + (CAMERA.above * focal) / CAMERA.behind - plane.pitch * 120;
    const size = 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.bank * 0.85);
    ctx.scale(size, size);
    // Tail fin and tailplane.
    ctx.fillStyle = PALETTE.planeBody;
    ctx.beginPath();
    ctx.moveTo(-58, 6);
    ctx.lineTo(-84, -34);
    ctx.lineTo(-70, -38);
    ctx.lineTo(-44, -2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeWing;
    ctx.beginPath();
    ctx.moveTo(-52, 2);
    ctx.lineTo(-96, 16);
    ctx.lineTo(-92, 26);
    ctx.lineTo(-48, 14);
    ctx.closePath();
    ctx.fill();
    // Wings, swept back a little.
    ctx.fillStyle = PALETTE.planeWing;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(-118, 34);
    ctx.lineTo(-104, 52);
    ctx.lineTo(10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(118, 34);
    ctx.lineTo(104, 52);
    ctx.lineTo(10, 10);
    ctx.closePath();
    ctx.fill();
    // Fuselage: a rounded body with a red stripe and a glass canopy.
    ctx.fillStyle = PALETTE.planeBody;
    ctx.beginPath();
    ctx.ellipse(0, 0, 62, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-58, -4, 116, 5);
    ctx.fillStyle = PALETTE.planeGlass;
    ctx.beginPath();
    ctx.ellipse(18, -9, 22, 9, -0.12, 0, Math.PI * 2);
    ctx.fill();
    // Spinning propeller: a translucent disc and a bright spinner.
    const spin = time * 0.9;
    ctx.save();
    ctx.translate(66, 0);
    ctx.rotate(spin);
    ctx.fillStyle = 'rgba(200, 204, 210, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2b3138';
    ctx.beginPath();
    ctx.arc(66, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    // Navigation lights: red on the left wing, green on the right.
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-112, 42, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4dff88';
    ctx.beginPath();
    ctx.arc(112, 42, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawShadow(world, cam, forward, right, focal, horizonY) {
    const plane = world.state.plane;
    const groundY = world.terrain.heightAt(plane.x, plane.z);
    const height = Math.max(0, plane.y - groundY);
    if (height > 320) return;
    const p = project(cam, forward, right, { x: plane.x, y: groundY + 1, z: plane.z }, focal, horizonY);
    if (p === null) return;
    const size = (46 * focal) / p.depth;
    const alpha = clamp(0.34 - height / 900, 0.05, 0.34);
    ctx.fillStyle = `rgba(10, 20, 10, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, size, size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function text(str, x, y, size, colour, align = 'left', weight = 600) {
    ctx.fillStyle = colour ?? PALETTE.hudText;
    ctx.font = `${weight} ${size}px ${'system-ui, -apple-system, "Segoe UI", sans-serif'}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  // The instruments: speed, altitude and heading across the top, throttle and
  // fuel on the right, a little artificial horizon at the bottom left.
  function drawHud(world, time) {
    const plane = world.state.plane;
    const state = world.state;
    const knots = Math.round(plane.speed * 1.94384);
    const feet = Math.round(plane.y * 3.28084);
    const headingDeg = ((plane.heading * 180) / Math.PI % 360 + 360) % 360;
    const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const compass = points[Math.round(headingDeg / 45) % 8];

    panel(16, 14, 300, 64);
    text(`SPD ${knots} kt`, 32, 38, 24, PALETTE.hudText);
    text(`ALT ${feet} ft`, 32, 62, 24, feet < 120 ? PALETTE.hudWarn : PALETTE.hudText);
    text(`${compass} ${String(Math.round(headingDeg)).padStart(3, '0')}°`, 200, 38, 24, PALETTE.hudText);
    text(`HDG`, 200, 62, 15, PALETTE.muted);

    panel(FIELD.width - 316, 14, 300, 64);
    text(`SCORE ${state.score}`, FIELD.width - 300, 38, 24, PALETTE.hudText);
    const mission = MISSIONS[state.mission];
    text(mission ? `${mission.name}: ${mission.goal}` : 'All missions done', FIELD.width - 300, 62, 15, PALETTE.muted);

    // Throttle bar and fuel gauge, stacked on the right edge.
    panel(FIELD.width - 56, 92, 40, 190);
    ctx.fillStyle = '#22303f';
    ctx.fillRect(FIELD.width - 46, 102, 20, 150);
    ctx.fillStyle = plane.throttle > 0.66 ? PALETTE.hudDanger : plane.throttle > 0.33 ? PALETTE.hudWarn : PALETTE.hudGood;
    const throttleH = 150 * plane.throttle;
    ctx.fillRect(FIELD.width - 46, 252 - throttleH, 20, throttleH);
    text('THR', FIELD.width - 36, 268, 12, PALETTE.muted, 'center');
    panel(FIELD.width - 56, 292, 40, 150);
    ctx.fillStyle = '#22303f';
    ctx.fillRect(FIELD.width - 46, 302, 20, 110);
    ctx.fillStyle = plane.fuel < 25 ? PALETTE.hudDanger : PALETTE.hudGood;
    const fuelH = 110 * (plane.fuel / 100);
    ctx.fillRect(FIELD.width - 46, 412 - fuelH, 20, fuelH);
    text('FUEL', FIELD.width - 36, 428, 12, plane.fuel < 25 ? PALETTE.hudDanger : PALETTE.muted, 'center');

    // Artificial horizon: a little round gauge that banks and pitches with the plane.
    const hx = 78;
    const hy = FIELD.height - 78;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, 52, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#7fb2dd';
    ctx.fillRect(hx - 52, hy - 52, 104, 104);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-plane.bank);
    ctx.translate(0, plane.pitch * 90);
    ctx.fillStyle = '#6f9a52';
    ctx.fillRect(-60, 0, 120, 60);
    ctx.fillStyle = '#eef4f8';
    ctx.fillRect(-60, -2, 120, 4);
    ctx.restore();
    ctx.restore();
    ctx.strokeStyle = PALETTE.hudText;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx, hy, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.moveTo(hx - 20, hy);
    ctx.lineTo(hx + 20, hy);
    ctx.lineTo(hx, hy + 6);
    ctx.closePath();
    ctx.fill();

    // Next-ring pointer: an arrow at the top centre showing which way to turn.
    const ring = world.nextRing();
    if (ring !== null) {
      const dx = ring.x - plane.x;
      const dz = Math.max(1, ring.z - plane.z);
      const angle = Math.atan2(dx, dz) - plane.heading;
      const offset = clamp(angle * 260, -260, 260);
      ctx.fillStyle = PALETTE.ring;
      ctx.beginPath();
      ctx.moveTo(FIELD.width / 2 + offset, 108);
      ctx.lineTo(FIELD.width / 2 + offset - 12, 92);
      ctx.lineTo(FIELD.width / 2 + offset + 12, 92);
      ctx.closePath();
      ctx.fill();
      text(`NEXT RING ${Math.round(Math.hypot(dx, dz))} m`, FIELD.width / 2, 128, 14, PALETTE.ring, 'center');
    }

    if (state.message) {
      text(state.message, FIELD.width / 2, FIELD.height - 34, 17, PALETTE.hudText, 'center');
    }
    if (plane.fuel < 25 && plane.fuel > 0) {
      text('LOW FUEL — head for the runway', FIELD.width / 2, 150, 20, PALETTE.hudDanger, 'center');
    }
    void time;
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10, 22, 36, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('RIDGE RUNNER', FIELD.width / 2, 210, 84, '#ffffff', 'center', 800);
    text('A mountain-valley flight: take off, chase the rings, land her home.', FIELD.width / 2, 268, 22, PALETTE.hudText, 'center', 500);
    panel(FIELD.width / 2 - 260, 310, 520, 150);
    text('W / S — throttle up and down', FIELD.width / 2, 340, 19, PALETTE.hudText, 'center', 500);
    text('A / D or ← / → — bank and turn', FIELD.width / 2, 368, 19, PALETTE.hudText, 'center', 500);
    text('↑ / ↓ — climb and descend   ·   mouse — steer', FIELD.width / 2, 396, 19, PALETTE.hudText, 'center', 500);
    text('P — pause   ·   M — mute', FIELD.width / 2, 424, 19, PALETTE.hudText, 'center', 500);
    text('Press Enter or click to fly', FIELD.width / 2, 500, 24, PALETTE.ring, 'center', 700);
    if (best > 0) text(`Best score: ${best}`, FIELD.width / 2, 540, 18, PALETTE.muted, 'center', 500);
    void world;
  }

  function drawOver(world, best) {
    ctx.fillStyle = 'rgba(20, 8, 6, 0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('CRASHED', FIELD.width / 2, 260, 72, '#ff6a5e', 'center', 800);
    text(world.state.message, FIELD.width / 2, 320, 22, PALETTE.hudText, 'center', 500);
    text(`Score ${world.state.score}   ·   Best ${Math.max(best, world.state.score)}`, FIELD.width / 2, 360, 20, PALETTE.muted, 'center', 500);
    text('Press Enter to fly again', FIELD.width / 2, 420, 22, PALETTE.ring, 'center', 700);
  }

  function drawLanded(world, best) {
    ctx.fillStyle = 'rgba(8, 26, 14, 0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('MISSION COMPLETE', FIELD.width / 2, 250, 64, PALETTE.hudGood, 'center', 800);
    text('All three missions flown — welcome home, pilot.', FIELD.width / 2, 310, 22, PALETTE.hudText, 'center', 500);
    text(`Score ${world.state.score}   ·   Best ${Math.max(best, world.state.score)}`, FIELD.width / 2, 356, 22, PALETTE.muted, 'center', 500);
    text('Press Enter to fly again', FIELD.width / 2, 420, 22, PALETTE.ring, 'center', 700);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 22, 36, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 320, 64, '#ffffff', 'center', 800);
    text('Press P to keep flying', FIELD.width / 2, 380, 20, PALETTE.muted, 'center', 500);
  }

  // One frame: sky, clouds, terrain, rings, shadow, plane, HUD, then the screen overlay.
  function draw(world, screen, best, time) {
    const plane = world.state.plane;
    const focal = CAMERA.focal;
    const horizonY = CAMERA.horizonY - plane.pitch * 260;
    const forward = { x: Math.sin(plane.heading), z: Math.cos(plane.heading) };
    const right = { x: Math.cos(plane.heading), z: -Math.sin(plane.heading) };
    const cam = {
      x: plane.x - forward.x * CAMERA.behind,
      y: plane.y + CAMERA.above,
      z: plane.z - forward.z * CAMERA.behind,
    };
    drawSky(plane);
    drawClouds(cam, forward, right, focal, horizonY);
    drawTerrain(world, cam, forward, right, focal, horizonY);
    drawRings(world, cam, forward, right, focal, horizonY);
    drawShadow(world, cam, forward, right, focal, horizonY);
    drawPlane(world, focal, horizonY, time);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(world, time);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    if (screen === SCREEN_OVER) drawOver(world, best);
    if (screen === SCREEN_LANDED) drawLanded(world, best);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, fit };
}
