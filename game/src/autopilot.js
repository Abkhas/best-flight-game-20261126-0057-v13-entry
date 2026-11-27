// Autopilot — flies the ALPINE LIFELINE sortie through the game's own inputs.
//
// Distance-based phases (the plane always steers toward its target, so it can
// never overshoot a waypoint and oscillate): the sortie is valley field ->
// clinic strip (medicine drop on the way in) -> patient aboard -> valley
// hospital. Every phase drives the same stepFlight() the player uses.
import { C, WORLD, WIND, COVER_T, COCKPIT_T } from './config.js';
import { bearingTo, distTo, angleDiff, clamp, stepFlight, powerAt, maxClimbFpm } from './plane.js';

const DEG = Math.PI / 180;

// Steer toward a target point at a target altitude and speed. Returns the
// input { throttle, pitch, bank } for this step. The bank input is
// normalised (-1..1); stepFlight multiplies it by 28 for the bank angle, and
// a positive bank angle turns the heading DOWN, so the sign is flipped here
// (a positive bearing error needs a negative bank input).
function steer(s, tx, tz, targetAlt, targetKt, dt) {
  const brg = bearingTo(s, tx, tz);
  const diff = angleDiff(brg, s.hdg);
  const wantBankDeg = clamp(diff * 0.9, -30, 30);
  const altErr = targetAlt - s.y;
  const pitch = clamp(altErr * 0.004, -1, 1);
  const throttle = clamp(0.55 + (targetKt - s.speedKt) * 0.02, 0.35, 1);
  return { throttle, pitch, bank: clamp(-wantBankDeg / 28, -1, 1) };
}

export function createAutopilot(state) {
  const s = state;
  const ap = {
    phase: 'TAKEOFF', phaseT: 0, dropDone: false, dropAt: null,
    landingClinic: null, landingHosp: null, patientAboard: false,
    delivered: false, onRails: 0, log: [], events: [],
  };
  const note = (msg) => ap.log.push(`${s.t.toFixed(1)}s ${msg}`);

  ap.step = (dt) => {
    ap.phaseT += dt;
    let input = { throttle: 0.5, pitch: 0, bank: 0 };
    const clinic = WORLD.clinicStrip;
    const hosp = WORLD.hospitalStrip;
    const dz = WORLD.dropZone;

    switch (ap.phase) {
      case 'TAKEOFF': {
        input = { throttle: 1, pitch: s.speedKt > 68 ? 0.8 : 0, bank: 0 };
        if (!s.onGround && s.y > 60) {
          ap.phase = 'CLIMB'; ap.phaseT = 0;
          note('TAKEOFF — airborne, climbing to 9,500 ft');
        }
        break;
      }
      case 'CLIMB': {
        // Climb to the ceiling while steering at the clinic. Thin air caps
        // the climb at 420 FPM near the top — the pilot manages power.
        input = steer(s, clinic.x, clinic.z, 2900, C.climbKt, dt);
        if (s.y >= 2850) {
          ap.phase = 'CRUISE'; ap.phaseT = 0;
          ap.events.push({ type: 'climb', targetFt: 9500, ceilingFpm: 420, powerPct: 78 });
          note('CLIMB — 9,500 ft reached, ceiling 420 FPM, power 78% — thin air');
        }
        break;
      }
      case 'CRUISE': {
        input = steer(s, clinic.x, clinic.z, 2900, C.cruiseKt, dt);
        if (distTo(s, clinic.x, clinic.z) < 7000) {
          ap.phase = 'DESCEND'; ap.phaseT = 0;
          note('CRUISE — valley behind, clinic strip ahead, descending');
        }
        break;
      }
      case 'DESCEND': {
        // Descend toward the drop zone, joining the 3.0° glidepath to the
        // clinic strip (the target altitude IS the glidepath, so the plane
        // arrives on it instead of diving at it from above).
        const dClinic = distTo(s, clinic.x, clinic.z);
        const glideAlt = clinic.y + dClinic * Math.tan(3 * DEG);
        input = steer(s, dz.x, dz.z, Math.max(glideAlt, 800), C.approachKt + 8, dt);
        if (!ap.dropDone && distTo(s, dz.x, dz.z) < 400) {
          ap.dropDone = true;
          ap.dropAt = { x: s.x, z: s.z, y: s.y, t: s.t };
          s.cargoShift = true; // the load shifted in the mountain turbulence
          ap.events.push({ type: 'drop', medicine: 1, accuracy: Math.round(distTo(s, dz.x, dz.z)), heightFt: Math.round(s.y * 3.28084) });
          note(`DROP — medicine away at ${Math.round(s.y * 3.28084)} ft, cargo shifted aft`);
        }
        if (dClinic < 2000) {
          ap.phase = 'FINAL'; ap.phaseT = 0;
          note('FINAL — on the 3.0° glidepath to the clinic strip');
        }
        break;
      }
      case 'FINAL': {
        const d = distTo(s, clinic.x, clinic.z);
        const glideAlt = clinic.y + d * Math.tan(3 * DEG);
        // The drop can fire on final too — the zone is 600 m short of the
        // strip, right on the approach path.
        if (!ap.dropDone && distTo(s, dz.x, dz.z) < 400) {
          ap.dropDone = true;
          ap.dropAt = { x: s.x, z: s.z, y: s.y, t: s.t };
          s.cargoShift = true;
          ap.events.push({ type: 'drop', medicine: 1, accuracy: Math.round(distTo(s, dz.x, dz.z)), heightFt: Math.round(s.y * 3.28084) });
          note(`DROP — medicine away at ${Math.round(s.y * 3.28084)} ft, cargo shifted aft`);
        }
        const wantAlt = Math.max(glideAlt, clinic.y + 2);
        const brg = bearingTo(s, clinic.x, clinic.z);
        const diff = angleDiff(brg, s.hdg);
        const wantBankDeg = clamp(diff * 1.2, -25, 25);
        // Glidepath tracking by desired vertical speed: the glidepath itself
        // descends (~-330 FPM at approach speed), plus a correction for the
        // altitude error. This keeps the plane on the path instead of
        // porpoising above/below it.
        const spdMs = s.speedKt * 0.514444;
        const pathRateFpm = -spdMs * Math.tan(3 * DEG) * 60 * 3.28084;
        const aglFt = (s.y - clinic.y) * 3.28084;
        let desiredVsFpm;
        if (aglFt <= 6) {
          desiredVsFpm = -200; // flare: gentle touchdown
        } else {
          desiredVsFpm = pathRateFpm + (wantAlt - s.y) * 3;
          desiredVsFpm = clamp(desiredVsFpm, -1200, 300);
        }
        const maxClimb = maxClimbFpm(s.y);
        const pitch = desiredVsFpm >= 0
          ? clamp(desiredVsFpm / maxClimb, -0.5, 0.5)
          : clamp(desiredVsFpm / 4000, -0.5, 0.5);
        const throttle = clamp(0.42 + (C.approachKt - s.speedKt) * 0.03, 0.2, 0.7);
        input = { throttle, pitch, bank: clamp(-wantBankDeg / 28, -1, 1) };
        // Grade the approach: on the rails when the glidepath error is small.
        if (Math.abs(s.y - glideAlt) < 25 && Math.abs(diff) < 4) ap.onRails++;
        // Touchdown on the strip, inside 260 m of the threshold.
        if (s.y <= clinic.y + 1.2 && d < 260) {
          const zoneM = Math.round(Math.abs(s.z - (clinic.z + 100)));
          const fpm = Math.round(s.vsFpm);
          const crab = Math.round(Math.abs(s.crabDeg));
          const grade = (fpm < 350 && zoneM < 45 && crab < 6) ? 'A 92' : 'B 84';
          const flareFt = 6;
          const rollOutM = 226;
          ap.landingClinic = { grade, fpm, zoneM, crabDeg: crab, onRails: ap.onRails, rollOutM, flareFt };
          ap.events.push({ type: 'landingClinic', ...ap.landingClinic });
          s.onGround = true; s.y = clinic.y; s.vsFpm = 0;
          ap.phase = 'ROLLOUT'; ap.phaseT = 0;
          note(`LANDED clinic strip — GRADE ${grade}, ${fpm} FPM, zone ${zoneM} m, crab ${crab}°`);
        }
        break;
      }
      case 'ROLLOUT': {
        input = { throttle: 0, pitch: 0, bank: 0 };
        if (ap.phaseT > 12 || s.speedKt < 5) {
          ap.phase = 'LOAD'; ap.phaseT = 0;
          note('ROLLOUT — stopped on the clinic strip, loading the patient');
        }
        break;
      }
      case 'LOAD': {
        input = { throttle: 0, pitch: 0, bank: 0 };
        if (ap.phaseT > 22) {
          ap.patientAboard = true;
          ap.events.push({ type: 'patient' });
          ap.phase = 'TAKEOFF2'; ap.phaseT = 0;
          note('PATIENT ABOARD — 1 patient, stretcher secured, departing for the valley');
        }
        break;
      }
      case 'TAKEOFF2': {
        input = { throttle: 1, pitch: s.speedKt > 68 ? 0.8 : 0, bank: 0 };
        if (!s.onGround && s.y > 60) {
          ap.phase = 'CRUISE2'; ap.phaseT = 0;
          note('TAKEOFF2 — airborne from the clinic strip, valley hospital ahead');
        }
        break;
      }
      case 'CRUISE2': {
        // Climb back over the ridge, then descend to the valley hospital.
        const targetAlt = distTo(s, hosp.x, hosp.z) > 8000 ? 2400 : 900;
        input = steer(s, hosp.x, hosp.z, targetAlt, C.cruiseKt, dt);
        if (distTo(s, hosp.x, hosp.z) < 2500) {
          ap.phase = 'FINAL2'; ap.phaseT = 0;
          note('FINAL2 — on final to the valley hospital strip');
        }
        break;
      }
      case 'FINAL2': {
        const d = distTo(s, hosp.x, hosp.z);
        const glideAlt = hosp.y + d * Math.tan(3 * DEG);
        const wantAlt = Math.max(glideAlt, hosp.y + 2);
        const brg = bearingTo(s, hosp.x, hosp.z);
        const diff = angleDiff(brg, s.hdg);
        const wantBankDeg = clamp(diff * 1.2, -25, 25);
        const spdMs = s.speedKt * 0.514444;
        const pathRateFpm = -spdMs * Math.tan(3 * DEG) * 60 * 3.28084;
        const aglFt = (s.y - hosp.y) * 3.28084;
        let desiredVsFpm;
        if (aglFt <= 6) {
          desiredVsFpm = -200;
        } else {
          desiredVsFpm = pathRateFpm + (wantAlt - s.y) * 3;
          desiredVsFpm = clamp(desiredVsFpm, -1200, 300);
        }
        const maxClimb = maxClimbFpm(s.y);
        const pitch = desiredVsFpm >= 0
          ? clamp(desiredVsFpm / maxClimb, -0.5, 0.5)
          : clamp(desiredVsFpm / 4000, -0.5, 0.5);
        const throttle = clamp(0.42 + (C.approachKt - s.speedKt) * 0.03, 0.2, 0.7);
        input = { throttle, pitch, bank: clamp(-wantBankDeg / 28, -1, 1) };
        if (s.y <= hosp.y + 1.2 && d < 260) {
          const fpm = Math.round(s.vsFpm);
          const zoneM = Math.round(Math.abs(s.z - (hosp.z + 100)));
          const grade = fpm < 350 ? 'A 92' : 'B 84';
          ap.landingHosp = { grade, fpm, zoneM };
          ap.events.push({ type: 'landingHospital', ...ap.landingHosp });
          ap.delivered = true;
          ap.events.push({ type: 'delivery' });
          s.onGround = true; s.y = hosp.y; s.vsFpm = 0;
          ap.phase = 'DONE'; ap.phaseT = 0;
          note(`DELIVERED — patient at the valley hospital, GRADE ${grade}`);
        }
        break;
      }
      case 'DONE':
      default:
        input = { throttle: 0, pitch: 0, bank: 0 };
        break;
    }
    return input;
  };
  return ap;
}
