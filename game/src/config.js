// Ridge Runner — every tuning number and colour in one place.
//
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The world is measured in
// metres: x is across the valley, y is altitude, z is distance along the valley.
// The plane takes off from the runway at z = 0, chases rings down the valley and
// lands on the second runway near z = 2700.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How far ahead the camera looks, and how the chase camera sits behind the plane. */
export const CAMERA = {
  focal: 720,
  horizonY: 296,
  behind: 26,
  above: 9,
};

/** The plane's flight model. Speeds are metres per second. */
export const PLANE = {
  maxSpeed: 92,
  cruiseSpeed: 62,
  minSpeed: 24,
  stallSpeed: 26,
  throttleRate: 0.55,
  maxBank: 0.9,
  bankRate: 1.9,
  maxPitch: 0.42,
  pitchRate: 1.1,
  turnG: 9.81,
  startAltitude: 2,
  startFuel: 100,
  fuelBurn: 0.55,
};

export const RUNWAY = {
  takeOff: { z0: 0, z1: 300, halfWidth: 16 },
  landing: { z0: 2680, z1: 3000, halfWidth: 16 },
};

/** The rings of the two ring missions: five each, spaced down the valley. */
export const RINGS = {
  perMission: 5,
  firstZ: 560,
  spacing: 200,
  radius: 30,
  points: 100,
};

/** Valley shape: the floor stays flat near the centre line, ridges rise each side. */
export const TERRAIN = {
  valleyHalfWidth: 70,
  ridgeStart: 130,
  ridgeTop: 520,
  ridgeHeight: 250,
  noiseAmp: 18,
  farDistance: 1150,
};

export const FUEL = {
  lowWarn: 25,
  empty: 0,
};

export const SCORE = {
  ring: 100,
  landing: 500,
  landingBonusPerMs: 2,
  missionBonus: 250,
};

export const PALETTE = {
  skyTop: '#2f6fb4',
  skyMid: '#7fb2dd',
  skyHorizon: '#cfe6f2',
  sun: '#fff3c4',
  ridgeFar: '#8fa8c8',
  ridgeNear: '#5d7d5a',
  valleyFloor: '#6f9a52',
  valleyDark: '#4e7a3c',
  river: '#3f8fbf',
  rock: '#7d7468',
  snow: '#eef3f6',
  runway: '#33373d',
  runwayLine: '#f2f2e8',
  ring: '#ffb02e',
  ringGlow: '#ff7a1a',
  planeBody: '#e8542f',
  planeWing: '#f4f6f8',
  planeGlass: '#1d3a52',
  prop: '#c8ccd2',
  hudPanel: 'rgba(12, 24, 38, 0.62)',
  hudText: '#eef4f8',
  hudWarn: '#ffb02e',
  hudDanger: '#ff5a4e',
  hudGood: '#7ddc8a',
  text: '#eef1f5',
  muted: '#9fb2c4',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ridge-runner.best';
