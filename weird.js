// ALL DRIVE — 이상한 차: six silly cars whose button does something weird.
// 팽이차 keeps spinning, 뒤집개차 flips in the air, 고슴도치차 grows spikes and drops spike traps, 벽돌차 builds walls,
// 고무줄차 turns giant or tiny, 유령차 drives through walls. Models, button descriptors and the ability logic all live here.
import * as THREE from 'three';
import { clamp, lerp, TEX } from './util.js?v=56';
import { std, physPaint, interStub, truckAnim, rbox } from './vehicles4.js?v=56';
import { buildRider, H } from './vehicles2.js?v=56';
import { shared, rod, makeWheel } from './cars.js?v=56';
const { box, V, emissive, finish } = H; const TAU = Math.PI * 2;

// ------------------------------------------------------------------ specs
const base = { v6: true, cat: '이상한', kind: 'kart', engine: '이상한 엔진', hp: 150, torque: 190, mass: 750, drive: 'RWD', top: 130, z100: 7.2,
  gears: [3.1, 2.15, 1.6, 1.25, 1.0], final: 4.3, redline: 7200, idle: 900, grip: 1.15, cgz: 0, hcg: 0.5, curve: 'na', maxSteer: 0.55, susp: { sag: 0.07, travel: 0.14 },
  sound: { type: 'i4', cyl: 4, rough: 0.4, formant: 1.3, turbo: 0, pops: 0.25, sc: 0 }, metal: 0.15, cam: [8.5, 3.4], style: { hlY: 0.8, tlY: 0.75 } };
const shp = (L, W, Hh, wr, zf, zr, track) => ({ L, W, wr, ww: 0.26, zf, zr, track, clear: 0.2, H: Hh });
export const WEIRD_CARS = [
  { ...base, id: 'topcar', weird: 'spin', badge: 'S', name: '팽이차', short: '팽이차', cls: '빙글빙글 팽이', desc: '버튼을 누르면 팽이처럼 빙글빙글 계속 돌면서 달려요', paints: ['#ff3b6b', '#2f7bff', '#ffc400', '#22c55e', '#a855f7'], shape: shp(2.9, 2.9, 2.0, 0.3, 0.75, -0.75, 1.5) },
  { ...base, id: 'flipcar', weird: 'flip', badge: 'F', name: '뒤집개차', short: '뒤집개차', cls: '공중 뒤집기', desc: '버튼을 누르면 펄쩍 뛰어 공중에서 한 바퀴 뒤집기를 해요', paints: ['#ff7a1a', '#38bdf8', '#c9ced6', '#1f2937'], metal: 0.5, shape: shp(3.4, 2.1, 1.4, 0.32, 0.85, -0.85, 1.75) },
  { ...base, id: 'spikecar', weird: 'spike', badge: 'H', name: '고슴도치차', short: '고슴도치차', cls: '가시 뿜뿜', desc: '버튼을 누르면 가시가 쑥 나오고, 뒤에 가시 덫을 떨어뜨려요. 덫을 밟으면 펑! 튀어 올라요', paints: ['#8b5a2b', '#5b6b2f', '#4b5563', '#b45309'], shape: shp(2.7, 2.3, 1.9, 0.35, 0.78, -0.78, 1.6) },
  { ...base, id: 'wallcar', weird: 'wall', badge: 'B', name: '벽돌차', short: '벽돌차', cls: '벽 쌓기 트럭', desc: '버튼을 누르면 차 뒤에 벽돌 벽이 쑥 솟아요. 벽은 10초 뒤에 사라져요', paints: ['#e2b714', '#ef4444', '#3b82f6', '#f97316'], mass: 1400, hp: 190, torque: 320, shape: shp(4.3, 2.05, 2.2, 0.42, 1.25, -1.3, 1.75), cam: [9.5, 3.8] },
  { ...base, id: 'rubbercar', weird: 'size', badge: 'R', name: '고무줄차', short: '고무줄차', cls: '커졌다 작아졌다', desc: '버튼을 누를 때마다 거인처럼 커졌다가, 꼬마처럼 작아졌다가, 원래대로 돌아와요', paints: ['#ff4fa3', '#7ee35a', '#40c4ff', '#ffb02e'], metal: 0, shape: shp(3.1, 2.0, 1.6, 0.36, 0.95, -0.95, 1.6) },
  { ...base, id: 'ghostcar', weird: 'ghost', badge: 'G', name: '유령차', short: '유령차', cls: '벽 통과 유령', desc: '버튼을 누르면 10초 동안 투명해져서 벽도 나무도 건물도 그냥 지나가요', paints: ['#e4e8f2', '#cde4f0', '#ddd3ee'], metal: 0, shape: shp(3.0, 2.1, 2.0, 0.3, 0.85, -0.85, 1.6) },
];
const LABEL = { spin: ['빙글빙글', '그만 돌기'], flip: ['뒤집기'], spike: ['가시'], wall: ['벽 만들기'], size: ['크기 바꾸기'], ghost: ['유령'] };
export function weirdFx(sp) { const l = LABEL[sp.weird]; return { t: 'w' + sp.weird, w: true, l: l[0], l2: l[1] || l[0] }; }

// ------------------------------------------------------------------ shared parts
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c, rep = [1, 1]) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; return t; }
const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
let BRICK = null; function brickTex() { if (BRICK) return BRICK; const c = canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#e9dccb'; g.fillRect(0, 0, 256, 256); const r = rnd(9);
  for (let row = 0; row < 8; row++) for (let k = -1; k < 4; k++) { const x = k * 64 + (row % 2) * 32 + 3, y = row * 32 + 3; const v = 150 + r() * 50; g.fillStyle = `rgb(${v + 40},${v * 0.45 | 0},${v * 0.3 | 0})`; g.fillRect(x, y, 58, 26); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x, y + 20, 58, 6); }
  return (BRICK = ctex(c)); }
function stripeTex() { // spiral candy stripes: light and mid tones, tinted by the paint colour
  const c = canvas(512, 256), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 256);
  for (let k = -6; k < 14; k++) { g.fillStyle = '#7d7d7d'; g.beginPath(); g.moveTo(k * 64, 256); g.lineTo(k * 64 + 30, 256); g.lineTo(k * 64 + 158, 0); g.lineTo(k * 64 + 128, 0); g.closePath(); g.fill();
    g.fillStyle = '#d9d9d9'; g.beginPath(); g.moveTo(k * 64 + 30, 256); g.lineTo(k * 64 + 34, 256); g.lineTo(k * 64 + 162, 0); g.lineTo(k * 64 + 158, 0); g.closePath(); g.fill(); }
  return ctex(c, [3, 1]); }
let FUR = null; function furTex() { if (FUR) return FUR; const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = '#cfc6b8'; g.fillRect(0, 0, 512, 512); const r = rnd(3); g.lineCap = 'round';
  for (let i = 0; i < 11000; i++) { const x = r() * 512, y = r() * 512, l = 5 + r() * 10, a = Math.PI / 2 + (r() - 0.5) * 0.7, v = 140 + r() * 115 | 0; g.strokeStyle = `rgb(${v},${v * 0.94 | 0},${v * 0.86 | 0})`; g.lineWidth = 1 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return (FUR = ctex(c, [3, 2])); }
let WOOD = null; function woodTex() { if (WOOD) return WOOD; const c = canvas(128, 512), g = c.getContext('2d'); g.fillStyle = '#8a5530'; g.fillRect(0, 0, 128, 512); const r = rnd(21);
  for (let i = 0; i < 70; i++) { const x0 = r() * 128, v = r(); g.strokeStyle = v < 0.5 ? `rgba(60,30,12,${0.15 + r() * 0.3})` : `rgba(200,140,90,${0.1 + r() * 0.2})`; g.lineWidth = 0.6 + r() * 2.2; g.beginPath(); for (let y = 0; y <= 512; y += 16) g.lineTo(x0 + Math.sin(y * 0.02 + i) * 3 + Math.sin(y * 0.005 + i * 3) * 6, y); g.stroke(); }
  return (WOOD = ctex(c)); }
function decalTex(draw, w = 256, h = 256) { const c = canvas(w, h), g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function flipArrowTex() { return decalTex((g, w) => { g.translate(w / 2, w / 2); g.lineWidth = 26; g.strokeStyle = '#ffd400'; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 80, -0.3, Math.PI * 1.45); g.stroke();
  g.fillStyle = '#ffd400'; g.beginPath(); const a = -0.3; g.moveTo(Math.cos(a) * 80 + 30, Math.sin(a) * 80 + 4); g.lineTo(Math.cos(a) * 80 - 34, Math.sin(a) * 80 + 4); g.lineTo(Math.cos(a) * 80, Math.sin(a) * 80 - 44); g.closePath(); g.fill(); }); }
const CHROME = () => shared().chrome;
function lamp(body, p, r, mat, yaw = 0, pitch = 0) { // chrome bezel, deep housing, reflector and a glowing lens
  const g = new THREE.Group(); g.position.copy(p); g.rotation.set(pitch, yaw, 0, 'YXZ'); body.add(g);
  const bez = new THREE.Mesh(new THREE.TorusGeometry(r * 1.06, r * 0.16, 8, 28), CHROME()); g.add(bez);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 0.75, r * 0.7, 24, 1, true), std({ color: 0x121314, roughness: 0.6, side: THREE.DoubleSide })); cup.rotation.x = Math.PI / 2; cup.position.z = -r * 0.35; g.add(cup);
  const refl = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 24), CHROME()); refl.position.z = -r * 0.25; g.add(refl);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), mat); lens.scale.set(0.96, 0.96, 0.32); g.add(lens);
  return g;
}
function wheelsFor(body, spec, o = {}) { // real car wheels: moulded tyre, alloy face, brake disc and caliper
  const S = spec.shape; const rimMat = new THREE.MeshPhysicalMaterial({ color: o.rim ?? 0xdfe3e8, metalness: o.rimMetal ?? 0.9, roughness: 0.22, clearcoat: 0.6 }); const calMat = std({ color: o.cal ?? 0xd61f1f, roughness: 0.4, metalness: 0.3 });
  const proto = makeWheel({ id: 'weird', shape: S, style: { rim: o.design || '5', rimFrac: o.rimFrac ?? 0.62, lugs: !!o.lugs, whitewall: !!o.whitewall } }, rimMat, calMat, false); const out = [];
  for (const [z, front] of [[S.zf, true], [S.zr, false]]) for (const s of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(s * S.track / 2, S.wr, z); body.add(piv); const side = new THREE.Group(); side.rotation.y = s > 0 ? 0 : Math.PI; piv.add(side);
    const spin = proto.spin.clone(); side.add(spin); side.add(proto.cal.clone()); out.push({ piv, spin, front, R: S.wr, flip: s > 0 ? 1 : -1 });
  }
  return out;
}
function turnWheels(wheels, v) { for (let i = 0; i < wheels.length; i++) { const w = wheels[i], pw = (v.wheels && v.wheels[i]) || { rot: 0, susp: 0 }; w.piv.position.y = w.R - clamp(pw.susp || 0, -0.1, 0.2); w.piv.rotation.y = w.front ? v.steerAngle || 0 : 0; w.spin.rotation.x = (pw.rot || 0) * w.flip; } }
function chassis(body, o) { // go-kart tube frame, floor pan, bent bumpers
  const { z0, z1, hw, y } = o; const steel = o.steel || std({ color: 0x2a2c30, metalness: 0.7, roughness: 0.35 });
  for (const s of [1, -1]) body.add(rod(V(s * hw, y, z0), V(s * hw, y, z1), 0.028, steel, 10));
  for (const z of [z0, (z0 + z1) / 2, z1]) body.add(rod(V(-hw, y, z), V(hw, y, z), 0.024, steel, 10));
  const pan = box(hw * 2, 0.012, z1 - z0, std({ map: TEX.carbon(), roughness: 0.4, metalness: 0.2 })); pan.position.set(0, y - 0.03, (z0 + z1) / 2); body.add(pan);
  const bump = (z, dz) => body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-hw * 0.9, y, z), V(-hw * 0.75, y + 0.06, z + dz), V(hw * 0.75, y + 0.06, z + dz), V(hw * 0.9, y, z)]), 24, 0.03, 8), steel));
  if (o.front !== false) bump(z1, 0.24); if (o.rear !== false) bump(z0, -0.22);
  return steel;
}
function kartWheel(body, p, tilt, col = 0x141516) { // small racing wheel with grips; returns the grip points for the hands
  const g = new THREE.Group(); g.position.copy(p); g.rotation.x = tilt; body.add(g); const m = std({ color: col, roughness: 0.55 }), alu = std({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 10, 36), m); g.add(ring);
  for (const s of [1, -1]) { const gr = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.11, 4, 10), m); gr.position.set(s * 0.16, 0, 0); g.add(gr); const sp = box(0.14, 0.03, 0.012, alu); sp.position.set(s * 0.08, 0, 0); g.add(sp); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), alu); hub.rotation.x = Math.PI / 2; g.add(hub);
  const grips = [1, -1].map(s => { const o = new THREE.Object3D(); o.position.set(s * 0.16, 0, 0); g.add(o); return o; });
  return { g, grips };
}
function bucket(body, p, hex = '#1b1c1e', w = 0.46) { // racing bucket seat with bolsters and a headrest
  const m = std({ map: TEX.leather(hex, '#777'), roughness: 0.7 }); const g = new THREE.Group(); g.position.copy(p); body.add(g);
  const base = rbox(w, 0.1, 0.46, 0.04, m); g.add(base); const back = rbox(w, 0.6, 0.1, 0.04, m); back.position.set(0, 0.3, -0.24); back.rotation.x = -0.22; g.add(back);
  for (const s of [1, -1]) { const b = rbox(0.07, 0.42, 0.34, 0.03, m); b.position.set(s * (w / 2), 0.2, -0.13); b.rotation.x = -0.15; g.add(b); }
  const hr = rbox(w * 0.6, 0.18, 0.1, 0.04, m); hr.position.set(0, 0.66, -0.31); hr.rotation.x = -0.22; g.add(hr); return g;
}
function riderOn(body, opt, spec, kind = 'moto') { return buildRider(kind === 'hardhat' ? { suit: 0xf28c28, suit2: 0x2f3a4a, helmet: 0xf2c200, kind: 'cyclist' } : { suit: 0x22262b, suit2: new THREE.Color(opt.paint || spec.paints[0]).getHex(), helmet: opt.paint || spec.paints[0], kind }); }
function poseSeated(rider, body, root, grips, q) { root.updateMatrixWorld(true); const hands = grips.map(g => body.worldToLocal(g.getWorldPosition(V(0, 0, 0)))); rider.pose({ hip: q.hip, neck: q.neck, hands, feet: q.feet, kneeOut: q.kneeOut ?? 0.3, headPitch: q.headPitch ?? 0.05 }); }
function headTailMats() { return { head: emissive(0xfff4e0, 1.1), tail: emissive(0xff1a1a, 0.3) }; }
// every weird car: root (placed by physics) > pivot (spins and flips about the middle of the car) > body
function frame(spec, h0) { const root = new THREE.Group(), pivot = new THREE.Group(), body = new THREE.Group(); pivot.position.y = h0; body.position.y = -h0; root.add(pivot); pivot.add(body); return { root, pivot, body }; }

// ------------------------------------------------------------------ 팽이차: a candy-striped spinning top with a gold rim and a ring of rainbow lights
function buildTop(spec, opt) {
  const { root, pivot, body } = frame(spec, 0.95); const lampGroups = []; const L = headTailMats();
  const paint = physPaint(spec, opt, { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.15, map: stripeTex() });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xffc23a, metalness: 1, roughness: 0.16, clearcoat: 0.6 }); const leather = std({ map: TEX.leather('#17181a', '#9a8a55'), roughness: 0.65 });
  const prof = [[0.02, 0.2], [0.14, 0.24], [0.4, 0.4], [0.74, 0.58], [1.05, 0.69], [1.3, 0.77], [1.47, 0.85], [1.545, 0.93], [1.52, 1.01], [1.42, 1.09], [1.2, 1.18], [0.92, 1.25], [0.72, 1.29], [0.64, 1.31]];
  const pts = new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(64);
  const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 80), paint); shell.castShadow = true; body.add(shell);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 16), CHROME()); tip.rotation.x = Math.PI; tip.position.y = 0.15; body.add(tip);
  // gold equator with grooves and studs
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.548, 0.06, 14, 120), gold); band.rotation.x = Math.PI / 2; band.position.y = 0.93; body.add(band);
  for (const [y, r] of [[0.855, 1.47], [1.005, 1.52]]) { const gr = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 120), std({ color: 0x1a1a1c, roughness: 0.4 })); gr.rotation.x = Math.PI / 2; gr.position.y = y; body.add(gr); }
  const studG = new THREE.SphereGeometry(0.03, 10, 8); const studs = new THREE.InstancedMesh(studG, CHROME(), 48); const mm = new THREE.Matrix4();
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; mm.makeTranslation(Math.sin(a) * 1.6, 0.93, Math.cos(a) * 1.6); studs.setMatrixAt(i, mm); } body.add(studs);
  // rainbow light ring (chases round when the top is spinning)
  const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 36); const col = new THREE.Color();
  for (let i = 0; i < 36; i++) { const a = (i + 0.5) / 36 * TAU; mm.makeTranslation(Math.sin(a) * 1.44, 1.095, Math.cos(a) * 1.44); leds.setMatrixAt(i, mm); leds.setColorAt(i, col.setHSL(i / 36, 1, 0.6)); } body.add(leds);
  // cockpit: padded rim, deep well, seat, wheel and a little gauge
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.075, 14, 64), leather); rim.rotation.x = Math.PI / 2; rim.position.y = 1.32; body.add(rim);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.55, 0.46, 48, 1, true), std({ color: 0x1c1d20, roughness: 0.9, side: THREE.BackSide })); well.position.y = 1.08; body.add(well);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.56, 40), std({ map: TEX.carbon(), roughness: 0.5 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.86; body.add(floor);
  bucket(body, V(0, 0.93, -0.18), '#1b1c1e', 0.44);
  const col2 = rod(V(0, 0.9, 0.5), V(0, 1.28, 0.36), 0.025, std({ color: 0x2a2c30, metalness: 0.7, roughness: 0.3 })); body.add(col2); const sw = kartWheel(body, V(0, 1.3, 0.35), -1.05);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 20), gold); pod.rotation.x = -(Math.PI / 2 - 0.5); pod.position.set(0, 1.38, 0.58); body.add(pod);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.058, 20), new THREE.MeshBasicMaterial({ map: decalTex((g) => { g.fillStyle = '#101216'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 46, 2.4, 7.0); g.stroke(); g.strokeStyle = '#ff3b30'; g.lineWidth = 8; g.beginPath(); g.moveTo(64, 64); g.lineTo(100, 34); g.stroke(); }, 128, 128), toneMapped: false }));
  face.position.set(0, 1.392, 0.557); face.rotation.set(0.5, Math.PI, 0); body.add(face);
  // handle spindle behind the driver: chrome rod, knurled grip, glossy red knob
  body.add(rod(V(0, 1.25, -0.82), V(0, 2.02, -0.82), 0.035, CHROME(), 14)); for (let i = 0; i < 9; i++) { const k = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 6, 18), std({ color: 0x1a1b1d, roughness: 0.5 })); k.rotation.x = Math.PI / 2; k.position.set(0, 1.55 + i * 0.045, -0.82); body.add(k); }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0xff2a2a, roughness: 0.12, clearcoat: 1 })); knob.position.set(0, 2.1, -0.82); body.add(knob);
  // lights in the skirt
  for (const s of [1, -1]) { const a = s * 0.34; const p = V(Math.sin(a) * 1.42, 0.82, Math.cos(a) * 1.42); lampGroups.push({ g: lamp(body, p, 0.1, L.head, a, -0.12), mats: [L.head], kind: 'head', c: p });
    const t = rbox(0.28, 0.07, 0.05, 0.02, L.tail); const at = Math.PI + s * 0.3; t.position.set(Math.sin(at) * 1.42, 0.86, Math.cos(at) * 1.42); t.rotation.y = at; body.add(t); lampGroups.push({ g: t, mats: [L.tail], kind: 'tail', c: t.position.clone() }); }
  chassis(body, { z0: -0.85, z1: 0.85, hw: 0.5, y: 0.3, front: false, rear: false });
  const wheels = wheelsFor(body, spec, { design: '10', rim: 0xffd25a, cal: 0x1d4ed8 });
  const rider = riderOn(body, opt, spec); body.add(rider.group);
  let hue = 0;
  return { root, pivot, body, paint, lampGroups, wheels, lamps: L, rider, steer: sw.g, eye: V(0, 1.8, -0.05),
    pose: () => poseSeated(rider, body, root, sw.grips, { hip: V(0, 1.03, -0.12), neck: V(0, 1.58, -0.04), feet: [V(0.17, 0.92, 0.42), V(-0.17, 0.92, 0.42)], kneeOut: 0.35 }),
    tick(dt, v, car) { hue = (hue + dt * (car.wSpin ? 1.4 : 0.15)) % 1; for (let i = 0; i < 36; i++) leds.setColorAt(i, col.setHSL((i / 36 + hue) % 1, 1, 0.6)); leds.instanceColor.needsUpdate = true; } };
}

// ------------------------------------------------------------------ 뒤집개차: a go-kart wearing a giant steel spatula, with a wooden handle for a tail
function buildFlip(spec, opt) {
  const { root, pivot, body } = frame(spec, 0.75); const lampGroups = []; const L = headTailMats();
  const paint = physPaint(spec, opt, { roughness: 0.25, clearcoat: 1, metalness: 0.35 });
  const blade = new THREE.MeshPhysicalMaterial({ color: 0xe4e8ee, metalness: 1, roughness: 0.3, map: TEX.brushed(), clearcoat: 0.35 }); const brass = std({ color: 0xc9973a, metalness: 1, roughness: 0.28 });
  // the blade: rounded trapezoid with four slots, lip bent up at the front
  const sh = new THREE.Shape(); const bw = 0.6, fw = 0.98, zb = -0.28, zf = 1.78, rc = 0.3;
  sh.moveTo(-bw, zb); sh.lineTo(bw, zb); sh.lineTo(fw, zf - rc); sh.quadraticCurveTo(fw, zf, fw - rc, zf); sh.lineTo(-fw + rc, zf); sh.quadraticCurveTo(-fw, zf, -fw, zf - rc); sh.lineTo(-bw, zb);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) { const w = 0.045, z0 = 0.55, z1 = 1.48; const hp = new THREE.Path(); hp.moveTo(x - w, z0); hp.lineTo(x - w, z1); hp.absarc(x, z1, w, Math.PI, 0, true); hp.lineTo(x + w, z0); hp.absarc(x, z0, w, 0, Math.PI, true); sh.holes.push(hp); }
  const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.014, bevelSegments: 2, curveSegments: 18 }); bg.rotateX(Math.PI / 2); bg.translate(0, 0.78, 0);
  { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > 1.4) p.setY(i, p.getY(i) + ((z - 1.4) / 0.4) ** 2 * 0.13); } bg.computeVertexNormals(); }
  const bm = new THREE.Mesh(bg, blade); bm.castShadow = true; body.add(bm);
  // neck and handle
  const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.77, -0.2), V(0, 0.79, -0.5), V(0, 0.93, -0.86), V(0, 1.1, -1.16)]), 30, 0.05, 12), blade); body.add(neck);
  const plate = rbox(0.4, 0.025, 0.26, 0.01, blade); plate.position.set(0, 0.79, -0.3); body.add(plate); for (const s of [1, -1]) { const rv = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), brass); rv.position.set(s * 0.12, 0.805, -0.3); body.add(rv); }
  const a = V(0, 1.1, -1.16), b = V(0, 1.42, -2.6), dir = b.clone().sub(a).normalize(), len = a.distanceTo(b);
  const hp = []; for (let i = 0; i <= 24; i++) { const u = i / 24; hp.push(new THREE.Vector2(0.062 + 0.026 * Math.sin(u * Math.PI) - (u > 0.94 ? (u - 0.94) * 0.9 : 0), u * len)); }
  const handle = new THREE.Mesh(new THREE.LatheGeometry(hp, 28), std({ map: woodTex(), roughness: 0.55 })); handle.position.copy(a); handle.quaternion.setFromUnitVectors(V(0, 1, 0), dir); body.add(handle);
  const fer = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 24), brass); fer.position.copy(a).addScaledVector(dir, 0.06); fer.quaternion.copy(handle.quaternion); body.add(fer);
  for (const s of [1, -1]) { const rv = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), brass); rv.position.copy(fer.position).add(V(s * 0.07, 0, 0)); body.add(rv); }
  for (const [x, z] of [[0.42, 1.1], [-0.42, 1.1], [0.42, -0.1], [-0.42, -0.1]]) body.add(rod(V(x, 0.3, z), V(x * 1.1, 0.74, z + 0.05), 0.02, std({ color: 0x2a2c30, metalness: 0.7, roughness: 0.35 })));
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 24), brass); loop.position.copy(b).addScaledVector(dir, 0.04); loop.quaternion.setFromUnitVectors(V(0, 0, 1), V(1, 0, 0)); body.add(loop);
  // kart underneath: frame, side pods with flip arrows, nose, engine and exhaust
  chassis(body, { z0: -1.2, z1: 1.25, hw: 0.5, y: 0.27 });
  const arrow = new THREE.MeshBasicMaterial({ map: flipArrowTex(), transparent: true, depthWrite: false });
  for (const s of [1, -1]) { const pod = rbox(0.3, 0.26, 1.0, 0.11, paint); pod.position.set(s * 0.62, 0.4, 0); body.add(pod); const d = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), arrow); d.position.set(s * 0.775, 0.42, 0); d.rotation.y = s * Math.PI / 2; body.add(d); }
  const nose = rbox(0.95, 0.2, 0.42, 0.09, paint); nose.position.set(0, 0.48, 1.38); body.add(nose);
  const eng = rbox(0.36, 0.28, 0.34, 0.04, std({ color: 0x2b2d31, metalness: 0.6, roughness: 0.4 })); eng.position.set(0.22, 0.48, -0.92); body.add(eng);
  for (let i = 0; i < 5; i++) { const f = box(0.4, 0.015, 0.36, std({ color: 0x9a9da2, metalness: 0.8, roughness: 0.35 })); f.position.set(0.22, 0.58 + i * 0.03, -0.92); body.add(f); }
  body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.22, 0.42, -1.08), V(0.0, 0.4, -1.25), V(-0.35, 0.46, -1.32), V(-0.45, 0.52, -1.42)]), 24, 0.04, 10), CHROME()));
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.14, 16, 1, true), CHROME()); tip.rotation.x = Math.PI / 2; tip.position.set(-0.46, 0.53, -1.48); body.add(tip);
  // seat with harness, steering
  const seat = bucket(body, V(0, 0.84, 0.0), '#1a1b1d', 0.46); for (const s of [1, -1]) { const st = box(0.05, 0.5, 0.012, paint); st.position.set(s * 0.1, 0.28, -0.17); st.rotation.x = -0.22; seat.add(st); }
  body.add(rod(V(0, 0.82, 0.78), V(0, 1.04, 0.5), 0.022, std({ color: 0x2a2c30, metalness: 0.7, roughness: 0.3 }))); const sw = kartWheel(body, V(0, 1.06, 0.48), -1.0);
  for (const s of [1, -1]) { const p = V(s * 0.36, 0.5, 1.6); lampGroups.push({ g: lamp(body, p, 0.065, L.head), mats: [L.head], kind: 'head', c: p }); const t = rbox(0.14, 0.06, 0.04, 0.015, L.tail); t.position.set(s * 0.3, 0.36, -1.44); body.add(t); lampGroups.push({ g: t, mats: [L.tail], kind: 'tail', c: t.position.clone() }); }
  const wheels = wheelsFor(body, spec, { design: 'y', rim: 0x22252a, cal: 0xffc400 });
  const rider = riderOn(body, opt, spec); body.add(rider.group);
  return { root, pivot, body, paint, lampGroups, wheels, lamps: L, rider, steer: sw.g, eye: V(0, 1.58, 0.06),
    pose: () => poseSeated(rider, body, root, sw.grips, { hip: V(0, 0.98, 0.04), neck: V(0, 1.52, 0.12), feet: [V(0.17, 0.82, 0.86), V(-0.17, 0.82, 0.86)], kneeOut: 0.3 }) };
}

// ------------------------------------------------------------------ 고슴도치차: a round furry hedgehog with a shiny nose; its two-tone spikes grow long on the button
function buildSpike(spec, opt) {
  const { root, pivot, body } = frame(spec, 1.0); const lampGroups = []; const L = headTailMats();
  const paint = physPaint(spec, opt, { map: furTex(), bumpMap: furTex(), bumpScale: 2.5, roughness: 0.88, metalness: 0, clearcoat: 0 });
  const cream = std({ color: 0xf3dcb6, map: furTex(), bumpMap: furTex(), bumpScale: 1.5, roughness: 0.9 }); const gloss = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 });
  const BX = 1.02, BY = 0.8, BZ = 1.15, CY = 1.02;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 36), paint); ball.scale.set(BX, BY, BZ); ball.position.y = CY; ball.castShadow = true; body.add(ball);
  const facePl = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), cream); facePl.scale.set(0.74, 0.62, 0.42); facePl.position.set(0, 1.0, 0.86); body.add(facePl);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), cream); belly.scale.set(0.8, 0.5, 0.9); belly.position.set(0, 0.62, 0.2); body.add(belly);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), cream); snout.scale.set(0.42, 0.36, 0.55); snout.position.set(0, 0.9, 1.18); body.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), gloss); nose.scale.set(1.15, 0.9, 1); nose.position.set(0, 0.96, 1.71); body.add(nose);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), shine); hl.position.set(0.035, 1.01, 1.8); body.add(hl);
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 28, 20), gloss); eye.scale.set(0.95, 1.15, 0.7); eye.position.set(s * 0.3, 1.22, 1.17); body.add(eye);
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), shine); c1.position.set(s * 0.3 + 0.04, 1.29, 1.25); body.add(c1); const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), shine); c2.position.set(s * 0.3 - 0.035, 1.17, 1.255); body.add(c2);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI * 0.7), std({ color: 0x3a2616, roughness: 0.6 })); lid.position.set(s * 0.3, 1.25, 1.21); lid.rotation.z = Math.PI * 0.15; body.add(lid);
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), new THREE.MeshBasicMaterial({ color: 0xff7c9c, transparent: true, opacity: 0.5, depthWrite: false })); blush.scale.y = 0.6; blush.position.set(s * 0.5, 1.03, 1.06); blush.rotation.y = s * 0.75; body.add(blush);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), cream); ear.scale.set(1, 1, 0.45); ear.position.set(s * 0.52, 1.58, 0.68); ear.rotation.y = s * 0.4; body.add(ear);
    const inEar = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), std({ color: 0xf2a0a8, roughness: 0.7 })); inEar.scale.set(1, 1, 0.3); inEar.position.set(s * 0.53, 1.58, 0.74); inEar.rotation.y = s * 0.4; body.add(inEar);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.014, 6, 18, Math.PI), std({ color: 0x3a1a12, roughness: 0.5 })); mouth.rotation.z = Math.PI; mouth.position.set(0, 0.83, 1.6); mouth.rotation.x = -0.35; body.add(mouth);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 14), paint); tail.rotation.x = -Math.PI / 2 - 0.4; tail.position.set(0, 0.95, -1.18); body.add(tail);
  // two-tone spikes (dark base, pale tip) spread over the back, combed slightly backwards
  const cg = new THREE.ConeGeometry(0.07, 0.5, 7, 4); cg.translate(0, 0.25, 0); { const p = cg.attributes.position, cols = []; const dk = new THREE.Color(0x2e1d10), lt = new THREE.Color(0xf4e6cc), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 0.5; c.copy(dk).lerp(lt, clamp((t - 0.55) / 0.3, 0, 1)); cols.push(c.r, c.g, c.b); } cg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); }
  const dirs = []; const N = 260; for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, rr = Math.sqrt(1 - y * y), ph = i * 2.39996; const n = V(Math.cos(ph) * rr, y, Math.sin(ph) * rr); if (n.y < -0.18) continue; if (n.z > 0.42 && n.y < 0.62) continue; if (n.z > 0.2 && n.y < 0.2) continue; dirs.push(n); }
  const spikes = new THREE.InstancedMesh(cg, std({ vertexColors: true, roughness: 0.5 }), dirs.length); spikes.castShadow = true; spikes.position.y = CY; body.add(spikes);
  const base = dirs.map(n => { const p = V(n.x * BX * 0.94, n.y * BY * 0.94, n.z * BZ * 0.94); const d = V(n.x / BX, n.y / BY, n.z / BZ).normalize(); d.z -= 0.38; d.y += 0.05; d.normalize(); return { p, q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d) }; });
  const mm = new THREE.Matrix4(), sc = new THREE.Vector3(); spikes.userData.grow = (k) => { for (let i = 0; i < base.length; i++) { sc.set(0.6 + k * 0.35, k, 0.6 + k * 0.35); mm.compose(base[i].p, base[i].q, sc); spikes.setMatrixAt(i, mm); } spikes.instanceMatrix.needsUpdate = true; }; spikes.userData.grow(0.45);
  // little paws hugging the wheels
  for (const z of [spec.shape.zf, spec.shape.zr]) for (const s of [1, -1]) { const paw = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), cream); paw.scale.set(0.16, 0.1, 0.26); paw.position.set(s * 0.74, 0.74, z); body.add(paw); }
  for (const s of [1, -1]) { const p = V(s * 0.4, 0.66, 1.08); lampGroups.push({ g: lamp(body, p, 0.06, L.head, s * 0.35), mats: [L.head], kind: 'head', c: p }); }
  const tl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), L.tail); tl.position.set(0, 0.86, -1.15); body.add(tl); lampGroups.push({ g: tl, mats: [L.tail], kind: 'tail', c: tl.position.clone() });
  const wheels = wheelsFor(body, spec, { design: 'beadlock', rim: 0x3a3d42, lugs: true, cal: 0xff7a1a, rimFrac: 0.56 });
  return { root, pivot, body, paint, lampGroups, wheels, lamps: L, spikes, steer: new THREE.Group(), eye: V(0, 1.95, 0.5) };
}

// ------------------------------------------------------------------ 벽돌차: a little cab-over truck carrying pallets of bricks, with a folding crane
function buildWall(spec, opt) {
  const { root, pivot, body } = frame(spec, 1.1); const lampGroups = []; const L = headTailMats(); const M = shared();
  const paint = physPaint(spec, opt, { roughness: 0.28, clearcoat: 0.9 }); const steel = std({ color: 0x3a3d42, metalness: 0.6, roughness: 0.45 }), black = std({ color: 0x141516, roughness: 0.6 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1b2836, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  // cab shell with real window openings
  const cab = H.loft([[0.98, 0.95, 0.9, 2.08, 3.6], [1.08, 0.97, 0.88, 2.12, 3.6], [1.8, 0.97, 0.88, 2.12, 3.6], [2.08, 0.95, 0.9, 2.02, 3.2], [2.17, 0.9, 0.92, 1.55, 2.8]]);
  const tW = 0.8; const SH = [[0, 1, 0, 0.26], [0, 1, 0.74, 1], [0, tW, 0.355, 0.645], [tW, 0.97, 0.355, 0.372], [tW, 0.97, 0.628, 0.645], [0, 0.32, 0.26, 0.355], [0, 0.32, 0.645, 0.74], [0.9, 0.97, 0.26, 0.355], [0.9, 0.97, 0.645, 0.74], [0.97, 1, 0.26, 0.74]];
  const lining = std({ color: 0x3a3d42, roughness: 0.85, side: THREE.BackSide });
  for (const [t0, t1, a0, a1] of SH) { const m = new THREE.Mesh(cab.patch(t0, t1, a0, a1, Math.max(4, Math.round((t1 - t0) * 30)), Math.max(3, Math.round((a1 - a0) * 44))), paint); m.castShadow = true; body.add(m); const lm = new THREE.Mesh(m.geometry, lining); lm.scale.set(0.985, 0.995, 0.995); body.add(lm); }
  for (const [a0, a1] of [[0.26, 0.355], [0.645, 0.74]]) body.add(new THREE.Mesh(cab.patch(0.32, 0.9, a0, a1, 12, 6), glass)); body.add(new THREE.Mesh(cab.patch(tW, 0.97, 0.372, 0.628, 8, 12), glass));
  // face: grille, round lights, indicators, bumper, plate, lower panel
  const lower = rbox(1.9, 0.3, 0.32, 0.08, paint); lower.position.set(0, 0.8, 2.02); body.add(lower);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.24), M.grille); gr.position.set(0, 1.12, 2.19); body.add(gr); const grf = rbox(0.96, 0.3, 0.04, 0.03, CHROME()); grf.position.set(0, 1.12, 2.17); body.add(grf);
  for (const s of [1, -1]) { const p = V(s * 0.66, 1.13, 2.17); lampGroups.push({ g: lamp(body, p, 0.11, L.head), mats: [L.head], kind: 'head', c: p }); const ind = rbox(0.14, 0.07, 0.04, 0.02, emissive(0xffa020, 0.5)); ind.position.set(s * 0.8, 0.93, 2.19); body.add(ind); }
  const bump = rbox(1.98, 0.16, 0.2, 0.06, std({ color: 0xd8dbe0, metalness: 0.9, roughness: 0.25 })); bump.position.set(0, 0.62, 2.18); body.add(bump);
  const plt = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.12), M.plateR); plt.position.set(0, 0.62, 2.285); body.add(plt);
  for (const s of [1, -1]) { body.add(rod(V(s * 0.95, 1.62, 1.98), V(s * 1.18, 1.56, 1.9), 0.015, black)); const mr = rbox(0.07, 0.24, 0.15, 0.03, black); mr.position.set(s * 1.2, 1.5, 1.88); body.add(mr); const mg = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.2), M.mirror); mg.position.set(s * 1.2, 1.5, 1.8); mg.rotation.y = Math.PI; body.add(mg);
    body.add(rod(V(s * 0.05, 1.77, 2.12), V(s * 0.6, 2.03, 1.98), 0.008, black)); }
  for (const s of [1, -1]) { const fl = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 8, 24, Math.PI), black); fl.rotation.y = Math.PI / 2; fl.position.set(s * 0.92, 0.42, spec.shape.zf); body.add(fl); const step = rbox(0.18, 0.05, 0.36, 0.02, CHROME()); step.position.set(s * 0.94, 0.5, 0.78); body.add(step); }
  // roof beacon
  const bb = rbox(0.34, 0.06, 0.2, 0.02, black); bb.position.set(0, 2.16, 1.45); body.add(bb); const bcn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 18), emissive(0xffa020, 0.9)); bcn.position.set(0, 2.26, 1.45); body.add(bcn);
  // interior
  const dash = rbox(1.7, 0.24, 0.32, 0.05, M.dash); dash.position.set(0, 1.38, 1.96); body.add(dash);
  const lm = std({ map: TEX.leather('#3a3d42', '#999'), roughness: 0.7 }); const bench = rbox(1.6, 0.16, 0.5, 0.05, lm); bench.position.set(0, 0.98, 1.28); body.add(bench); const bk = rbox(1.6, 0.6, 0.12, 0.05, lm); bk.position.set(0, 1.32, 1.06); bk.rotation.x = -0.12; body.add(bk);
  body.add(rod(V(0.42, 1.3, 1.95), V(0.42, 1.5, 1.72), 0.025, black)); const swg = new THREE.Group(); swg.position.set(0.42, 1.5, 1.7); swg.rotation.x = -0.95; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 10, 36), black)); for (const a of [0, 2.1, 4.2]) { const sp = box(0.025, 0.17, 0.015, black); sp.position.set(Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0); sp.rotation.z = -a; swg.add(sp); }
  const grips = [1, -1].map(s => { const o = new THREE.Object3D(); o.position.set(s * 0.18, -0.03, 0); swg.add(o); return o; });
  // frame, tank, bed with drop sides and tail lights
  for (const s of [1, -1]) { const r = box(0.12, 0.18, 4.0, steel); r.position.set(s * 0.45, 0.66, -0.05); body.add(r); }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.7, 20), std({ color: 0xc9ccd1, metalness: 0.85, roughness: 0.3 })); tank.rotation.x = Math.PI / 2; tank.position.set(0.72, 0.58, -0.3); body.add(tank);
  const floor = box(1.98, 0.08, 2.95, std({ map: TEX.brushed(), color: 0x9a9da2, metalness: 0.7, roughness: 0.45 })); floor.position.set(0, 0.95, -0.62); body.add(floor);
  for (const s of [1, -1]) { const side = rbox(0.05, 0.36, 2.95, 0.015, paint); side.position.set(s * 0.97, 1.17, -0.62); body.add(side); for (let i = 0; i < 6; i++) { const rib = box(0.02, 0.32, 0.04, paint); rib.position.set(s * 1.0, 1.17, -2.0 + i * 0.55); body.add(rib); } }
  const tg = rbox(1.98, 0.36, 0.05, 0.015, paint); tg.position.set(0, 1.17, -2.08); body.add(tg); const head = rbox(1.98, 0.75, 0.06, 0.015, steel); head.position.set(0, 1.35, 0.86); body.add(head);
  for (let i = 0; i < 4; i++) body.add(rod(V(-0.95, 1.4 + i * 0.12, 0.88), V(0.95, 1.4 + i * 0.12, 0.88), 0.012, steel));
  for (const s of [1, -1]) { const t = rbox(0.26, 0.12, 0.05, 0.02, L.tail); t.position.set(s * 0.72, 1.12, -2.12); body.add(t); lampGroups.push({ g: t, mats: [L.tail], kind: 'tail', c: t.position.clone() }); const mf = box(0.3, 0.32, 0.02, black); mf.position.set(s * 0.88, 0.3, spec.shape.zr - 0.5); body.add(mf);
    const rf = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 8, 24, Math.PI), black); rf.rotation.y = Math.PI / 2; rf.position.set(s * 0.92, 0.42, spec.shape.zr); body.add(rf); }
  // two pallets of bricks, staggered rows, strapped down
  const wood = std({ map: woodTex(), roughness: 0.7 }); const strap = std({ color: 0xffc400, roughness: 0.6 }); const brickG = new THREE.BoxGeometry(0.235, 0.075, 0.112); const bricks = new THREE.InstancedMesh(brickG, std({ color: 0xffffff, roughness: 0.85 }), 2 * 6 * 5 * 8); bricks.castShadow = true;
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), r = rnd(7); let n = 0;
  for (const pz of [-0.18, -1.35]) {
    for (const x of [-0.6, 0, 0.6]) { const run = box(0.1, 0.08, 1.0, wood); run.position.set(x, 1.03, pz); body.add(run); } for (let i = 0; i < 6; i++) { const bd = box(1.32, 0.022, 0.13, wood); bd.position.set(0, 1.08, pz - 0.42 + i * 0.168); body.add(bd); }
    for (let ly = 0; ly < 6; ly++) for (let ix = 0; ix < 5; ix++) for (let iz = 0; iz < 8; iz++) { const off = ly % 2 ? 0.06 : -0.06; const x = -0.5 + ix * 0.25 + off, z = pz - 0.42 + iz * 0.12; mm.compose(V(x, 1.135 + ly * 0.08, z), q, V(1, 1, 1)); bricks.setMatrixAt(n, mm); const v = 0.75 + r() * 0.3; bricks.setColorAt(n, c.setRGB(0.72 * v, 0.27 * v, 0.17 * v)); n++; }
    for (const s of [-0.25, 0.25]) { const top = box(1.42, 0.012, 0.05, strap); top.position.set(0, 1.585, pz + s); body.add(top); for (const x of [1, -1]) { const sd = box(0.012, 0.5, 0.05, strap); sd.position.set(x * 0.705, 1.335, pz + s); body.add(sd); } }
  }
  bricks.count = n; body.add(bricks);
  // folding knuckle crane behind the cab
  const yel = std({ color: 0xffc400, roughness: 0.4, metalness: 0.2 }); const cb = rbox(0.5, 0.18, 0.36, 0.04, yel); cb.position.set(0, 1.08, 0.68); body.add(cb);
  const colm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.62, 18), yel); colm.position.set(0, 1.45, 0.68); body.add(colm);
  const boom1 = rbox(0.16, 0.16, 1.0, 0.03, yel); boom1.position.set(0, 1.86, 0.3); boom1.rotation.x = 0.35; body.add(boom1); const boom2 = rbox(0.13, 0.13, 1.1, 0.03, yel); boom2.position.set(0, 1.92, -0.28); boom2.rotation.x = -0.12; body.add(boom2);
  body.add(rod(V(0, 1.86, -0.78), V(0, 1.68, -0.78), 0.008, black)); const hook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 18, Math.PI * 1.4), steel); hook.position.set(0, 1.63, -0.78); body.add(hook);
  const wheels = wheelsFor(body, spec, { design: 'steel', rim: 0xf2f2f2, rimMetal: 0.3, cal: 0x333333, rimFrac: 0.6 });
  const rider = riderOn(body, opt, spec, 'hardhat'); body.add(rider.group);
  return { root, pivot, body, paint, lampGroups, wheels, lamps: L, rider, steer: swg, eye: V(0.42, 1.78, 1.25),
    pose: () => poseSeated(rider, body, root, grips, { hip: V(0.42, 1.14, 1.26), neck: V(0.42, 1.7, 1.3), feet: [V(0.54, 0.98, 1.82), V(0.3, 0.98, 1.82)], kneeOut: 0.12 }) };
}

// ------------------------------------------------------------------ 고무줄차: a see-through jelly bubble car with a gummy bear riding in the back
function buildRubber(spec, opt) {
  const { root, pivot, body } = frame(spec, 0.85); const lampGroups = [];
  const base = new THREE.Color(opt.paint || spec.paints[0]);
  const paint = new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.58, depthWrite: false, iridescence: 0.3, iridescenceIOR: 1.3, sheen: 0.5, sheenColor: new THREE.Color(0xffffff), emissive: base.clone(), emissiveIntensity: 0.1 });
  const inner = new THREE.MeshPhysicalMaterial({ color: base.clone().multiplyScalar(0.7), roughness: 0.2, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.BackSide });
  const shellL = H.loft([[-1.55, 0.7, 0.42, 0.95, 2.4], [-1.25, 0.94, 0.34, 1.32, 2.8], [-0.35, 1.0, 0.32, 1.56, 3], [0.55, 0.98, 0.32, 1.42, 3], [1.25, 0.88, 0.36, 0.98, 2.8], [1.56, 0.66, 0.44, 0.78, 2.4]]);
  const sg = shellL.patch(0, 1, 0, 1, 44, 56); const shell = new THREE.Mesh(sg, paint); shell.renderOrder = 2; body.add(shell);
  const inn = new THREE.Mesh(sg, inner); inn.scale.set(0.92, 0.92, 0.95); inn.position.y = 0.075; inn.renderOrder = 1; body.add(inn);
  // air bubbles caught in the jelly
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.35, depthWrite: false }), 22); const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rnd(5);
  for (let i = 0; i < 22; i++) { const s = 0.015 + r() * 0.035; const side = r() < 0.5 ? -1 : 1; mm.compose(V(side * (0.75 + r() * 0.18), 0.55 + r() * 0.6, -1.2 + r() * 2.4), q, V(s, s, s)); bub.setMatrixAt(i, mm); } bub.renderOrder = 3; body.add(bub);
  // what you can see inside: tub, seats, steering, a gummy bear passenger
  const tub = rbox(1.36, 0.22, 2.3, 0.08, std({ color: 0x2a2b30, roughness: 0.6 })); tub.position.set(0, 0.42, -0.05); body.add(tub);
  { const pinkSeat = std({ color: 0xfff1f6, map: TEX.leather('#ffffff', '#ff8fc0'), roughness: 0.6 }); bucket(body, V(0, 0.6, -0.15), '#ffffff', 0.46).traverse(o => { if (o.isMesh) o.material = pinkSeat; }); }
  body.add(rod(V(0, 0.56, 0.75), V(0, 0.92, 0.42), 0.022, std({ color: 0xdddddd, metalness: 0.8, roughness: 0.3 }))); const sw = kartWheel(body, V(0, 0.94, 0.4), -1.0, 0xff4fa3);
  const gum = new THREE.MeshPhysicalMaterial({ color: 0x46d160, roughness: 0.15, clearcoat: 1, transmission: 0, transparent: true, opacity: 0.88, emissive: 0x1a6b25, emissiveIntensity: 0.2 });
  const bear = new THREE.Group(); bear.position.set(0, 0.56, -0.95); body.add(bear); const blob = (x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), gum); m.scale.set(sx, sy, sz); m.position.set(x, y, z); bear.add(m); };
  blob(0, 0.22, 0, 0.19, 0.24, 0.16); blob(0, 0.52, 0.02, 0.16, 0.14, 0.14); for (const s of [1, -1]) { blob(s * 0.11, 0.64, 0, 0.055, 0.055, 0.04); blob(s * 0.19, 0.3, 0.06, 0.06, 0.1, 0.06); blob(s * 0.1, 0.04, 0.12, 0.07, 0.06, 0.1); }
  for (const s of [1, -1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), std({ color: 0x0c0c0c, roughness: 0.2 })); e.position.set(s * 0.05, 0.55, 0.15); bear.add(e); }
  // bobbing antenna with a gummy ball
  const ant = new THREE.Group(); ant.position.set(0.55, 1.3, -1.0); body.add(ant); ant.add(rod(V(0, 0, 0), V(0, 0.7, 0), 0.008, std({ color: 0xdddddd, metalness: 0.9, roughness: 0.2 }))); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 18, 14), new THREE.MeshPhysicalMaterial({ color: 0xffd23f, roughness: 0.1, clearcoat: 1 })); ball.position.y = 0.74; ant.add(ball);
  // gumdrop lights
  const gp = []; for (let i = 0; i <= 10; i++) { const u = i / 10; gp.push(new THREE.Vector2(0.12 * Math.sin(Math.min(1, (1 - u) * 1.15) * Math.PI / 2) * (1 - u * 0.25), u * 0.16)); } const gdG = new THREE.LatheGeometry(gp, 20);
  const head = emissive(0xfff2b0, 1.1), tail = emissive(0xff2a4a, 0.35);
  for (const s of [1, -1]) { const h = new THREE.Mesh(gdG, head); h.rotation.x = Math.PI / 2; h.position.set(s * 0.52, 0.72, 1.44); body.add(h); lampGroups.push({ g: h, mats: [head], kind: 'head', c: h.position.clone() }); const t = new THREE.Mesh(gdG, tail); t.rotation.x = -Math.PI / 2; t.position.set(s * 0.55, 0.78, -1.5); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: t.position.clone() }); }
  const wheels = wheelsFor(body, spec, { design: 'dish', rim: 0xff8fc0, rimMetal: 0.2, whitewall: true, cal: 0xffffff });
  const rider = riderOn(body, opt, spec); body.add(rider.group);
  let av = 0, aa = 0, lastSp = 0;
  return { root, pivot, body, paint, lampGroups, wheels, lamps: { head, tail }, rider, steer: sw.g, eye: V(0, 1.42, -0.1),
    pose: () => poseSeated(rider, body, root, sw.grips, { hip: V(0, 0.7, -0.12), neck: V(0, 1.22, -0.04), feet: [V(0.17, 0.55, 0.78), V(-0.17, 0.55, 0.78)], kneeOut: 0.3 }),
    tick(dt, v) { inner.color.copy(paint.color).multiplyScalar(0.7); paint.emissive.copy(paint.color); const sp = Math.hypot(v.vx || 0, v.vz || 0); const acc = (sp - lastSp) / Math.max(dt, 1e-3); lastSp = sp;
      av += (-acc * 0.02 - aa * 40) * dt - av * 4 * dt; aa += av * dt * 8; aa = clamp(aa, -0.6, 0.6); ant.rotation.x = aa; bear.rotation.x = aa * 0.15; } };
}

// ------------------------------------------------------------------ 유령차: a sheet ghost thrown over a little car, with cut-out eyes, waving sleeves and a lantern
function sheetAt(th, t, out) { // th: angle round (0 = front), t: 0 top .. 1 hem
  const a = Math.min(1, t / 0.42); let r = Math.sin(a * Math.PI / 2) * (1 + 0.36 * Math.pow(Math.max(0, t - 0.42), 1.4));
  r *= 1 + 0.06 * Math.pow(t, 1.6) * Math.sin(7 * th + 0.8 * Math.sin(3 * th));
  const x = Math.sin(th) * r * 1.02, z = Math.cos(th) * r * 1.42;
  let y = t < 0.42 ? 2.05 - (1 - Math.cos(a * Math.PI / 2)) * 0.62 : 1.43 - (t - 0.42) / 0.58 * 1.0;
  y += Math.pow(Math.max(0, t - 0.8) / 0.2, 2) * 0.08 * Math.sin(8 * th);
  const zf = Math.max(0, z / 1.42 - 0.25); y -= zf * zf * 0.5 * (1 - t * 0.7);
  return out.set(x, y, z - 0.05);
}
function buildGhost(spec, opt) {
  const { root, pivot, body } = frame(spec, 1.0); const lampGroups = [];
  const paint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.paint || spec.paints[0]), roughness: 0.85, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x9fb8ff), emissive: 0x6f88d8, emissiveIntensity: 0.035, side: THREE.DoubleSide });
  const NT = 34, NA = 84, pos = [], uv = [], idx = [], P = V(0, 0, 0);
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NA; j++) { sheetAt(j / NA * TAU, i / NT, P); pos.push(P.x, P.y, P.z); uv.push(j / NA, i / NT); }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals();
  const sheet = new THREE.Mesh(sg, paint); sheet.castShadow = true; body.add(sheet); const basePos = Float32Array.from(pos);
  const onSheet = (th, t, lift, obj) => { const p = sheetAt(th, t, V(0, 0, 0)), pa = sheetAt(th + 0.01, t, V(0, 0, 0)), pb = sheetAt(th, t + 0.01, V(0, 0, 0)); const n = pa.sub(p).cross(pb.sub(p)).normalize(); if (n.dot(V(p.x, 0, p.z)) < 0) n.negate(); obj.position.copy(p).addScaledVector(n, lift); obj.lookAt(p.clone().addScaledVector(n, 2)); body.add(obj); return obj; };
  const hole = new THREE.MeshBasicMaterial({ color: 0x07080c }); const glow = new THREE.MeshBasicMaterial({ color: 0x7ffff0, toneMapped: false });
  for (const s of [1, -1]) { const e = onSheet(s * 0.3, 0.3, 0.004, new THREE.Mesh(new THREE.CircleGeometry(0.12, 28), hole)); e.scale.set(0.85, 1.25, 1); const pu = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), glow); pu.position.set(-s * 0.012, -0.03, 0.002); e.add(pu); }
  onSheet(0, 0.43, 0.004, new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), hole)).scale.set(1.2, 0.95, 1);
  // sleeves that wave
  const slp = []; for (let i = 0; i <= 14; i++) { const u = i / 14; slp.push(new THREE.Vector2(0.06 + 0.11 * Math.pow(u, 0.7), -u * 0.5)); } const slG = new THREE.LatheGeometry(slp, 24); { const p = slG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.42) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, y + Math.sin(a * 5) * 0.03); } } slG.computeVertexNormals(); }
  const sleeves = [1, -1].map(s => { const g = new THREE.Group(); const p = sheetAt(s * Math.PI / 2, 0.52, V(0, 0, 0)); g.position.copy(p).add(V(-s * 0.05, 0, 0.1)); body.add(g); const m = new THREE.Mesh(slG, paint); g.add(m); g.rotation.set(-0.35, 0, s * 1.05); return g; });
  // lantern on a little pole (the headlight)
  const iron = std({ color: 0x1c1d20, metalness: 0.6, roughness: 0.45 }); body.add(rod(V(0, 1.05, 1.32), V(0, 1.2, 1.78), 0.014, iron)); const lan = new THREE.Group(); lan.position.set(0, 1.2, 1.8); body.add(lan);
  lan.add(rod(V(0, 0, 0), V(0, -0.1, 0), 0.006, iron)); const head = emissive(0xa8fff0, 1.3); const gl = rbox(0.12, 0.17, 0.12, 0.02, head); gl.position.y = -0.2; lan.add(gl); for (const [y, h] of [[-0.1, 0.03], [-0.3, 0.035]]) { const cap = rbox(0.16, h, 0.16, 0.01, iron); cap.position.y = y; lan.add(cap); }
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lan.add(rod(V(x * 0.065, -0.11, z * 0.065), V(x * 0.065, -0.29, z * 0.065), 0.006, iron)); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14), iron); ring.position.y = -0.07; lan.add(ring);
  lampGroups.push({ g: gl, mats: [head], kind: 'head', c: V(0, 1.0, 1.8) });
  const tail = emissive(0xff3050, 0.3); for (const s of [1, -1]) { const t = onSheet(Math.PI + s * 0.35, 0.72, 0.006, new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), tail)); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: t.position.clone() }); }
  chassis(body, { z0: -0.9, z1: 0.9, hw: 0.45, y: 0.28, front: false, rear: false });
  const wheels = wheelsFor(body, spec, { design: 'dish', rim: 0xeeeeee, whitewall: true, cal: 0x555555 });
  // own copies of shared materials so only this car fades when it turns ghostly
  const S = new Set(Object.values(shared())); body.traverse(o => { if (o.isMesh && S.has(o.material)) o.material = o.material.clone(); });
  let tm = 0, lastSp = 0, sw = 0, swv = 0;
  return { root, pivot, body, paint, lampGroups, wheels, lamps: { head, tail }, steer: new THREE.Group(), eye: V(0, 1.9, 0.6),
    tick(dt, v) { tm += dt; const p = sg.attributes.position; const k0 = Math.round(NT * 0.6); for (let i = k0; i <= NT; i++) { const t = i / NT, w = ((t - 0.6) / 0.4) ** 2 * 0.035; for (let j = 0; j <= NA; j++) { const n = (i * (NA + 1) + j) * 3; p.array[n + 1] = basePos[n + 1] + Math.sin(j / NA * TAU * 6 + tm * 4) * w; } } p.needsUpdate = true;
      for (let s = 0; s < 2; s++) sleeves[s].rotation.z = (s ? -1 : 1) * (1.05 + Math.sin(tm * 3 + s * 1.7) * 0.18);
      const sp = Math.hypot(v.vx || 0, v.vz || 0); const acc = (sp - lastSp) / Math.max(dt, 1e-3); lastSp = sp; swv += (-acc * 0.015 - sw * 30) * dt - swv * 3 * dt; sw = clamp(sw + swv * dt * 6, -0.5, 0.5); lan.rotation.x = sw; } };
}

export function buildWeird(spec, opt = {}) {
  const m = ({ topcar: buildTop, flipcar: buildFlip, spikecar: buildSpike, wallcar: buildWall, rubbercar: buildRubber, ghostcar: buildGhost })[spec.id](spec, opt);
  const { root, pivot, body, paint, lampGroups, wheels, lamps, rider } = m; let sq = 0, sqv = 0, lastV = 0;
  const hide = rider ? [rider.head, rider.parts.torso] : [];
  const extra = { pivot, wBody: body, wSpikes: m.spikes || null, inter: interStub(m.eye, { steer: m.steer, hideInFP: hide }), rider: rider || null,
    animate(v, dt = 0.016, fp) { truckAnim(root, v); turnWheels(wheels, v); if (rider) { m.steer.rotation.z = -(v.steerAngle || 0) * 2.2; m.pose(); rider.head.visible = rider.parts.torso.visible = !fp; }
      if (m.tick) m.tick(dt, v, this);
      // comic wobble: the body squashes a little when the speed changes
      const sp = Math.hypot(v.vx || 0, v.vz || 0); const acc = (sp - lastV) / Math.max(dt, 1e-3); lastV = sp; sqv += (clamp(-acc * 0.004, -0.12, 0.12) - sq) * 60 * dt - sqv * 8 * dt; sq += sqv * dt * 10;
      const k = spec.id === 'rubbercar' ? 1.8 : spec.id === 'wallcar' ? 0.3 : 1; body.scale.set(1 - sq * 0.5 * k, 1 + sq * k, 1 - sq * 0.5 * k);
      if (spec.id === 'ghostcar') body.position.y = -1.0 + 0.06 + Math.sin(performance.now() / 420) * 0.05; } };
  return finish(spec, { root, body, paint, deform: [], lampGroups, lamps: { head: [lamps.head], tail: [lamps.tail], rev: [] }, extra });
}

// ------------------------------------------------------------------ abilities
// back to normal: a car taken out of the garage again starts plain (cars are cached between drives)
export function resetWeird(car) { if (!car || !car.pivot) return; car.wSpin = false; car.wSpinA = 0; car.wFlip = null; car.wSpikeT = 0; car.wSizeI = 0; car.wScaleTo = car.wScale = 1; car.wGhostT = 0; car._wOn = false;
  car.pivot.rotation.set(0, 0, 0); car.root.scale.setScalar(1); if (car.wSpikes) { car.wSpikes.userData.grow(0.45); car.wSpikeK = 0.45; }
  if (car._ghostMats) for (const g of car._ghostMats) { g.m.transparent = g.tr; g.m.opacity = g.op; g.m.depthWrite = g.dw; } car._ghostFaded = false; }
export function makeWeird(ctx) {
  const { W, audio } = ctx; const walls = [], traps = [];
  const trapG = (() => { const g = new THREE.Group(); const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.08, 18), std({ color: 0x2a2c30, metalness: 0.6, roughness: 0.4 })); plate.position.y = 0.04; g.add(plate);
    const sm = std({ color: 0xd6dadf, metalness: 0.8, roughness: 0.25 }); for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), sm); const a = i / 9 * TAU, r = i === 8 ? 0 : 0.42; c.position.set(Math.cos(a) * r, 0.29, Math.sin(a) * r); g.add(c); } return g; })();
  const WH = 2.2; const wallGeo = new THREE.BoxGeometry(6, WH, 0.5); wallGeo.translate(0, WH / 2, 0); let wallMat = null; // low enough that the chase camera sees over it
  function setGhost(car, a) { // every weird car builds its own materials, so they can be faded in place (paint changes still reach them)
    if (!car._ghostMats) { car._ghostMats = []; const seen = new Set(); car.root.traverse(o => { const m = o.isMesh && o.material; if (m && !Array.isArray(m) && !seen.has(m)) { seen.add(m); car._ghostMats.push({ m, op: m.opacity ?? 1, tr: m.transparent, dw: m.depthWrite }); } }); }
    for (const g of car._ghostMats) { g.m.transparent = a < 0.999 || g.tr; g.m.opacity = a < 0.999 ? Math.min(g.op, a) : g.op; g.m.depthWrite = a < 0.999 ? false : g.dw; }
  }
  function dropTraps(veh) { const hx = Math.sin(veh.yaw), hz = Math.cos(veh.yaw);
    for (const [back, side] of [[2.8, 0], [4.6, -1.2], [4.6, 1.2]]) { const x = veh.x - hx * back + hz * side, z = veh.z - hz * back - hx * side; const m = trapG.clone(); m.position.set(x, W.map.height(x, z) + 0.01, z); W.scene.add(m); traps.push({ m, x, z, age: 0 }); }
    while (traps.length > 9) { const t = traps.shift(); W.scene.remove(t.m); } }
  function makeWall(veh) { if (!wallMat) wallMat = std({ map: brickTex(), roughness: 0.85 }); const hx = Math.sin(veh.yaw), hz = Math.cos(veh.yaw); const x = veh.x - hx * 6, z = veh.z - hz * 6;
    const m = new THREE.Mesh(wallGeo, wallMat); m.rotation.y = veh.yaw; m.position.set(x, W.map.height(x, z) - WH, z); m.castShadow = m.receiveShadow = true; W.scene.add(m);
    const c = { t: 'b', x, z, hx: 3, hz: 0.25, a: -veh.yaw, kind: 'concrete', e: 0.3, h: W.map.height(x, z) + WH }; W.map.colliders.add(c); walls.push({ m, c, age: 0, y0: W.map.height(x, z) });
    while (walls.length > 5) killWall(walls.shift()); audio.clack && audio.clack(1); }
  function killWall(w) { W.scene && W.scene.remove(w.m); w.c.h = -1; if (W.map && W.map.colliders.remove) W.map.colliders.remove(w.c); }
  return {
    press(car, veh, f) { if (!car || !veh) return false;
      switch (f.t) {
        case 'wspin': car.wSpin = !car.wSpin; audio.zoom && audio.zoom(); return car.wSpin;
        case 'wflip': if (car.wFlip == null && !veh.loop) { veh.vy = Math.max(veh.vy || 0, 9); car.wFlip = 0; audio.boing && audio.boing(); } return false;
        case 'wspike': car.wSpikeT = 8; dropTraps(veh); audio.clack && audio.clack(1); return true;
        case 'wwall': makeWall(veh); return false;
        case 'wsize': { car.wSizeI = ((car.wSizeI || 0) + 1) % 3; car.wScaleTo = [1, 2, 0.5][car.wSizeI]; audio.boing && audio.boing(); if (!veh.d0) veh.d0 = { ...veh.d }; const s = car.wScaleTo; veh.d = { ...veh.d0, L: veh.d0.L * s, W: veh.d0.W * s, H: veh.d0.H * s }; return car.wSizeI !== 0; }
        case 'wghost': car.wGhostT = 10; veh.ghost = true; audio.zoom && audio.zoom(); return true;
      } return false; },
    isOn(car, f) { if (!car) return false; return f.t === 'wspin' ? !!car.wSpin : f.t === 'wspike' ? (car.wSpikeT || 0) > 0 : f.t === 'wsize' ? (car.wSizeI || 0) !== 0 : f.t === 'wghost' ? (car.wGhostT || 0) > 0 : false; },
    tick(car, dt, local) { if (!car || !car.pivot) return; const veh = local ? W.veh : null;
      if (!local) { car.wSpin = !!car.fxOn && car.spec.weird === 'spin'; car.wSpikeT = car.fxOn && car.spec.weird === 'spike' ? 1 : 0; car.wScaleTo = car.fxOn && car.spec.weird === 'size' ? 2 : 1; car.wGhostT = car.fxOn && car.spec.weird === 'ghost' ? 1 : 0; }
      // spin: keeps turning; when stopped it settles back facing forward
      if (car.wSpin) car.wSpinA = ((car.wSpinA || 0) + dt * 9) % TAU; else if (car.wSpinA) { const left = TAU - car.wSpinA; car.wSpinA = left < dt * 9 ? 0 : car.wSpinA + dt * 9; }
      car.pivot.rotation.y = car.wSpinA || 0;
      // flip: one full roll over the nose while in the air
      if (car.wFlip != null) { car.wFlip += dt / 0.85; if (car.wFlip >= 1) car.wFlip = null; } car.pivot.rotation.x = car.wFlip != null ? -car.wFlip * TAU : 0;
      // spikes grow out, then go back in
      if (car.wSpikeT > 0) car.wSpikeT -= dt; if (car.wSpikes) { const want = car.wSpikeT > 0 ? 2.2 : 0.45; const k = lerp(car.wSpikeK || 0.45, want, 1 - Math.exp(-dt * 10)); if (Math.abs(k - (car.wSpikeK || 0)) > 0.002) car.wSpikes.userData.grow(k); car.wSpikeK = k; }
      // size: grow or shrink smoothly (the camera follows car.wScale)
      car.wScale = lerp(car.wScale || 1, car.wScaleTo || 1, 1 - Math.exp(-dt * 6)); car.root.scale.setScalar(car.wScale);
      // ghost: fade, and stop colliding until the time is up
      if (car.wGhostT > 0) { car.wGhostT -= dt; setGhost(car, car.wGhostT < 1 ? 0.35 + (1 - car.wGhostT) * 0.6 : 0.35); if (car.wGhostT <= 0) { setGhost(car, 1); if (veh) veh.ghost = false; } } else if (car._ghostMats && car._ghostFaded !== false) { setGhost(car, 1); car._ghostFaded = false; }
      if (car.wGhostT > 0) car._ghostFaded = true;
      if (!local) return;
      // spike traps: armed after a moment; driving over one throws you up and spins you
      for (let i = traps.length - 1; i >= 0; i--) { const t = traps[i]; t.age += dt; if (t.age > 30) { W.scene.remove(t.m); traps.splice(i, 1); continue; }
        if (t.age > 1.0 && veh && !veh.ghost && Math.hypot(veh.x - t.x, veh.z - t.z) < 1.5 && !veh.airborne) { veh.vy = Math.max(veh.vy || 0, 7.5); veh.yawRate = (veh.yawRate || 0) + (Math.random() < 0.5 ? -1 : 1) * 7; audio.boing && audio.boing(); W.scene.remove(t.m); traps.splice(i, 1); } }
      // walls rise out of the ground, stay 10 seconds, then vanish
      for (let i = walls.length - 1; i >= 0; i--) { const w = walls[i]; w.age += dt; w.m.position.y = w.y0 - WH * Math.max(0, 1 - w.age / 0.35); if (w.age > 10) { killWall(w); walls.splice(i, 1); } }
    },
    clear() { for (const t of traps) W.scene && W.scene.remove(t.m); traps.length = 0; for (const w of walls) killWall(w); walls.length = 0; resetWeird(W.car); if (W.veh) { W.veh.ghost = false; if (W.veh.d0) { W.veh.d = { ...W.veh.d0 }; } } },
    counts() { return { walls: walls.length, traps: traps.length }; },
  };
}
