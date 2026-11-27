// Shared constants (imported by plane.js / record.js / hud.js / shots.js).
export const M_TO_FT = 3.28084;
export const STEP = 1 / 60; // sim timestep (seconds)
export const SCORE = {
  base: 1000, climb: 300, drop: 400, patient: 300,
  landingClinic: 500, delivery: 300, gradeBonus: 92, // total 2,892
};
export const PLANE = {
  fuelStartPct: 100, powerThinPct: 78,
  maxClimbFpmLow: 5000, maxClimbFpmThin: 420,
  fuelBurnPctPerS: 0.261,
};

// ALPINE LIFELINE — config. All distances in metres, speeds in knots,
// altitudes in metres (the HUD converts to feet). The clinic is 12 km north
// of the valley field, up in the snow peaks; the snow front closes the pass
// beyond it.
export const C = {
  coverHeadingDeg: 0,
  valleyStripLen: 900,
  clinicStripLen: 800,
  windHdg: 295, windKt: 26,
  fuelBurnPctPerS: 0.261, // tuned so fuel reads ~28% at the cover moment
  maxClimbFpmLow: 5000, maxClimbFpmThin: 420, // thin-air ceiling climb rate
  cruiseKt: 92, approachKt: 62, climbKt: 85,
  decisionSecs: 5,
  climbTargetFt: 9500,
  dropZoneRadiusM: 180,
};

export const WORLD = {
  valleyField: { x: 0, z: 0, y: 0 },
  valleyStrip: { x: 0, z: 0, y: 0, len: 900 },
  hospital: { x: -2400, z: 3400, y: 0 },
  hospitalStrip: { x: -2400, z: 3400, y: 0, len: 900 },
  // The clinic perches on a brown ridge 12 km north, inside the snow peaks.
  clinicRidge: { x: 4200, z: -12000, y: 700 },
  clinic: { x: 4200, z: -12000, y: 700 },
  clinicStrip: { x: 4200, z: -12000, y: 700, len: 800, wid: 60 },
  dropZone: { x: 3850, z: -10800, y: 700, r: 180 },
  frontZ: -13500, // the wall of snow clouds, just beyond the clinic
  frontCloseS: 270, // the front closes 270 s after the cover moment
  peakRingRMin: 9500, peakRingRMax: 14500,
  thinAirAltM: 2200, // above this the air thins and the climb rate falls
  cruiseAltM: 2900, // the ceiling / cruise altitude (9,500 ft)
};

export const WIND = { hdg: C.windHdg, kt: C.windKt };

// Shot times (seconds into the sortie). The cover is on final approach to
// the clinic strip, just AFTER the medicine drop (so the parachute is
// visible and "MEDICINE DOWN" is true), the decision live.
export const COVER_T = 305;
export const COCKPIT_T = 313;
export const BOARD_T = 365; // after the clinic landing, patient aboard
