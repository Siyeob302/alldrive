// First-person flight decks: airliner, light plane, fighter jet and helicopter.
// Real instrument layouts with live displays (attitude, speed, altitude, heading, engines), moving yoke / stick / throttles,
// window frames, glareshield and overhead panel. Only shown in the first-person view.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const D2R = Math.PI / 180;
const MATS = {};
function mats() {
  if (MATS.panel) return MATS;
  MATS.panel = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.82, metalness: 0.05 });
  MATS.dark = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.7, metalness: 0.1 });
  MATS.frame = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.65, metalness: 0.2 });
  MATS.trim = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.4, metalness: 0.7 });
  MATS.grip = new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: 0.55 });
  MATS.yellow = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.5 });
  MATS.red = new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.5 });
  MATS.white = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5 });
  MATS.glass = new THREE.MeshBasicMaterial({ color: 0x1a3a2a, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  // switch panels (overhead / consoles): rows of switches, knobs, little lights
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#2e3238'; g.fillRect(0, 0, 512, 256);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let by = 0; by < 4; by++) for (let bx = 0; bx < 6; bx++) { const x0 = 8 + bx * 84, y0 = 8 + by * 62; g.strokeStyle = '#596069'; g.lineWidth = 2; g.strokeRect(x0, y0, 76, 54); g.fillStyle = '#c9ced6'; g.font = 'bold 9px sans-serif'; g.fillText(['FUEL', 'ELEC', 'HYD', 'BLEED', 'ANTI-ICE', 'LIGHTS', 'APU', 'PRESS', 'FIRE', 'GEN', 'PUMP', 'WIPER'][(bx + by * 6) % 12], x0 + 4, y0 + 11);
    for (let k = 0; k < 4; k++) { const sx = x0 + 10 + k * 17, sy = y0 + 22; const t = r(); if (t < 0.45) { g.fillStyle = '#111'; g.fillRect(sx - 4, sy, 8, 22); g.fillStyle = '#ddd'; g.fillRect(sx - 2, sy + (r() < 0.5 ? 2 : 12), 4, 8); } else if (t < 0.75) { g.fillStyle = '#0e0f11'; g.fillRect(sx - 6, sy + 2, 13, 16); g.fillStyle = r() < 0.3 ? '#ffb000' : r() < 0.5 ? '#3dff6b' : '#4a5058'; g.fillRect(sx - 4, sy + 4, 9, 6); } else { g.fillStyle = '#15171a'; g.beginPath(); g.arc(sx, sy + 10, 6, 0, 6.283); g.fill(); g.strokeStyle = '#ddd'; g.beginPath(); g.moveTo(sx, sy + 10); g.lineTo(sx + 4, sy + 5); g.stroke(); } } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  MATS.switches = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.08 });
  const tu = t.clone(); tu.wrapS = THREE.RepeatWrapping; tu.repeat.x = -1; MATS.switchesUp = new THREE.MeshStandardMaterial({ map: tu, roughness: 0.75, emissive: 0xffffff, emissiveMap: tu, emissiveIntensity: 0.08 }); // overhead panels are read from below
  return MATS;
}
function box(w, h, d, m) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); return b; }
function bar(a, b, r, m) { const d = new THREE.Vector3().subVectors(b, a); const L = d.length(); const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), m); c.position.copy(a).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return c; }
function screen(w, h, px, py) { const c = document.createElement('canvas'); c.width = px; c.height = py; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.rotation.y = Math.PI; return { mesh: m, c, g: c.getContext('2d'), t }; }
function bezel(sc, w, h, m) { const b = box(w + 0.03, h + 0.03, 0.025, m); b.position.z = -0.0135; sc.mesh.add(b); /* behind the glass: the screen faces its local -z after the half turn */ }

// ---------------------------------------------------------------- display drawings (units: km/h, m, degrees)
function att(v) { const up = v._fpPitchUp ?? -(v.pitch || 0), roll = -(v.roll || 0); return { up, roll }; } // right bank: horizon turns anticlockwise
function drawPFD(g, v, W = 256, H = 256) {
  const { up, roll } = att(v); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); const cx = W / 2, cy = H * 0.46, ppd = H / 60;
  g.save(); g.beginPath(); g.rect(W * 0.17, H * 0.1, W * 0.66, H * 0.72); g.clip(); g.translate(cx, cy); g.rotate(roll); g.translate(0, up / D2R * ppd);
  g.fillStyle = '#2b78d0'; g.fillRect(-W, -H * 3, W * 2, H * 3); g.fillStyle = '#8a5a2c'; g.fillRect(-W, 0, W * 2, H * 3); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-W, 0); g.lineTo(W, 0); g.stroke();
  g.fillStyle = '#fff'; g.font = `bold ${H * 0.045 | 0}px sans-serif`; g.textAlign = 'center'; g.lineWidth = 1.5;
  for (let p = -40; p <= 40; p += 5) { if (!p) continue; const y = -p * ppd, w = p % 10 ? W * 0.07 : W * 0.15; g.beginPath(); g.moveTo(-w, y); g.lineTo(w, y); g.stroke(); if (!(p % 10)) { g.fillText(Math.abs(p), -w - 12, y + 4); g.fillText(Math.abs(p), w + 12, y + 4); } }
  g.restore();
  // roll scale and pointer
  g.save(); g.translate(cx, cy); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, H * 0.33, -Math.PI * 0.83, -Math.PI * 0.17); g.stroke(); for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { g.save(); g.rotate(a * D2R); g.beginPath(); g.moveTo(0, -H * 0.33); g.lineTo(0, -H * (a % 30 ? 0.355 : 0.37)); g.stroke(); g.restore(); }
  g.rotate(roll); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -H * 0.32); g.lineTo(-6, -H * 0.29); g.lineTo(6, -H * 0.29); g.fill(); g.restore();
  // aircraft symbol
  g.strokeStyle = '#111'; g.fillStyle = '#ffd200'; g.lineWidth = 1.5; for (const s of [-1, 1]) { g.beginPath(); g.rect(cx + s * W * 0.12 - (s > 0 ? 0 : W * 0.12), cy - 3, W * 0.12, 6); g.fill(); g.stroke(); } g.fillRect(cx - 4, cy - 4, 8, 8);
  // speed tape (left), altitude tape (right)
  const kmh = v.kmh || 0, alt = Math.max(0, v.alt ?? v.y ?? 0); g.fillStyle = 'rgba(70,74,82,.9)'; g.fillRect(0, H * 0.1, W * 0.15, H * 0.72); g.fillRect(W * 0.85, H * 0.1, W * 0.15, H * 0.72);
  g.save(); g.beginPath(); g.rect(0, H * 0.1, W, H * 0.72); g.clip(); g.fillStyle = '#fff'; g.font = `${H * 0.045 | 0}px sans-serif`; g.textAlign = 'right';
  for (let s = Math.floor((kmh - 80) / 20) * 20; s <= kmh + 80; s += 20) { if (s < 0) continue; const y = cy - (s - kmh) * (H / 220); g.fillText(s, W * 0.12, y + 4); g.fillRect(W * 0.13, y, W * 0.02, 1.5); }
  g.textAlign = 'left'; for (let a = Math.floor((alt - 150) / 50) * 50; a <= alt + 150; a += 50) { const y = cy - (a - alt) * (H / 420); g.fillText(a, W * 0.87, y + 4); g.fillRect(W * 0.85, y, W * 0.02, 1.5); }
  g.restore();
  g.fillStyle = '#000'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.fillRect(1, cy - 11, W * 0.16, 22); g.strokeRect(1, cy - 11, W * 0.16, 22); g.fillRect(W * 0.83, cy - 11, W * 0.17 - 1, 22); g.strokeRect(W * 0.83, cy - 11, W * 0.17 - 1, 22);
  g.fillStyle = '#3dff6b'; g.font = `bold ${H * 0.06 | 0}px sans-serif`; g.textAlign = 'center'; g.fillText(Math.round(kmh), W * 0.085, cy + 6); g.fillText(Math.round(alt), W * 0.915, cy + 6);
  g.fillStyle = '#c9ced6'; g.font = `${H * 0.04 | 0}px sans-serif`; g.fillText('km/h', W * 0.08, H * 0.07); g.fillText('m', W * 0.92, H * 0.07);
  // heading
  const hdg = ((-(v.yaw || 0) / D2R) % 360 + 360) % 360; g.fillStyle = '#1b1d21'; g.fillRect(W * 0.2, H * 0.86, W * 0.6, H * 0.12); g.save(); g.beginPath(); g.rect(W * 0.2, H * 0.86, W * 0.6, H * 0.12); g.clip(); g.fillStyle = '#fff'; g.font = `${H * 0.045 | 0}px sans-serif`;
  for (let h = Math.floor((hdg - 40) / 10) * 10; h <= hdg + 40; h += 10) { const x = cx + (h - hdg) * (W / 110); g.fillRect(x, H * 0.86, 1.5, h % 30 ? 5 : 9); if (!(h % 30)) g.fillText(String(((h % 360) + 360) % 360 / 10 | 0).padStart(2, '0'), x, H * 0.95); } g.restore();
  g.fillStyle = '#ffd200'; g.beginPath(); g.moveTo(cx, H * 0.865); g.lineTo(cx - 5, H * 0.845); g.lineTo(cx + 5, H * 0.845); g.fill();
  // vertical speed + warnings
  const vs = v.vy || v.vs || 0; g.fillStyle = vs >= 0 ? '#3dff6b' : '#fff'; g.font = `${H * 0.042 | 0}px sans-serif`; g.fillText((vs >= 0 ? '↑' : '↓') + Math.abs(vs).toFixed(0) + ' m/s', W * 0.5, H * 0.08);
  if (v.stall) { g.fillStyle = '#ff2b2b'; g.font = `bold ${H * 0.07 | 0}px sans-serif`; g.fillText('STALL', cx, cy - H * 0.14); }
  if ((v.alt || 0) > 1200 && !v.onGround) { g.fillStyle = (performance.now() % 600) < 300 ? '#ff2b2b' : '#ffd200'; g.font = `bold ${H * 0.06 | 0}px sans-serif`; g.fillText('ALT HIGH', cx, cy + H * 0.2); }
}
function drawND(g, v, W = 256, H = 256) {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); const cx = W / 2, cy = H * 0.78, R = H * 0.62; const hdg = ((-(v.yaw || 0) / D2R) % 360 + 360) % 360;
  g.save(); g.translate(cx, cy); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, R, -Math.PI * 0.86, -Math.PI * 0.14); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(0, 0, R * 0.5, -Math.PI * 0.86, -Math.PI * 0.14); g.stroke();
  g.rotate(-hdg * D2R); g.fillStyle = '#fff'; g.font = `${H * 0.05 | 0}px sans-serif`; g.textAlign = 'center';
  for (let h = 0; h < 360; h += 10) { g.save(); g.rotate(h * D2R); g.fillRect(-0.75, -R, 1.5, h % 30 ? 6 : 11); if (!(h % 30)) g.fillText(String(h / 10).padStart(2, '0'), 0, -R + 24); g.restore(); }
  g.restore(); g.strokeStyle = '#ff4df0'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy - R * 0.95); g.stroke();
  g.fillStyle = '#ffd200'; g.beginPath(); g.moveTo(cx, cy - 12); g.lineTo(cx - 9, cy + 10); g.lineTo(cx + 9, cy + 10); g.closePath(); g.fill();
  g.fillStyle = '#3dff6b'; g.font = `bold ${H * 0.065 | 0}px sans-serif`; g.textAlign = 'center'; g.fillText('HDG ' + String(Math.round(hdg)).padStart(3, '0'), cx, H * 0.08);
  g.fillStyle = '#fff'; g.font = `${H * 0.045 | 0}px sans-serif`; g.textAlign = 'left'; g.fillText('GS ' + Math.round(v.kmh || 0), 6, H * 0.08); g.textAlign = 'right'; g.fillText('TAS', W - 6, H * 0.08);
}
function drawEng(g, v, n, W = 256, H = 256) {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); const thr = clamp(v.throttle ?? v.thr ?? 0, 0, 1), rpm = 20 + thr * 78 + Math.min(10, (v.kmh || 0) * 0.01);
  const cw = W / n; for (let i = 0; i < n; i++) { const x = cw * (i + 0.5), y = H * 0.3, r = Math.min(cw * 0.38, H * 0.2); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    const a = Math.PI * 0.75 + (rpm / 110) * Math.PI * 1.5; g.strokeStyle = '#3dff6b'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); g.fillStyle = '#3dff6b'; g.font = `bold ${H * 0.06 | 0}px sans-serif`; g.textAlign = 'center'; g.fillText(rpm.toFixed(1), x, y + r + 16); }
  g.fillStyle = '#c9ced6'; g.font = `${H * 0.05 | 0}px sans-serif`; g.textAlign = 'left'; g.fillText('N1 %', 6, H * 0.08);
  g.fillText('FUEL', 8, H * 0.72); g.strokeStyle = '#fff'; g.strokeRect(70, H * 0.68, W - 84, 12); g.fillStyle = '#3dff6b'; g.fillRect(71, H * 0.68 + 1, (W - 86) * 0.82, 10);
  g.fillStyle = v.onGround ? '#3dff6b' : '#fff'; g.fillText(v.onGround ? 'GEAR DOWN' : 'GEAR UP', 8, H * 0.86); g.fillStyle = '#fff'; g.fillText('THR ' + Math.round(thr * 100) + '%', W * 0.55, H * 0.86);
}
function drawSix(g, v, W = 384, H = 256) { // classic light-plane panel: airspeed, attitude, altimeter / turn, heading, climb
  g.fillStyle = '#23262b'; g.fillRect(0, 0, W, H); const R = 54; const C = (i) => [W / 6 + (i % 3) * W / 3, H / 4 + (i / 3 | 0) * H / 2];
  const dial = (x, y) => { g.fillStyle = '#0c0d0f'; g.beginPath(); g.arc(x, y, R, 0, 6.283); g.fill(); g.strokeStyle = '#8d939b'; g.lineWidth = 3; g.stroke(); };
  const ticks = (x, y, n, lab) => { g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 1.5; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; for (let i = 0; i < n; i++) { const a = i / n * 6.283 - Math.PI / 2; g.beginPath(); g.moveTo(x + Math.cos(a) * R * 0.82, y + Math.sin(a) * R * 0.82); g.lineTo(x + Math.cos(a) * R * 0.95, y + Math.sin(a) * R * 0.95); g.stroke(); if (lab && i % (n / 10 | 0 || 1) === 0) g.fillText(lab(i), x + Math.cos(a) * R * 0.66, y + Math.sin(a) * R * 0.66 + 4); } };
  const needle = (x, y, a, len, col = '#fff', w = 3) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); };
  let [x, y] = C(0); dial(x, y); ticks(x, y, 20, (i) => i * 20); needle(x, y, (v.kmh || 0) / 400 * 6.283 - Math.PI / 2, R * 0.8); g.fillStyle = '#aaa'; g.font = '9px sans-serif'; g.fillText('km/h', x, y + 20);
  [x, y] = C(1); { const { up, roll } = att(v); g.save(); g.beginPath(); g.arc(x, y, R - 3, 0, 6.283); g.clip(); g.translate(x, y); g.rotate(roll); g.translate(0, up / D2R * 1.6); g.fillStyle = '#2b78d0'; g.fillRect(-R * 2, -R * 3, R * 4, R * 3); g.fillStyle = '#7a4f28'; g.fillRect(-R * 2, 0, R * 4, R * 3); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-R * 2, 0); g.lineTo(R * 2, 0); g.stroke(); for (const p of [-20, -10, 10, 20]) { g.beginPath(); g.moveTo(-12, -p * 1.6); g.lineTo(12, -p * 1.6); g.stroke(); } g.restore(); g.strokeStyle = '#8d939b'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, R, 0, 6.283); g.stroke(); g.strokeStyle = '#ffb000'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 26, y); g.lineTo(x - 8, y); g.lineTo(x, y + 6); g.lineTo(x + 8, y); g.lineTo(x + 26, y); g.stroke(); }
  [x, y] = C(2); dial(x, y); ticks(x, y, 10, (i) => i); const alt = Math.max(0, v.alt ?? 0); needle(x, y, (alt % 1000) / 1000 * 6.283 - Math.PI / 2, R * 0.82); needle(x, y, (alt % 10000) / 10000 * 6.283 - Math.PI / 2, R * 0.5, '#fff', 5); g.fillStyle = '#aaa'; g.font = '9px sans-serif'; g.fillText('m', x, y + 22);
  [x, y] = C(3); dial(x, y); g.save(); g.translate(x, y); g.rotate(v.roll || 0); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(-30, 0); g.lineTo(30, 0); g.moveTo(0, 0); g.lineTo(0, -10); g.stroke(); g.restore(); g.fillStyle = '#aaa'; g.font = '9px sans-serif'; g.fillText('TURN', x, y + 30);
  [x, y] = C(4); dial(x, y); { const hdg = -(v.yaw || 0); g.save(); g.translate(x, y); g.rotate(-hdg); g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; ['N', 'E', 'S', 'W'].forEach((t, i) => { g.save(); g.rotate(i * Math.PI / 2); g.fillText(t, 0, -R * 0.62); g.restore(); }); for (let i = 0; i < 36; i++) { g.save(); g.rotate(i * Math.PI / 18); g.fillRect(-0.7, -R * 0.95, 1.4, i % 3 ? 5 : 9); g.restore(); } g.restore(); g.fillStyle = '#ffb000'; g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x - 10, y + 12); g.lineTo(x + 10, y + 12); g.fill(); }
  [x, y] = C(5); dial(x, y); ticks(x, y, 12); needle(x, y, Math.PI + clamp((v.vy || 0) / 20, -1, 1) * Math.PI * 0.8, R * 0.8); g.fillStyle = '#aaa'; g.font = '9px sans-serif'; g.fillText('m/s', x, y + 22);
}
function drawHUD(g, v, W = 256, H = 256) { // fighter head-up display, green on clear
  g.clearRect(0, 0, W, H); const { up, roll } = att(v); const cx = W / 2, cy = H / 2, ppd = H / 34; g.strokeStyle = '#4dff7a'; g.fillStyle = '#4dff7a'; g.lineWidth = 2; g.font = `bold ${H * 0.055 | 0}px monospace`; g.textAlign = 'center';
  g.save(); g.beginPath(); g.rect(W * 0.18, H * 0.12, W * 0.64, H * 0.7); g.clip(); g.translate(cx, cy); g.rotate(roll); g.translate(0, up / D2R * ppd);
  for (let p = -30; p <= 30; p += 5) { const y = -p * ppd; if (p === 0) { g.beginPath(); g.moveTo(-W * 0.4, y); g.lineTo(-W * 0.08, y); g.moveTo(W * 0.08, y); g.lineTo(W * 0.4, y); g.stroke(); continue; } g.setLineDash(p < 0 ? [6, 5] : []); g.beginPath(); g.moveTo(-W * 0.2, y); g.lineTo(-W * 0.07, y); g.lineTo(-W * 0.07, y + (p > 0 ? 6 : -6)); g.moveTo(W * 0.2, y); g.lineTo(W * 0.07, y); g.lineTo(W * 0.07, y + (p > 0 ? 6 : -6)); g.stroke(); g.setLineDash([]); g.fillText(Math.abs(p), -W * 0.25, y + 5); g.fillText(Math.abs(p), W * 0.25, y + 5); }
  g.restore();
  g.beginPath(); g.arc(cx, cy, 6, 0, 6.283); g.moveTo(cx - 18, cy); g.lineTo(cx - 6, cy); g.moveTo(cx + 6, cy); g.lineTo(cx + 18, cy); g.moveTo(cx, cy - 6); g.lineTo(cx, cy - 13); g.stroke();
  g.strokeRect(W * 0.03, cy - 12, W * 0.17, 24); g.strokeRect(W * 0.8, cy - 12, W * 0.17, 24); g.fillText(Math.round(v.kmh || 0), W * 0.115, cy + 6); g.fillText(Math.round(Math.max(0, v.alt || 0)), W * 0.885, cy + 6);
  const hdg = ((-(v.yaw || 0) / D2R) % 360 + 360) % 360; g.fillText(String(Math.round(hdg)).padStart(3, '0'), cx, H * 0.08); for (let h = Math.floor((hdg - 30) / 5) * 5; h <= hdg + 30; h += 5) { const x = cx + (h - hdg) * (W / 80); g.fillRect(x, H * 0.1, 1.5, h % 10 ? 4 : 8); }
  g.textAlign = 'left'; g.font = `${H * 0.045 | 0}px monospace`; g.fillText('G ' + (1 + Math.abs(v.roll || 0) * 0.6).toFixed(1), W * 0.04, H * 0.9); g.fillText('THR ' + Math.round((v.throttle || 0) * 100), W * 0.04, H * 0.96);
}
function drawRadar(g, v, W = 256, H = 256) { g.fillStyle = '#020804'; g.fillRect(0, 0, W, H); const cx = W / 2, cy = H * 0.92; g.strokeStyle = 'rgba(77,255,122,.5)'; g.lineWidth = 1; for (const r of [0.3, 0.55, 0.8]) { g.beginPath(); g.arc(cx, cy, H * r, -Math.PI * 0.83, -Math.PI * 0.17); g.stroke(); }
  const sw = (performance.now() / 1400) % 1; const a = -Math.PI * 0.83 + sw * Math.PI * 0.66; g.strokeStyle = 'rgba(77,255,122,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * H * 0.85, cy + Math.sin(a) * H * 0.85); g.stroke();
  g.fillStyle = '#4dff7a'; g.font = 'bold 14px monospace'; g.fillText('RDR  40km', 8, 18); g.fillText('A/A', W - 46, 18); }

// ---------------------------------------------------------------- builders
export function buildCockpit(type, E, opt = {}) {
  const M = mats(); const g = new THREE.Group(); g.name = 'cockpit'; g.visible = false; const scr = []; let yoke = null, yoke2 = null, stick = null, coll = null; const levers = []; let yz = 0;
  const add = (o, x, y, z) => { o.position.set(E.x + x, E.y + y, E.z + z); g.add(o); return o; };
  const ab = (a, b, r, m) => { const o = bar(a.add(E), b.add(E), r, m); g.add(o); return o; };
  const put = (s, x, y, z, tilt = 0.2, kind = 'pfd', n = 2) => { add(s.mesh, x, y, z); s.mesh.rotation.x = tilt; bezel(s, s.mesh.geometry.parameters.width, s.mesh.geometry.parameters.height, M.dark); s.kind = kind; s.n = n; scr.push(s); return s; };
  const yokeGeo = () => { const y = new THREE.Group(); y.add(bar(V(0, -0.3, 0.2), V(0, 0, 0), 0.025, M.dark)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 14), M.dark); hub.rotation.x = Math.PI / 2; y.add(hub);
    for (const s of [1, -1]) { y.add(bar(V(0, 0, 0), V(s * 0.13, 0.02, 0), 0.018, M.dark)); const horn = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.12, 4, 8), M.grip); horn.position.set(s * 0.15, 0.06, 0); y.add(horn); const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 8), M.red); btn.rotation.x = Math.PI / 2; btn.position.set(s * 0.15, 0.12, -0.02); y.add(btn); }
    const plate = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), M.trim); plate.position.z = -0.026; plate.rotation.y = Math.PI; y.add(plate); return y; };
  const text = (w, h, px, py, draw, x, y, z, tilt) => { const s = screen(w, h, px, py); add(s.mesh, x, y, z); s.mesh.rotation.x = tilt; draw(s.g, px, py); s.t.needsUpdate = true; return s; };
  if (type === 'airliner') { // two-crew glass cockpit; captain sits left (+x)
    const cx = -E.x; // aircraft centre line relative to the eye
    add(box(2.6, 0.44, 0.08, M.panel), cx, -0.34, 0.96).rotation.x = 0.15;
    add(box(2.7, 0.07, 0.3, M.dark), cx, -0.09, 0.82); add(box(2.7, 0.025, 0.025, M.dark), cx, -0.12, 0.665);
    text(1.3, 0.055, 512, 22, (c) => { c.fillStyle = '#1c1e22'; c.fillRect(0, 0, 512, 22); c.fillStyle = '#ffb000'; c.font = 'bold 15px monospace'; c.fillText('SPD 280   HDG 270   ALT 3000   V/S +0000   [A/P]', 6, 16); }, cx, -0.095, 0.664, 0);
    put(screen(0.3, 0.3, 256, 256), 0.18, -0.32, 0.91, 0.15, 'pfd'); put(screen(0.3, 0.3, 256, 256), -0.17, -0.32, 0.91, 0.15, 'nd'); put(screen(0.3, 0.3, 256, 256), cx, -0.32, 0.91, 0.15, 'eng', 4);
    put(screen(0.3, 0.3, 256, 256), 2 * cx + 0.17, -0.32, 0.91, 0.15, 'nd'); put(screen(0.3, 0.3, 256, 256), 2 * cx - 0.18, -0.32, 0.91, 0.15, 'pfd');
    add(box(0.5, 0.3, 1.0, M.panel), cx, -0.76, 0.42); add(box(0.46, 0.02, 0.9, M.switches), cx, -0.6, 0.42);
    for (let i = 0; i < 4; i++) { const lv = new THREE.Group(); lv.add(bar(V(0, 0, 0), V(0, 0.2, 0), 0.012, M.trim)); const kn = box(0.05, 0.035, 0.05, M.grip); kn.position.y = 0.2; lv.add(kn); add(lv, cx + (i - 1.5) * 0.065, -0.6, 0.55); levers.push(lv); }
    const flap = new THREE.Group(); flap.add(bar(V(0, 0, 0), V(0, 0.14, 0), 0.01, M.trim)); const fk = box(0.06, 0.03, 0.03, M.white); fk.position.y = 0.14; flap.add(fk); add(flap, cx - 0.17, -0.6, 0.3);
    yz = 0.55; yoke = yokeGeo(); add(yoke, 0, -0.45, yz); yoke2 = yokeGeo(); add(yoke2, 2 * cx, -0.45, yz);
    add(box(1.4, 0.05, 1.1, M.switchesUp), cx, 0.5, 0.42).rotation.x = 0.3;
    for (const [x0, x1] of [[cx, cx], [cx + 0.62, cx + 0.74], [cx - 0.62, cx - 0.74], [cx + 1.25, cx + 1.4], [cx - 1.25, cx - 1.4]]) ab(V(x0, -0.07, 0.9), V(x1, 0.42, 0.72), 0.026, M.frame);
    ab(V(cx + 1.4, 0.42, 0.72), V(cx - 1.4, 0.42, 0.72), 0.03, M.frame);
    for (const s of [1, -1]) { const x = cx + s * 1.42; ab(V(x, 0.4, 0.7), V(x, 0.35, -0.6), 0.03, M.frame); ab(V(x, -0.1, 0.9), V(x, -0.15, -0.6), 0.03, M.frame); add(box(0.06, 0.8, 1.6, M.panel), cx + s * 1.46, -0.55, 0.15); }
    // closed flight deck: floor, walls down to the floor and behind the side windows, ceiling and the door wall at the back (the outside skin only shows from outside)
    add(box(3.0, 0.05, 2.6, M.dark), cx, -1.28, -0.3);
    add(box(3.0, 0.75, 0.06, M.dark), cx, -0.9, 1.0); add(box(3.0, 0.3, 0.5, M.dark), cx, -1.15, 0.78); // knee wall under the panel and the foot well
    for (const s of [1, -1]) { add(box(0.06, 0.4, 2.6, M.panel), cx + s * 1.46, -1.08, -0.3); add(box(0.06, 0.8, 0.9, M.panel), cx + s * 1.46, -0.55, -1.1); add(box(0.06, 0.95, 0.95, M.panel), cx + s * 1.46, 0.3, -1.08); }
    add(box(3.0, 0.05, 1.9, M.panel), cx, 0.76, -0.62); const door = add(box(3.0, 2.1, 0.06, M.panel), cx, -0.25, -1.56); void door; add(box(0.8, 1.7, 0.02, M.trim), cx, -0.4, -1.52);
  } else if (type === 'ga') { // light plane: six-pack, radio stack, yoke, throttle knob
    const cx = -E.x; add(box(1.25, 0.36, 0.07, M.panel), cx, -0.3, 0.68).rotation.x = 0.12;
    add(box(1.28, 0.04, 0.16, M.dark), cx, -0.11, 0.6);
    put(screen(0.44, 0.29, 384, 256), 0.04, -0.28, 0.635, 0.12, 'six'); put(screen(0.2, 0.2, 256, 256), cx - 0.02, -0.25, 0.635, 0.12, 'nd'); put(screen(0.2, 0.13, 256, 166), cx - 0.3, -0.28, 0.635, 0.12, 'eng', 1);
    text(0.2, 0.06, 256, 72, (c) => { c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, 256, 72); c.fillStyle = '#3dff6b'; c.font = 'bold 26px monospace'; c.fillText('121.50 118.30', 8, 46); }, cx - 0.02, -0.395, 0.64, 0.12);
    yz = 0.44; yoke = yokeGeo(); yoke.scale.setScalar(0.85); add(yoke, 0, -0.37, yz);
    const thr = new THREE.Group(); thr.add(bar(V(0, 0, 0), V(0, 0, -0.08), 0.006, M.trim)); const tk = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), M.dark); tk.position.z = -0.08; thr.add(tk); add(thr, cx, -0.44, 0.64); levers.push(thr); thr.userData.push = 0.64;
    add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), M.dark), cx, -0.06, 0.56);
    for (const [x0, x1] of [[cx + 0.6, cx + 0.66], [cx - 0.6, cx - 0.66], [cx, cx]]) ab(V(x0, -0.1, 0.62), V(x1, 0.3, 0.42), 0.02, M.frame);
  } else if (type === 'fighter') { // single seat: HUD, three displays, centre stick, canopy bow
    add(box(0.76, 0.32, 0.07, M.panel), 0, -0.36, 0.8).rotation.x = 0.18; add(box(0.64, 0.05, 0.22, M.dark), 0, -0.19, 0.72);
    put(screen(0.2, 0.2, 256, 256), 0.24, -0.37, 0.76, 0.18, 'radar'); put(screen(0.2, 0.2, 256, 256), -0.24, -0.37, 0.76, 0.18, 'nd'); put(screen(0.17, 0.13, 256, 196), 0, -0.36, 0.755, 0.18, 'pfd');
    add(box(0.2, 0.06, 0.03, M.switches), 0, -0.245, 0.755).rotation.x = 0.18;
    const hud = screen(0.22, 0.22, 256, 256); const hm = hud.mesh.material; hm.transparent = true; hm.blending = THREE.AdditiveBlending; hm.depthWrite = false; add(hud.mesh, 0, -0.06, 0.62); hud.mesh.rotation.x = -0.1; hud.kind = 'hud'; scr.push(hud);
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), M.glass), 0, -0.06, 0.625).rotation.x = -0.1; ab(V(-0.12, -0.18, 0.64), V(-0.12, 0.05, 0.6), 0.007, M.frame); ab(V(0.12, -0.18, 0.64), V(0.12, 0.05, 0.6), 0.007, M.frame);
    stick = new THREE.Group(); stick.add(bar(V(0, 0, 0), V(0, 0.3, 0), 0.016, M.dark)); const sg = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.08, 4, 8), M.grip); sg.position.y = 0.33; sg.rotation.x = 0.2; stick.add(sg); const tr = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), M.red); tr.position.set(0, 0.38, -0.02); stick.add(tr); add(stick, 0, -0.78, 0.5);
    const thr = new THREE.Group(); thr.add(bar(V(0, 0, 0), V(0, 0.14, 0), 0.014, M.dark)); const tg = box(0.06, 0.06, 0.09, M.grip); tg.position.y = 0.16; thr.add(tg); add(thr, 0.33, -0.62, 0.3); levers.push(thr);
    for (const s of [1, -1]) add(box(0.16, 0.06, 0.8, M.switches), s * 0.36, -0.58, 0.2);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.02, 8, 28, Math.PI), M.frame); add(bow, 0, -0.18, 0.88); bow.rotation.set(0.35, 0, 0);
    for (const s of [1, -1]) { ab(V(s * 0.44, -0.25, 0.85), V(s * 0.44, -0.3, -0.6), 0.02, M.frame); const mir = box(0.1, 0.035, 0.012, M.trim); add(mir, s * 0.2, 0.175, 0.735).rotation.x = -0.3; }
  } else if (type === 'heli') { // pilot sits right (-x): displays on a hooded panel, cyclic, collective, big windows
    const cx = -E.x; add(box(1.3, 0.3, 0.08, M.panel), cx, -0.3, 0.75).rotation.x = 0.35; add(box(1.34, 0.045, 0.2, M.dark), cx, -0.14, 0.68);
    put(screen(0.24, 0.22, 256, 240), 0.0, -0.29, 0.71, 0.35, 'pfd'); put(screen(0.24, 0.22, 256, 240), 0.27, -0.29, 0.71, 0.35, 'nd'); put(screen(0.2, 0.15, 256, 190), cx + 0.15, -0.29, 0.71, 0.35, 'eng', 1); put(screen(0.24, 0.22, 256, 240), cx + 0.4, -0.29, 0.71, 0.35, 'pfd');
    stick = new THREE.Group(); stick.add(bar(V(0, 0, 0), V(0, 0.42, -0.04), 0.014, M.dark)); const cg = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.08, 4, 8), M.grip); cg.position.set(0, 0.46, -0.05); cg.rotation.x = 0.3; stick.add(cg); add(stick, 0, -0.8, 0.4);
    coll = new THREE.Group(); coll.add(bar(V(0, 0, 0), V(0, 0.1, 0.42), 0.016, M.dark)); const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 10), M.grip); ch.rotation.x = Math.PI / 2 - 0.25; ch.position.set(0, 0.11, 0.46); coll.add(ch); add(coll, 0.3, -0.85, -0.1);
    add(box(0.35, 0.05, 0.6, M.switchesUp), cx, 0.45, 0.2).rotation.x = 0.15;
    ab(V(cx, -0.12, 0.72), V(cx, 0.48, 0.35), 0.02, M.frame); for (const s of [1, -1]) { ab(V(cx + s * 0.72, -0.2, 0.65), V(cx + s * 0.7, 0.45, 0.3), 0.022, M.frame); ab(V(cx + s * 0.72, 0.45, 0.3), V(cx + s * 0.72, 0.4, -0.5), 0.022, M.frame); }
  }
  if (type === 'capsule') { // crew capsule: a round porthole in a padded wall, displays around it
    const wall = new THREE.Mesh(new THREE.RingGeometry(0.17, 1.7, 64, 1), M.panel); add(wall, 0, 0, 0.45); wall.rotation.y = Math.PI;
    const fr = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.02, 12, 56), M.trim); add(fr, 0, 0, 0.44);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), M.trim); add(b, Math.cos(a) * 0.205, Math.sin(a) * 0.205, 0.442); }
    put(screen(0.17, 0.13, 256, 196), 0.0, -0.27, 0.44, 0, 'pfd'); put(screen(0.17, 0.13, 256, 196), 0.36, -0.06, 0.44, 0, 'nd'); put(screen(0.17, 0.13, 256, 196), -0.36, -0.06, 0.44, 0, 'eng', 1);
    add(box(0.42, 0.06, 0.02, M.switches), 0, 0.26, 0.44); add(box(0.2, 0.3, 0.02, M.switches), 0.36, -0.3, 0.44); add(box(0.2, 0.3, 0.02, M.switches), -0.36, -0.3, 0.44);
    for (const s of [1, -1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 16, Math.PI), M.yellow); add(h, s * 0.25, 0.12, 0.43).rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  let tick = 0, ft = 0, full = true;
  return {
    group: g,
    update(v, fp, dt = 0.016) {
      if (g.visible !== !!fp) { g.visible = !!fp; tick = 0; full = true; } if (!fp) return; ft += dt;
      const jx = v.joyX || 0, jy = v.joyY || 0, thr = clamp(v.throttle ?? v.thr ?? 0, 0, 1);
      if (yoke) { yoke.rotation.z = -jx * 0.7; yoke.position.z = E.z + yz - jy * 0.06; } if (yoke2) { yoke2.rotation.z = yoke.rotation.z; yoke2.position.z = yoke.position.z; }
      if (stick) stick.rotation.set(-jy * 0.25, 0, -jx * 0.3); if (coll) coll.rotation.x = -(v.rotor ?? thr) * 0.25 + 0.1;
      for (const lv of levers) { if (lv.userData.push) lv.position.z = E.z + lv.userData.push - thr * 0.06; else lv.rotation.x = -0.6 + thr * 1.1; }
      if ((tick++ % 3) !== 0) return; const a = { kmh: v.kmh ?? (v.speed || 0) * 3.6, alt: v.alt ?? v.y, vy: v.vy, yaw: v.yaw, pitch: v.pitch, roll: v.roll, throttle: v.throttle ?? v.thr ?? v.rotor, onGround: v.onGround, stall: v.stall };
      for (let i = 0; i < scr.length; i++) { if (!full && (tick + i) % 2) continue; const s = scr[i], W = s.c.width, H = s.c.height; if (s.kind === 'pfd') drawPFD(s.g, a, W, H); else if (s.kind === 'nd') drawND(s.g, a, W, H); else if (s.kind === 'eng') drawEng(s.g, a, s.n, W, H); else if (s.kind === 'six') drawSix(s.g, a, W, H); else if (s.kind === 'hud') drawHUD(s.g, a, W, H); else if (s.kind === 'radar') drawRadar(s.g, a, W, H); s.t.needsUpdate = true; } full = false;
    },
  };
}
