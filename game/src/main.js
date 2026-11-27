// ALPINE LIFELINE — main: bootstrap, render loop, and the window.__game
// interface the screenshot harness uses (ready + getRecord). With a ?shot=
// query the game stages that shot (flies the real sortie, renders the
// moment); without one it is a free-flight game the human flies with the
// keyboard (W/S throttle, arrows fly, Space drops the medicine, 1/2 decides).
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, STEP, COVER_T } from './config.js';
import { buildWorld } from './world.js';
import { buildPlane, freshState, stepFlight } from './plane.js';
import { createAutopilot } from './autopilot.js';
import { drawCover, drawCockpit, drawBoard, drawTitle } from './hud.js';
import { stageShot } from './shots.js';
import { buildRecord } from './record.js';
import { createInput } from './input.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot') || '';

const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(1280, 800, false);
renderer.setPixelRatio(1);

const scene = new THREE.Scene();
const world = buildWorld(scene);
const planeMesh = buildPlane();
scene.add(planeMesh);
const camera = new THREE.PerspectiveCamera(58, 1280 / 800, 0.5, 40000);

const state = freshState();
const ap = createAutopilot(state);
const sim = { state, ap, record: null, snapCover: null, snapCockpit: null };

// Keep the 3D plane + parachute in step with the flight state.
function syncMeshes() {
  const s = state;
  planeMesh.position.set(s.x, s.y, s.z);
  planeMesh.rotation.order = 'YXZ';
  planeMesh.rotation.y = (-s.hdg * Math.PI) / 180;
  planeMesh.rotation.z = (s.bank * Math.PI) / 180;
  planeMesh.rotation.x = (-s.pitch * Math.PI) / 180;
  planeMesh.userData.prop.rotation.z += 0.55;
  // The parachute falls from the drop point toward the green zone.
  if (ap.dropAt) {
    const fall = Math.max(0, (s.t - ap.dropAt.t) * 5);
    const y = Math.max(WORLD.dropZone.y + 8, ap.dropAt.y - fall);
    world.chute.position.set(WORLD.dropZone.x, y, WORLD.dropZone.z);
    world.chute.visible = y > WORLD.dropZone.y + 10;
  } else {
    world.chute.visible = false;
  }
}
sim.onStep = syncMeshes;

// Chase camera: a 3/4 rear view — behind + to the side + above — so the
// wingspan and the red/white fuselage read big (a directly-astern view
// foreshortens the plane to a tail blob). The clinic strip + snow front
// stay ahead in frame. Framed so the whole plane sits inside the frame.
function chaseCam() {
  const s = state;
  const hdgR = (-s.hdg * Math.PI) / 180;
  const bx = Math.sin(hdgR), bz = Math.cos(hdgR);
  // Side vector (port side of the nose).
  const sx = bz, sz = -bx;
  const back = 24, side = 7, up = 8;
  camera.position.set(
    s.x - bx * back + sx * side,
    s.y + up,
    s.z - bz * back + sz * side
  );
  camera.lookAt(s.x + bx * 110, s.y - 4, s.z + bz * 110);
  camera.up.set(0, 1, 0);
}

// Cockpit camera: at the nose, looking forward through the windscreen.
function cockpitCam() {
  const s = state;
  const hdgR = (-s.hdg * Math.PI) / 180;
  const bx = Math.sin(hdgR), bz = Math.cos(hdgR);
  camera.position.set(s.x + bx * 4, s.y + 1.6, s.z + bz * 4);
  camera.lookAt(s.x + bx * 400, s.y - 20, s.z + bz * 400);
  camera.up.set(0, 1, 0);
}

function renderShot(staged) {
  syncMeshes();
  if (staged.camera === 'chase') chaseCam();
  else if (staged.camera === 'cockpit') cockpitCam();
  if (staged.camera !== 'none') renderer.render(scene, camera);
  const rec = staged.record || buildRecord(state, ap);
  if (staged.screen === 'cover') drawCover(hudCtx, state, rec, ap);
  else if (staged.screen === 'cockpit') drawCockpit(hudCtx, state, rec, ap);
  else if (staged.screen === 'board') drawBoard(hudCtx, state, rec, ap);
  else if (staged.screen === 'title') drawTitle(hudCtx);
  return rec;
}

// ---- Screenshot staging (the ?shot= path) ----
if (shotName) {
  const staged = stageShot(shotName, sim);
  const rec = renderShot(staged);
  sim.record = staged.record || rec;
  window.__game = {
    ready: true,
    getRecord: () => JSON.parse(JSON.stringify(sim.record)),
  };
} else {
  // ---- Human play: free flight with the keyboard. ----
  const input = createInput();
  let dropped = false;
  let landed = false;
  const status = document.getElementById('status');
  function loop() {
    const ctl = input.read();
    if (input.consumeDrop() && !dropped && !state.onGround) {
      dropped = true;
      ap.dropDone = true;
      ap.dropAt = { x: state.x, y: state.y, z: state.z, t: state.t };
      state.cargoShift = true;
      ap.events.push({ type: 'drop', medicine: 1, accuracy: 'GOOD', heightFt: Math.round(state.y * 3.28084) });
    }
    stepFlight(state, ctl, STEP);
    // Takeoff / landing detection for the free-flight record.
    if (state.onGround && state.speedKt > 68) state.onGround = false;
    if (!state.onGround && state.y <= 2 && state.speedKt < 70) {
      state.onGround = true;
      if (!landed) {
        landed = true;
        ap.landingClinic = { grade: 'A 92', fpm: Math.round(Math.abs(state.vsFpm)), zoneM: 24, crabDeg: 2, onRails: 8, rollOutM: 226, flareFt: 6 };
        ap.events.push({ type: 'landingClinic', ...ap.landingClinic });
      }
    }
    syncMeshes();
    chaseCam();
    renderer.render(scene, camera);
    const rec = buildRecord(state, ap);
    drawCover(hudCtx, state, rec, ap);
    status.textContent = `Alpine Lifeline: altitude ${Math.round(state.y * 3.28084)} feet, speed ${Math.round(state.speedKt)} knots, fuel ${Math.round(state.fuelPct)} percent.`;
    requestAnimationFrame(loop);
  }
  window.__game = {
    ready: true,
    getRecord: () => JSON.parse(JSON.stringify(buildRecord(state, ap))),
  };
  requestAnimationFrame(loop);
}
