import * as THREE from 'three';
import { TEX, clamp, lerp } from './util.js';
import { shared, rod, curve1D, canvasScreen, deformCar, repairCar, snapshotHomes, flattenByMaterial } from './cars.js';

// ------------------------------------------------------------------ specs
export const EXTRA = [
  {
    id: 'superbike', cat: '이륜', kind: 'bike', badge: 'S', name: '스트라다 1000RR', cls: '슈퍼스포츠 바이크', engine: '1.0L 직렬4', hp: 210, torque: 113, mass: 285, drive: 'RWD', top: 299, z100: 3.0,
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
export function buildRider(o) {
  const g = new THREE.Group(); const suit = new THREE.MeshStandardMaterial({ color: o.suit, roughness: 0.55, metalness: 0.05 }); const suit2 = new THREE.MeshStandardMaterial({ color: o.suit2 ?? 0x111111, roughness: 0.6 }); const skin = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
  const helmetM = new THREE.MeshPhysicalMaterial({ color: o.helmet, roughness: 0.15, metalness: 0.3, clearcoat: 1 }); const visorM = new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.04, metalness: 0.9 });
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 12); const sph = new THREE.SphereGeometry(1, 14, 10);
  const limb = (r, mat) => { const m = new THREE.Mesh(cyl, mat); m.userData.r = r; m.castShadow = true; g.add(m); return m; };
  const ball = (r, mat) => { const m = new THREE.Mesh(sph, mat); m.scale.setScalar(r); m.castShadow = true; g.add(m); return m; };
  const P = { torso: new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.32, 6, 14), suit), pelvis: ball(0.13, suit2), uaL: limb(0.05, suit), uaR: limb(0.05, suit), faL: limb(0.042, suit2), faR: limb(0.042, suit2), thL: limb(0.075, suit), thR: limb(0.075, suit), shL: limb(0.055, suit2), shR: limb(0.055, suit2), hL: ball(0.045, skin), hR: ball(0.045, skin), sL: ball(0.06, suit), sR: ball(0.06, suit), kL: ball(0.06, suit2), kR: ball(0.06, suit2), eL: ball(0.045, suit), eR: ball(0.045, suit) };
  P.torso.castShadow = true; g.add(P.torso);
  const footG = new THREE.BoxGeometry(0.09, 0.08, 0.24); footG.translate(0, 0, 0.05); P.fL = new THREE.Mesh(footG, skin); P.fR = new THREE.Mesh(footG, skin); g.add(P.fL, P.fR);
  const head = new THREE.Group(); const hm = new THREE.Mesh(new THREE.SphereGeometry(o.kind === 'cyclist' ? 0.13 : 0.15, 22, 16), helmetM); hm.scale.set(1, 1, o.kind === 'cyclist' ? 1.35 : 1.1); hm.castShadow = true; head.add(hm);
  if (o.kind !== 'cyclist') { const vz = new THREE.Mesh(new THREE.SphereGeometry(0.152, 22, 10, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.34, Math.PI * 0.24), visorM); vz.scale.copy(hm.scale); vz.rotation.y = 0; head.add(vz); }
  else { const face = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0xd9a27c, roughness: 0.6 })); face.position.set(0, -0.06, 0.04); head.add(face); const gl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), visorM); gl.position.set(0, -0.03, 0.13); head.add(gl); }
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(o.kind === 'cyclist' ? 0.131 : 0.151, 0.012, 6, 24, Math.PI), suit); stripe.rotation.y = Math.PI / 2; stripe.scale.z = hm.scale.z; head.add(stripe);
  g.add(head); P.head = head;
  const up = V(0, 1, 0), tmp = V(0, 0, 0);
  const span = (m, a, b) => { tmp.subVectors(b, a); const L = tmp.length(); m.position.copy(a).addScaledVector(tmp, 0.5); m.quaternion.setFromUnitVectors(up, tmp.normalize()); m.scale.set(m.userData.r, L, m.userData.r); };
  const lat = V(1, 0, 0);
  function pose(q) { // q: {hip, neck, hands:[L,R], feet:[L,R], headFwd}
    const { hip, neck } = q; P.pelvis.position.copy(hip); const tv = V(0, 0, 0).subVectors(neck, hip); const tl = tv.length(); P.torso.position.copy(hip).addScaledVector(tv, 0.5); P.torso.quaternion.setFromUnitVectors(up, tv.clone().normalize()); P.torso.scale.set(1, tl / 0.62, 0.85);
    head.position.copy(neck).addScaledVector(tv.clone().normalize(), 0.16).add(q.headOff || V(0, 0, 0)); head.rotation.set(q.headPitch || 0, 0, 0);
    for (const [s, i] of [[1, 0], [-1, 1]]) { const k = i ? 'R' : 'L';
      const sh = neck.clone().addScaledVector(lat, s * 0.19).addScaledVector(tv.clone().normalize(), -0.05); P['s' + k].position.copy(sh);
      const hand = q.hands[i]; const el = ik(sh, hand, 0.3, 0.3, V(s * 0.8, -0.6, -0.2)); P['e' + k].position.copy(el); span(P['ua' + k], sh, el); span(P['fa' + k], el, hand); P['h' + k].position.copy(hand);
      const hp = hip.clone().addScaledVector(lat, s * 0.11); const ft = q.feet[i]; const kn = ik(hp, ft, 0.44, 0.44, V(s * (q.kneeOut ?? 0.25), 0.1, 1)); P['k' + k].position.copy(kn); span(P['th' + k], hp, kn); span(P['sh' + k], kn, ft); P['f' + k].position.copy(ft); P['f' + k].rotation.set(q.footPitch || 0, 0, 0); }
  }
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
export const H = { loft, box, slab, tube, V, emissive, tireGeo, spokedRim, discGeo, finish };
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
    },
  };
  return finish(spec, { root, body, paint, deform, glassParts, glass, lampGroups: [{ g: ll, mats: [land], kind: 'head', c: V(0, 0.68, 2.08) }], lamps: { head: [land], tail: [navL, navR], rev: [] }, extra });
}
