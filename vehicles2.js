import * as THREE from 'three';
import { buildCockpit } from './cockpit.js?v=56';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, clamp, lerp } from './util.js?v=56';
import { shared, rod, curve1D, canvasScreen, deformCar, repairCar, snapshotHomes, flattenByMaterial, HOOK } from './cars.js?v=56';

// ------------------------------------------------------------------ specs
export const EXTRA = [
  {
    id: 'superbike', cat: '이륜', kind: 'bike', badge: 'S', name: '스트라다 1000RR', cls: '슈퍼스포츠 바이크', engine: '1.0L 직렬4', hp: 210, torque: 113, mass: 285, drive: 'RWD', top: 299, z100: 2.5,
    desc: '풀카울 레이스 레플리카, 코너에서 눕고 가속하면 윌리',
    gears: [2.6, 2.0, 1.65, 1.42, 1.27, 1.16], final: 4.7, redline: 14000, idle: 1300, grip: 1.22, cgz: 0, hcg: 0.62, curve: 'na', maxSteer: 0.42,
    sound: { type: 'i4', cyl: 4, rough: 0.12, formant: 1.55, turbo: 0, pops: 0.9, sc: 0, bike: true },
    paints: ['#d40d1f', '#0f5bd4', '#121214', '#f2f2f2', '#1fae4b', '#ff7a00'], metal: 0.4,
    shape: { L: 2.1, W: 0.78, wr: 0.31, ww: 0.19, zf: 0.72, zr: -0.7, track: 0.5, clear: 0.13, H: 1.25 },
    style: { hlY: 0.84, tlY: 0.86 }, inter: { accent: 0xff3030 },
  },
  {
    id: 'roadbike', cat: '이륜', kind: 'bicycle', badge: 'V', name: '벨로체 에어로', cls: '로드 자전거', engine: '사람 다리 (최대 450W)', hp: 0.6, torque: 0, mass: 85, drive: 'RWD', top: 55, z100: '—',
    desc: '카본 에어로 프레임, 페달을 밟아 달리는 자전거',
    gears: [1], final: 1, redline: 140, idle: 0, grip: 1.0, cgz: 0, hcg: 1.0, curve: 'na', maxSteer: 0.5, pedal: { P: 450, F: 320 },
    sound: { type: 'bicycle' },
    paints: ['#e6e6e6', '#d61f2c', '#111214', '#0f6fd1', '#f2c200', '#14b38b'], metal: 0.3,
    shape: { L: 1.72, W: 0.5, wr: 0.34, ww: 0.03, zf: 0.5, zr: -0.49, track: 0.4, clear: 0.2, H: 1.75 },
    style: { hlY: 0.9, tlY: 0.75 }, inter: { accent: 0x30d0ff },
  },
  {
    id: 'heli', cat: '하늘', kind: 'heli', badge: 'H', name: '스카이 레인저', cls: '경량 헬리콥터', engine: '터보샤프트 720마력', hp: 720, torque: 0, mass: 1900, drive: '로터', top: 260, z100: '—',
    desc: '4엽 로터, 옥상 착륙과 저공비행. 조이스틱으로 조종',
    gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 1, curve: 'na',
    sound: { type: 'heli' },
    paints: ['#c8102e', '#1b3a6b', '#f2f2f2', '#232428', '#e8b400', '#2e7d32'], metal: 0.35,
    shape: { L: 12.6, W: 2.4, wr: 0.1, ww: 0.1, zf: 1.5, zr: -1.5, track: 2.2, clear: 0.1, H: 3.1 },
    style: { hlY: 0.7, tlY: 2.4 }, inter: { accent: 0x40ff90 },
  },
];

// ------------------------------------------------------------------ helpers
function loft(secs) { // secs: [z, halfW, yb, yt, n?] rear->front
  const z0 = secs[0][0], z1 = secs[secs.length - 1][0]; const tn = secs.map(q => (q[0] - z0) / (z1 - z0));
  const W = curve1D(secs.map((q, i) => [tn[i], q[1]])), B = curve1D(secs.map((q, i) => [tn[i], q[2]])), T = curve1D(secs.map((q, i) => [tn[i], q[3]])), Nn = curve1D(secs.map((q, i) => [tn[i], q[4] ?? 3.2]));
  const at = (t, a, out) => { const z = lerp(z0, z1, t); const u = (t - 0.5) * 2; const ke = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 10)), 0.1); const w = Math.max(0, W(t)) * ke, yb = B(t), yt = T(t), n = Nn(t); const yc = (yb + yt) / 2, hh = (yt - yb) / 2 * ke;
    const phi = -Math.PI / 2 + a * Math.PI * 2; const c = Math.cos(phi), s = Math.sin(phi); out.set(w * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), yc + hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / n), z); return out; };
  const patch = (t0, t1, a0, a1, nt, na) => { const pos = [], uv = [], idx = []; const v = new THREE.Vector3(); for (let i = 0; i <= nt; i++) for (let j = 0; j <= na; j++) { at(lerp(t0, t1, i / nt), lerp(a0, a1, j / na), v); pos.push(v.x, v.y, v.z); uv.push(i / nt, j / na); }
    for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + 1, c = a + na + 1, d = c + 1; idx.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  return { at, patch };
}
function box(w, h, d, mat) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); }
function slab(a, b, w, h, mat) { const d = new THREE.Vector3().subVectors(b, a); const m = new THREE.Mesh(new THREE.BoxGeometry(w, d.length(), h), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; }
function tube(pts, r, mat, seg = 40) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 8), mat); }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function emissive(col, i = 1) { return new THREE.MeshStandardMaterial({ color: 0x222222, emissive: col, emissiveIntensity: i, roughness: 0.3 }); }
function tireGeo(R, w, round = 0.5, seg = 40) {
  const prof = []; const rimR = R - Math.max(w * 0.9, 0.05); const sw = w / 2;
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i / 12 * Math.PI; prof.push(new THREE.Vector2(rimR + (R - rimR) * (0.55 + 0.45 * Math.cos(a) * 1) * 1, sw * Math.sin(a) * (1 - round * 0.15))); }
  const g = new THREE.LatheGeometry(prof, seg); g.rotateZ(Math.PI / 2); return { g, rimR };
}
function spokedRim(R, w, mat, spokes, kind = 'split') {
  const geos = []; const rim = new THREE.TorusGeometry(R, 0.012, 6, 48); rim.rotateY(Math.PI / 2); geos.push(rim);
  const rim2 = new THREE.CylinderGeometry(R, R, w * 0.7, 40, 1, true); rim2.rotateZ(Math.PI / 2); geos.push(rim2);
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; const s = new THREE.BoxGeometry(0.018, R * 0.92, kind === 'thin' ? 0.004 : 0.03); s.translate(0, R * 0.5, 0); s.rotateX(a); geos.push(s); }
  const hub = new THREE.CylinderGeometry(0.04, 0.04, w * 0.9, 16); hub.rotateZ(Math.PI / 2); geos.push(hub);
  const m = new THREE.Mesh(mergeG(geos), mat); m.castShadow = true; return m;
}
function mergeG(geos) { return geos.length === 1 ? geos[0] : BufferMerge(geos); }
function BufferMerge(geos) { const list = geos.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; });
  let n = 0; for (const g of list) n += g.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
  for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return r; }
function discGeo(R, holes = 12) { const sh = new THREE.Shape(); sh.absarc(0, 0, R, 0, Math.PI * 2, false); const inner = new THREE.Path(); inner.absarc(0, 0, R * 0.55, 0, Math.PI * 2, true); sh.holes.push(inner); for (let i = 0; i < holes; i++) { const a = i / holes * Math.PI * 2; const h = new THREE.Path(); h.absarc(Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78, R * 0.045, 0, Math.PI * 2, true); sh.holes.push(h); } const g = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: false, curveSegments: 24 }); g.rotateY(Math.PI / 2); return g; }

// ------------------------------------------------------------------ rider (articulated, IK limbs)
function ik(A, C, l1, l2, pole) { const d = new THREE.Vector3().subVectors(C, A); let dist = d.length(); dist = Math.min(dist, l1 + l2 - 1e-3); d.normalize(); const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist); const h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); const bend = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return A.clone().addScaledVector(d, a).addScaledVector(bend, h); }
// sweep of elliptical rings along +y (0..1): rings = [[y, rx, rz, zOff]]; per-vertex colour from colFn(angle, y)
function sweepGeo(rings, seg, colFn) {
  const pos = [], col = [], idx = []; const c = new THREE.Color();
  rings.forEach(([y, rx, rz, zo], j) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; const sx = Math.sin(a), cz = Math.cos(a); pos.push(sx * rx, y, cz * rz + (zo || 0)); c.set(colFn ? colFn(a, y) : 0xffffff); col.push(c.r, c.g, c.b); } if (j) for (let i = 0; i < seg; i++) { const a = (j - 1) * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// tapered limb, unit length along y (-0.5..0.5), radius 1 at the bottom end -> k at the top end
function limbGeo(k, colFn, seg = 14, bg = 0.12) { const rings = []; for (let j = 0; j <= 8; j++) { const t = j / 8; const bulge = 1 + bg * Math.sin(t * Math.PI); const r = lerp(1, k, t) * bulge; rings.push([t - 0.5, r, r * 0.92, 0]); } rings.unshift([-0.5, 0.0001, 0.0001, 0]); rings.push([0.5, 0.0001, 0.0001, 0]); rings[1][1] *= 0.98; return sweepGeo(rings, seg, colFn); }
// merge a group's child meshes into one vertex-coloured mesh (colours taken from each child's material)
function collapseGroup(grp) {
  grp.updateMatrix(); const geos = []; const c = new THREE.Color(); let rough = 0, n = 0;
  for (const m of [...grp.children]) { if (!m.isMesh) continue; let gg = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); m.updateMatrix(); gg.applyMatrix4(m.matrix);
    for (const k of Object.keys(gg.attributes)) if (k !== 'position' && k !== 'normal') gg.deleteAttribute(k); c.copy(m.material.color); const cnt = gg.attributes.position.count; const col = new Float32Array(cnt * 3); for (let i = 0; i < cnt; i++) col.set([c.r, c.g, c.b], i * 3);
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(gg); rough += m.material.roughness; n++; grp.remove(m); }
  if (!geos.length) return; const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough / n, metalness: 0.03 })); mesh.castShadow = true; grp.add(mesh);
}
// one continuous tube along A -> B -> C (a whole arm or leg), rebuilt each pose: no seams, no ball joints
function bentLimb(colFn, mat, seg = 12, n1 = 7, n2 = 7) {
  const R = n1 + n2 + 3, N = R * (seg + 1); const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), idx = []; const c = new THREE.Color();
  const T = []; T.push(0); for (let i = 0; i <= n1; i++) T.push(i / n1 * 0.5); for (let i = 1; i <= n2; i++) T.push(0.5 + i / n2 * 0.5); T.push(1);
  for (let j = 0; j < R; j++) { c.copy(colFn(T[j])); for (let i = 0; i <= seg; i++) col.set([c.r, c.g, c.b], (j * (seg + 1) + i) * 3); if (j) for (let i = 0; i < seg; i++) { const a = (j - 1) * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const g = new THREE.BufferGeometry(); const pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3); pa.setUsage(THREE.DynamicDrawUsage); na.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.frustumCulled = false;
  const CA = [], SA = []; for (let i = 0; i <= seg; i++) { CA.push(Math.cos(i / seg * Math.PI * 2)); SA.push(Math.sin(i / seg * Math.PI * 2)); }
  const d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), dj = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), p = new THREE.Vector3(), dir = new THREE.Vector3();
  m.userData.set = (A, B, C, rA, rB, rC, pole) => {
    d1.subVectors(B, A); const L1 = d1.length() || 1e-4; d1.divideScalar(L1); d2.subVectors(C, B); const L2 = d2.length() || 1e-4; d2.divideScalar(L2); dj.addVectors(d1, d2).normalize();
    const cosH = Math.max(0.45, dj.dot(d1)); let j = 0;
    const ring = (cx, cy, cz, dv, r) => { u.copy(pole).addScaledVector(dv, -pole.dot(dv)); if (u.lengthSq() < 1e-6) u.set(1, 0, 0).addScaledVector(dv, -dv.x); u.normalize(); w.crossVectors(dv, u);
      for (let i = 0; i <= seg; i++) { const ca = CA[i], sa = SA[i]; const nx = u.x * ca + w.x * sa, ny = u.y * ca + w.y * sa, nz = u.z * ca + w.z * sa; const o = (j * (seg + 1) + i) * 3; pos[o] = cx + nx * r; pos[o + 1] = cy + ny * r; pos[o + 2] = cz + nz * r; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; } j++; };
    ring(A.x - d1.x * rA * 0.3, A.y - d1.y * rA * 0.3, A.z - d1.z * rA * 0.3, d1, rA * 0.55);
    for (let i = 0; i <= n1; i++) { const t = i / n1; p.copy(A).addScaledVector(d1, L1 * t); const near = Math.max(0, (t - 0.72) / 0.28); dir.copy(d1).lerp(dj, near).normalize(); const r = (rA + (rB - rA) * t) * (1 + 0.04 * Math.sin(t * Math.PI)) / (1 + (1 / cosH - 1) * near * near) * (1 + (1 / cosH - 1) * near * near * 0.6); ring(p.x, p.y, p.z, dir, r); }
    for (let i = 1; i <= n2; i++) { const t = i / n2; p.copy(B).addScaledVector(d2, L2 * t); const near = Math.max(0, 1 - t / 0.28); dir.copy(d2).lerp(dj, near).normalize(); const r = rB + (rC - rB) * t; ring(p.x, p.y, p.z, dir, r); }
    ring(C.x + d2.x * rC * 0.25, C.y + d2.y * rC * 0.25, C.z + d2.z * rC * 0.25, d2, rC * 0.45);
    pa.needsUpdate = true; na.needsUpdate = true;
  };
  return m;
}
let HAIRT = null; function hairTex() { if (HAIRT) return HAIRT; const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, 256, 256); let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1400; i++) { const v = 60 + r() * 150 | 0; x.strokeStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.4})`; x.lineWidth = 0.6 + r() * 1.4; const px = r() * 256; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + (r() - 0.5) * 16, 90, px + (r() - 0.5) * 16, 170, px + (r() - 0.5) * 10, 256); x.stroke(); } // strands from crown to tips
  HAIRT = new THREE.CanvasTexture(c); HAIRT.colorSpace = THREE.SRGBColorSpace; HAIRT.wrapS = HAIRT.wrapT = THREE.RepeatWrapping; HAIRT.repeat.set(3, 1); return HAIRT; }
function bakeFingers(hand, palm, thumb, mat) { hand.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(hand.matrixWorld).invert(); const parts = [], drop = [];
  hand.traverse(o => { if (o.isMesh && o !== palm && o !== thumb) { const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); parts.push(g.index ? g.toNonIndexed() : g); drop.push(o); } });
  for (const o of drop) { let top = o; while (top.parent && top.parent !== hand) top = top.parent; if (top.parent) hand.remove(top); } if (!parts.length) return;
  let n = 0; for (const g of parts) n += g.attributes.position.count; const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0; for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); hand.add(new THREE.Mesh(geo, mat)); }
const FING = new Map(); function fingerGeo(r, L) { const k = r.toFixed(4) + '|' + L.toFixed(4); let g = FING.get(k); if (!g) { g = new THREE.CapsuleGeometry(r, Math.max(0.001, L - r * 1.2), 3, 7); FING.set(k, g); } return g; }
const EYE = {}; function eyeParts() { if (!EYE.w) { EYE.w = new THREE.MeshStandardMaterial({ color: 0xf2eee8, roughness: 0.25 }); EYE.i = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.15 }); EYE.p = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.05, metalness: 0.2 }); EYE.hl = new THREE.MeshBasicMaterial({ color: 0xffffff }); EYE.lip = new THREE.MeshStandardMaterial({ color: 0xb06a60, roughness: 0.45 }); EYE.lip2 = new THREE.MeshStandardMaterial({ color: 0x9a5550, roughness: 0.5 }); } return EYE; }
export function buildRider(o) {
  const g = new THREE.Group(); const kind = o.kind || 'moto'; const cyc = kind === 'cyclist', drv = kind === 'driver', street = kind === 'street', casual = drv || street;
  const hard = cyc && new THREE.Color(o.helmet ?? 0).getHex() === 0xf2c200; // construction operators get a hard hat
  const SKIN = new THREE.Color(o.skin ?? 0xd9a27c);
  const C1 = new THREE.Color(o.suit), C2 = new THREE.Color(o.suit2 ?? 0x111111), BOOT = new THREE.Color(casual ? (o.shoe ?? (street ? 0xf2f2f0 : 0x2a2c30)) : 0x141517), GLOVE = casual ? SKIN : new THREE.Color(cyc ? 0x2a2c30 : 0x18191b);
  const vmat = (rough = 0.52) => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: rough, metalness: 0.04 });
  const leather = vmat(casual ? 0.75 : cyc ? 0.6 : 0.46), armor = new THREE.MeshStandardMaterial({ color: C2.clone().lerp(new THREE.Color(0x777777), 0.15), roughness: 0.35, metalness: 0.15 });
  const gloveM = new THREE.MeshStandardMaterial({ color: GLOVE, roughness: 0.55 }), bootM = new THREE.MeshStandardMaterial({ color: BOOT, roughness: 0.42, metalness: 0.05 }), soleM = new THREE.MeshStandardMaterial({ color: street ? (o.sole ?? 0xf4f4f2) : drv ? 0xe8e6e0 : 0x0a0a0a, roughness: 0.9 });
  const skinM = new THREE.MeshStandardMaterial({ color: SKIN, roughness: casual ? 0.7 : 0.6 }); const jointM = new THREE.MeshStandardMaterial({ color: C1, roughness: casual ? 0.75 : cyc ? 0.6 : 0.46, metalness: 0.04 });
  const helmetM = new THREE.MeshPhysicalMaterial({ color: o.helmet ?? 0xf2f2f2, roughness: 0.14, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  const visorM = new THREE.MeshPhysicalMaterial({ color: 0x0b1016, roughness: 0.03, metalness: 0.7, clearcoat: 1, envMapIntensity: 1.6 });
  // suit colours: main colour with side panels and a centre stripe in the second colour
  const C1d = C1.clone().multiplyScalar(0.78), C1h = C1.clone().multiplyScalar(0.86);
  const suitCol = (a, y) => { if (drv) return y > 0.9 ? SKIN : C1; if (street) { if (y < 0.07) return C1h; const front = Math.cos(a) > 0.55 && Math.abs(Math.sin(a)) < 0.62; if (front && y > 0.1 && y < 0.34) return C1d; return C1; } const side = Math.abs(Math.sin(a)) > 0.82; const stripe = Math.abs(a - Math.PI * 2) < 0.12 || a < 0.12; return side || (stripe && !cyc) ? C2 : C1; };
  const hump = kind === 'moto' ? 1 : 0;
  const torsoGeo = street ? sweepGeo([[0, 0.0001, 0.0001, 0], [0, 0.15, 0.112, 0], [0.12, 0.162, 0.12, 0.004], [0.32, 0.155, 0.114, 0.006], [0.52, 0.178, 0.122, 0.01], [0.7, 0.2, 0.128, 0], [0.82, 0.206, 0.124, -0.006], [0.92, 0.172, 0.104, -0.01], [0.98, 0.095, 0.082, 0], [1, 0.0001, 0.0001, 0]], 24, suitCol) : sweepGeo([[0, 0.0001, 0.0001, 0], [0, 0.135, 0.105, 0], [0.12, 0.15, 0.112, 0], [0.32, 0.138, 0.1, 0.005], [0.52, 0.165, 0.115, 0.01], [0.7, 0.185, 0.122, -0.005 - hump * 0.03], [0.82, 0.19, 0.118, -0.01 - hump * 0.045], [0.92, 0.165, 0.1, -0.012 - hump * 0.03], [0.98, 0.09, 0.075, 0], [1, 0.0001, 0.0001, 0]], 22, suitCol);
  const torso = new THREE.Mesh(torsoGeo, leather); torso.castShadow = true; g.add(torso);
  const limbCol = (top, bottom, cut) => (a, y) => (y > cut ? top : bottom);
  const mk = (geo, mat, r) => { const m = new THREE.Mesh(geo, mat); m.userData.r = r; m.castShadow = true; g.add(m); return m; };
  const P = { torso };
  for (const k of ['L', 'R']) {
    const sm = street || cyc, bg = sm ? 0.03 : 0.12; // street clothes and cycling kit: smooth tubes, no muscle bulges
    P['ua' + k] = mk(limbGeo(sm ? 0.86 : 0.8, drv ? limbCol(SKIN, C1, -0.02) : () => C1, 14, bg), leather, drv ? 0.062 : street ? 0.072 : cyc ? 0.064 : 0.066); // drivers: short T-shirt sleeves, hoodies: long ones
    P['fa' + k] = mk(limbGeo(sm ? 0.8 : 0.72, drv ? () => SKIN : street ? limbCol(SKIN, C1, 0.4) : limbCol(GLOVE, C1, 0.3), 14, bg), leather, drv ? 0.05 : street ? 0.062 : cyc ? 0.055 : 0.056); // glove cuff / sleeve cuff at the wrist
    P['th' + k] = mk(limbGeo(sm ? 0.8 : 0.74, () => casual ? C2 : C1, 14, bg), leather, street ? 0.1 : cyc ? 0.088 : 0.092);
    P['sh' + k] = mk(limbGeo(street ? 0.88 : sm ? 0.82 : 0.72, casual ? () => C2 : limbCol(BOOT, C1, cyc ? 0.3 : -0.1), 14, bg), leather, drv ? 0.07 : street ? 0.08 : cyc ? 0.07 : 0.066); // tall boots / trousers / loose jeans
    const sh = new THREE.Group(); const del = new THREE.Mesh(new THREE.SphereGeometry(drv ? 0.06 : street ? 0.064 : cyc ? 0.057 : 0.078, 16, 12), jointM); del.scale.set(1, 0.95, 0.95); del.castShadow = true; sh.add(del); if (!cyc && !casual) { const pad = new THREE.Mesh(new THREE.SphereGeometry(0.083, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), armor); pad.position.y = 0.006; sh.add(pad); } g.add(sh); P['s' + k] = sh; // shoulder with armour pad
    const el = new THREE.Mesh(new THREE.SphereGeometry(drv ? 0.05 : street ? 0.05 : cyc ? 0.044 : 0.058, 16, 12), drv ? skinM : jointM); g.add(el); P['e' + k] = el;
    const kn = new THREE.Mesh(new THREE.SphereGeometry(street ? 0.064 : cyc ? 0.056 : 0.07, 16, 12), casual ? P.pantsM || (P.pantsM = new THREE.MeshStandardMaterial({ color: C2, roughness: 0.7, metalness: 0.04 })) : cyc ? jointM : armor); kn.scale.set(street || cyc ? 1 : 0.95, 1, street || cyc ? 1 : 0.85); kn.castShadow = true; g.add(kn); P['k' + k] = kn; // knee slider
    const hand = new THREE.Group(); const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), gloveM); palm.scale.set(0.95, 1.2, 0.78); palm.position.y = 0.02; hand.add(palm); const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.04, 4, 8), gloveM); thumb.position.set(k === 'L' ? -0.035 : 0.035, 0.0, 0.025); thumb.rotation.z = k === 'L' ? 0.5 : -0.5; hand.add(thumb);
    { const curl = street ? 0.55 : 1, sx = k === 'L' ? 1 : -1; /* index finger on the thumb side */ palm.scale.set(0.98, 1.08, 0.66); // four jointed fingers, curled round the grip (relaxed when walking)
      for (let f = 0; f < 4; f++) { const L1 = [0.026, 0.03, 0.028, 0.022][f], L2 = L1 * 0.78, rr = [0.0098, 0.0102, 0.0098, 0.0086][f]; const fg = new THREE.Group(); fg.position.set(sx * (-0.026 + f * 0.0175), 0.072 - Math.abs(f - 1.4) * 0.004, 0.004); fg.rotation.set(0.45 * curl, 0, sx * (f - 1.5) * 0.05); hand.add(fg);
        const s1 = new THREE.Mesh(fingerGeo(rr, L1), gloveM); s1.position.y = L1 / 2; fg.add(s1); const j = new THREE.Group(); j.position.y = L1; j.rotation.x = 1.05 * curl; fg.add(j); const s2 = new THREE.Mesh(fingerGeo(rr * 0.92, L2), gloveM); s2.position.y = L2 / 2; j.add(s2);
        const j2 = new THREE.Group(); j2.position.y = L2; j2.rotation.x = 0.7 * curl; j.add(j2); const s3 = new THREE.Mesh(fingerGeo(rr * 0.84, L2 * 0.7), gloveM); s3.position.y = L2 * 0.35; j2.add(s3); }
      bakeFingers(hand, palm, thumb, gloveM); }
    g.add(hand); P['h' + k] = hand;
    const foot = new THREE.Group(); const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.15, 6, 12), bootM); boot.rotation.x = Math.PI / 2; boot.scale.set(1, 1, 0.82); boot.position.set(0, 0.0, 0.06); foot.add(boot); const sole = new THREE.Mesh(street ? new THREE.CapsuleGeometry(0.05, 0.17, 4, 10).rotateX(Math.PI / 2).scale(1.05, 0.42, 1.02) : new THREE.BoxGeometry(0.095, 0.022, 0.25), soleM); sole.position.set(0, street ? -0.036 : -0.04, 0.06); foot.add(sole); if (street) { boot.scale.set(1.08, 1.05, 0.9); const lace = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.09), soleM); lace.position.set(0, 0.04, 0.1); lace.rotation.x = 0.35; foot.add(lace); } const toe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.05), armor); toe.position.set(0, 0.01, 0.16); if (!cyc && !casual) foot.add(toe); foot.traverse(m => { if (m.isMesh) m.castShadow = true; }); g.add(foot); P['f' + k] = foot;
  }
  const smooth = street || cyc;
  if (smooth) for (const k of ['L', 'R']) {
    P['arm' + k] = bentLimb((t) => street ? (t > 0.94 ? SKIN : C1) : (t > 0.92 ? GLOVE : C1), leather); g.add(P['arm' + k]);
    P['leg' + k] = bentLimb((t) => street ? C2 : (t > 0.86 ? BOOT : C1), leather); g.add(P['leg' + k]);
    for (const q of ['ua', 'fa', 'th', 'sh', 'e', 'k']) P[q + k].visible = false;
    const arm = P['arm' + k]; Object.defineProperty(P['ua' + k], 'visible', { get: () => false, set: (v) => { arm.visible = v; }, configurable: true }); // vehicles hide 'ua' in first person: that now hides the whole arm
  }
  P.pelvis = new THREE.Mesh(new THREE.SphereGeometry(drv ? 0.11 : street ? 0.105 : cyc ? 0.1 : 0.14, 16, 12), new THREE.MeshStandardMaterial({ color: C2, roughness: casual ? 0.75 : 0.5 })); if (casual || cyc) P.pelvis.scale.set(1.25, 0.66, street || cyc ? 0.72 : 0.85); else P.pelvis.scale.set(1.05, 0.8, 0.85); P.pelvis.castShadow = true; g.add(P.pelvis); if (smooth) P.pelvis.visible = false; // the hoodie / jersey and the two legs cover the hips
  // head: neck + helmet (full-face for riders, vented shell + face for cyclists and operators)
  const head = new THREE.Group(); const neck = new THREE.Mesh(new THREE.CylinderGeometry(casual ? 0.045 : 0.05, 0.058, 0.12, 12), cyc || casual ? skinM : new THREE.MeshStandardMaterial({ color: C2, roughness: 0.5 })); neck.position.y = -0.13; head.add(neck);
  if (casual || cyc) { // bare head: face, hair, ears, eyes, brows, nose, mouth
    const hairM = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.hair ?? 0x17120e).multiplyScalar(1.6), map: hairTex(), roughness: 0.5, metalness: 0.05 }), dk = new THREE.MeshStandardMaterial({ color: 0x120d0a, roughness: 0.25 });
    const sg = new THREE.SphereGeometry(0.1, 30, 24); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.1; if (y < 0) { const k = 1 - 0.3 * Math.pow(-y, 1.6); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * (1 - 0.1 * -y)); } if (p.getZ(i) < 0) p.setZ(i, p.getZ(i) * 0.94); } sg.computeVertexNormals(); }
    const skull = new THREE.Mesh(sg, skinM); skull.scale.set(0.88, 1.12, 1); skull.position.set(0, -0.022, 0.008); head.add(skull);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.104, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hairM); hair.scale.set(0.93, 1.05, 1.04); hair.position.set(0, -0.006, -0.008); hair.rotation.x = -0.55; head.add(hair);
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.06, 18, 10), hairM); quiff.scale.set(1.25, 0.38, 1.02); quiff.position.set(0.014, 0.07, 0.03); quiff.rotation.set(0.3, 0, 0.18); head.add(quiff);
    for (const s of [1, -1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), skinM); ear.scale.set(0.45, 1, 0.75); ear.position.set(s * 0.089, -0.03, -0.004); head.add(ear);
      const E = eyeParts(); const eye = new THREE.Group(); eye.position.set(s * 0.032, -0.012, 0.096); head.add(eye); void dk; // white, brown iris, pupil, a catch light and an upper lid
      const wht = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 14, 10), E.w); wht.scale.set(1.25, 0.82, 0.7); eye.add(wht);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 12, 8), E.i); iris.scale.set(1, 1, 0.45); iris.position.z = 0.0072; eye.add(iris); const pup = new THREE.Mesh(new THREE.SphereGeometry(0.0031, 8, 6), E.p); pup.scale.z = 0.4; pup.position.z = 0.0092; eye.add(pup);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.0014, 6, 4), E.hl); hl.position.set(0.0022, 0.0024, 0.0102); eye.add(hl);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.3), skinM); lid.scale.set(1.28, 0.9, 0.78); lid.rotation.x = 0.15; lid.position.y = 0.0008; eye.add(lid);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.007, 0.01), hairM); brow.position.set(s * 0.034, 0.008, 0.1); brow.rotation.z = s * -0.12; head.add(brow);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), skinM); nose.scale.set(0.72, 1.25, 0.85); nose.rotation.x = -0.3; nose.position.set(0, -0.036, 0.103); head.add(nose);
    { const E = eyeParts(); const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.0026, 0.02, 3, 8), E.lip2); up.rotation.z = Math.PI / 2; up.scale.set(1, 1, 0.6); up.position.set(0, -0.0712, 0.0915); head.add(up); // lips: a darker upper, a fuller lower
      const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.0032, 0.016, 3, 8), E.lip); lo.rotation.z = Math.PI / 2; lo.scale.set(1, 1, 0.6); lo.position.set(0, -0.0765, 0.0905); head.add(lo);
    }
  } else if (!cyc) {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.152, 28, 20), helmetM); shell.scale.set(0.98, 1.02, 1.14); shell.castShadow = true; head.add(shell);
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.13, 22, 12, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.55, Math.PI * 0.3), helmetM); chin.scale.set(1.02, 1, 1.22); chin.position.set(0, -0.015, 0.01); head.add(chin);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.156, 26, 12, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.33, Math.PI * 0.2), visorM); visor.scale.copy(shell.scale); head.add(visor);
    const gasket = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 24), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 })); gasket.rotation.x = Math.PI / 2; gasket.position.y = -0.135; head.add(gasket);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.153, 0.011, 6, 32, Math.PI), new THREE.MeshStandardMaterial({ color: C1, roughness: 0.3 })); stripe.rotation.y = Math.PI / 2; stripe.scale.z = 1.14; head.add(stripe);
    if (kind === 'moto') { const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.07), helmetM); spoiler.position.set(0, 0.06, -0.165); spoiler.rotation.x = -0.5; head.add(spoiler); }
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.03), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 })); vent.position.set(0, 0.12, 0.1); vent.rotation.x = 0.6; head.add(vent);
  }
  if (cyc && !hard) { // road-bike style helmet: long vented shell sitting low on the head, sunglasses, chin strap
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.128, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), helmetM); shell.scale.set(1.02, 0.9, 1.24); shell.position.set(0, 0.012, -0.012); shell.castShadow = true; head.add(shell);
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 8), helmetM); tail.scale.set(1.4, 0.6, 1.2); tail.position.set(0, 0.03, -0.14); head.add(tail);
    const ventM = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7 }); for (const x of [-0.055, 0, 0.055]) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.15), ventM); v.position.set(x, 0.114, 0.0); v.rotation.x = 0.1; head.add(v); }
    const glasses = new THREE.Mesh(new THREE.SphereGeometry(0.104, 20, 6, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.45, Math.PI * 0.1), visorM); glasses.scale.set(0.93, 1.05, 1.06); glasses.position.set(0, -0.034, 0.018); head.add(glasses);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.006, 6, 20, Math.PI), ventM); strap.position.set(0, -0.04, 0.0); strap.rotation.set(0, Math.PI / 2, Math.PI); head.add(strap);
  } else if (hard) { // construction hard hat with a brim all round
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.122, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), helmetM); dome.scale.set(1.0, 0.95, 1.12); dome.position.y = 0.022; dome.castShadow = true; head.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.155, 0.014, 28), helmetM); brim.scale.set(1, 1, 1.18); brim.position.set(0, 0.024, 0.02); head.add(brim);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.24), helmetM); ridge.position.set(0, 0.13, 0); head.add(ridge);
  } else if (street) {
    const capM = new THREE.MeshStandardMaterial({ color: o.cap ?? C2.getHex(), roughness: 0.7 });
    if (o.hat === 'helmet') { // skate helmet: round, matte, a sticker stripe
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.124, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), new THREE.MeshStandardMaterial({ color: o.helmet ?? 0x1d1f24, roughness: 0.55 })); sh.scale.set(1.0, 0.98, 1.1); sh.position.set(0, 0.008, -0.006); sh.castShadow = true; head.add(sh);
      const strip = new THREE.Mesh(new THREE.TorusGeometry(0.123, 0.01, 6, 28, Math.PI), new THREE.MeshStandardMaterial({ color: o.cap ?? 0xffd200, roughness: 0.5 })); strip.rotation.y = Math.PI / 2; strip.scale.set(1, 0.98, 1.1); strip.position.set(0, 0.008, -0.006); head.add(strip);
    } else if (o.hat !== 'none') { // cap worn backwards
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), capM); crown.scale.set(0.98, 0.82, 1.06); crown.position.set(0, 0.02, -0.004); crown.castShadow = true; head.add(crown);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), capM); brim.scale.set(1.05, 1, 0.85); brim.position.set(0, 0.022, -0.1); brim.rotation.x = -0.12; head.add(brim);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), capM); btn.position.set(0, 0.112, 0); head.add(btn);
    }
    // hoodie: hood bunched behind the neck, drawstrings at the front
    const hoodM = new THREE.MeshStandardMaterial({ color: C1, roughness: 0.8 }); const hood = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.05, 10, 20, Math.PI * 1.25), hoodM); hood.rotation.set(Math.PI / 2 + 0.35, 0, Math.PI * 0.875 + Math.PI / 2); hood.position.set(0, -0.2, -0.045); hood.castShadow = true; head.add(hood);
    const strM = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }); for (const x of [-0.035, 0.035]) { const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), strM); sg.position.set(x, -0.29, 0.085); sg.rotation.x = 0.12; head.add(sg); }
  }
  g.add(head); P.head = head;
  const up = V(0, 1, 0), tmp = V(0, 0, 0), tv = V(0, 0, 0), tvn = V(0, 0, 0), tv2 = V(0, 0, 0);
  const span = (m, a, b) => { tmp.subVectors(b, a); const L = tmp.length(); m.position.copy(a).addScaledVector(tmp, 0.5); m.quaternion.setFromUnitVectors(up, tmp.normalize()); m.scale.set(m.userData.r, L + m.userData.r * 0.5, m.userData.r); }; // limbs just reach into the joint spheres, which are as wide as the limbs (capsule-like joints, no knobs)
  const lat = V(1, 0, 0);
  function pose(q) { // q: {hip, neck, hands:[L,R], feet:[L,R], headFwd}
    const { hip, neck } = q; P.pelvis.position.copy(hip); if (q.pelvisOff) P.pelvis.position.add(q.pelvisOff); tv.subVectors(neck, hip); const tl = tv.length(); tvn.copy(tv).normalize(); if (street || cyc) P.pelvis.position.addScaledVector(tvn, street ? -0.085 : -0.05).z -= 0.015; // hips sit inside the jersey / hoodie hem
    torso.position.copy(hip).addScaledVector(tvn, street ? -0.11 : -0.06); torso.quaternion.setFromUnitVectors(up, tvn); torso.scale.set(1, tl + (street ? 0.15 : 0.1), 1); // hoodies hang over the hips
    head.position.copy(neck).addScaledVector(tvn, 0.17).add(q.headOff || V(0, 0, 0)); head.rotation.set(q.headPitch || 0, 0, 0);
    for (const [s, i] of [[1, 0], [-1, 1]]) { const k = i ? 'R' : 'L';
      const sh = neck.clone().addScaledVector(lat, s * (drv ? 0.175 : street ? 0.2 : 0.19)).addScaledVector(tvn, drv ? -0.085 : street ? -0.075 : -0.06); P['s' + k].position.copy(sh); P['s' + k].quaternion.copy(torso.quaternion);
      const hand = q.hands[i]; const el = ik(sh, hand, 0.3, 0.3, q.elbow ? V(s * q.elbow[0], q.elbow[1], q.elbow[2]) : V(s * 0.8, -0.6, -0.2)); P['e' + k].position.copy(el); span(P['ua' + k], sh, el); span(P['fa' + k], el, hand); P['h' + k].position.copy(hand); P['h' + k].quaternion.copy(P['fa' + k].quaternion);
      if (smooth) { tmp.subVectors(el, sh).add(tv2.subVectors(el, hand)); P['arm' + k].userData.set(sh, el, hand, street ? 0.07 : 0.062, street ? 0.058 : 0.05, street ? 0.05 : 0.043, tmp); }
      const hp = hip.clone().addScaledVector(lat, s * 0.11); const ft = q.feet[i]; const kn = ik(hp, ft, 0.44, 0.44, q.knee ? V(s * q.knee[0], q.knee[1], q.knee[2]) : V(s * (q.kneeOut ?? 0.25), 0.1, 1)); P['k' + k].position.copy(kn); span(P['th' + k], hp, kn); span(P['sh' + k], kn, ft);
      if (smooth) { tmp.subVectors(kn, hp).add(tv2.subVectors(kn, ft)); P['leg' + k].userData.set(hp, kn, ft, street ? 0.1 : 0.088, street ? 0.075 : 0.066, street ? 0.068 : 0.052, tmp); } P['f' + k].position.copy(ft); P['f' + k].rotation.set(q.footPitch || 0, 0, 0); }
  }
  if (drv) for (const grp of [head, P.hL, P.hR, P.fL, P.fR]) collapseGroup(grp); // seated drivers: one draw call per head / hand / foot
  return { group: g, pose, head, parts: P };
}

// ------------------------------------------------------------------ common wrapper
function finish(spec, o) {
  const { root, body, paint } = o; const deform = o.deform || [];
  const deformables = deform.map(m => { const pa = m.geometry.attributes.position; return { mesh: m, orig: pa.array.slice(), pa }; });
  const S = spec.shape;
  const car = Object.assign({
    spec, root, body, paint, glassParts: o.glassParts || [], lampGroups: o.lampGroups || [], lamps: o.lamps || { head: [], tail: [], rev: [] }, deformables, special: o.special || {}, kind: spec.kind,
    glass: o.glass || new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.4 }),
    wheels: [[S.zf, true, 1], [S.zf, true, -1], [S.zr, false, 1], [S.zr, false, -1]].map(([z, f, s]) => ({ x: s * S.track / 2, z, front: f, s, misalign: 0, flip: 1 })),
    dims: { L: S.L, W: S.W, wr: S.wr, zf: S.zf, zr: S.zr, track: S.track, H: S.H },
    damage: { front: 0, rear: 0, left: 0, right: 0, total: 0 },
    setPaint(hex) { paint.color.set(hex); }, deformAt(P, D, s, R, total) { return deformCar(car, P, D, s, R, total); }, repair() { repairCar(car); },
  }, o.extra || {});
  snapshotHomes(car); return car;
}
// detailed truck front: chrome grille with slats, headlamp clusters, shaped bumper with fog lamps, plate and tow hooks
function rrShape(w, h, r) { const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function truckFront(body, o) {
  const M = shared(); const { front, gy, gw = 1.6, gh = 1.0, hy, hx = 0.98, by = 0.95, bw = 2.5, lampGroups, deform, head } = o;
  const chrome = M.chrome, dark = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.5, metalness: 0.4 }), steel = o.steel || new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.6, roughness: 0.45 });
  const g = new THREE.Group(); body.add(g);
  // grille: chrome surround + dark recess + horizontal chrome slats + emblem
  const sur = rrShape(gw, gh, 0.08); sur.holes.push(rrShape(gw - 0.14, gh - 0.14, 0.05)); const sg = new THREE.ExtrudeGeometry(sur, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 6 });
  const surM = new THREE.Mesh(sg, chrome); surM.position.set(0, gy, front - 0.03); g.add(surM);
  const rec = new THREE.Mesh(new THREE.PlaneGeometry(gw - 0.12, gh - 0.12), dark); rec.position.set(0, gy, front - 0.04); g.add(rec);
  const nS = Math.max(4, Math.round(gh / 0.13)); const slat = new THREE.BoxGeometry(gw - 0.18, 0.035, 0.06); const slats = []; for (let i = 0; i < nS; i++) { const b = slat.clone(); b.translate(0, gy - gh / 2 + 0.1 + i * (gh - 0.2) / (nS - 1), front + 0.0); slats.push(b); } g.add(new THREE.Mesh(H.merge(slats), chrome));
  const em = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 24), chrome); em.rotation.x = Math.PI / 2; em.scale.set(1.5, 1, 1); em.position.set(0, gy, front + 0.06); g.add(em);
  // headlamp clusters (dark housing, chrome bezel, two projectors, LED strip, amber signal)
  const amber = emissive(0xffa020, 0.5);
  for (const s of [1, -1]) {
    const hg = new THREE.Group(); hg.position.set(s * hx, hy, front + 0.02); g.add(hg);
    const hb = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(0.5, 0.26, 0.06), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 }), chrome); hb.position.z = -0.03; hg.add(hb);
    const hous = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.2), dark); hous.position.z = 0.04; hg.add(hous);
    for (const x of [-0.1, 0.08]) { const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 20), head); lens.rotation.x = Math.PI / 2; lens.position.set(x * s, 0.02, 0.05); hg.add(lens); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 20), chrome); ring.position.set(x * s, 0.02, 0.07); hg.add(ring); }
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.02), head); led.position.set(0, -0.085, 0.05); hg.add(led);
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.04), amber); sig.position.set(s * 0.3, 0, 0.03); hg.add(sig);
    lampGroups.push({ g: hg, mats: [head], kind: 'head', c: V(s * hx, hy, front) });
  }
  // bumper: beveled profile with black insert, fog lamps, plate, tow hooks and a step
  const bs = new THREE.Shape(); bs.moveTo(-0.2, -0.22); bs.lineTo(0.05, -0.22); bs.lineTo(0.17, -0.08); bs.lineTo(0.17, 0.12); bs.lineTo(0.06, 0.22); bs.lineTo(-0.2, 0.22); bs.lineTo(-0.2, -0.22);
  const bg = new THREE.ExtrudeGeometry(bs, { depth: bw, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }); bg.rotateY(-Math.PI / 2); bg.translate(bw / 2, 0, 0);
  const bump = new THREE.Mesh(bg, o.bumperMat || steel); bump.position.set(0, by, front + 0.12); bump.castShadow = true; g.add(bump); if (deform) deform.push(bump);
  const ins = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.62, 0.12, 0.04), dark); ins.position.set(0, by - 0.02, front + 0.3); g.add(ins);
  const fog = emissive(0xfff2d8, 0.25); for (const s of [1, -1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 18), fog); f.rotation.x = Math.PI / 2; f.position.set(s * (bw / 2 - 0.3), by, front + 0.3); g.add(f); const fr = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.01, 6, 18), chrome); fr.position.set(s * (bw / 2 - 0.3), by, front + 0.32); g.add(fr);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 14), new THREE.MeshStandardMaterial({ color: 0xc8161a, roughness: 0.4 })); hook.position.set(s * 0.55, by - 0.25, front + 0.22); g.add(hook); }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), new THREE.MeshStandardMaterial({ map: TEX.plate(o.plate || '82 사 2501'), roughness: 0.4 })); plate.position.set(0, by - 0.12, front + 0.31); g.add(plate);
  const stepM = new THREE.MeshStandardMaterial({ color: 0x9a9da2, metalness: 0.9, roughness: 0.35, map: TEX.brushed() }); const step = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.2), stepM); step.position.set(0, by + 0.24, front + 0.16); g.add(step);
  return { bump, g };
}
export const H = { loft, box, slab, tube, V, emissive, tireGeo, spokedRim, discGeo, finish, truckFront, merge: mergeG, rrShape };
export function buildExtraVehicle(spec, opt = {}) {
  if (spec.kind === 'bike') return buildMoto(spec, opt);
  if (spec.kind === 'bicycle') return buildBicycle(spec, opt);
  return buildHeli(spec, opt);
}

// ------------------------------------------------------------------ MOTORCYCLE
function buildMoto(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.paint || spec.paints[0]), metalness: spec.metal, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 });
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, roughness: 0.3, clearcoat: 1 }); const blackG = new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.35, metalness: 0.3 });
  const alu = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.95, roughness: 0.25, map: TEX.brushed() }); const gold = new THREE.MeshStandardMaterial({ color: 0xd8a537, metalness: 0.95, roughness: 0.2 });
  const ti = new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: 1, roughness: 0.28 }); const seatM = new THREE.MeshStandardMaterial({ map: TEX.leather('#151515', '#555'), roughness: 0.7 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1a2230, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const deform = [];
  // bodywork
  const bw = loft([[-0.88, 0.02, 0.86, 0.9], [-0.74, 0.08, 0.78, 0.94], [-0.5, 0.12, 0.7, 0.89], [-0.25, 0.15, 0.66, 0.84], [0.0, 0.17, 0.6, 0.99], [0.2, 0.19, 0.56, 1.05], [0.38, 0.22, 0.52, 1.07, 2.8], [0.55, 0.2, 0.66, 1.03, 2.6], [0.68, 0.14, 0.7, 0.95, 2.6], [0.79, 0.04, 0.74, 0.86]]);
  const bodyMesh = new THREE.Mesh(bw.patch(0, 1, 0.12, 0.88, 70, 44), paint); bodyMesh.castShadow = true; body.add(bodyMesh); deform.push(bodyMesh);
  const belly = loft([[-0.05, 0.12, 0.3, 0.62], [0.12, 0.2, 0.26, 0.62], [0.32, 0.21, 0.3, 0.6], [0.46, 0.17, 0.42, 0.62]]);
  const bm = new THREE.Mesh(belly.patch(0, 1, 0, 1, 24, 30), blackG); bm.castShadow = true; body.add(bm); deform.push(bm);
  const decalStripe = new THREE.Mesh(bw.patch(0.42, 0.95, 0.45, 0.55, 30, 4), white); decalStripe.scale.set(1.004, 1.002, 1); body.add(decalStripe); deform.push(decalStripe);
  const seat = loft([[-0.5, 0.06, 0.84, 0.88], [-0.42, 0.13, 0.8, 0.89], [-0.15, 0.15, 0.79, 0.88], [0.0, 0.15, 0.82, 0.91]]); const sm = new THREE.Mesh(seat.patch(0, 1, 0, 1, 20, 24), seatM); body.add(sm);
  const ws = loft([[0.38, 0.17, 0.98, 1.13], [0.52, 0.14, 0.99, 1.08], [0.66, 0.05, 0.93, 0.97]]); const wsm = new THREE.Mesh(ws.patch(0.05, 0.95, 0.3, 0.7, 16, 12), glass); wsm.renderOrder = 2; body.add(wsm);
  // lights
  const head = emissive(0xeef6ff, 1.2), tail = emissive(0xff1515, 0.4); const lampGroups = [];
  const hls = []; for (const s of [1, -1]) { const l = box(0.085, 0.026, 0.03, head); l.position.set(s * 0.085, 0.82, 0.74); l.rotation.set(0.15, s * 0.5, s * 0.25); body.add(l); hls.push(l); }
  const intake = box(0.05, 0.035, 0.02, M.black); intake.position.set(0, 0.79, 0.785); body.add(intake);
  const tl = box(0.11, 0.025, 0.03, tail); tl.position.set(0, 0.87, -0.86); body.add(tl);
  lampGroups.push({ g: hls[0], mats: [head], kind: 'head', c: V(0, 0.82, 0.74) }, { g: tl, mats: [tail], kind: 'tail', c: V(0, 0.87, -0.86) });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.1), new THREE.MeshStandardMaterial({ map: TEX.plate('서울 가 1234'), roughness: 0.4 })); plate.rotation.y = Math.PI; plate.position.set(0, 0.62, -0.9); plate.rotation.x = -0.3; body.add(plate); body.add(rod(V(0, 0.8, -0.78), V(0, 0.66, -0.88), 0.012, blackG));
  // engine, frame, exhaust
  const eng = box(0.36, 0.3, 0.34, new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.7, roughness: 0.45 })); eng.position.set(0, 0.47, 0.12); body.add(eng);
  for (let i = 0; i < 6; i++) { const f = box(0.38, 0.012, 0.3, alu); f.position.set(0, 0.6 + i * 0.022, 0.18); body.add(f); }
  for (const s of [1, -1]) { body.add(slab(V(s * 0.12, 0.93, 0.45), V(s * 0.15, 0.52, -0.1), 0.05, 0.13, alu)); body.add(slab(V(s * 0.12, 0.48, -0.12), V(s * 0.1, 0.31, -0.7), 0.04, 0.1, alu)); const peg = rod(V(s * 0.11, 0.36, -0.18), V(s * 0.19, 0.36, -0.18), 0.014, alu); body.add(peg); }
  const hdr = []; for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.06; hdr.push(tube([[x, 0.5, 0.3], [x * 1.1, 0.32, 0.36], [x * 0.6, 0.17, 0.18], [-0.05, 0.18, -0.1], [-0.12, 0.3, -0.3], [-0.16, 0.48, -0.44]], 0.02, ti, 30)); } hdr.forEach(h => body.add(h));
  const muf = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.42, 18), ti); muf.position.set(-0.18, 0.56, -0.56); muf.rotation.x = Math.PI / 2 - 0.45; body.add(muf); const mcap = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), new THREE.MeshStandardMaterial({ map: TEX.carbon() })); mcap.position.set(-0.18, 0.65, -0.75); mcap.rotation.x = Math.PI - 0.45 + Math.PI / 2 - Math.PI / 2; mcap.lookAt(-0.18, 0.75, -0.95); body.add(mcap);
  // rear wheel
  const tg = tireGeo(0.31, 0.19); const rearSpin = new THREE.Group(); rearSpin.position.set(0, 0.31, -0.7); body.add(rearSpin);
  rearSpin.add(new THREE.Mesh(tg.g, M.tire)); const rimM = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, metalness: 0.8, roughness: 0.3 });
  rearSpin.add(spokedRim(tg.rimR, 0.17, rimM, 6)); const rd = new THREE.Mesh(discGeo(0.11, 8), M.disc); rd.position.x = 0.07; rearSpin.add(rd); const spr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 24), alu); spr.rotation.z = Math.PI / 2; spr.position.x = -0.08; rearSpin.add(spr);
  const rfend = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.15, 24, 1, true, Math.PI * 0.2, Math.PI * 0.5), blackG); rfend.rotation.z = Math.PI / 2; rfend.position.set(0, 0.31, -0.7); body.add(rfend);
  // front assembly (steers around fork axis)
  const headPt = V(0, 0.98, 0.47), axle = V(0, 0.31, 0.72); const axis = V(0, 0, 0).subVectors(headPt, axle).normalize();
  const fork = new THREE.Group(); fork.position.copy(headPt); fork.quaternion.setFromUnitVectors(V(0, 1, 0), axis); body.add(fork);
  const steerG = new THREE.Group(); fork.add(steerG); const content = new THREE.Group(); content.quaternion.copy(fork.quaternion).invert(); content.position.copy(headPt).applyQuaternion(content.quaternion).negate(); steerG.add(content);
  for (const s of [1, -1]) { content.add(rod(V(s * 0.1, 0.98, 0.47), V(s * 0.1, 0.62, 0.6), 0.03, gold, 14)); content.add(rod(V(s * 0.1, 0.62, 0.6), V(s * 0.1, 0.31, 0.72), 0.024, blackG, 12)); }
  const clamp1 = box(0.28, 0.035, 0.08, alu); clamp1.position.set(0, 0.98, 0.47); content.add(clamp1);
  const grips = []; for (const s of [1, -1]) { content.add(rod(V(s * 0.1, 0.92, 0.47), V(s * 0.3, 0.89, 0.41), 0.014, alu)); const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.12, 10), M.tire); gp.position.set(s * 0.33, 0.885, 0.4); gp.rotation.z = Math.PI / 2; content.add(gp); const mk = new THREE.Object3D(); mk.position.set(s * 0.32, 0.89, 0.4); content.add(mk); grips.push(mk); content.add(rod(V(s * 0.27, 0.9, 0.43), V(s * 0.34, 0.9, 0.5), 0.006, alu)); }
  const fspin = new THREE.Group(); fspin.position.copy(axle); content.add(fspin); const ftg = tireGeo(0.3, 0.12); fspin.add(new THREE.Mesh(ftg.g, M.tire)); fspin.add(spokedRim(ftg.rimR, 0.1, rimM, 6));
  for (const s of [1, -1]) { const d = new THREE.Mesh(discGeo(0.16, 14), M.disc); d.position.x = s * 0.07; fspin.add(d); const cal = box(0.04, 0.12, 0.06, gold); cal.position.set(s * 0.085, 0.43, 0.6); content.add(cal); }
  const ffend = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 20, 1, true, -Math.PI * 0.15, Math.PI * 0.5), paint); ffend.rotation.z = Math.PI / 2; ffend.position.copy(axle); content.add(ffend);
  const cl = canvasScreen(512, 200); const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.06), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); dash.position.set(0, 1.04, 0.43); dash.rotation.order = 'YXZ'; dash.rotation.set(-0.9, Math.PI, 0); body.add(dash);
  for (const s of [1, -1]) { const mir = box(0.08, 0.04, 0.03, paint); mir.position.set(s * 0.24, 1.07, 0.5); body.add(mir); body.add(rod(V(s * 0.17, 1.03, 0.5), V(s * 0.22, 1.06, 0.5), 0.006, blackG)); }
  // rider
  const rider = buildRider({ suit: opt.paint || spec.paints[0], suit2: 0x111111, helmet: opt.paint || spec.paints[0], kind: 'moto' }); body.add(rider.group);
  flattenByMaterial(body, new Set([rider.group, fork, rearSpin, bodyMesh, bm, decalStripe]), new Set([alu, ti, blackG, gold, M.black]));
  root.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });
  const state = { lean: 0, wheelie: 0 };
  const extra = {
    inter: { group: new THREE.Group(), steer: new THREE.Group(), cluster: cl, screen: canvasScreen(64, 64), eye: V(0, 1.22, -0.08), mirrorMat: new THREE.MeshBasicMaterial(), mirrorMesh: new THREE.Object3D(), mirrorPos: V(), accent: new THREE.MeshStandardMaterial({ emissive: 0xff3030 }), noMirror: true, hideInFP: [rider.head, rider.parts.torso] },
    rider,
    animate(v, dt, fp) {
      const ay = v.ayLat; const target = clamp(-Math.atan2(ay, 9.81) * 1.08, -0.95, 0.95) * clamp(v.speed / 3, 0, 1); state.lean = lerp(state.lean, target, 1 - Math.exp(-dt * 7));
      const wt = v.axLong > 5 && v.kmh < 140 && v.thr > 0.8 ? clamp((v.axLong - 5) * 0.06, 0, 0.3) : 0; state.wheelie = lerp(state.wheelie, wt, 1 - Math.exp(-dt * (wt > state.wheelie ? 3 : 6)));
      root.position.set(v.x, v.y - v.wr + Math.sin(state.wheelie) * 0.72, v.z); root.rotation.set(-v.pitch * 0.4 - state.wheelie, v.yaw, state.lean, 'YXZ');
      steerG.rotation.y = v.steerAngle * 1.2; fspin.rotation.x = v.wheels[0].rot; rearSpin.rotation.x = v.wheels[2].rot;
      const tuck = clamp(v.kmh / 160, 0, 1); root.updateMatrixWorld(true); const hands = grips.map(gp => body.worldToLocal(gp.getWorldPosition(V(0, 0, 0))));
      const hip = V(0, 0.92, -0.22 + tuck * 0.03); const neck = V(-state.lean * 0.05, lerp(1.32, 1.2, tuck), lerp(0.02, 0.16, tuck));
      rider.pose({ hip, neck, hands, feet: [V(0.17, 0.4, -0.14), V(-0.17, 0.4, -0.14)], kneeOut: 0.55, headPitch: lerp(-0.1, 0.25, tuck), headOff: V(0, 0, 0.02) });
      rider.head.visible = rider.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) rider.parts[k].visible = !fp;
    },
  };
  return finish(spec, { root, body, paint, deform, lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, glassParts: [], extra, glass });
}

// ------------------------------------------------------------------ BICYCLE
function buildBicycle(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.paint || spec.paints[0]), metalness: spec.metal, roughness: 0.25, clearcoat: 1 });
  const carbon = new THREE.MeshStandardMaterial({ map: TEX.carbon(), roughness: 0.25, metalness: 0.4 }); const blackG = new THREE.MeshStandardMaterial({ color: 0x111112, roughness: 0.4, metalness: 0.3 }); const alu = new THREE.MeshStandardMaterial({ color: 0xc0c4ca, metalness: 0.95, roughness: 0.25 });
  const R = 0.34; const fA = V(0, R, 0.5), rA = V(0, R, -0.49); const bb = V(0, 0.27, -0.02); const seatTop = V(0, 0.86, -0.2); const headTop = V(0, 0.84, 0.38), headBot = V(0, 0.68, 0.42);
  const deform = [];
  const t = (a, b, r, m = paint) => { const x = rod(a, b, r, m, 12); x.castShadow = true; body.add(x); deform.push(x); return x; };
  t(headTop, seatTop.clone().add(V(0, -0.05, 0.03)), 0.019); t(headBot, bb, 0.026); t(bb, seatTop, 0.022); t(headTop, headBot, 0.026);
  for (const s of [1, -1]) { t(bb.clone().add(V(s * 0.03, 0, 0)), rA.clone().add(V(s * 0.06, 0, 0)), 0.012); t(seatTop.clone().add(V(s * 0.015, -0.06, -0.02)), rA.clone().add(V(s * 0.06, 0, 0)), 0.01); }
  const post = rod(seatTop, seatTop.clone().add(V(0, 0.1, -0.03)), 0.014, carbon); body.add(post);
  const sad = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.18, 4, 10), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 })); sad.rotation.x = Math.PI / 2; sad.scale.set(1, 1, 0.4); sad.position.set(0, 0.97, -0.24); body.add(sad);
  // wheels
  const mkWheel = () => { const g = new THREE.Group(); const tg = new THREE.TorusGeometry(R - 0.014, 0.014, 10, 48); tg.rotateY(Math.PI / 2); g.add(new THREE.Mesh(tg, M.tire)); const rimG = new THREE.CylinderGeometry(R - 0.026, R - 0.075, 0.024, 40, 1, true); rimG.rotateZ(Math.PI / 2); g.add(new THREE.Mesh(rimG, carbon)); g.add(spokedRim(R - 0.075, 0.03, alu, 20, 'thin')); return g; };
  const fspinW = mkWheel(), rspin = mkWheel(); rspin.position.copy(rA); body.add(rspin);
  const cassette = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 20), alu); cassette.rotation.z = Math.PI / 2; cassette.position.x = -0.04; rspin.add(cassette);
  // crank
  const crank = new THREE.Group(); crank.position.copy(bb); body.add(crank);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 36), alu); ring.rotation.y = Math.PI / 2; ring.position.x = -0.06; crank.add(ring); const spider = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.006, 5), blackG); spider.rotation.z = Math.PI / 2; spider.position.x = -0.06; crank.add(spider);
  const pedals = []; for (const s of [1, -1]) { const arm = box(0.015, 0.17, 0.03, alu); arm.position.set(s * -0.075, s * -0.085, 0); crank.add(arm); const pd = box(0.09, 0.015, 0.06, blackG); pd.position.set(s * -0.11, s * -0.17, 0); crank.add(pd); pedals.push(pd); }
  const chain = new THREE.Group(); for (const y of [0.1, -0.1]) chain.add(rod(V(-0.06, y, 0), V(-0.06, y * 0.5, -0.47), 0.004, blackG)); chain.position.copy(bb); body.add(chain);
  // front assembly
  const axis = V(0, 0, 0).subVectors(headTop, fA).normalize(); const fork = new THREE.Group(); fork.position.copy(headTop); fork.quaternion.setFromUnitVectors(V(0, 1, 0), axis); body.add(fork);
  const steerG = new THREE.Group(); fork.add(steerG); const content = new THREE.Group(); content.quaternion.copy(fork.quaternion).invert(); content.position.copy(headTop).applyQuaternion(content.quaternion).negate(); steerG.add(content);
  for (const s of [1, -1]) content.add(tube([[s * 0.02, 0.68, 0.42], [s * 0.05, 0.5, 0.47], [s * 0.055, R, 0.5]], 0.012, carbon, 12));
  fspinW.position.copy(fA); content.add(fspinW);
  content.add(rod(V(0, 0.86, 0.38), V(0, 0.9, 0.48), 0.016, blackG));
  const bar = tube([[0.21, 0.78, 0.48], [0.21, 0.8, 0.58], [0.2, 0.9, 0.56], [0.2, 0.9, 0.5], [0, 0.9, 0.48], [-0.2, 0.9, 0.5], [-0.2, 0.9, 0.56], [-0.21, 0.8, 0.58], [-0.21, 0.78, 0.48]], 0.013, blackG, 60); content.add(bar);
  const grips = []; for (const s of [1, -1]) { const hood = box(0.03, 0.05, 0.06, blackG); hood.position.set(s * 0.2, 0.92, 0.57); content.add(hood); const mk = new THREE.Object3D(); mk.position.set(s * 0.2, 0.93, 0.57); content.add(mk); grips.push(mk); }
  const lamp = emissive(0xffffff, 1.2); const lb = box(0.04, 0.03, 0.05, lamp); lb.position.set(0, 0.86, 0.52); content.add(lb); const tl = emissive(0xff1515, 0.6); const tlb = box(0.03, 0.05, 0.02, tl); tlb.position.set(0, 0.86, -0.29); body.add(tlb);
  const cl = canvasScreen(512, 200); const comp = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.04), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); comp.position.set(0, 0.935, 0.5); comp.rotation.set(-1.2, Math.PI, 0, 'YXZ'); content.add(comp);
  const rider = buildRider({ suit: opt.paint || spec.paints[0], suit2: 0x1a1a1a, helmet: 0xf4f4f4, kind: 'cyclist' }); body.add(rider.group);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const state = { lean: 0, crankA: 0 };
  const extra = {
    inter: { group: new THREE.Group(), steer: new THREE.Group(), cluster: cl, screen: canvasScreen(64, 64), eye: V(0, 1.46, -0.04), mirrorMat: new THREE.MeshBasicMaterial(), mirrorMesh: new THREE.Object3D(), mirrorPos: V(), accent: new THREE.MeshStandardMaterial({ emissive: 0x30d0ff }), noMirror: true, hideInFP: [rider.head, rider.parts.torso] },
    rider,
    animate(v, dt, fp) {
      const target = clamp(-Math.atan2(v.ayLat, 9.81) * 1.05, -0.8, 0.8) * clamp(v.speed / 2, 0, 1); state.lean = lerp(state.lean, target, 1 - Math.exp(-dt * 6));
      const pedaling = v.thr > 0.05 && v.vLong > 0.2; if (pedaling) state.crankA += v.rpm / 60 * Math.PI * 2 * dt;
      const sway = pedaling ? Math.sin(state.crankA) * 0.05 * v.thr : 0;
      root.position.set(v.x, v.y - v.wr, v.z); root.rotation.set(-v.pitch * 0.4, v.yaw, state.lean + sway * 0.5, 'YXZ');
      steerG.rotation.y = v.steerAngle * 1.25; fspinW.rotation.x = v.wheels[0].rot; rspin.rotation.x = v.wheels[2].rot; crank.rotation.x = state.crankA;
      root.updateMatrixWorld(true); const hands = grips.map(gp => body.worldToLocal(gp.getWorldPosition(V(0, 0, 0)))); const feet = pedals.map(pd => body.worldToLocal(pd.getWorldPosition(V(0, 0, 0))).add(V(0, 0.03, 0)));
      const stand = v.thr > 0.9 && v.speed < 6 ? 0.08 : 0; const hip = V(-sway * 0.3, 0.99 + stand, -0.24 + stand); const neck = V(sway * 0.6, 1.44 + stand * 0.5, 0.18);
      rider.pose({ hip, neck, hands, feet, kneeOut: 0.12, headPitch: -0.35, footPitch: 0 });
      rider.head.visible = rider.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) rider.parts[k].visible = !fp;
    },
  };
  return finish(spec, { root, body, paint, deform, lampGroups: [{ g: lb, mats: [lamp], kind: 'head', c: V(0, 0.86, 0.52) }, { g: tlb, mats: [tl], kind: 'tail', c: V(0, 0.86, -0.29) }], lamps: { head: [lamp], tail: [tl], rev: [] }, extra });
}

// ------------------------------------------------------------------ HELICOPTER
function buildHeli(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.paint || spec.paints[0]), metalness: spec.metal, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf3f3f3, roughness: 0.3, clearcoat: 1, side: THREE.DoubleSide }); const dark = new THREE.MeshStandardMaterial({ color: 0x1d1e21, roughness: 0.5, metalness: 0.4 }); const alu = new THREE.MeshStandardMaterial({ color: 0xaab0b8, metalness: 0.9, roughness: 0.3 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0f1a24, metalness: 0.25, roughness: 0.03, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
  const deform = [], glassParts = [];
  const fl = loft([[-1.75, 0.34, 1.22, 1.9, 3], [-1.1, 0.68, 0.62, 2.06, 3.2], [-0.2, 0.8, 0.46, 2.12, 3.4], [0.7, 0.8, 0.46, 2.08, 3.2], [1.45, 0.72, 0.52, 1.9, 2.8], [2.05, 0.5, 0.7, 1.55, 2.4], [2.4, 0.08, 0.98, 1.18, 2.2]]);
  const add = (g, m, d = true) => { const x = new THREE.Mesh(g, m); x.castShadow = !m.transparent; x.receiveShadow = true; body.add(x); if (d) deform.push(x); return x; };
  add(fl.patch(0, 0.62, 0, 1, 40, 48), paint);
  add(fl.patch(0.62, 1, 0, 0.3, 24, 14), white); add(fl.patch(0.62, 1, 0.7, 1, 24, 14), white);
  const can = add(fl.patch(0.62, 0.995, 0.3, 0.7, 28, 28), glass); can.renderOrder = 2; glassParts.push(can);
  for (const [a0, a1] of [[0.22, 0.31], [0.69, 0.78]]) { const w = add(fl.patch(0.4, 0.6, a0, a1, 10, 6), glass); w.scale.setScalar(1.002); w.renderOrder = 2; glassParts.push(w); }
  const stripeG = fl.patch(0.05, 0.62, 0.32, 0.36, 30, 2); add(stripeG, white).scale.setScalar(1.003); const stripe2 = fl.patch(0.05, 0.62, 0.64, 0.68, 30, 2); add(stripe2, white).scale.setScalar(1.003);
  // cowling + exhaust + mast + rotor
  const cow = loft([[-1.5, 0.25, 1.95, 2.25], [-1.1, 0.42, 1.95, 2.5], [0.2, 0.45, 1.95, 2.48], [0.7, 0.3, 1.95, 2.3]]); add(cow.patch(0, 1, 0, 1, 20, 24), paint);
  for (const s of [1, -1]) { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.3, 14, 1, true), dark); ex.position.set(s * 0.3, 2.3, -1.45); ex.rotation.x = -1.2; body.add(ex); }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.45, 14), alu); mast.position.set(0, 2.68, 0.0); body.add(mast);
  const rotor = new THREE.Group(); rotor.position.set(0, 2.92, 0.0); body.add(rotor);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.16, 16), dark); rotor.add(hub);
  const bladeG = new THREE.BoxGeometry(0.3, 0.035, 5.1); bladeG.translate(0, 0, 2.75); const bp = bladeG.attributes.position; for (let i = 0; i < bp.count; i++) { const z = bp.getZ(i); bp.setX(i, bp.getX(i) * (z > 4.9 ? 0.75 : 1)); } bladeG.computeVertexNormals();
  const bladeM = new THREE.MeshStandardMaterial({ color: 0x2a2b2f, roughness: 0.45, metalness: 0.3 }); const tipM = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.4 });
  const blades = new THREE.Group(); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(bladeG, bladeM); b.rotation.y = i * Math.PI / 2; b.rotation.z = 0.02; b.castShadow = true; blades.add(b); const tip = box(0.31, 0.037, 0.25, tipM); tip.position.set(Math.sin(i * Math.PI / 2) * 5.7, 0, Math.cos(i * Math.PI / 2) * 5.7); tip.rotation.y = i * Math.PI / 2; blades.add(tip); } rotor.add(blades);
  const discTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, 'rgba(40,40,44,0.15)'); g.addColorStop(0.85, 'rgba(40,40,44,0.28)'); g.addColorStop(0.95, 'rgba(242,194,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.85, 48), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.01; rotor.add(disc);
  // tail boom, fins, tail rotor
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.3, 4.9, 20), paint); boom.rotation.x = Math.PI / 2; boom.position.set(0, 1.78, -4.1); body.add(boom); deform.push(boom);
  const finS = new THREE.Shape(); finS.moveTo(0, 0); finS.lineTo(0.7, 0); finS.lineTo(0.45, 1.25); finS.lineTo(0.05, 1.3); finS.lineTo(-0.15, 0.2); const finG = new THREE.ExtrudeGeometry(finS, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }); finG.rotateY(Math.PI / 2); finG.translate(0.03, 1.65, -6.0);
  add(finG, paint); const stab = box(1.6, 0.05, 0.4, paint); stab.position.set(0, 1.75, -5.2); body.add(stab); for (const s of [1, -1]) { const ep = box(0.04, 0.35, 0.35, white); ep.position.set(s * 0.8, 1.8, -5.2); body.add(ep); }
  const trotor = new THREE.Group(); trotor.position.set(0.18, 2.55, -6.15); body.add(trotor); for (let i = 0; i < 2; i++) { const tb = box(0.02, 0.7, 0.1, bladeM); tb.position.y = 0; tb.rotation.x = i * Math.PI; tb.geometry.translate(0, 0.35, 0); trotor.add(tb); } const thub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), dark); thub.rotation.z = Math.PI / 2; trotor.add(thub);
  // skids
  for (const s of [1, -1]) { body.add(tube([[s * 1.15, 0.08, -1.7], [s * 1.15, 0.06, 1.3], [s * 1.15, 0.12, 1.75], [s * 1.15, 0.32, 1.95]], 0.045, alu, 30)); for (const z of [-0.9, 0.9]) body.add(tube([[s * 1.15, 0.07, z], [s * 1.05, 0.35, z], [s * 0.65, 0.55, z]], 0.04, alu, 16)); }
  // lights
  const beacon = emissive(0xff2020, 0), navL = emissive(0xff2020, 1), navR = emissive(0x20ff60, 1), land = emissive(0xffffff, 0.8);
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), beacon); b1.position.set(0, 2.52, -1.2); body.add(b1); const b2 = b1.clone(); b2.position.set(0, 0.42, -0.4); body.add(b2);
  const nl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), navL); nl.position.set(0.82, 1.75, -5.2); body.add(nl); const nr = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), navR); nr.position.set(-0.82, 1.75, -5.2); body.add(nr);
  const ll = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), land); ll.position.set(0, 0.68, 2.08); ll.rotation.x = 0.6; body.add(ll);
  // registration
  const regT = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '900 70px sans-serif'; x.textBaseline = 'middle'; x.fillText('HL9612', 16, 52); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const s of [1, -1]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.2), new THREE.MeshStandardMaterial({ map: regT, transparent: true, roughness: 0.4 })); r.position.set(s * 0.255, 1.8, -3.6); r.rotation.y = s * Math.PI / 2; r.rotation.z = -s * 0.045; body.add(r); }
  // interior
  const inter = new THREE.Group(); body.add(inter); const seatM = new THREE.MeshStandardMaterial({ map: TEX.leather('#3a3d42', '#777'), roughness: 0.7 });
  for (const sx of [0.38, -0.38]) { const s1 = box(0.5, 0.12, 0.5, seatM); s1.position.set(sx, 0.85, 0.75); inter.add(s1); const s2 = box(0.5, 0.65, 0.12, seatM); s2.position.set(sx, 1.2, 0.48); s2.rotation.x = -0.12; inter.add(s2); }
  const bench = box(1.3, 0.12, 0.5, seatM); bench.position.set(0, 0.85, -0.55); inter.add(bench); const bb = box(1.3, 0.6, 0.12, seatM); bb.position.set(0, 1.2, -0.82); inter.add(bb);
  const floor = box(1.5, 0.04, 3.2, new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.9 })); floor.position.set(0, 0.58, 0.2); inter.add(floor);
  const panel = box(1.2, 0.3, 0.25, M.dash); panel.position.set(0, 1.25, 1.55); panel.rotation.x = -0.35; inter.add(panel);
  const cl = canvasScreen(512, 200); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.23), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); scr.position.set(-0.05, 1.29, 1.42); scr.rotation.set(0.35, Math.PI, 0); inter.add(scr);
  const cyc = new THREE.Group(); cyc.position.set(-0.38, 0.88, 1.0); inter.add(cyc); cyc.add(rod(V(0, 0, 0), V(0, 0.45, -0.05), 0.016, dark)); const cg = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.08, 4, 8), dark); cg.position.set(0, 0.48, -0.05); cyc.add(cg);
  const pilot = buildRider({ suit: 0x2d3b2d, suit2: 0x1a1d1a, helmet: 0xe8e8e8, kind: 'pilot' }); inter.add(pilot.group);
  pilot.pose({ hip: V(-0.38, 0.98, 0.68), neck: V(-0.38, 1.5, 0.66), hands: [V(-0.1, 1.0, 0.85), V(-0.38, 1.35, 0.95)], feet: [V(-0.28, 0.66, 1.4), V(-0.48, 0.66, 1.4)], kneeOut: 0.1, headPitch: 0.05 });
  root.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });
  const state = { rotor: 0, ang: 0, tAng: 0, beacon: 0 };
  const extra = {
    inter: { group: inter, steer: cyc, cluster: cl, screen: canvasScreen(64, 64), eye: V(-0.38, 1.66, 0.78), mirrorMat: new THREE.MeshBasicMaterial(), mirrorMesh: new THREE.Object3D(), mirrorPos: V(), accent: new THREE.MeshStandardMaterial({ emissive: 0x40ff90 }), noMirror: true, hideInFP: [pilot.head, pilot.parts.torso] },
    rider: pilot, rotorDisc: disc,
    animate(h, dt, fp, night) {
      state.ang += h.rotor * 40 * dt; state.tAng += h.rotor * 190 * dt; blades.rotation.y = state.ang; trotor.rotation.x = state.tAng;
      blades.visible = h.rotor < 0.75 || fp; disc.material.opacity = clamp((h.rotor - 0.45) * 2.5, 0, 1); if (!blades.visible) disc.material.opacity = 1;
      root.position.set(h.x, h.y, h.z); root.rotation.set(h.pitch, h.yaw, h.roll, 'YXZ'); cyc.rotation.set(h.joyY * 0.25, 0, h.joyX * 0.25);
      state.beacon = (state.beacon + dt) % 1.2; beacon.emissiveIntensity = state.beacon < 0.12 ? 6 : 0; land.emissiveIntensity = night ? 4 : 0.8;
      pilot.head.visible = pilot.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) pilot.parts[k].visible = !fp;
      ck.update(h, fp, dt); panel.visible = scr.visible = cyc.visible = pilot.group.visible = !fp;
    },
  };
  const ck = buildCockpit('heli', V(-0.38, 1.66, 0.78)); root.add(ck.group);
  return finish(spec, { root, body, paint, deform, glassParts, glass, lampGroups: [{ g: ll, mats: [land], kind: 'head', c: V(0, 0.68, 2.08) }], lamps: { head: [land], tail: [navL, navR], rev: [] }, extra });
}

// ------------------------------------------------------------------ seated driver for car / bus / truck cabins
// d: { hip, head, sw0 (wheel mount, hands go on its rim), R, hz, feet:[L,R], kind, colours… }
const DRV_SHIRT = [0xf2f2f2, 0x1f2a44, 0x5a6470, 0x2b2b2d, 0x7a8fa6, 0x8a2b2b, 0x3d5a3d, 0xd8cfc0, 0x2f4f6f, 0xb8a27a];
const DRV_PANTS = [0x2a3550, 0x1c1d20, 0x4a4f57, 0x6b5a45, 0x30343a];
const DRV_SKIN = [0xe2b394, 0xd9a27c, 0xc68d68, 0xeac2a4, 0xb97f5c];
const DRV_HAIR = [0x17120e, 0x1f1712, 0x2e2118, 0x101010, 0x3a2a1e];
export function seatDriver(inter, d, spec) {
  let h = 7; for (const ch of spec.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const pick = (a, k) => a[(h >>> k) % a.length];
  const r = buildRider({ kind: d.kind || 'driver', suit: d.suit ?? pick(DRV_SHIRT, 0), suit2: d.suit2 ?? pick(DRV_PANTS, 5), skin: pick(DRV_SKIN, 9), hair: pick(DRV_HAIR, 13), shoe: d.shoe, helmet: d.helmet ?? 0xf5d90a });
  r.group.traverse(o => { if (o.isMesh) o.castShadow = false; }); inter.group.add(r.group);
  const tv = V(0, 0, 0).subVectors(d.head, d.hip).normalize(); const neck = d.head.clone().addScaledVector(tv, -0.17);
  const hands = [V(0, 0, 0), V(0, 0, 0)], sw = d.sw0; let last = 1e9, lastFp = null; const rz0 = sw.rotation.z; sw.rotation.z = 0; sw.updateMatrix(); const M0 = sw.matrix.clone(); sw.rotation.z = rz0; // wheel mount without its steering spin
  const P = r.parts; const fpHide = [r.head, P.torso, P.pelvis, P.sL, P.sR, P.uaL, P.uaR];
  const q = { hip: d.hip, neck, hands, feet: d.feet, pelvisOff: d.kind ? null : V(0, 0.01, -0.025), knee: d.knee || [0.1, 1, 0.15], elbow: d.elbow || [0.55, -1, -0.15], headPitch: d.headPitch || 0, footPitch: d.footPitch ?? -0.35 };
  function update(steerRot, fp) {
    const a = clamp(steerRot || 0, -1.25, 1.25);
    if (Math.abs(a - last) > 0.003) { last = a; const c = Math.cos(a), sn = Math.sin(a); hands[0].set(c * d.R, sn * d.R, d.hz ?? -0.02).applyMatrix4(M0); hands[1].set(-c * d.R, -sn * d.R, d.hz ?? -0.02).applyMatrix4(M0); r.pose(q); }
    if (fp !== lastFp) { lastFp = fp; for (const o of fpHide) o.visible = !fp; }
  }
  update(0, false); return { group: r.group, update, rider: r };
}
HOOK.seat = seatDriver;
