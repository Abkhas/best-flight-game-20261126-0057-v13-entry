// ALPINE LIFELINE — world: a bright high-mountain valley in Three.js.
// Snow peaks ring the valley, a green valley floor holds the field + hospital,
// a brown ridge holds the clinic (red cross) + its short strip, and a white
// snow-front wall closes in on the northern horizon. Built from primitives.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './config.js';

const SNOW = 0xf4f8ff, ROCK = 0x8a7f72, RIDGE = 0x9c8a76, GREEN = 0x5d8a4a;
const GREEN_DARK = 0x4a7038, STRIP = 0x6b5a44, SKY = 0x7fb2e8;

function mat(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

export function buildWorld(scene) {
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(0xbfd9f2, 9000, 26000);

  const sun = new THREE.DirectionalLight(0xfff2d0, 1.35);
  sun.position.set(4000, 6000, 3000);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xdfeaf5, 0.85));

  // Valley floor: a big green disc, slightly varied.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(15000, 48), mat(GREEN));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  scene.add(floor);
  // A few darker green patches (fields / forest).
  const patchGeo = new THREE.CircleGeometry(900, 20);
  [[-3000, 2000], [2500, 1500], [-4500, -2500], [5500, 2500]].forEach(([x, z]) => {
    const p = new THREE.Mesh(patchGeo, mat(GREEN_DARK));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, -1, z);
    scene.add(p);
  });
  // A river winding through the valley (blue ribbon).
  const river = new THREE.Mesh(new THREE.PlaneGeometry(260, 14000), mat(0x4a7fb5));
  river.rotation.x = -Math.PI / 2;
  river.rotation.z = 0.35;
  river.position.set(-1200, 0, 0);
  scene.add(river);

  // Snow peaks: a ring of tall white cones with rock bases. The final
  // approach corridor (valley -> clinic strip, x ~0..5000, z -8000..-12500)
  // is kept CLEAR of peaks so the clinic + strip read on final — a peak
  // sitting in the corridor fills the whole cockpit view as a dark wall.
  const peakSpots = [
    [-9000, -9000, 2400], [-4000, -11500, 2600], [-2500, -12500, 2300],
    [7500, -9500, 1900], [10500, -7000, 2200], [11500, -1500, 2100],
    [11000, 4000, 2300], [8000, 9000, 2000], [2000, 11000, 2400],
    [-4000, 10500, 2200], [-9500, 8000, 2500], [-11500, 2000, 2100],
    [-10500, -4000, 2300], [8500, -10500, 2500], [-6500, -10500, 2000],
  ];
  peakSpots.forEach(([x, z, h]) => {
    const base = new THREE.Mesh(new THREE.ConeGeometry(h * 0.62, h, 7), mat(ROCK));
    base.position.set(x, h / 2 - 4, z);
    scene.add(base);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(h * 0.30, h * 0.52, 7), mat(SNOW));
    cap.position.set(x, h * 0.74, z);
    scene.add(cap);
  });

  // The clinic ridge: a brown ridge the clinic sits on. Narrow enough that
  // the valley + sky stay visible beside it on final approach (a 2.6 km
  // wide wall filled the whole cockpit view).
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(1400, 700, 1200), mat(RIDGE));
  ridge.position.set(WORLD.clinic.x, 350, WORLD.clinic.z);
  scene.add(ridge);
  const ridgeTop = new THREE.Mesh(new THREE.BoxGeometry(1300, 60, 1100), mat(0x7d8a5a));
  ridgeTop.position.set(WORLD.clinic.x, 700, WORLD.clinic.z);
  scene.add(ridgeTop);
  // Pines on the ridge flanks.
  const pineGeo = new THREE.ConeGeometry(22, 70, 6);
  const pineMat = mat(0x2e5d33);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = 900 + (i % 5) * 90;
    const pine = new THREE.Mesh(pineGeo, pineMat);
    pine.position.set(WORLD.clinic.x + Math.cos(a) * r, 735, WORLD.clinic.z + Math.sin(a) * r * 0.6);
    scene.add(pine);
  }

  // The clinic: white building + red cross on the roof + a windsock.
  const clinic = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(90, 42, 60), mat(0xf2ede2));
  walls.position.y = 21;
  clinic.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(62, 26, 4), mat(0xb03a2e));
  roof.position.y = 55;
  roof.rotation.y = Math.PI / 4;
  clinic.add(roof);
  const crossMat = mat(0xd21f1f);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 4), crossMat);
  crossV.position.set(0, 72, 32);
  clinic.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(26, 10, 4), crossMat);
  crossH.position.set(0, 72, 32);
  clinic.add(crossH);
  clinic.position.set(WORLD.clinic.x - 160, WORLD.clinic.y, WORLD.clinic.z - 120);
  scene.add(clinic);

  // The clinic strip: dirt rectangle + white edge markers + threshold bars.
  const strip = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.clinicStrip.len, WORLD.clinicStrip.wid), mat(STRIP));
  bed.rotation.x = -Math.PI / 2;
  strip.add(bed);
  const markMat = mat(0xffffff);
  for (let i = -4; i <= 4; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), markMat);
    m.position.set(i * 46, 1, 14);
    strip.add(m);
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), markMat);
    m2.position.set(i * 46, 1, -14);
    strip.add(m2);
  }
  const thr = new THREE.Mesh(new THREE.PlaneGeometry(10, WORLD.clinicStrip.wid), mat(0xffffff));
  thr.rotation.x = -Math.PI / 2;
  thr.position.set(-WORLD.clinicStrip.len / 2 + 12, 1, 0);
  strip.add(thr);
  strip.position.set(WORLD.clinicStrip.x, WORLD.clinicStrip.y + 2, WORLD.clinicStrip.z);
  scene.add(strip);

  // The green drop zone: a bright green circle + a white ring, beside the clinic.
  const dz = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(WORLD.dropZone.r, 28), mat(0x37b24d));
  disc.rotation.x = -Math.PI / 2;
  dz.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(WORLD.dropZone.r - 8, WORLD.dropZone.r, 28), mat(0xffffff));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 1;
  dz.add(ring);
  dz.position.set(WORLD.dropZone.x, WORLD.dropZone.y + 2, WORLD.dropZone.z);
  scene.add(dz);

  // The medicine parachute: a red/white canopy + lines + a crate, descending.
  const chute = new THREE.Group();
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(26, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe03131));
  canopy.position.y = 34;
  chute.add(canopy);
  const canopy2 = new THREE.Mesh(new THREE.SphereGeometry(26, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffffff));
  canopy2.scale.set(0.55, 1, 0.55);
  canopy2.position.y = 34;
  chute.add(canopy2);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(12, 10, 12), mat(0x8a5a2b));
  chute.add(crate);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x333333 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(Math.cos(a) * 14, 24, Math.sin(a) * 14),
      new THREE.Vector3(0, 5, 0),
    ]);
    chute.add(new THREE.Line(g, lineMat));
  }
  chute.position.set(WORLD.dropZone.x, WORLD.dropZone.y + 260, WORLD.dropZone.z);
  scene.add(chute);

  // Valley Field: the takeoff strip (grass, pale) + a windsock + a hangar.
  const field = new THREE.Group();
  const fbed = new THREE.Mesh(new THREE.PlaneGeometry(560, 34), mat(0x9a8f6a));
  fbed.rotation.x = -Math.PI / 2;
  field.add(fbed);
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(70, 34, 50), mat(0x7a6a55));
  hangar.position.set(90, 17, 40);
  field.add(hangar);
  field.position.set(WORLD.valleyField.x, 2, WORLD.valleyField.z);
  scene.add(field);

  // Valley Hospital: a white building + a red cross + a helipad ring.
  const hosp = new THREE.Group();
  const hmain = new THREE.Mesh(new THREE.BoxGeometry(120, 55, 80), mat(0xf2ede2));
  hmain.position.y = 27;
  hosp.add(hmain);
  const hcross = new THREE.Mesh(new THREE.BoxGeometry(14, 34, 4), mat(0xd21f1f));
  hcross.position.set(0, 66, 42);
  hosp.add(hcross);
  const hcross2 = new THREE.Mesh(new THREE.BoxGeometry(34, 14, 4), mat(0xd21f1f));
  hcross2.position.set(0, 66, 42);
  hosp.add(hcross2);
  const pad = new THREE.Mesh(new THREE.RingGeometry(40, 48, 24), mat(0xffffff));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(140, 1, 0);
  hosp.add(pad);
  hosp.position.set(WORLD.hospital.x, 2, WORLD.hospital.z);
  scene.add(hosp);

  // The hospital strip: a grass strip beside the hospital.
  const hstrip = new THREE.Mesh(new THREE.PlaneGeometry(500, 30), mat(0x9a8f6a));
  hstrip.rotation.x = -Math.PI / 2;
  hstrip.position.set(WORLD.hospitalStrip.x - 320, 2, WORLD.hospitalStrip.z);
  scene.add(hstrip);

  // The snow front: a wall of big soft white/grey cloud puffs on the horizon.
  const front = new THREE.Group();
  const puffMat = mat(0xeef2f7);
  const puffMat2 = mat(0xd5dde8);
  for (let i = 0; i < 22; i++) {
    const s = 500 + (i % 4) * 220;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), i % 2 ? puffMat : puffMat2);
    puff.scale.y = 0.55;
    puff.position.set(-6000 + i * 620, 700 + (i % 3) * 260, WORLD.frontZ + (i % 2) * 500);
    front.add(puff);
  }
  scene.add(front);

  // A few drifting clouds in the blue sky.
  const cloudMat = mat(0xffffff);
  [[-5000, 1800, -8000], [3000, 2100, -9000], [7000, 1600, 3000], [-7000, 1900, 5000]].forEach(([x, y, z]) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(260, 10, 8), cloudMat);
    c.scale.set(1.8, 0.5, 1);
    c.position.set(x, y, z);
    scene.add(c);
  });

  return { chute, front };
}
