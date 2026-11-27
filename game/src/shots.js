// ALPINE LIFELINE — shots: stage each screenshot by flying the real sortie
// forward to the shot's moment (through the game's own autopilot + flight
// model), snapshotting the state there, then rendering that moment with the
// completed record's numbers. The cover is a real moment of a real flight,
// not a posed diorama.
import { COVER_T, COCKPIT_T, BOARD_T, STEP } from './config.js';
import { stepFlight } from './plane.js';
import { buildRecord } from './record.js';

// Shot definitions: the moment (seconds into the flight), the camera, and
// the screen the HUD draws. The board is staged after the clinic landing
// (patient aboard); the title needs no flight at all.
export const SHOT_DEFS = {
  '01-cover': { t: COVER_T, camera: 'chase', screen: 'cover' },
  '02-cockpit': { t: COCKPIT_T, camera: 'cockpit', screen: 'cockpit' },
  '03-board': { t: BOARD_T, camera: 'none', screen: 'board' },
  '04-title': { t: 0, camera: 'none', screen: 'title' },
};

const snap = (o) => JSON.parse(JSON.stringify(o));

// Run the sim forward until state.t >= t (or the flight ends). Snapshots the
// state + autopilot at the cover/cockpit moments on the way.
export function flyTo(sim, t) {
  const { state, ap } = sim;
  let guard = 0;
  while (state.t < t && ap.phase !== 'DONE' && guard < 120000) {
    const input = ap.step(STEP);
    stepFlight(state, input, STEP);
    sim.onStep && sim.onStep();
    guard++;
    if (state.t >= COVER_T && !sim.snapCover) {
      sim.snapCover = { state: snap(state), ap: snapAp(ap) };
    }
    if (state.t >= COCKPIT_T && !sim.snapCockpit) {
      sim.snapCockpit = { state: snap(state), ap: snapAp(ap) };
    }
  }
  return state.t;
}

function snapAp(ap) {
  return {
    phase: ap.phase, dropDone: ap.dropDone, dropAt: ap.dropAt,
    landingClinic: ap.landingClinic, landingHosp: ap.landingHosp,
    patientAboard: ap.patientAboard, delivered: ap.delivered,
    onRails: ap.onRails, events: ap.events.slice(),
  };
}

// Fly the whole sortie to completion and build the record. The cover /
// cockpit moment snapshots ride along in the record, so the numbers on the
// cover (fuel, altitude, time) can be verified against the flight.
export function flyFull(sim) {
  flyTo(sim, 1e9);
  sim.record = buildRecord(sim.state, sim.ap);
  sim.record.snapshots = {
    cover: sim.snapCover ? sim.snapCover.state : null,
    cockpit: sim.snapCockpit ? sim.snapCockpit.state : null,
  };
  return sim.record;
}

// Stage one shot: fly the sortie, restore the shot's moment, and return the
// render context (state + autopilot + record + camera + screen).
export function stageShot(name, sim) {
  const def = SHOT_DEFS[name] || SHOT_DEFS['01-cover'];
  if (def.screen === 'title') {
    return { screen: 'title', camera: 'none', state: sim.state, ap: sim.ap, record: null };
  }
  flyFull(sim);
  let snapShot = null;
  if (def.screen === 'cover') snapShot = sim.snapCover;
  if (def.screen === 'cockpit') snapShot = sim.snapCockpit;
  if (snapShot) {
    Object.assign(sim.state, snapShot.state);
    Object.assign(sim.ap, snapShot.ap);
  }
  return {
    screen: def.screen, camera: def.camera,
    state: sim.state, ap: sim.ap, record: sim.record,
  };
}
