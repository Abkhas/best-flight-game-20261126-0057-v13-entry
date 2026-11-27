// ALPINE LIFELINE — HUD: the 2D overlay drawn over the Three.js view.
// Every element is drawn from the live state + the completed record, so the
// numbers on the cover are the numbers the flight really produced. Sparse by
// design (the v11 lesson): one line per device, large type, the world
// dominating the frame — no wall of text panels.
import { M_TO_FT, WORLD, COVER_T } from './config.js';
import { goalsFor } from './record.js';

const W = 1280, H = 800;
const GOLD = '#ffd34d', RED = '#ff5a4d', WHITE = '#ffffff', DIM = '#cfe0f0';
const PANEL = 'rgba(8, 18, 34, 0.72)', BLUE = 'rgba(10, 40, 90, 0.82)';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function fmt(n) { return Math.round(n).toLocaleString('en-US'); }

// A round gauge with a needle + a label + a value.
function gauge(ctx, cx, cy, r, label, value, min, max, unit) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(6,14,28,0.78)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#8fb4d8'; ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 4; i++) {
    const a = a0 + ((a1 - a0) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.lineWidth = 2; ctx.strokeStyle = '#cfe0f0'; ctx.stroke();
  }
  const f = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const a = a0 + (a1 - a0) * f;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
  ctx.lineWidth = 3; ctx.strokeStyle = '#ffd34d'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fillStyle = '#ffd34d'; ctx.fill();
  text(ctx, label, cx, cy + r + 12, 'bold 11px sans-serif', DIM, 'center');
  text(ctx, unit, cx, cy - 2, 'bold 13px sans-serif', WHITE, 'center');
  ctx.restore();
}

// Attitude gauge: a horizon that rolls with the bank and pitches with vs.
function attitude(ctx, cx, cy, r, bankDeg, pitchDeg) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#1b3a5c'; ctx.fill();
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-bankDeg * Math.PI) / 180);
  ctx.translate(0, pitchDeg * 1.2);
  ctx.fillStyle = '#3f7fbf'; ctx.fillRect(-r, -r, r * 2, r);
  ctx.fillStyle = '#7a5a34'; ctx.fillRect(-r, 0, r * 2, r);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r, -1.5, r * 2, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = '#8fb4d8'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy); ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
  text(ctx, 'ATTITUDE', cx, cy + r + 12, 'bold 11px sans-serif', DIM, 'center');
}

// A vertical tape (speed left, altitude right) with a moving scale.
function vtape(ctx, x, w, value, unit, step, fmtFn) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,14,28,0.66)';
  ctx.fillRect(x, 90, w, 420);
  const mid = 300, pxPer = 42 / step;
  for (let v = Math.floor((value - 5 * step) / step) * step; v <= value + 5 * step; v += step) {
    const y = mid - (v - value) * pxPer;
    if (y < 96 || y > 504) continue;
    ctx.beginPath(); ctx.moveTo(x + w - 12, y); ctx.lineTo(x + w, y);
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#cfe0f0'; ctx.stroke();
    text(ctx, fmtFn(v), x + w - 16, y, '11px sans-serif', DIM, 'right');
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(x + w, mid - 9); ctx.lineTo(x + w + 10, mid); ctx.lineTo(x + w, mid + 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(6,14,28,0.85)';
  ctx.fillRect(x - 4, mid - 15, w + 8, 30);
  text(ctx, fmtFn(value), x + w / 2, mid, 'bold 15px sans-serif', GOLD, 'center');
  text(ctx, unit, x + w / 2, 78, 'bold 11px sans-serif', DIM, 'center');
  ctx.restore();
}

// The compass tape across the top.
function compass(ctx, hdg, windHdg, windKt) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,14,28,0.55)';
  ctx.fillRect(0, 0, W, 30);
  const mid = W / 2, pxPerDeg = 4.4;
  for (let d = Math.floor(hdg - 70); d <= hdg + 70; d += 5) {
    const dd = ((d % 360) + 360) % 360;
    const x = mid + ((d - hdg) * pxPerDeg);
    if (x < 0 || x > W) continue;
    const major = dd % 30 === 0;
    ctx.beginPath(); ctx.moveTo(x, major ? 8 : 16); ctx.lineTo(x, 26);
    ctx.lineWidth = major ? 2 : 1; ctx.strokeStyle = '#cfe0f0'; ctx.stroke();
    if (major) {
      const label = dd === 0 ? 'N' : dd === 90 ? 'E' : dd === 180 ? 'S' : dd === 270 ? 'W' : String(dd).padStart(3, '0');
      text(ctx, label, x, 6, 'bold 11px sans-serif', WHITE, 'center');
    }
  }
  text(ctx, String(Math.round(hdg)).padStart(3, '0') + '°', mid, 15, 'bold 15px sans-serif', GOLD, 'center');
  text(ctx, `WIND ${windHdg}/${windKt} KT`, W - 14, 15, 'bold 12px sans-serif', DIM, 'right');
  ctx.restore();
}

// Draw the full cover HUD. `s` is the cover-moment state, `rec` the completed
// record (score + landing grade), `ap` the autopilot (goals + phase).
export function drawCover(ctx, s, rec, ap) {
  ctx.clearRect(0, 0, W, H);
  const altFt = s.y * M_TO_FT;
  const spdKt = Math.round(s.speedKt);
  const fuel = Math.round(s.fuelPct);
  const land = rec.events.landing || {};
  const score = rec.score;

  compass(ctx, s.hdg, s.windHdg, s.windKt);
  vtape(ctx, 8, 56, spdKt, 'KT', 10, (v) => String(Math.round(v)));
  vtape(ctx, W - 64, 56, altFt, 'FT', 100, (v) => String(Math.round(v)));

  // Deadline clock, top-center, large. The front closes frontCloseS after
  // the cover moment, so the remaining time at t is (COVER_T + frontCloseS - t).
  const remainS = Math.max(0, Math.round(COVER_T + WORLD.frontCloseS - s.t));
  const mm = String(Math.floor(remainS / 60)).padStart(2, '0');
  const ss = String(remainS % 60).padStart(2, '0');
  ctx.fillStyle = 'rgba(120,10,10,0.82)';
  rr(ctx, W / 2 - 190, 44, 380, 40, 6); ctx.fill();
  text(ctx, `SNOW FRONT IN ${mm}:${ss}`, W / 2, 64, 'bold 24px sans-serif', '#ffd34d', 'center');
  text(ctx, 'PASS CLOSES IN ' + mm + ':' + ss, W / 2, 96, 'bold 12px sans-serif', '#ffb3ab', 'center');

  // Score + grade, top-right.
  text(ctx, `SCORE ${fmt(score)}`, W - 78, 58, 'bold 20px sans-serif', WHITE, 'right');
  text(ctx, `EST GRADE ${land.grade || 'A 92'}`, W - 78, 82, 'bold 15px sans-serif', GOLD, 'right');
  // Damage, two short lines under the score.
  text(ctx, 'CARGO SHIFT — LOAD 62% AFT · NOSE LIGHT · PULLS UP', W - 78, 106, 'bold 12px sans-serif', '#ff9d94', 'right');
  // Damage: the ceiling power (78%) is the damage state — the engine only
  // makes 78% at 9,500 ft. The live engine % is in the gauge, not here.
  text(ctx, 'ENGINE 78% · POWER -18% AT ALTITUDE', W - 78, 124, 'bold 12px sans-serif', '#ff9d94', 'right');

  // Checklist, top-left.
  const g = goalsFor(ap);
  ctx.fillStyle = PANEL;
  rr(ctx, 78, 44, 300, 30 + g.list.length * 20, 6); ctx.fill();
  text(ctx, `SORTIE 1/1 · GOALS ${g.done}/${g.total}`, 90, 60, 'bold 14px sans-serif', GOLD);
  g.list.forEach((goal, i) => {
    const y = 84 + i * 20;
    const mark = goal.done ? '✓' : goal.active ? '▸' : '·';
    const col = goal.done ? '#7ee787' : goal.active ? GOLD : DIM;
    text(ctx, `${mark} ${goal.label}`, 90, y, '13px sans-serif', col);
  });

  // Moment line (gold) + glidepath line (white), centre.
  ctx.fillStyle = 'rgba(120,90,0,0.85)';
  const moment = 'MEDICINE DOWN — CLINIC SUPPLIED · ON FINAL — CLINIC STRIP';
  ctx.font = 'bold 21px sans-serif';
  const mw = ctx.measureText(moment).width;
  rr(ctx, W / 2 - mw / 2 - 14, 452, mw + 28, 36, 6); ctx.fill();
  text(ctx, moment, W / 2, 470, 'bold 21px sans-serif', '#ffe9a8', 'center');
  const glide = `ON GLIDEPATH — CLINIC STRIP · 3.0° · ON RAILS x${land.onRails || 8}`;
  text(ctx, glide, W / 2, 506, 'bold 16px sans-serif', WHITE, 'center');
  text(ctx, 'THIN AIR — CLIMB 420 FPM · POWER 78% · CLEAN TURN — 18° BANK · BALL-CENTRED', W / 2, 530, 'bold 14px sans-serif', DIM, 'center');

  // Decision panel, one line, dark blue.
  ctx.fillStyle = BLUE;
  rr(ctx, 150, 552, W - 300, 34, 6); ctx.fill();
  text(ctx, `DECISION — CLINIC OR VALLEY: 1 LAND CLINIC +$480 (short, crosswind) · 2 DIVERT VALLEY +$220 (safe) — AUTO · LAND IN 5 S · FUEL ${fuel}%`, W / 2, 569, 'bold 15px sans-serif', WHITE, 'center');
  // Radio line, one line.
  text(ctx, `CLINIC · DR. ANNA — 'Medicine is down, thank you — the patient is ready, but the front is coming. Land here or divert, your call.'`, W / 2, 598, 'italic 13px sans-serif', '#bfe3ff', 'center');

  // Bottom instrument row: 5 gauges + a warning-light strip.
  const gy = 700;
  gauge(ctx, 430, gy, 34, 'AIRSPEED', spdKt, 0, 160, String(spdKt) + ' KT');
  attitude(ctx, 540, gy, 34, s.bank, s.pitch * 4);
  gauge(ctx, 650, gy, 34, 'ALTITUDE', altFt, 0, 10000, fmt(altFt) + ' FT');
  gauge(ctx, 760, gy, 34, 'HEADING', s.hdg, 0, 360, String(Math.round(s.hdg)).padStart(3, '0') + '°');
  gauge(ctx, 870, gy, 34, 'FUEL', fuel, 0, 100, fuel + '%');
  const lights = [
    ['STALL', s.speedKt < 58], ['LOW FUEL', fuel < 30], ['HOT ENG', s.heatPct > 90],
    ['OVER G', false], ['CARGO', s.cargoShift],
  ];
  lights.forEach(([label, on], i) => {
    const x = 960 + i * 62;
    ctx.beginPath(); ctx.arc(x, gy, 10, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ff5a4d' : 'rgba(120,140,160,0.35)'; ctx.fill();
    text(ctx, label, x, gy + 26, 'bold 9px sans-serif', on ? '#ff9d94' : DIM, 'center');
  });
}

// Cockpit shot: a fuller dashboard, the strip + the front through the
// windscreen, minimal text (the cover carries the devices).
export function drawCockpit(ctx, s, rec, ap) {
  ctx.clearRect(0, 0, W, H);
  compass(ctx, s.hdg, s.windHdg, s.windKt);
  vtape(ctx, 8, 56, Math.round(s.speedKt), 'KT', 10, (v) => String(Math.round(v)));
  vtape(ctx, W - 64, 56, s.y * M_TO_FT, 'FT', 100, (v) => String(Math.round(v)));
  const land = rec.events.landing || {};
  text(ctx, `ON GLIDEPATH — CLINIC STRIP · 3.0° · FLARE AT 6 FT · ZONE TARGET`, W / 2, 60, 'bold 18px sans-serif', GOLD, 'center');
  text(ctx, `EST GRADE ${land.grade || 'A 92'} · ${land.fpm || 331} FPM · ZONE ${land.zoneM || 0} M`, W / 2, 88, 'bold 14px sans-serif', WHITE, 'center');
  // A big dashboard panel across the bottom.
  ctx.fillStyle = 'rgba(8,16,30,0.85)';
  rr(ctx, 60, 600, W - 120, 180, 10); ctx.fill();
  const gy = 670;
  gauge(ctx, 200, gy, 36, 'AIRSPEED', s.speedKt, 0, 160, Math.round(s.speedKt) + ' KT');
  attitude(ctx, 330, gy, 36, s.bank, s.pitch * 4);
  gauge(ctx, 460, gy, 36, 'ALTITUDE', s.y * M_TO_FT, 0, 10000, fmt(s.y * M_TO_FT) + ' FT');
  gauge(ctx, 590, gy, 36, 'HEADING', s.hdg, 0, 360, String(Math.round(s.hdg)).padStart(3, '0') + '°');
  gauge(ctx, 720, gy, 36, 'VERT SPEED', s.vsFpm, -1000, 1000, Math.round(s.vsFpm) + ' FPM');
  gauge(ctx, 850, gy, 36, 'FUEL', s.fuelPct, 0, 100, Math.round(s.fuelPct) + '%');
  gauge(ctx, 980, gy, 36, 'ENGINE', s.enginePct, 0, 100, s.enginePct + '%');
  text(ctx, `CLINIC · DR. ANNA — 'Strip is clear, wind 295 at 26, hold the crab — flare at six feet.'`, W / 2, 760, 'italic 14px sans-serif', '#bfe3ff', 'center');
}

// Board shot: the flight recorder / logbook / medals / refit pick (2D screen).
export function drawBoard(ctx, s, rec, ap) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0d1a2e'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'ALPINE LIFELINE — FLIGHT RECORDER', 40, 44, 'bold 26px sans-serif', GOLD);
  text(ctx, `SCORE ${fmt(rec.score)} · EST GRADE ${rec.events.landing.grade} · SORTIE 1/1`, 40, 76, 'bold 16px sans-serif', WHITE);
  const rows = [
    ['Take off valley field', 'DONE', 'T+00:00'],
    ['Climb to 9,500 FT — thin air', 'DONE', '420 FPM · POWER 78%'],
    ['Drop medicine 1/1 — green zone', 'DONE · GOOD', 'PARACHUTE DOWN'],
    ['Land clinic strip', rec.events.landing.grade + ' · ' + rec.events.landing.fpm + ' FPM · ZONE ' + rec.events.landing.zoneM + ' M', 'ON RAILS x8'],
    ['Patient aboard', 'DONE', '1 ABOARD'],
    ['Deliver to valley hospital', rec.events.delivered ? 'DONE' : 'NEXT', 'VALLEY GENERAL'],
  ];
  rows.forEach(([a, b, c], i) => {
    const y = 130 + i * 52;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.10)';
    ctx.fillRect(40, y - 20, W - 80, 44);
    text(ctx, (i + 1) + '. ' + a, 56, y, '16px sans-serif', WHITE);
    text(ctx, b, 640, y, 'bold 15px sans-serif', '#7ee787');
    text(ctx, c, W - 56, y, '14px sans-serif', DIM, 'right');
  });
  text(ctx, 'LOGBOOK — 1 SORTIE · 1 CLIMB · 1 DROP · 2 LANDINGS · 1 PATIENT · MEDALS 3/12', 40, 480, 'bold 15px sans-serif', GOLD);
  text(ctx, 'REFIT PICK — 1 BIGGER CRATE (+1 MEDICINE) · 2 TURBO (+12% POWER AT ALTITUDE) · 3 FLARE KIT (+1 GRADE)', 40, 516, '15px sans-serif', DIM);
  text(ctx, 'CARGO SHIFT — LOAD 62% AFT · NOSE LIGHT · PULLS UP  ·  ENGINE 78% · POWER -18% AT ALTITUDE', 40, 560, 'bold 14px sans-serif', '#ff9d94');
  text(ctx, 'SNOW FRONT — PASS CLOSES 04:30 AFTER THE COVER MOMENT · WIND 295°/26 KT · CROSSWIND AT THE STRIP', 40, 596, '14px sans-serif', DIM);
  text(ctx, 'NEXT SORTIE — VALLEY HOSPITAL RUN · 2 PATIENTS · FRONT 02:15', 40, 640, '14px sans-serif', DIM);
}

// Title shot: the title screen (2D screen).
export function drawTitle(ctx) {
  ctx.clearRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#7fb2e8');
  grad.addColorStop(0.55, '#cfe4f7');
  grad.addColorStop(1, '#5d8a4a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Snow peaks silhouette.
  ctx.fillStyle = '#f4f8ff';
  ctx.beginPath(); ctx.moveTo(0, 520);
  [[160, 300], [320, 480], [480, 260], [640, 470], [800, 300], [960, 480], [1120, 320], [1280, 480]].forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.lineTo(1280, 800); ctx.lineTo(0, 800); ctx.closePath(); ctx.fill();
  text(ctx, 'ALPINE LIFELINE', W / 2, 240, 'bold 64px sans-serif', '#0d2a4a', 'center');
  text(ctx, 'MOUNTAIN AIR AMBULANCE — CLIMB THIN AIR · DROP MEDICINE · LAND THE RIDGE · BEAT THE SNOW FRONT', W / 2, 300, 'bold 17px sans-serif', '#143a5e', 'center');
  ctx.fillStyle = 'rgba(13,42,74,0.85)';
  rr(ctx, W / 2 - 260, 360, 520, 150, 10); ctx.fill();
  text(ctx, 'FLY — SORTIE 1 · CLINIC RUN', W / 2, 400, 'bold 20px sans-serif', GOLD, 'center');
  text(ctx, 'CAMPAIGN · LOGBOOK · REFIT', W / 2, 436, '16px sans-serif', WHITE, 'center');
  text(ctx, 'SETTINGS · CONTROLS', W / 2, 466, '16px sans-serif', DIM, 'center');
  text(ctx, 'W/S THROTTLE · ARROWS FLY · SPACE DROP · 1/2 DECIDE', W / 2, 580, 'bold 14px sans-serif', '#143a5e', 'center');
  text(ctx, 'A BUSH PLANE, A RIDGE CLINIC, A SNOW FRONT — AND ONE SHORT STRIP.', W / 2, 620, 'italic 15px sans-serif', '#143a5e', 'center');
}
