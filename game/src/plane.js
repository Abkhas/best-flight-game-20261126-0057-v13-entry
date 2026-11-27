// ALPINE LIFELINE — plane: a red/white high-wing bush plane (Three.js
// primitives) + a kinematic flight model. The model is deterministic: the
// autopilot drives the same inputs a human would (throttle / pitch / bank),
// so the flown record is a real flight through the game's own input path.
import * as THREE from '../vendor/three.module.min.js';
import { PLANE, WORLD, M_TO_FT } from './config.js';

const RED = 0xc22e2e, WHITE = 0xf2ede2, DARK = 0x2b2b2b, TYRE = 0x1c1c1c;

function mat(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

// Build the bush plane: high wing, tundra tyres, spinning prop, struts,
// a red stripe and a red cross on the tail (air ambulance livery).
export function buildPlane() {
  const g = new THREE.Group();
  // Fuselage: a tapered white body with a red belly stripe.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.9, 7.5, 10), mat(WHITE));
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.2, 10), mat(RED));
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -4.8;
  g.add(nose);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.35, 6.5), mat(RED));
  stripe.position.y = -0.4;
  g.add(stripe);
  // Cabin windows: dark glass band.
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 2.6), mat(0x223344));
  glass.position.set(0, 0.7, -1.2);
  g.add(glass);
  // High wing: one long red/white wing above the cabin + struts.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.28, 2.4), mat(WHITE));
  wing.position.set(0, 1.9, -0.6);
  g.add(wing);
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 2.4), mat(RED));
  wingTipL.position.set(-6.6, 1.9, -0.6);
  g.add(wingTipL);
  const wingTipR = wingTipL.clone();
  wingTipR.position.x = 6.6;
  g.add(wingTipR);
  [-1.4, 1.4].forEach((x) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.1, 6), mat(DARK));
    strut.position.set(x, 0.9, -0.6);
    strut.rotation.z = x > 0 ? -0.5 : 0.5;
    g.add(strut);
  });
  // Tail: horizontal stabiliser + vertical fin with a red cross.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 1.5), mat(WHITE));
  stab.position.set(0, 0.5, 3.6);
  g.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 1.8), mat(RED));
  fin.position.set(0, 1.2, 3.6);
  g.add(fin);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 0.12), mat(0xffffff));
  crossV.position.set(0, 1.2, 4.55);
  g.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.9), mat(0xffffff));
  crossH.position.set(0, 1.2, 4.55);
  g.add(crossH);
  // Tundra tyres: two big dark wheels on long gear legs.
  [-1.5, 1.5].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 6), mat(DARK));
    leg.position.set(x, -1.2, -0.8);
    g.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.55, 12), mat(TYRE));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, -2.1, -0.8);
    g.add(wheel);
  });
  // Propeller: a hub + two blades, spun by the flight model.
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 8), mat(DARK));
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);
  const bladeGeo = new THREE.BoxGeometry(0.28, 3.4, 0.12);
  const b1 = new THREE.Mesh(bladeGeo, mat(DARK));
  prop.add(b1);
  const b2 = new THREE.Mesh(bladeGeo, mat(DARK));
  b2.rotation.z = Math.PI / 2;
  prop.add(b2);
  prop.position.set(0, 0, -5.9);
  g.add(prop);
  // Cargo-shift damage, visible on the airframe: the medicine crate strapped
  // aft, shifted toward the tail (the load that pulls the nose up).
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.4), mat(0x8a5a2b));
  crate.position.set(0.4, 0.9, 2.6);
  crate.rotation.z = 0.12;
  g.add(crate);
  g.userData.prop = prop;
  return g;
}

// ---- Flight state ----
export function freshState() {
  return {
    x: WORLD.valleyField.x, y: 2, z: WORLD.valleyField.z,
    hdg: 0, // degrees, 0 = north (-z)
    speedKt: 0, throttle: 0, fuelPct: PLANE.fuelStartPct,
    enginePct: 100, heatPct: 62, bank: 0, pitch: 0,
    vsFpm: 0, crabDeg: 0, onGround: true, t: 0,
    windHdg: 295, windKt: 26, // crosswind at the clinic strip
    cargoShift: false, // set after the medicine drop
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const deg2rad = (d) => (d * Math.PI) / 180;

// Engine power available at this altitude: full low down, 78% in thin air.
export function powerAt(altM) {
  if (altM <= WORLD.thinAirAltM) return 100;
  const f = clamp((altM - WORLD.thinAirAltM) / (WORLD.cruiseAltM - WORLD.thinAirAltM), 0, 1);
  return 100 - (100 - PLANE.powerThinPct) * f;
}

// Max climb rate at this altitude (FPM): 1500 low, 420 at the ceiling.
export function maxClimbFpm(altM) {
  if (altM <= WORLD.thinAirAltM) return PLANE.maxClimbFpmLow;
  const f = clamp((altM - WORLD.thinAirAltM) / (WORLD.cruiseAltM - WORLD.thinAirAltM), 0, 1);
  return PLANE.maxClimbFpmLow - (PLANE.maxClimbFpmLow - PLANE.maxClimbFpmThin) * f;
}

// One sim step. `input` is { throttle, pitch, bank } in [-1, 1] (the same
// inputs a human gives with the keyboard). Returns nothing; mutates state.
export function stepFlight(s, input, dt) {
  s.t += dt;
  // Rotate: once fast enough with the nose up, the plane leaves the ground.
  if (s.onGround && s.speedKt > 68 && input.pitch > 0.3) s.onGround = false;
  const power = powerAt(s.y);
  s.enginePct = Math.round(power);
  // Throttle -> speed toward a target set by throttle + available power.
  // Throttle near zero means stop (rollout); any real throttle means fly.
  // (Before this fix the target was 0 on the ground, so the plane could never
  // accelerate to rotation speed and the sortie never left TAKEOFF.)
  const targetKt = input.throttle > 0.1 ? 40 + input.throttle * 75 * (power / 100) : 0;
  const rate = s.onGround ? 0.35 : 0.12;
  s.speedKt += (targetKt - s.speedKt) * Math.min(1, rate * dt * 10);
  // Bank -> turn rate; pitch -> climb rate (capped by the thin-air ceiling).
  const wantBank = clamp(input.bank * 28, -30, 30);
  s.bank += (wantBank - s.bank) * Math.min(1, 2.2 * dt);
  const turnDegS = -s.bank * 0.55 * (s.speedKt / 100);
  s.hdg = (s.hdg + turnDegS * dt + 360) % 360;
  const maxClimb = maxClimbFpm(s.y) / 60; // ft/s (climb cap — thin air limits it)
  const maxDescend = 4000 / 60; // ft/s (a steep mountain descent)
  let wantVs;
  if (input.pitch >= 0) wantVs = Math.min(input.pitch * maxClimb, maxClimb);
  else wantVs = Math.max(input.pitch * maxDescend, -maxDescend);
  if (s.onGround) wantVs = 0;
  // Cargo shift: the load aft pulls the nose up (a handling consequence).
  if (s.cargoShift && !s.onGround) wantVs += 0.9;
  s.vsFpm += (wantVs * 60 - s.vsFpm) * Math.min(1, 1.6 * dt);
  s.pitch = clamp(-s.vsFpm / 60 / 12, -12, 12);
  // Move.
  const hdgR = deg2rad(s.hdg);
  const spdMs = (s.speedKt * 0.514444);
  // Crosswind pushes the track sideways; the crab is the nose/track split.
  const windR = deg2rad(s.windHdg);
  const wx = Math.sin(windR) * s.windKt * 0.514444;
  const wz = Math.cos(windR) * s.windKt * 0.514444;
  const drift = s.onGround ? 0 : 0.35;
  s.x += (-Math.sin(hdgR) * spdMs + wx * drift) * dt;
  s.z += (-Math.cos(hdgR) * spdMs + wz * drift) * dt;
  s.y += (s.vsFpm / 60 / M_TO_FT) * dt;
  s.crabDeg = s.onGround ? 0 : clamp((s.windHdg - s.hdg + 540) % 360 - 180, -30, 30) * 0.12;
  // Fuel burn; heat rises with throttle, cools in cruise.
  s.fuelPct = Math.max(0, s.fuelPct - PLANE.fuelBurnPctPerS * dt * (0.4 + input.throttle * 0.9));
  s.heatPct = clamp(s.heatPct + (input.throttle * 22 - 9) * dt * 0.12, 55, 96);
  if (s.y < 0) s.y = 0;
}

// Bearing (deg, 0 = north) from the plane to a point.
export function bearingTo(s, x, z) {
  // The flight model's movement is (-sin hdg, -cos hdg), so the heading
  // that points at a point is atan2(-dx, -dz). (North is -z, heading 0.)
  return (Math.atan2(-(x - s.x), -(z - s.z)) * 180 / Math.PI + 360) % 360;
}
export function distTo(s, x, z) {
  return Math.hypot(x - s.x, z - s.z);
}
export function angleDiff(a, b) {
  return ((a - b + 540) % 360) - 180;
}
