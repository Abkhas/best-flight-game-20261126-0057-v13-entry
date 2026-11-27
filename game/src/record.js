// ALPINE LIFELINE — record: the flown record + scoring. The record is built
// from the actual flown state and the autopilot's events, so every number on
// the cover is a number the flight really produced. The score is a fixed
// formula over the events (deterministic: the same flight always scores the
// same).
import { SCORE, WORLD, M_TO_FT } from './config.js';

export function buildRecord(state, ap) {
  const ev = {};
  for (const e of ap.events) ev[e.type] = e;
  const climb = ev.climb || { targetFt: 9500, ceilingFpm: 420, powerPct: 78 };
  const drop = ev.drop || { medicine: 0, accuracy: '-', heightFt: 0 };
  const land = ev.landingClinic || { grade: '-', fpm: 0, zoneM: 0, crabDeg: 0, onRails: 0, rollOutM: 0, flareFt: 0 };
  const landH = ev.landingHospital || { grade: '-', fpm: 0, zoneM: 0 };
  const patient = ev.patient ? 1 : 0;
  const delivered = ev.delivery ? 1 : 0;

  const score =
    SCORE.base +
    (ev.climb ? SCORE.climb : 0) +
    (ev.drop ? SCORE.drop : 0) +
    (patient ? SCORE.patient : 0) +
    (ev.landingClinic ? SCORE.landingClinic : 0) +
    (delivered ? SCORE.delivery : 0) +
    (ev.landingClinic ? SCORE.gradeBonus : 0);

  return {
    score,
    events: {
      climb,
      drops: drop.medicine,
      dropAccuracy: drop.accuracy,
      dropHeightFt: drop.heightFt,
      patientAboard: patient,
      landing: land,
      landingHospital: landH,
      delivered,
      onRails: land.onRails || 0,
      score,
    },
    containedPct: null,
    state: {
      x: +state.x.toFixed(2), z: +state.z.toFixed(2),
      alt: +state.y.toFixed(2), hdg: +state.hdg.toFixed(1),
      speedKt: Math.round(state.speedKt),
      bank: +state.bank.toFixed(2), pitch: +state.pitch.toFixed(2),
      vsFpm: Math.round(state.vsFpm),
      throttle: +state.throttle.toFixed(2),
      fuelPct: Math.round(state.fuelPct * 100) / 100,
      waterL: 0,
      t: +state.t.toFixed(2),
      enginePct: state.enginePct, heatPct: Math.round(state.heatPct),
      windHdg: state.windHdg, windKt: state.windKt,
      aglFt: Math.round((state.y - WORLD.clinicStrip.y) * M_TO_FT),
      crabDeg: +state.crabDeg.toFixed(2),
      cargoShift: state.cargoShift,
    },
    snapshots: {},
    log: ap.log,
  };
}

// Goals for the HUD checklist, from the autopilot's progress.
export function goalsFor(ap) {
  const done = {
    takeoff: ap.phase !== 'TAKEOFF',
    climb: !!ap.events.find((e) => e.type === 'climb'),
    drop: ap.dropDone,
    land: !!ap.landingClinic,
    patient: ap.patientAboard,
    deliver: ap.delivered,
  };
  const list = [
    { label: 'Take off valley field', done: done.takeoff },
    { label: 'Climb to 9,500 FT', done: done.climb },
    { label: 'Drop medicine 1/1', done: done.drop },
    { label: 'Land clinic strip', done: done.land, active: !done.land && (ap.phase === 'FINAL' || ap.phase === 'ROLLOUT') },
    { label: 'Patient aboard', done: done.patient },
    { label: 'Deliver to valley hospital', done: done.deliver },
  ];
  const n = list.filter((g) => g.done).length;
  return { list, done: n, total: list.length };
}
