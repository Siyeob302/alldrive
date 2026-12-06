import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, Perlin, rng, clamp, lerp, smooth, tex, cv } from './util.js';
import { Colliders } from './physics.js';
import { CARS, buildCar, bakeStatic } from './cars.js';

export const SURF = {
  asphalt: { grip: 1, roll: 0.012, type: 'asphalt', rough: 0 },
  curb: { grip: 0.96, roll: 0.015, type: 'curb', rough: 0.012 },
  grass: { grip: 0.62, roll: 0.06, type: 'grass', rough: 0.02 },
  gravel: { grip: 0.5, roll: 0.14, type: 'gravel', rough: 0.03 },
  sand: { grip: 0.56, roll: 0.12, type: 'sand', rough: 0.025 },
  dirt: { grip: 0.6, roll: 0.06, type: 'dirt', rough: 0.025 },
  snow: { grip: 0.42, roll: 0.07, type: 'snow', rough: 0.015 },
  snowroad: { grip: 0.66, roll: 0.02, type: 'snowroad', rough: 0 },
  dirtroad: { grip: 0.76, roll: 0.03, type: 'dirt', rough: 0.016 },
  concrete: { grip: 0.98, roll: 0.012, type: 'asphalt', rough: 0 },
  ice: { grip: 0.17, roll: 0.01, type: 'ice', rough: 0 },
  water: { grip: 0.3, roll: 0.6, type: 'water', rough: 0.01 },
};

export const MAPS = [
  { id: 'city', name: '메트로 시티', desc: '고층 빌딩 숲, 신호등과 교차로가 있는 도심', tags: ['아스팔트', '건물 충돌', '야경 추천'] },
  { id: 'circuit', name: '그랑프리 서킷', desc: '연석과 그래블, 관중석이 있는 2.6km 레이스 트랙', tags: ['랩 타임', '고속', '연석'] },
  { id: 'mountain', name: '숲속 산악도로', desc: '호수를 끼고 도는 와인딩 로드와 가드레일', tags: ['고저차', '숲', '와인딩'] },
  { id: 'desert', name: '사막 하이웨이', desc: '붉은 메사와 선인장 사이로 뻗은 직선 도로', tags: ['초고속', '모래', '노을 추천'] },
  { id: 'snow', name: '설원 고개', desc: '눈 덮인 침엽수림과 얼어붙은 호수, 미끄러운 노면', tags: ['저접지력', '드리프트', '눈'] },
  { id: 'coast', name: '해안 도로', desc: '야자수 해변과 등대, 바다 위 방파제 도로', tags: ['바다', '해변', '노을 추천'] },
  { id: 'canyon', name: '가을 협곡 랠리', desc: '단풍 숲 사이 비포장 랠리 코스와 계곡', tags: ['비포장', '랠리', '점프'] },
  { id: 'airport', name: '국제공항', desc: '2.4km 활주로와 여객기, 관제탑과 격납고', tags: ['최고속도', '헬기 추천', '야간 조명'] },
  { id: 'stunt', name: '스턴트 파크', desc: '점프대, 뱅크 벽, 볼링핀과 폐차 더미', tags: ['점프', '파괴', '놀이'] },
];

// ------------------------------------------------------------------ shared helpers
function std(o) { return new THREE.MeshStandardMaterial(o); }
let TREE_SHADOW = true;
function instanced(geo, mat, mats4, shadow = true) { const m = new THREE.InstancedMesh(geo, mat, mats4.length); mats4.forEach((M, i) => m.setMatrixAt(i, M)); m.castShadow = shadow; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); return m; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
function mat4(x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) { _e.set(rx, ry, rz); _q.setFromEuler(_e); return new THREE.Matrix4().compose(_p.set(x, y, z), _q.clone(), _s.set(sx, sy, sz)); }
function colorGeo(g, fn) { const p = g.attributes.position; const c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const col = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function nonIdx(g) { return g.index ? g.toNonIndexed() : g; }
function mergeAll(geos) { return mergeGeometries(geos.map(g => { g = nonIdx(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; })); }

const KIT = {};
function pineGeo(snowy) {
  const k = 'pine' + snowy; if (KIT[k]) return KIT[k];
  const parts = []; const trunk = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 7); trunk.translate(0, 1.2, 0); colorGeo(trunk, () => [0.32, 0.22, 0.14]); parts.push(trunk);
  const layers = [[2.6, 3.2, 1.8], [2.1, 2.9, 3.6], [1.5, 2.6, 5.3], [0.9, 2.2, 6.8]];
  for (const [r, h, y] of layers) { const c = new THREE.ConeGeometry(r, h, 9, 1); c.translate(0, y + h / 2 - 0.4, 0); colorGeo(c, (x, yy, z) => { const t = (yy - y + 0.4) / h; const sn = snowy ? smooth(0.15, 0.7, t) * 0.85 : 0; const g = [0.11 + t * 0.06, 0.26 + t * 0.12, 0.13 + t * 0.03]; return [lerp(g[0], 0.92, sn), lerp(g[1], 0.95, sn), lerp(g[2], 0.98, sn)]; }); parts.push(c); }
  return (KIT[k] = mergeAll(parts));
}
function leafyGeo(autumn) {
  const k = 'leafy' + autumn; if (KIT[k]) return KIT[k]; const r = rng(7); const parts = [];
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 3.2, 7); trunk.translate(0, 1.6, 0); colorGeo(trunk, () => [0.3, 0.22, 0.15]); parts.push(trunk);
  for (let i = 0; i < 5; i++) { const s = new THREE.IcosahedronGeometry(1.3 + r() * 0.7, 1); s.translate((r() - 0.5) * 2, 3.8 + r() * 1.8, (r() - 0.5) * 2); const base = autumn === 'yellow' ? [0.85 + r() * 0.1, 0.66 + r() * 0.12, 0.12] : autumn ? [0.62 + r() * 0.3, 0.2 + r() * 0.22, 0.06] : [0.16 + r() * 0.08, 0.34 + r() * 0.12, 0.12]; colorGeo(s, (x, y) => { const v = 0.75 + (y - 3.5) * 0.08; return [base[0] * v, base[1] * v, base[2] * v]; }); parts.push(s); }
  return (KIT[k] = mergeAll(parts));
}
function cactusGeo() {
  if (KIT.cactus) return KIT.cactus; const parts = []; const col = () => [0.25, 0.42, 0.2];
  const t = new THREE.CylinderGeometry(0.32, 0.38, 5, 10); t.translate(0, 2.5, 0); parts.push(t);
  const top = new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); top.translate(0, 5, 0); parts.push(top);
  for (const [s, y, h] of [[1, 1.8, 1.8], [-1, 2.6, 1.4]]) { const a = new THREE.CylinderGeometry(0.22, 0.22, 0.9, 8); a.rotateZ(Math.PI / 2); a.translate(s * 0.75, y, 0); parts.push(a); const u = new THREE.CylinderGeometry(0.22, 0.24, h, 8); u.translate(s * 1.15, y + h / 2, 0); parts.push(u); const c = new THREE.SphereGeometry(0.22, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2); c.translate(s * 1.15, y + h, 0); parts.push(c); }
  parts.forEach(p => colorGeo(p, (x, y, z) => { const r = Math.atan2(z, x); const rib = 0.85 + 0.15 * Math.cos(r * 10); const c = col(); return [c[0] * rib, c[1] * rib, c[2] * rib]; }));
  return (KIT.cactus = mergeAll(parts));
}
function rockGeo(seed) {
  const k = 'rock' + seed; if (KIT[k]) return KIT[k]; const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; const pn = new Perlin(seed);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + pn.fbm(x * 1.3 + seed, z * 1.3 + y, 3) * 0.55; p.setXYZ(i, x * n * 1.2, Math.max(-0.3, y * n * 0.75), z * n); }
  g.computeVertexNormals(); return (KIT[k] = g);
}

// lamp post (pole + arm) and head
function lampKit() {
  if (KIT.lamp) return KIT.lamp;
  const pole = new THREE.CylinderGeometry(0.09, 0.14, 8, 8); pole.translate(0, 4, 0);
  const arm = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6); arm.rotateZ(Math.PI / 2); arm.translate(1.0, 7.85, 0);
  const base = new THREE.CylinderGeometry(0.22, 0.26, 0.5, 8); base.translate(0, 0.25, 0);
  const head = new THREE.BoxGeometry(0.75, 0.16, 0.36); head.translate(2.0, 7.8, 0);
  const lens = new THREE.BoxGeometry(0.6, 0.04, 0.26); lens.translate(2.0, 7.7, 0);
  return (KIT.lamp = { pole: mergeAll([pole, arm, base, head]), lens });
}

// ------------------------------------------------------------------ path utilities (roads & tracks)
function buildPath(ctrl, step, closed = true) {
  const curve = new THREE.CatmullRomCurve3(ctrl.map(p => new THREE.Vector3(p[0], 0, p[1])), closed, 'centripetal', 0.5);
  const len = curve.getLength(); const n = Math.round(len / step); const S = [];
  for (let i = 0; i < n; i++) { const u = i / n; const p = curve.getPointAt(u); const t = curve.getTangentAt(u); S.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, nx: -t.z, nz: t.x, d: i * len / n, h: 0, k: 0 }); }
  for (let i = 0; i < n; i++) { const a = S[(i - 3 + n) % n], b = S[(i + 3) % n]; const cross = a.tx * b.tz - a.tz * b.tx; S[i].k = Math.asin(clamp(cross, -1, 1)) / (6 * len / n); }
  const grid = new Map(); const cs = 16; const key = (ix, iz) => ix * 100000 + iz;
  S.forEach((s, i) => { const k = key(Math.floor(s.x / cs), Math.floor(s.z / cs)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  function nearest(x, z, rad = 2) {
    const ix = Math.floor(x / cs), iz = Math.floor(z / cs); let bi = -1, bd = 1e18;
    for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) { const arr = grid.get(key(ix + a, iz + b)); if (!arr) continue; for (const i of arr) { const s = S[i]; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; bi = i; } } }
    if (bi < 0) return null;
    const s = S[bi]; const s2 = S[(bi + 1) % n]; const sp = S[(bi - 1 + n) % n];
    const fwd = (x - s.x) * s.tx + (z - s.z) * s.tz; const o = fwd >= 0 ? s2 : sp; const segL = Math.hypot(o.x - s.x, o.z - s.z) || 1; const f = clamp(Math.abs(fwd) / segL, 0, 1);
    const lat = (x - s.x) * s.nx + (z - s.z) * s.nz; const h = lerp(s.h, o.h, f);
    return { i: bi, lat, dist: Math.abs(lat), along: Math.sqrt(Math.max(0, bd - lat * lat)), h, f };
  }
  return { S, len, n, nearest, closed };
}
function ribbon(P, o0, o1, yOff, vLen, uRange = [0, 1], every = 1) {
  const S = P.S, n = S.length; const pos = [], uv = [], idx = []; let k = 0;
  for (let i = 0; i <= n; i += every) { const s = S[i % n]; const a = typeof o0 === 'function' ? o0(s, i % n) : o0, b = typeof o1 === 'function' ? o1(s, i % n) : o1; const d = i === n ? P.len : s.d;
    pos.push(s.x + s.nx * a, s.h + yOff, s.z + s.nz * a, s.x + s.nx * b, s.h + yOff, s.z + s.nz * b); uv.push(uRange[0], d / vLen, uRange[1], d / vLen);
    if (k) { const q = (k - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } k++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // ensure upward normals
  const nn = g.attributes.normal; if (nn.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}
function wallStrip(P, off, y0, y1, vLen, every = 1, faceIn = 1) {
  const S = P.S, n = S.length; const pos = [], uv = [], idx = []; let k = 0;
  for (let i = 0; i <= n; i += every) { const s = S[i % n]; const o = typeof off === 'function' ? off(s, i % n) : off; const x = s.x + s.nx * o, z = s.z + s.nz * o; const d = i === n ? P.len : s.d; pos.push(x, s.h + y0, z, x, s.h + y1, z); uv.push(d / vLen, 0, d / vLen, 1); if (k) { const q = (k - 1) * 2; if (faceIn > 0) idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); else idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } k++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function barrierTex() {
  if (KIT.barrierTex) return KIT.barrierTex; const c = cv(256, 64); const x = c.getContext('2d'); x.fillStyle = '#c9c6bf'; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#d61f1f' : '#f2f2f2'; x.fillRect(i * 32, 0, 32, 14); }
  x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 300; i++) x.fillRect(Math.random() * 256, 14 + Math.random() * 50, 2, 2); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 62, 256, 2);
  return (KIT.barrierTex = tex(c));
}
function railTex() {
  if (KIT.railTex) return KIT.railTex; const c = cv(64, 64); const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#9aa1a8'); g.addColorStop(0.3, '#e6eaee'); g.addColorStop(0.5, '#7c838a'); g.addColorStop(0.7, '#e1e5ea'); g.addColorStop(1, '#8b9299'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (KIT.railTex = tex(c));
}

// common props: cones
function addCones(map, list, kind = 'cone') {
  const cone = new THREE.ConeGeometry(0.18, 0.7, 14); cone.translate(0, 0.35, 0); const base = new THREE.BoxGeometry(0.42, 0.04, 0.42); base.translate(0, 0.02, 0);
  const c2 = new THREE.CylinderGeometry(0.1, 0.13, 0.12, 14, 1, true); c2.translate(0, 0.42, 0);
  const coneMat = std({ color: 0xff5a14, roughness: 0.5 }), stripe = std({ color: 0xf4f4f4, roughness: 0.4, emissive: 0x666666, emissiveIntensity: 0 }); map.nightMats.push({ m: stripe, day: 0, night: 0.6 });
  const barrel = new THREE.CylinderGeometry(0.3, 0.3, 0.95, 16); barrel.translate(0, 0.475, 0);
  const barrelMat = std({ color: 0xff6a00, roughness: 0.45 }); const pinMat = std({ color: 0xf6f6f2, roughness: 0.25 }); const stripeRed = std({ color: 0xc8102e, roughness: 0.3 }); const hayMat = std({ map: TEX.sand().map, color: 0xd9b45a, roughness: 1 });
  for (const p of list) {
    const g = new THREE.Group(); if (p.kind === 'pin') { const pr = []; for (let i = 0; i <= 14; i++) { const t = i / 14; const y = t * 1.15; const rr = 0.12 + 0.07 * Math.sin(t * Math.PI * 0.9) - (t > 0.6 ? (t - 0.6) * 0.25 : 0) + (t > 0.82 ? Math.sin((t - 0.82) / 0.18 * Math.PI) * 0.03 : 0); pr.push(new THREE.Vector2(Math.max(0.01, t > 0.97 ? 0.03 : rr), y)); } const pm = new THREE.Mesh(new THREE.LatheGeometry(pr, 16), pinMat); pm.castShadow = true; g.add(pm); const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.105, 0.05, 16), stripeRed); band.position.y = 0.82; g.add(band); }
    else if (p.kind === 'hay') { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 18), hayMat); h.rotation.z = Math.PI / 2; h.position.y = 0.62; h.castShadow = true; g.add(h); }
    else if (p.kind === 'barrel') { const b = new THREE.Mesh(barrel, barrelMat); b.castShadow = true; g.add(b); for (const y of [0.3, 0.65]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.1, 16, 1, true), stripe); s.position.y = y; g.add(s); } }
    else { const c = new THREE.Mesh(cone, coneMat); c.castShadow = true; g.add(c, new THREE.Mesh(base, coneMat), new THREE.Mesh(c2, stripe)); }
    g.position.set(p.x, p.y || 0, p.z); map.group.add(g);
    map.props.push({ x: p.x, z: p.z, y: p.y || 0, vx: 0, vz: 0, vy: 0, r: p.kind === 'barrel' ? 0.32 : p.kind === 'hay' ? 0.62 : p.kind === 'pin' ? 0.18 : 0.22, mass: p.kind === 'barrel' ? 40 : p.kind === 'hay' ? 90 : p.kind === 'pin' ? 12 : 4, kind: p.kind || 'cone', mesh: g, live: false, ax2: 0, av: 0, tip: 0, home: [p.x, p.y || 0, p.z] });
  }
}
export function resetProps(map) { for (const p of map.props) { [p.x, p.y, p.z] = p.home; p.vx = p.vy = p.vz = 0; p.live = false; p.tip = 0; p.ax2 = 0; p.mesh.position.set(p.x, p.y, p.z); p.mesh.rotation.set(0, 0, 0); } }

function baseMap(id) {
  return { id, group: new THREE.Group(), colliders: new Colliders(16), props: [], nightMats: [], nightObjs: [], dayObjs: [], update: null, height: () => 0, surface: () => SURF.asphalt, spawn: { x: 0, z: 0, yaw: 0 }, fog: { day: 0xb9cbe0, sunset: 0xe2a77c, night: 0x0a0f1c }, fogDen: 0.0016 };
}
function parked(map, cars, rnd) {
  const specs = CARS; const cache = new Map();
  for (const c of cars) {
    const pool = specs.filter(x => ['sedan', 'suv', 'hatch', 'taxi', 'van', 'ev', 'gt', 'retro', 'pickup', 'muscle'].includes(x.id)); const spec = pool[(rnd() * pool.length) | 0]; const col = spec.paints[(rnd() * spec.paints.length) | 0];
    const key = spec.id + col; let proto = cache.get(key);
    if (!proto) { const car = buildCar(spec, { lod: true, paint: col, interior: false }); for (const m of car.lamps.head) m.emissiveIntensity = 0; for (const m of car.lamps.tail) m.emissiveIntensity = 0.0; proto = bakeStatic(car); cache.set(key, proto); }
    const g = proto.clone(); g.position.set(c.x, c.y || 0, c.z); g.rotation.y = c.yaw; map.group.add(g);
    map.colliders.add({ t: 'b', x: c.x, z: c.z, hx: spec.shape.W / 2, hz: spec.shape.L / 2, a: -c.yaw, kind: 'car', e: 0.25, h: (c.y || 0) + 1.5 });
  }
}

// ================================================================== CITY
function buildCity(Q) {
  const map = baseMap('city'); const G = map.group; const r = rng(2024);
  const N = 6, B = 64, R = 16, P = B + R; const half = (N * P + R) / 2; const roadC = (i) => -half + R / 2 + i * P;
  map.fogDen = 0.0022;
  // base asphalt
  const asp = TEX.asphalt(); const am = std({ map: asp.map.clone(), normalMap: asp.normalMap.clone(), roughness: 0.85, color: 0x9a9a9a });
  am.map.repeat.set(160, 160); am.normalMap.repeat.set(160, 160); am.map.needsUpdate = am.normalMap.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 400, half * 2 + 400), am); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground);
  // road strips with markings
  const rt = TEX.road('city'); const roadMat = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const strips = []; const cw = []; const stop = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) {
    const c = roadC(i), a = roadC(j) + R / 2, b = roadC(j + 1) - R / 2; const L = b - a;
    // road along z at x=c
    let g = new THREE.PlaneGeometry(R, L); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * L / rt.len); g.translate(c, 0.005, (a + b) / 2); strips.push(g);
    // road along x at z=c
    g = new THREE.PlaneGeometry(R, L); g.rotateX(-Math.PI / 2); const uv2 = g.attributes.uv; for (let k = 0; k < uv2.count; k++) uv2.setY(k, uv2.getY(k) * L / rt.len); g.rotateY(Math.PI / 2); g.translate((a + b) / 2, 0.005, c); strips.push(g);
  }
  const roads = new THREE.Mesh(mergeAll(strips), roadMat); roads.receiveShadow = true; G.add(roads);
  // crosswalks
  const cwMat = std({ map: TEX.crosswalk(), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = roadC(i), z = roadC(j);
    for (const [dx, dz, rot] of [[0, R / 2 + 2.2, 0], [0, -R / 2 - 2.2, 0], [R / 2 + 2.2, 0, 1], [-R / 2 - 2.2, 0, 1]]) { if ((z + dz) < -half + 2 || (z + dz) > half - 2 || (x + dx) < -half + 2 || (x + dx) > half - 2) continue; const g = new THREE.PlaneGeometry(R - 1, 3.2); g.rotateX(-Math.PI / 2); if (rot) g.rotateY(Math.PI / 2); g.translate(x + dx, 0.01, z + dz); cw.push(g); } }
  G.add(new THREE.Mesh(mergeAll(cw), cwMat));
  // blocks (sidewalks)
  const sw = TEX.sidewalk(); const swMat = std({ map: sw.map.clone(), normalMap: sw.normalMap.clone(), roughness: 0.9 }); swMat.map.repeat.set(1, 1);
  const curbMat = std({ map: TEX.concrete().map, roughness: 0.9, color: 0xbbbbbb });
  const tops = [], sides = []; const blocks = [];
  const parkI = [2, 3], plazaI = [4, 1];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = roadC(i) + R / 2, x1 = roadC(i + 1) - R / 2, z0 = roadC(j) + R / 2, z1 = roadC(j + 1) - R / 2; const blk = { x0, x1, z0, z1, i, j, park: i === parkI[0] && j === parkI[1], plaza: i === plazaI[0] && j === plazaI[1] }; blocks.push(blk);
    const t = new THREE.PlaneGeometry(x1 - x0, z1 - z0); t.rotateX(-Math.PI / 2); const uv = t.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (x1 - x0) / 8, uv.getY(k) * (z1 - z0) / 8); t.translate((x0 + x1) / 2, 0.15, (z0 + z1) / 2); tops.push(t);
    const bx = new THREE.BoxGeometry(x1 - x0, 0.15, z1 - z0); bx.translate((x0 + x1) / 2, 0.075, (z0 + z1) / 2); sides.push(bx);
  }
  const topMesh = new THREE.Mesh(mergeAll(tops), swMat); topMesh.receiveShadow = true; G.add(topMesh); G.add(new THREE.Mesh(mergeAll(sides), curbMat));
  const inBlock = (x, z) => { const fx = (x + half - R) / P, fz = (z + half - R) / P; if (fx < 0 || fz < 0) return null; const i = Math.floor(fx), j = Math.floor(fz); if (i >= N || j >= N) return null; if ((x + half - R) - i * P > B || (z + half - R) - j * P > B) return null; return blocks[i * N + j]; };
  map.height = (x, z) => (inBlock(x, z) ? 0.15 : 0);
  map.surface = (x, z) => { const b = inBlock(x, z); if (b && b.park) { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; if (Math.abs(x - cx) < 26 && Math.abs(z - cz) < 26 && Math.abs(x - cx) > 3 && Math.abs(z - cz) > 3) return SURF.grass; } return SURF.asphalt; };
  // buildings
  const styles = ['glass', 'concrete', 'brick', 'modern', 'apart'];
  const facMats = {}; for (const s of styles) { const f = TEX.facade(s); facMats[s] = std({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: s === 'glass' ? 0.12 : 0.75, metalness: s === 'glass' ? 0.6 : 0.05 }); map.nightMats.push({ m: facMats[s], day: 0, sunset: 0.12, night: 0.5 }); }
  const st = TEX.storefront(); const storeMat = std({ map: st.map, emissiveMap: st.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4 }); map.nightMats.push({ m: storeMat, day: 0.0, sunset: 0.25, night: 0.62 });
  const rf = TEX.roofTop(); const roofMat = std({ map: rf.map, roughness: 0.95 });
  const geo = Object.fromEntries(styles.map(s => [s, []])); const storeG = [], roofG = [], detailG = [];
  function boxUV(w, h, d, uw, uh, ou, ov, yBase) {
    // 4 side faces with uv in meters / tile size, open top/bottom
    const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; const pos = g.attributes.position; const nrm = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) { const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i); const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (Math.abs(ny) > 0.5) { uv.setXY(i, 0, 0); continue; }
      const hor = Math.abs(nx) > 0.5 ? z * Math.sign(nx) * -1 : x * Math.sign(nz); uv.setXY(i, (hor + w) / uw + ou, (y + h / 2 + yBase) / uh + ov); }
    return g;
  }
  const center = new THREE.Vector2();
  for (const b of blocks) {
    if (b.park || b.plaza) continue;
    const ix0 = b.x0 + 4, ix1 = b.x1 - 4, iz0 = b.z0 + 4, iz1 = b.z1 - 4; const W = ix1 - ix0, D = iz1 - iz0;
    const lots = []; const split = r();
    if (split < 0.3) lots.push([ix0, ix1, iz0, iz1]);
    else if (split < 0.6) { const m = lerp(ix0, ix1, 0.4 + r() * 0.2); lots.push([ix0, m, iz0, iz1], [m, ix1, iz0, iz1]); }
    else { const mx = lerp(ix0, ix1, 0.45 + r() * 0.1), mz = lerp(iz0, iz1, 0.45 + r() * 0.1); lots.push([ix0, mx, iz0, mz], [mx, ix1, iz0, mz], [ix0, mx, mz, iz1], [mx, ix1, mz, iz1]); }
    for (const [x0, x1, z0, z1] of lots) {
      const gap = 1.2; const w = x1 - x0 - gap * 2, d = z1 - z0 - gap * 2; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const dc = center.set(cx, cz).length() / half; const tall = Math.pow(1 - clamp(dc, 0, 1), 1.6);
      let h = 14 + r() * 30 + tall * (60 + r() * 110); const style = h > 70 ? (r() < 0.6 ? 'glass' : 'modern') : styles[(r() * styles.length) | 0];
      const tu = 12, tv = 14.4; const ou = (r() * 4 | 0) * 0.25, ov = (r() * 4 | 0) * 0.25;
      const s1 = boxUV(w + 0.3, 4.6, d + 0.3, 12, 4.6, ou, 0, 0); s1.translate(cx, 0.15 + 2.3, cz); storeG.push(s1);
      const body = boxUV(w, h, d, tu, tv, ou, ov, 4.6); body.translate(cx, 0.15 + 4.6 + h / 2, cz); geo[style].push(body);
      const top = new THREE.PlaneGeometry(w, d); top.rotateX(-Math.PI / 2); top.translate(cx, 0.15 + 4.6 + h + 0.01, cz); roofG.push(top);
      let topY = 0.15 + 4.6 + h;
      if (h > 60 && r() < 0.7) { const w2 = w * (0.55 + r() * 0.25), d2 = d * (0.55 + r() * 0.25), h2 = 10 + r() * 30; const b2 = boxUV(w2, h2, d2, tu, tv, ou, ov, h + 4.6); b2.translate(cx, topY + h2 / 2, cz); geo[style].push(b2); const t2 = new THREE.PlaneGeometry(w2, d2); t2.rotateX(-Math.PI / 2); t2.translate(cx, topY + h2 + 0.01, cz); roofG.push(t2); topY += h2; }
      for (let k = 0; k < 3; k++) { const ac = new THREE.BoxGeometry(2 + r() * 3, 1.2 + r() * 1.5, 2 + r() * 3); ac.translate(cx + (r() - 0.5) * w * 0.5, topY + 0.8, cz + (r() - 0.5) * d * 0.5); detailG.push(ac); }
      if (h > 120) { const ant = new THREE.CylinderGeometry(0.15, 0.3, 18, 6); ant.translate(cx, topY + 9, cz); detailG.push(ant); map.nightObjs.push({ beacon: true, x: cx, y: topY + 18.3, z: cz }); }
      map.colliders.add({ t: 'b', x: cx, z: cz, hx: (w + 0.3) / 2, hz: (d + 0.3) / 2, a: 0, kind: 'building', e: 0.15, h: topY });
    }
  }
  for (const s of styles) if (geo[s].length) { const m = new THREE.Mesh(mergeAll(geo[s]), facMats[s]); m.castShadow = true; m.receiveShadow = true; G.add(m); }
  const sm = new THREE.Mesh(mergeAll(storeG), storeMat); sm.castShadow = true; sm.receiveShadow = true; G.add(sm);
  G.add(new THREE.Mesh(mergeAll(roofG), roofMat)); const dm = new THREE.Mesh(mergeAll(detailG), std({ color: 0x8a8d91, roughness: 0.7, metalness: 0.3 })); dm.castShadow = true; G.add(dm);
  // street furniture
  const lk = lampKit(); const lampM = [], lensM = [], treeM = [], poolM = [], tlM = [];
  for (const b of blocks) {
    const edges = [[b.x0 + 1.2, b.z0, b.x0 + 1.2, b.z1, 0], [b.x1 - 1.2, b.z0, b.x1 - 1.2, b.z1, Math.PI], [b.x0, b.z0 + 1.2, b.x1, b.z0 + 1.2, -Math.PI / 2], [b.x0, b.z1 - 1.2, b.x1, b.z1 - 1.2, Math.PI / 2]];
    for (const [ax, az, bx, bz, ry] of edges) {
      const L = Math.hypot(bx - ax, bz - az); const n = 2;
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; const x = lerp(ax, bx, t), z = lerp(az, bz, t); lampM.push(mat4(x, 0.15, z, ry + Math.PI)); lensM.push(mat4(x, 0.15, z, ry + Math.PI)); map.colliders.add({ t: 'c', x, z, r: 0.22, kind: 'pole', e: 0.1 });
        const px = x - Math.cos(ry) * 2.0, pz = z + Math.sin(ry) * 2.0; poolM.push(mat4(px, 0.03, pz, 0, 14, 1, 14)); }
      if (!b.park) for (let k = 0; k < 3; k++) { const t = (k + 1) / 4 + 0.06; const x = lerp(ax, bx, t), z = lerp(az, bz, t); treeM.push(mat4(x, 0.15, z, r() * 6, 0.75 + r() * 0.3)); map.colliders.add({ t: 'c', x, z, r: 0.3, kind: 'tree', e: 0.15 }); }
    }
    if (b.park) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), normalMap: gt.normalMap.clone(), roughness: 0.95 }); gm.map.repeat.set(6, 6); gm.normalMap.repeat.set(6, 6); gm.map.needsUpdate = true;
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(23, 23), gm); g.rotation.x = -Math.PI / 2; g.position.set(cx + sx * 14.5, 0.16, cz + sz * 14.5); g.receiveShadow = true; G.add(g); }
      for (let k = 0; k < 26; k++) { const x = cx + (r() - 0.5) * 50, z = cz + (r() - 0.5) * 50; if (Math.abs(x - cx) < 6 || Math.abs(z - cz) < 6) continue; treeM.push(mat4(x, 0.15, z, r() * 6, 0.9 + r() * 0.5)); map.colliders.add({ t: 'c', x, z, r: 0.35, kind: 'tree', e: 0.15 }); }
      const fbase = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.7, 32), std({ map: TEX.concrete().map, roughness: 0.8 })); fbase.position.set(cx, 0.5, cz); fbase.castShadow = true; G.add(fbase);
      const water = new THREE.Mesh(new THREE.CircleGeometry(4.1, 32), std({ color: 0x2f5f7a, roughness: 0.05, metalness: 0.3, normalMap: TEX.water() })); water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.82, cz); G.add(water);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 3, 16), std({ map: TEX.concrete().map })); col.position.set(cx, 1.5, cz); G.add(col);
      map.colliders.add({ t: 'c', x: cx, z: cz, r: 4.8, kind: 'concrete', e: 0.2 });
    }
    if (b.plaza) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; const lines = [];
      for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(0.12, 5); g.rotateX(-Math.PI / 2); g.translate(cx + k * 2.8, 0.16, cz + s * 9); lines.push(g); }
      G.add(new THREE.Mesh(mergeAll(lines), std({ color: 0xeeeeee, roughness: 0.6 })));
      const slots = []; for (let k = -4; k < 4; k++) for (const s of [-1, 1]) if (r() < 0.55) slots.push({ x: cx + (k + 0.5) * 2.8, z: cz + s * 9, yaw: s > 0 ? 0 : Math.PI, y: 0.15 });
      parked(map, slots, r);
      const cones = []; for (let k = 0; k < 9; k++) cones.push({ x: cx - 20 + k * 5, z: cz, y: 0.15, kind: k % 4 === 3 ? 'barrel' : 'cone' }); for (let k = 0; k < 6; k++) cones.push({ x: cx + 20, z: cz - 12 + k * 5, y: 0.15 }); addCones(map, cones);
    }
  }
  G.add(instanced(lk.pole, std({ color: 0x3b3f45, roughness: 0.5, metalness: 0.6 }), lampM));
  const lensMat = std({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensMat, day: 0, sunset: 0.8, night: 2.6 }); G.add(instanced(lk.lens, lensMat, lensM, false));
  const treeMat = std({ vertexColors: true, roughness: 0.9 }); G.add(instanced(leafyGeo(false), treeMat, treeM));
  const poolMat = new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.32, polygonOffset: true, polygonOffsetFactor: -4 });
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pools = instanced(pg, poolMat, poolM, false); pools.receiveShadow = false; map.nightObjs.push({ obj: pools }); G.add(pools);
  // traffic lights at intersections (state cycles)
  const tlPole = mergeAll([(() => { const g = new THREE.CylinderGeometry(0.12, 0.14, 6, 8); g.translate(0, 3, 0); return g; })(), (() => { const g = new THREE.CylinderGeometry(0.08, 0.08, 5, 6); g.rotateZ(Math.PI / 2); g.translate(2.5, 5.8, 0); return g; })(), (() => { const g = new THREE.BoxGeometry(1.25, 0.42, 0.36); g.translate(4.4, 5.3, 0); return g; })()]);
  const lampGeo = new THREE.CircleGeometry(0.13, 14); lampGeo.rotateY(Math.PI / 2);
  const tlMats = { ns: ['r', 'y', 'g'].map(c => std({ color: 0x111111, emissive: c === 'r' ? 0xff2a1a : c === 'y' ? 0xffb000 : 0x18ff6a, emissiveIntensity: 0 })), ew: ['r', 'y', 'g'].map(c => std({ color: 0x111111, emissive: c === 'r' ? 0xff2a1a : c === 'y' ? 0xffb000 : 0x18ff6a, emissiveIntensity: 0 })) };
  const tlLamps = { ns: [[], [], []], ew: [[], [], []] };
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) { const x = roadC(i), z = roadC(j);
    const corners = [[x + R / 2 + 1, z - R / 2 - 1, Math.PI, 'ns'], [x - R / 2 - 1, z + R / 2 + 1, 0, 'ns'], [x - R / 2 - 1, z - R / 2 - 1, -Math.PI / 2, 'ew'], [x + R / 2 + 1, z + R / 2 + 1, Math.PI / 2, 'ew']];
    for (const [px, pz, ry, grp] of corners) { tlM.push(mat4(px, 0.15, pz, ry)); map.colliders.add({ t: 'c', x: px, z: pz, r: 0.2, kind: 'pole', e: 0.1 }); const ca = Math.cos(ry), sa = Math.sin(ry);
      for (let k = 0; k < 3; k++) { const lx = 4.0 + k * 0.4; for (const f of [1, -1]) { const lz = 0.19 * f; const wx = px + ca * lx + sa * lz, wz = pz - sa * lx + ca * lz; tlLamps[grp][k].push(mat4(wx, 0.15 + 5.3, wz, ry + (f < 0 ? Math.PI : 0))); } } } }
  G.add(instanced(tlPole, std({ color: 0x2a2d31, roughness: 0.5, metalness: 0.5 }), tlM));
  for (const grp of ['ns', 'ew']) for (let k = 0; k < 3; k++) G.add(instanced(lampGeo, tlMats[grp][k], tlLamps[grp][k], false));
  let tlT = 0; map.update = (dt) => { tlT = (tlT + dt) % 24; const ph = tlT < 10 ? 0 : tlT < 12 ? 1 : tlT < 22 ? 2 : 3; const set = (g, r, y, gr) => { tlMats[g][0].emissiveIntensity = r; tlMats[g][1].emissiveIntensity = y; tlMats[g][2].emissiveIntensity = gr; };
    if (ph === 0) { set('ns', 0, 0, 2.5); set('ew', 2.5, 0, 0); } else if (ph === 1) { set('ns', 0, 2.5, 0); set('ew', 2.5, 0, 0); } else if (ph === 2) { set('ns', 2.5, 0, 0); set('ew', 0, 0, 2.5); } else { set('ns', 2.5, 0, 0); set('ew', 0, 2.5, 0); } };
  // parked cars along curbs
  const slots = []; for (let k = 0; k < 10; k++) { const i = 1 + (r() * (N - 1) | 0), j = (r() * N) | 0; const along = roadC(j) + R / 2 + 8 + r() * (B - 16); const side = r() < 0.5 ? 1 : -1; if (r() < 0.5) slots.push({ x: roadC(i) + side * 6.4, z: along, yaw: side > 0 ? Math.PI : 0 }); else slots.push({ x: along, z: roadC(i) + side * 6.4, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2 }); }
  parked(map, slots, r);
  // construction zone cones
  const cz = roadC(3), cx0 = roadC(1) + R / 2 + 10; const cones = []; for (let k = 0; k < 8; k++) cones.push({ x: cx0 + k * 5, z: cz - 5.2 + (k === 0 || k === 7 ? 1.2 : 0) }); cones.push({ x: cx0 + 2.5, z: cz - 6.8, kind: 'barrel' }, { x: cx0 + 30, z: cz - 6.8, kind: 'barrel' }); addCones(map, cones);
  // perimeter walls + skyline
  const wallMat = std({ map: barrierTex(), roughness: 0.8 }); wallMat.map.repeat.set(1, 1);
  for (const [ax, az, bx, bz] of [[-half, -half, half, -half], [half, -half, half, half], [half, half, -half, half], [-half, half, -half, -half]]) {
    const L = Math.hypot(bx - ax, bz - az); const g = new THREE.BoxGeometry(L, 1.1, 0.6); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * L / 8); const m = new THREE.Mesh(g, wallMat); m.position.set((ax + bx) / 2, 0.55, (az + bz) / 2); m.rotation.y = -Math.atan2(bz - az, bx - ax); m.castShadow = true; G.add(m);
    map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.35, kind: 'concrete', e: 0.2 });
  }
  const sky = []; for (let k = 0; k < 90; k++) { const a = k / 90 * Math.PI * 2; const rr = half + 70 + r() * 160; const w = 20 + r() * 40, h = 30 + r() * 160; const g = boxUV(w, h, w, 12, 14.4, (r() * 4 | 0) * 0.25, 0, 0); g.translate(Math.cos(a) * rr, h / 2, Math.sin(a) * rr); sky.push(g); }
  const skyM = new THREE.Mesh(mergeAll(sky), facMats.modern); G.add(skyM);
  map.spawn = { x: roadC(3) - 3.5, z: roadC(2) + 20, yaw: 0 }; map.heliSpawn = { x: roadC(3), z: roadC(3), yaw: 0 };
  map.mini = { kind: 'grid', half, roadC, N };
  return map;
}

// ================================================================== CIRCUIT
function buildCircuit(Q) {
  const map = baseMap('circuit'); const G = map.group; const r = rng(77); map.fogDen = 0.0011;
  const ctrl = [[0, 0], [300, 0], [420, 30], [470, 120], [430, 200], [330, 220], [260, 280], [280, 380], [380, 420], [460, 500], [420, 600], [280, 620], [150, 560], [60, 600], [-80, 580], [-160, 480], [-120, 380], [-200, 300], [-260, 180], [-200, 60], [-100, 8]].map(p => [p[0] - 100, p[1] - 300]);
  const P = buildPath(ctrl, 2, true); const S = P.S; const w = 14, hw = 7;
  // grass ground
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), normalMap: gt.normalMap.clone(), roughness: 0.95 }); gm.map.repeat.set(300, 300); gm.normalMap.repeat.set(300, 300); gm.map.needsUpdate = gm.normalMap.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground);
  const rt = TEX.road('track'); const tm = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const road = new THREE.Mesh(ribbon(P, -hw, hw, 0.02, rt.len), tm); road.receiveShadow = true; G.add(road);
  // curbs + gravel by curvature
  const kAbs = S.map(s => Math.abs(s.k)); const curbOn = kAbs.map((k, i) => { let m = 0; for (let j = -12; j <= 12; j++) m = Math.max(m, kAbs[(i + j + S.length) % S.length]); return m > 1 / 160; });
  const gravOn = kAbs.map((k, i) => { let m = 0; for (let j = -25; j <= 25; j++) m = Math.max(m, kAbs[(i + j + S.length) % S.length]); return m > 1 / 110; });
  const curbMat = std({ map: TEX.curb(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const gv = TEX.gravel(); const gravMat = std({ map: gv.map, normalMap: gv.normalMap, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const side of [1, -1]) {
    const geos = [], gg = [];
    let cur = []; for (let i = 0; i <= S.length; i++) { const ii = i % S.length; if (i < S.length && curbOn[ii]) cur.push(ii); else { if (cur.length > 3) geos.push(openRibbon(cur.map(k => S[k]), side > 0 ? hw : -hw - 1.3, side > 0 ? hw + 1.3 : -hw, 0.035, 2)); cur = []; } }
    cur = []; for (let i = 0; i <= S.length; i++) { const ii = i % S.length; const outside = Math.sign(S[ii].k) === -side; if (i < S.length && gravOn[ii] && outside) cur.push(ii); else { if (cur.length > 3) gg.push(openRibbon(cur.map(k => S[k]), side > 0 ? hw + 1.3 : -hw - 15, side > 0 ? hw + 15 : -hw - 1.3, 0.015, 12)); cur = []; } }
    if (geos.length) G.add(new THREE.Mesh(mergeAll(geos), curbMat)); if (gg.length) { const m = new THREE.Mesh(mergeAll(gg), gravMat); m.receiveShadow = true; G.add(m); }
  }
  // barriers
  const inner = (s, i) => (Math.sign(S[i].k) === 1 ? 1 : -1);
  const bm = std({ map: barrierTex(), roughness: 0.8, side: THREE.DoubleSide }); bm.map.repeat.set(1, 1);
  for (const side of [1, -1]) {
    const off = (s, i) => side * (hw + (gravOn[i] && Math.sign(S[i].k) === -side ? 17 : 7));
    // smooth offsets
    const offs = S.map((s, i) => off(s, i)); const sm = offs.map((o, i) => { let a = 0; for (let j = -20; j <= 20; j++) a += offs[(i + j + S.length) % S.length]; return a / 41; });
    const g = wallStrip(P, (s, i) => sm[i], 0, 1.1, 8, 2, side); const m = new THREE.Mesh(g, bm); m.castShadow = true; m.receiveShadow = true; G.add(m);
    for (let i = 0; i < S.length; i += 3) { const j = (i + 3) % S.length; const a = S[i], b = S[j]; map.colliders.add({ t: 's', ax: a.x + a.nx * sm[i], az: a.z + a.nz * sm[i], bx: b.x + b.nx * sm[j], bz: b.z + b.nz * sm[j], r: 0.35, kind: 'concrete', e: 0.22 }); }
    if (side === 1) map._offL = sm; else map._offR = sm;
  }
  void inner;
  // start/finish
  const sfI = 50; const sf = S[sfI]; const yaw = Math.atan2(sf.tx, sf.tz);
  const chk = new THREE.Mesh(new THREE.PlaneGeometry(w, 2), std({ map: TEX.checker(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); chk.rotation.set(-Math.PI / 2, 0, -yaw + Math.PI / 2); chk.position.set(sf.x, 0.04, sf.z); G.add(chk);
  const gantry = new THREE.Group(); const gmMat = std({ color: 0x2b2f36, metalness: 0.6, roughness: 0.4 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8, 0.6), gmMat); p.position.set(s * (hw + 2), 4, 0); p.castShadow = true; gantry.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 5, 1.6, 0.8), gmMat); beam.position.y = 8; beam.castShadow = true; gantry.add(beam);
  const banner = cv(512, 64); const bx = banner.getContext('2d'); bx.fillStyle = '#c8102e'; bx.fillRect(0, 0, 512, 64); bx.fillStyle = '#fff'; bx.font = 'bold 40px sans-serif'; bx.textAlign = 'center'; bx.fillText('GRAND PRIX  ·  START / FINISH', 256, 46);
  const bmesh = new THREE.Mesh(new THREE.PlaneGeometry(w + 4.6, 1.3), std({ map: tex(banner, { wrap: false }), emissive: 0xffffff, emissiveMap: tex(banner, { wrap: false }), emissiveIntensity: 0.2 })); bmesh.position.set(0, 8, -0.41); bmesh.rotation.y = Math.PI; gantry.add(bmesh); const bm2 = bmesh.clone(); bm2.position.z = 0.41; bm2.rotation.y = 0; gantry.add(bm2);
  const startLights = []; for (let k = 0; k < 5; k++) { const lm = std({ color: 0x220000, emissive: 0xff1a1a, emissiveIntensity: 0 }); const l = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), lm); l.position.set(-2 + k, 7.4, -0.42); l.rotation.y = Math.PI; gantry.add(l); startLights.push(lm); }
  gantry.position.set(sf.x, 0, sf.z); gantry.rotation.y = yaw; G.add(gantry);
  for (const s of [-1, 1]) map.colliders.add({ t: 'c', x: sf.x + sf.nx * s * (hw + 2), z: sf.z + sf.nz * s * (hw + 2), r: 0.45, kind: 'metal', e: 0.2 });
  // pit building + grandstand along main straight
  const stI0 = 10, stI1 = 140; const mid = S[(stI0 + stI1) / 2 | 0]; const myaw = Math.atan2(mid.tx, mid.tz); const len = (stI1 - stI0) * 2;
  const pit = new THREE.Group(); const pitMat = std({ map: TEX.facade('modern').map, roughness: 0.5 }); const pitB = new THREE.Mesh(new THREE.BoxGeometry(16, 9, len * 0.8), [std({ map: TEX.concrete().map }), pitMat, std({ map: TEX.roofTop().map }), std({ map: TEX.concrete().map }), std({ map: TEX.concrete().map }), std({ map: TEX.concrete().map })]); pitB.position.y = 4.5; pitB.castShadow = true; pitB.receiveShadow = true; pit.add(pitB);
  const pitSide = (map._offL[(stI0 + stI1) / 2 | 0] > 0 ? 1 : -1) * -1; const pOff = pitSide * (hw + 18);
  pit.position.set(mid.x + mid.nx * pOff, 0, mid.z + mid.nz * pOff); pit.rotation.y = myaw; G.add(pit);
  map.colliders.add({ t: 'b', x: pit.position.x, z: pit.position.z, hx: 8, hz: len * 0.4, a: -myaw, kind: 'concrete' });
  const gs = new THREE.Group(); const crowd = std({ map: TEX.crowd(), roughness: 0.9 }); crowd.map.repeat.set(len / 30, 1);
  for (let k = 0; k < 7; k++) { const step = new THREE.Mesh(new THREE.BoxGeometry(3, 1, len * 0.7), [std({ color: 0x555a61 }), std({ color: 0x555a61 }), crowd, std({ color: 0x444 }), std({ color: 0x555a61 }), std({ color: 0x555a61 })]); step.position.set(k * 3, 0.5 + k * 1.1, 0); step.scale.y = 1 + k * 1.1; step.position.y = (1 + k * 1.1) / 2; step.receiveShadow = true; step.castShadow = true; gs.add(step); }
  const roofS = new THREE.Mesh(new THREE.BoxGeometry(24, 0.4, len * 0.72), std({ color: 0xdedede, metalness: 0.4, roughness: 0.4 })); roofS.position.set(9, 13, 0); roofS.castShadow = true; gs.add(roofS);
  for (let k = -3; k <= 3; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 13, 8), gmMat); c.position.set(20, 6.5, k * len * 0.1); gs.add(c); }
  const gOff = -pitSide * (hw + 14); gs.position.set(mid.x + mid.nx * gOff, 0, mid.z + mid.nz * gOff); gs.rotation.y = myaw + (pitSide < 0 ? Math.PI : 0); G.add(gs);
  { const nx = -pitSide * mid.nx, nz = -pitSide * mid.nz; map.colliders.add({ t: 'b', x: gs.position.x + nx * 10, z: gs.position.z + nz * 10, hx: 11, hz: len * 0.36, a: Math.atan2(nz, nx), kind: 'concrete' }); }
  // floodlights & trees
  const lk = lampKit(); const fl = [], fll = [], pools = [], treeM = [], pineM = [];
  for (let i = 0; i < S.length; i += 40) { for (const side of [1, -1]) { const o = side > 0 ? map._offL[i] + side * 2.5 : map._offR[i] + side * 2.5; const s = S[i]; const x = s.x + s.nx * o, z = s.z + s.nz * o; const ry = Math.atan2(-s.nx * side, -s.nz * side) - Math.PI / 2; fl.push(mat4(x, 0, z, ry, 1.4)); fll.push(mat4(x, 0, z, ry, 1.4)); const px = x - Math.cos(ry) * 2.8, pz = z + Math.sin(ry) * 2.8; pools.push(mat4(px, 0.05, pz, 0, 26, 1, 26)); map.colliders.add({ t: 'c', x, z, r: 0.3, kind: 'pole' }); } }
  G.add(instanced(lk.pole, std({ color: 0x3b3f45, roughness: 0.5, metalness: 0.6 }), fl)); const lensMat = std({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: 0 }); map.nightMats.push({ m: lensMat, day: 0, sunset: 0.6, night: 3.5 }); G.add(instanced(lk.lens, lensMat, fll, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const poolMat = new THREE.MeshBasicMaterial({ map: TEX.pool(), color: 0xc8d8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }); const pm = instanced(pg, poolMat, pools, false); map.nightObjs.push({ obj: pm }); G.add(pm);
  const density = Q.density;
  for (let k = 0; k < 900 * density; k++) { const x = (r() - 0.5) * 1500, z = (r() - 0.5) * 1500; const nr = P.nearest(x, z, 6); if (nr && nr.dist < 40) continue; if (!nr && Math.hypot(x, z) < 500) continue; (r() < 0.5 ? pineM : treeM).push(mat4(x, 0, z, r() * 6, 0.9 + r() * 0.7)); }
  const tmat = std({ vertexColors: true, roughness: 0.9 }); G.add(instanced(leafyGeo(false), tmat, treeM, TREE_SHADOW)); G.add(instanced(pineGeo(false), tmat, pineM, TREE_SHADOW));
  hills(G, r, 1300, 0x5e7a52);
  // cones at chicane
  const ci = 520; const cones = []; for (let k = 0; k < 6; k++) { const s = S[(ci + k * 4) % S.length]; cones.push({ x: s.x + s.nx * (hw + 0.6), z: s.z + s.nz * (hw + 0.6) }); } addCones(map, cones);
  map.surface = (x, z) => { const n = P.nearest(x, z, 1); if (!n) return SURF.grass; if (n.dist < hw) return SURF.asphalt; if (n.dist < hw + 1.3 && curbOn[n.i]) return SURF.curb; const side = Math.sign(n.lat); if (n.dist < hw + 15 && gravOn[n.i] && Math.sign(S[n.i].k) === -side) return SURF.gravel; return SURF.grass; };
  map.height = (x, z) => { const n = P.nearest(x, z, 1); if (n && n.dist > hw && n.dist < hw + 1.3 && curbOn[n.i]) return 0.035; return 0; };
  const sp = S[(sfI - 12 + S.length) % S.length]; map.spawn = { x: sp.x - sp.nx * 3, z: sp.z - sp.nz * 3, yaw: Math.atan2(sp.tx, sp.tz) };
  map.track = { P, sfI }; map.startLights = startLights; map.mini = { kind: 'path', S };
  return map;
}
function openRibbon(arr, o0, o1, y, vl) { let d = 0; const S = arr.map((s, k) => { if (k) d += Math.hypot(s.x - arr[k - 1].x, s.z - arr[k - 1].z); return Object.assign({}, s, { d }); }); const g = ribbonOpen(S, o0, o1, y, vl); return g; }
function ribbonOpen(S, o0, o1, y, vl) { const pos = [], uv = [], idx = []; for (let i = 0; i < S.length; i++) { const s = S[i]; pos.push(s.x + s.nx * o0, s.h + y, s.z + s.nz * o0, s.x + s.nx * o1, s.h + y, s.z + s.nz * o1); uv.push(0, s.d / vl, 1, s.d / vl); if (i) { const q = (i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); } return g; }
function hills(G, r, R0, col, snow = false, colors, filter) {
  const geos = []; const pn = new Perlin(r() * 1000 | 0);
  for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2 + r() * 0.1; const rr = R0 + r() * 400; if (filter && !filter(Math.cos(a) * rr)) continue; const h = 80 + r() * 220; const g = new THREE.ConeGeometry(160 + r() * 200, h, 20, 6); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = pn.fbm(x * 0.01 + k, z * 0.01, 3); p.setXYZ(i, x * (1 + n * 0.4), y + n * 20, z * (1 + n * 0.4)); } g.translate(Math.cos(a) * rr, h / 2 - 10, Math.sin(a) * rr);
    const c = new THREE.Color(col); colorGeo(g, (x, y) => { const t = clamp((y + 10) / 300, 0, 1); const sn = snow ? smooth(0.35, 0.6, t) : 0; return [lerp(c.r, 0.95, sn) * (0.8 + t * 0.3), lerp(c.g, 0.96, sn) * (0.8 + t * 0.3), lerp(c.b, 1, sn) * (0.8 + t * 0.3)]; }); geos.push(g); }
  const m = new THREE.Mesh(mergeAll(geos), std({ vertexColors: true, roughness: 1, flatShading: true })); G.add(m);
}

// ================================================================== ROAD + TERRAIN maps
function buildLand(theme, Q) {
  const map = baseMap(theme); const G = map.group; const seed = { mountain: 11, desert: 23, snow: 37, coast: 53, canyon: 71 }[theme]; const r = rng(seed); const pn = new Perlin(seed);
  const SZ = 1600, NG = 200, cell = SZ / NG; const half = SZ / 2;
  const roadW = theme === 'desert' ? 12 : theme === 'canyon' ? 8.5 : 10, hw = roadW / 2;
  map.fogDen = theme === 'desert' ? 0.0011 : theme === 'snow' ? 0.0019 : 0.0015;
  if (theme === 'desert') map.fog = { day: 0xe6d2b0, sunset: 0xe39a6a, night: 0x0d1020 };
  if (theme === 'snow') map.fog = { day: 0xdbe4ee, sunset: 0xd9b4a6, night: 0x0b1222 };
  if (theme === 'coast') { map.fog = { day: 0xc6dbee, sunset: 0xeaa684, night: 0x0b1426 }; map.fogDen = 0.0009; }
  if (theme === 'canyon') { map.fog = { day: 0xe2d0b2, sunset: 0xe39f6c, night: 0x0d1020 }; map.fogDen = 0.0014; }
  const coastX = (z) => 120 + 90 * Math.sin(z / 260) + 40 * Math.sin(z / 97 + 1);
  const base = (x, z) => {
    if (theme === 'mountain') { const lake = Math.exp(-(((x - 160) / 170) ** 2 + ((z + 40) / 120) ** 2)); return 55 * pn.ridge(x / 520, z / 520, 5) + 22 * pn.fbm(x / 160 + 3, z / 160, 4) - 70 * lake + smooth(500, 780, Math.hypot(x, z)) * 60; }
    if (theme === 'coast') { const d = coastX(z) - x; return -5 + 7.5 * smooth(-50, 40, d) + 52 * smooth(60, 460, d) * (0.5 + 0.5 * pn.ridge(x / 380, z / 380, 4)) + 9 * pn.fbm(x / 120, z / 120, 3) * smooth(0, 80, d) - 14 * smooth(-40, -260, d); }
    if (theme === 'canyon') { const river = Math.exp(-(((x + 0.35 * z - 60) / 55) ** 2)); return 80 * pn.ridge(x / 420, z / 420, 5) + 26 * pn.fbm(x / 140, z / 140, 4) - 55 * river + smooth(480, 780, Math.hypot(x, z)) * 70; }
    if (theme === 'desert') { const d = pn.fbm(x / 300, z / 300, 4) * 22 + Math.abs(Math.sin(x / 55 + pn.noise(x / 200, z / 200) * 3)) * 4; return d + smooth(560, 800, Math.hypot(x, z)) * 30; }
    const lake = Math.exp(-(((x + 120) / 150) ** 2 + ((z - 60) / 110) ** 2)); return 70 * pn.ridge(x / 480, z / 480, 5) + 18 * pn.fbm(x / 140, z / 140, 4) - 75 * lake + smooth(480, 780, Math.hypot(x, z)) * 80;
  };
  // road loop
  const ctrl = []; const nC = theme === 'desert' ? 9 : theme === 'canyon' ? 18 : 16; const ox = theme === 'coast' ? -150 : 0;
  for (let i = 0; i < nC; i++) { const a = i / nC * Math.PI * 2; const rr = (theme === 'desert' ? 520 : theme === 'coast' ? 340 : 430) + pn.noise(i * 0.7, 3.3) * (theme === 'desert' ? 120 : theme === 'coast' ? 110 : 230); ctrl.push([ox + Math.cos(a) * rr, Math.sin(a) * rr]); }
  const P = buildPath(ctrl, 2, true); const S = P.S; const n = S.length;
  // road heights: terrain, smoothed, grade limited
  let hs = S.map(s => base(s.x, s.z)); for (let pass = 0; pass < 4; pass++) { const w = 40; const out = hs.map((_, i) => { let a = 0; for (let j = -w; j <= w; j++) a += hs[(i + j + n) % n]; return a / (2 * w + 1); }); hs = out; }
  const water = theme === 'mountain' ? -6 : theme === 'snow' ? -4 : theme === 'coast' ? 0 : theme === 'canyon' ? -12 : -1e9;
  hs = hs.map(h => Math.max(h, water + 3));
  for (let it = 0; it < 3; it++) { for (let i = 1; i < n * 2; i++) { const a = (i - 1) % n, b = i % n; hs[b] = clamp(hs[b], hs[a] - 0.16, hs[a] + 0.16); } for (let i = n * 2; i > 0; i--) { const a = i % n, b = (i - 1) % n; hs[b] = clamp(hs[b], hs[a] - 0.16, hs[a] + 0.16); } }
  for (let pass = 0; pass < 2; pass++) { const w = 6; hs = hs.map((_, i) => { let a = 0; for (let j = -w; j <= w; j++) a += hs[(i + j + n) % n]; return a / (2 * w + 1); }); }
  S.forEach((s, i) => (s.h = hs[i]));
  // terrain grid
  const H = new Float32Array((NG + 1) * (NG + 1)); const flat = hw + 15, blend = hw + 60;
  for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) { const x = -half + i * cell, z = -half + j * cell; let h = base(x, z); const nr = P.nearest(x, z, 5); if (nr && nr.dist < blend) { const t = smooth(flat, blend, nr.dist); h = lerp(nr.h - 0.25, h, t); } H[j * (NG + 1) + i] = h; }
  const terrH = (x, z) => { const fx = clamp((x + half) / cell, 0, NG - 1e-4), fz = clamp((z + half) / cell, 0, NG - 1e-4); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; const a = H[j * (NG + 1) + i], b = H[j * (NG + 1) + i + 1], c = H[(j + 1) * (NG + 1) + i], d = H[(j + 1) * (NG + 1) + i + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  const tg = new THREE.PlaneGeometry(SZ, SZ, NG, NG); tg.rotateX(-Math.PI / 2); const tp = tg.attributes.position; const tuv = tg.attributes.uv;
  // PlaneGeometry after rotateX(-PI/2): vertex order rows along -z..+z? compute directly by position
  for (let k = 0; k < tp.count; k++) { const x = tp.getX(k), z = tp.getZ(k); const i = Math.round((x + half) / cell), j = Math.round((z + half) / cell); tp.setY(k, H[j * (NG + 1) + i]); tuv.setXY(k, x / 6, z / 6); }
  // fix triangle split to match terrH (a-b-c / d-c-b with diag b-c) -> rebuild index
  const idx = []; const vid = (i, j) => { return j * (NG + 1) + i; };
  // map from grid (i,j) to vertex index in PlaneGeometry: PlaneGeometry rows go from +y (top) -> after rotate, z = -y => row 0 is z=-half
  const lookup = new Int32Array((NG + 1) * (NG + 1)); for (let k = 0; k < tp.count; k++) { const i = Math.round((tp.getX(k) + half) / cell), j = Math.round((tp.getZ(k) + half) / cell); lookup[vid(i, j)] = k; }
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const a = lookup[vid(i, j)], b = lookup[vid(i + 1, j)], c = lookup[vid(i, j + 1)], d = lookup[vid(i + 1, j + 1)]; idx.push(a, c, b, d, b, c); }
  tg.setIndex(idx); tg.computeVertexNormals();
  // vertex colors by slope / height
  const nrm = tg.attributes.normal; const cols = new Float32Array(tp.count * 3);
  for (let k = 0; k < tp.count; k++) { const y = tp.getY(k), ny = nrm.getY(k); const slope = 1 - ny; const x = tp.getX(k), z = tp.getZ(k); const nv = pn.noise(x / 40, z / 40) * 0.5 + 0.5; let c;
    if (theme === 'mountain') { const grass = [0.55 + nv * 0.15, 0.62 + nv * 0.1, 0.42], rock = [0.62, 0.6, 0.58]; const t = smooth(0.12, 0.3, slope); c = [lerp(grass[0], rock[0], t), lerp(grass[1], rock[1], t), lerp(grass[2], rock[2], t)]; if (y < water + 1.5) c = [0.55, 0.5, 0.4]; }
    else if (theme === 'coast') { const sand = smooth(4, 1.5, y); const t = smooth(0.14, 0.32, slope); const gr = [0.5 + nv * 0.12, 0.64 + nv * 0.1, 0.38]; c = [lerp(lerp(gr[0], 0.66, t), 1.0, sand), lerp(lerp(gr[1], 0.62, t), 0.92, sand), lerp(lerp(gr[2], 0.56, t), 0.74, sand)]; if (y < 0.3) c = [0.86, 0.78, 0.6]; }
    else if (theme === 'canyon') { const t = smooth(0.16, 0.34, slope); const au = [0.78 + nv * 0.2, 0.62 + nv * 0.08, 0.34]; c = [lerp(au[0], 0.78, t), lerp(au[1], 0.5, t), lerp(au[2], 0.4, t)]; if (y < water + 1.5) c = [0.5, 0.46, 0.38]; }
    else if (theme === 'desert') { const t = smooth(0.15, 0.35, slope); c = [lerp(1, 0.85, t) * (0.92 + nv * 0.1), lerp(0.95, 0.62, t) * (0.92 + nv * 0.1), lerp(0.9, 0.5, t)]; }
    else { const t = smooth(0.25, 0.45, slope); c = [lerp(0.98, 0.6, t), lerp(0.99, 0.62, t), lerp(1, 0.66, t)]; }
    cols.set(c, k * 3); }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const gtex = theme === 'mountain' || theme === 'canyon' ? TEX.forest() : theme === 'coast' ? TEX.grass() : theme === 'desert' ? TEX.sand() : TEX.snow();
  const tmat = std({ map: gtex.map, normalMap: gtex.normalMap, vertexColors: true, roughness: theme === 'snow' ? 0.7 : 0.95 });
  const terrain = new THREE.Mesh(tg, tmat); terrain.receiveShadow = true; G.add(terrain);
  // road ribbon + shoulders
  const kind = theme === 'desert' ? 'highway' : theme === 'snow' ? 'snow' : theme === 'canyon' ? 'dirt' : 'mountain'; const rt = TEX.road(kind);
  const rm = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: theme === 'snow' ? 0.55 : theme === 'canyon' ? 0.95 : 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const road = new THREE.Mesh(ribbon(P, -hw, hw, 0.03, rt.len), rm); road.receiveShadow = true; G.add(road);
  const shoulderMat = std({ map: (theme === 'desert' || theme === 'coast' ? TEX.sand() : theme === 'snow' ? TEX.snow() : TEX.gravel()).map, roughness: 1, color: theme === 'mountain' || theme === 'canyon' ? 0x9a9488 : 0xffffff });
  for (const s of [1, -1]) { const g = ribbon(P, s > 0 ? hw : -hw - 2.5, s > 0 ? hw + 2.5 : -hw, -0.05, 6); const m = new THREE.Mesh(g, shoulderMat); m.receiveShadow = true; G.add(m); }
  // water
  if (water > -1e8) {
    const wm = theme === 'snow' ? std({ color: 0xcfe2f0, roughness: 0.08, metalness: 0.2, normalMap: TEX.water(), normalScale: new THREE.Vector2(0.15, 0.15) }) : std({ color: 0x1f4a5c, roughness: 0.04, metalness: 0.5, normalMap: TEX.water(), normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity: 0.92 });
    if (theme === 'coast') { wm.color.set(0x16506e); wm.opacity = 0.94; }
    const wplane = new THREE.Mesh(new THREE.PlaneGeometry(theme === 'coast' ? 9000 : SZ, theme === 'coast' ? 9000 : SZ), wm); if (theme === 'coast') { wm.normalMap = TEX.water().clone(); wm.normalMap.repeat.set(220, 220); wm.normalMap.needsUpdate = true; } wplane.rotation.x = -Math.PI / 2; wplane.position.y = water; wplane.receiveShadow = true; G.add(wplane);
    if (theme === 'mountain' || theme === 'coast' || theme === 'canyon') map.update = (dt, t) => { wm.normalMap.offset.set(t * 0.004, t * 0.002); if (map.boats) for (const b of map.boats) { b.position.y = Math.sin(t * 0.8 + b.userData.p) * 0.25; b.rotation.z = Math.sin(t * 0.6 + b.userData.p) * 0.06; } if (map.beam) map.beam.rotation.y = t * 0.8; };
  }
  // guardrails where terrain drops
  const postGeo = new THREE.BoxGeometry(0.12, 0.9, 0.12); postGeo.translate(0, 0.45, 0); const posts = [];
  const railMat = std({ map: railTex(), metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide });
  const delin = [], delinR = [];
  for (const side of [1, -1]) {
    const need = S.map(s => { const o = side * (hw + 7); return terrH(s.x + s.nx * o, s.z + s.nz * o) < s.h - 3; });
    const on = need.map((v, i) => { for (let j = -15; j <= 15; j++) if (need[(i + j + n) % n]) return true; return false; });
    let cur = []; const segs = [];
    for (let i = 0; i <= n; i++) { const ii = i % n; if (i < n && on[ii]) cur.push(ii); else { if (cur.length > 4) segs.push(cur); cur = []; } }
    const o = side * (hw + 2.2); const geos = [];
    for (const sg of segs) { const sub = sg.map(k => S[k]); const pseudo = { S: sub, len: 0 }; let d = 0; pseudo.S = sub.map((s, k) => { if (k) d += 2; return Object.assign({}, s, { d }); }); pseudo.len = d;
      geos.push(wallOpen(pseudo.S, o, 0.45, 0.8, 4, side));
      for (let k = 0; k < sg.length; k += 2) { const s = S[sg[k]]; posts.push(mat4(s.x + s.nx * (o + side * 0.08), s.h, s.z + s.nz * (o + side * 0.08), 0)); }
      for (let k = 0; k + 2 < sg.length; k += 2) { const a = S[sg[k]], b = S[sg[k + 2]]; map.colliders.add({ t: 's', ax: a.x + a.nx * o, az: a.z + a.nz * o, bx: b.x + b.nx * o, bz: b.z + b.nz * o, r: 0.25, kind: 'metal', e: 0.25 }); } }
    if (geos.length) { const m = new THREE.Mesh(mergeAll(geos), railMat); m.castShadow = true; G.add(m); }
    for (let i = 0; i < n; i += 13) { if (on[i]) continue; const s = S[i]; const x = s.x + s.nx * side * (hw + 2.0), z = s.z + s.nz * side * (hw + 2.0); delin.push(mat4(x, s.h, z, Math.atan2(s.tx, s.tz))); delinR.push(mat4(x, s.h, z, Math.atan2(s.tx, s.tz))); }
  }
  G.add(instanced(postGeo, std({ color: 0x8c939a, metalness: 0.7, roughness: 0.4 }), posts));
  const dg = new THREE.BoxGeometry(0.1, 1.0, 0.1); dg.translate(0, 0.5, 0); G.add(instanced(dg, std({ color: 0xf0f0f0, roughness: 0.5 }), delin, false));
  const dr = new THREE.BoxGeometry(0.11, 0.12, 0.08); dr.translate(0, 0.85, 0); const drm = std({ color: 0xffaa22, emissive: 0xffa020, emissiveIntensity: 0.1 }); map.nightMats.push({ m: drm, day: 0.1, sunset: 0.6, night: 1.6 }); G.add(instanced(dr, drm, delinR, false));
  // vegetation / props
  const density = Q.density; const pine = [], leafy = [], cacti = [], rocks = [];
  const NT = theme === 'desert' ? 500 : theme === 'coast' ? 1600 : 3800; let placed = 0; const palms = [], yellow = [];
  for (let k = 0; k < NT * density * 2 && placed < NT * density; k++) {
    const x = (r() - 0.5) * (SZ - 60), z = (r() - 0.5) * (SZ - 60); const nr = P.nearest(x, z, 2); if (nr && nr.dist < hw + 7) continue; const y = terrH(x, z); if (y < water + 0.5) continue;
    const hx = terrH(x + 2, z) - y, hz = terrH(x, z + 2) - y; if (Math.hypot(hx, hz) > 1.6) continue; placed++;
    if (theme === 'desert') { if (r() < 0.6) { cacti.push(mat4(x, y - 0.2, z, r() * 6, 0.7 + r() * 0.6)); map.colliders.add({ t: 'c', x, z, r: 0.45, kind: 'tree' }); } else { const s = 0.6 + r() * 2.2; rocks.push(mat4(x, y, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: s * 1.0, kind: 'rock' }); } }
    else if (theme === 'coast') { const s = 0.85 + r() * 0.5; if (y < 9) { palms.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.35, kind: 'tree' }); } else { leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree' }); } }
    else if (theme === 'canyon') { const s = 0.8 + r() * 0.7; const q = r(); if (q < 0.3) pine.push(mat4(x, y - 0.1, z, r() * 6, s)); else if (q < 0.65) leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); else yellow.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree', e: 0.12 }); if (r() < 0.08) { const rs = 0.6 + r() * 1.8; rocks.push(mat4(x + 3, terrH(x + 3, z), z, r() * 6, rs)); map.colliders.add({ t: 'c', x: x + 3, z, r: rs, kind: 'rock' }); } }
    else { const s = 0.8 + r() * 0.7; if (theme === 'snow' || r() < 0.65) pine.push(mat4(x, y - 0.1, z, r() * 6, s, s * (0.9 + r() * 0.4), s)); else leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree', e: 0.12 }); if (r() < 0.06) { const rs = 0.5 + r() * 1.5; rocks.push(mat4(x + 3, terrH(x + 3, z), z, r() * 6, rs)); map.colliders.add({ t: 'c', x: x + 3, z, r: rs, kind: 'rock' }); } }
  }
  const vmat = std({ vertexColors: true, roughness: 0.9 });
  if (pine.length) G.add(instanced(pineGeo(theme === 'snow'), vmat, pine, TREE_SHADOW));
  if (leafy.length) G.add(instanced(leafyGeo(theme === 'canyon' ? true : r() < 0.3), vmat, leafy, TREE_SHADOW));
  if (yellow.length) G.add(instanced(leafyGeo('yellow'), vmat, yellow, TREE_SHADOW));
  if (palms.length) G.add(instanced(palmGeo(), vmat, palms, TREE_SHADOW));
  if (cacti.length) G.add(instanced(cactusGeo(), std({ vertexColors: true, roughness: 0.8, flatShading: true }), cacti, TREE_SHADOW));
  if (rocks.length) { const rt2 = theme === 'desert' ? TEX.redrock() : TEX.rock(); G.add(instanced(rockGeo(3), std({ map: rt2.map, normalMap: rt2.normalMap, roughness: 0.95, color: theme === 'snow' ? 0xd8dde4 : 0xffffff }), rocks)); }
  // far mountains / mesas
  if (theme === 'desert') {
    const mt = TEX.redrock(); const mm = std({ map: mt.map, normalMap: mt.normalMap, roughness: 1 }); mm.map.repeat.set(3, 2);
    for (let k = 0; k < 14; k++) { const a = r() * Math.PI * 2, rr = 900 + r() * 500; const w0 = 80 + r() * 160, h0 = 60 + r() * 120; const sh = new THREE.Shape(); const pts = 10; for (let i = 0; i < pts; i++) { const aa = i / pts * Math.PI * 2; const rad = w0 * (0.7 + r() * 0.5); sh.lineTo(Math.cos(aa) * rad, Math.sin(aa) * rad); } const g = new THREE.ExtrudeGeometry(sh, { depth: h0, bevelEnabled: true, bevelSize: 14, bevelThickness: 18, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mm); m.position.set(Math.cos(a) * rr, -10, Math.sin(a) * rr); G.add(m); }
    const tp2 = [], wires = []; for (let i = 0; i < n; i += 30) { const s = S[i]; const x = s.x + s.nx * (hw + 9), z = s.z + s.nz * (hw + 9); tp2.push(mat4(x, s.h, z, Math.atan2(s.tx, s.tz))); map.colliders.add({ t: 'c', x, z, r: 0.2, kind: 'pole' }); }
    const pg = mergeAll([(() => { const g = new THREE.CylinderGeometry(0.12, 0.16, 9, 6); g.translate(0, 4.5, 0); return g; })(), (() => { const g = new THREE.BoxGeometry(2.2, 0.12, 0.12); g.translate(0, 8.4, 0); return g; })()]);
    G.add(instanced(pg, std({ color: 0x6b5138, roughness: 0.9 }), tp2)); void wires;
  } else if (theme === 'coast') { hills(G, r, 1000, 0x58744c, false, null, (x) => x < 100); coastExtras(map, G, r, terrH, P, S, hw, coastX); }
  else hills(G, r, 1000, theme === 'snow' ? 0x8c97a3 : theme === 'canyon' ? 0x8a6a48 : 0x55704a, theme !== 'canyon');
  if (theme === 'canyon') canyonExtras(map, G, r, P, S, hw);
  // boundary
  for (const [ax, az, bx, bz] of [[-half + 25, -half + 25, half - 25, -half + 25], [half - 25, -half + 25, half - 25, half - 25], [half - 25, half - 25, -half + 25, half - 25], [-half + 25, half - 25, -half + 25, -half + 25]]) map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.5, kind: 'rock' });
  // surfaces & heights
  const offSurf = theme === 'desert' ? SURF.sand : theme === 'snow' ? SURF.snow : SURF.grass; const roadSurf = theme === 'snow' ? SURF.snowroad : theme === 'canyon' ? SURF.dirtroad : SURF.asphalt;
  map.height = (x, z) => { const nr = P.nearest(x, z, 1); if (nr && nr.dist < hw + 0.2) return nr.h + 0.03; const t = terrH(x, z); if (nr && nr.dist < hw + 2.6) return Math.max(t, nr.h - 0.05); return t; };
  map.surface = (x, z) => { const nr = P.nearest(x, z, 1); if (nr && nr.dist < hw) return roadSurf; const y = terrH(x, z); if (y < water - 0.3) return theme === 'snow' ? SURF.ice : SURF.water; if (nr && nr.dist < hw + 2.6) return theme === 'mountain' || theme === 'canyon' ? SURF.gravel : theme === 'coast' ? SURF.sand : offSurf; if (theme === 'coast' && y < 3.5) return SURF.sand; if (theme === 'mountain' || theme === 'canyon') { const hx = terrH(x + 1, z) - y; return Math.abs(hx) > 0.5 ? SURF.dirt : SURF.grass; } return offSurf; };
  if (theme === 'snow') { const ice = map.surface; map.surface = (x, z) => { const s = ice(x, z); if (s === SURF.ice) return s; const y = terrH(x, z); if (y < water + 0.2 && !(P.nearest(x, z, 1)?.dist < hw)) return SURF.ice; return s; }; map.height = ((h0) => (x, z) => Math.max(h0(x, z), terrH(x, z) < water ? water : -1e9))(map.height); }
  const s0 = S[0]; if (theme === 'mountain' || theme === 'coast' || theme === 'canyon') map.height = ((h0) => (x, z) => Math.max(h0(x, z), water - 0.6))(map.height);
  map.spawn = { x: s0.x - s0.nx * 2.5, z: s0.z - s0.nz * 2.5, yaw: Math.atan2(s0.tx, s0.tz) };
  map.mini = { kind: 'path', S }; map.track = null; map.snow = theme === 'snow';
  return map;
}
function wallOpen(S, o, y0, y1, vl, faceIn) { const pos = [], uv = [], idx = []; for (let i = 0; i < S.length; i++) { const s = S[i]; const x = s.x + s.nx * o, z = s.z + s.nz * o; pos.push(x, s.h + y0, z, x, s.h + y1, z); uv.push(s.d / vl, 0, s.d / vl, 1); if (i) { const q = (i - 1) * 2; if (faceIn > 0) idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); else idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }


// ------------------------------------------------------------------ extra kit: palms, boats, lighthouse, planes, ramps
function palmGeo() {
  if (KIT.palm) return KIT.palm; const parts = []; const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3(Math.sin(t * 1.2) * 1.1 * t, t * 8.5, 0)); }
  const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.2, 7); colorGeo(trunk, (x, y) => { const ring = 0.85 + 0.15 * Math.sin(y * 9); return [0.5 * ring, 0.4 * ring, 0.27 * ring]; }); parts.push(trunk);
  const top = pts[10]; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const g = new THREE.PlaneGeometry(0.9, 4.2, 1, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 2.1; const t = y / 4.2; p.setXYZ(i, p.getX(i) * (1 - t * 0.7), -t * t * 1.8, y); } g.rotateX(0.25); g.rotateY(a); g.translate(top.x, top.y, top.z); colorGeo(g, (x, y) => [0.2 + (8.5 - y) * 0.02, 0.45, 0.14]); parts.push(g); }
  for (let k = 0; k < 4; k++) { const c = new THREE.SphereGeometry(0.16, 6, 5); c.translate(top.x + Math.cos(k * 1.6) * 0.25, top.y - 0.3, Math.sin(k * 1.6) * 0.25); colorGeo(c, () => [0.35, 0.25, 0.12]); parts.push(c); }
  return (KIT.palm = mergeAll(parts));
}
function woodTex() { if (KIT.wood) return KIT.wood; const c = cv(256, 256); const x = c.getContext('2d'); const r = rng(9); for (let i = 0; i < 8; i++) { x.fillStyle = `hsl(${28 + r() * 8},${45 + r() * 15}%,${42 + r() * 12}%)`; x.fillRect(0, i * 32, 256, 31); for (let k = 0; k < 40; k++) { x.fillStyle = 'rgba(60,35,15,.25)'; x.fillRect(r() * 256, i * 32 + r() * 30, 30 + r() * 60, 1); } x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, i * 32 + 31, 256, 1); } return (KIT.wood = tex(c)); }
function hazardTex() { if (KIT.haz) return KIT.haz; const c = cv(256, 32); const x = c.getContext('2d'); x.fillStyle = '#f2c200'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#111'; for (let i = -2; i < 12; i++) { x.beginPath(); x.moveTo(i * 32, 32); x.lineTo(i * 32 + 16, 32); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 + 16, 0); x.fill(); } return (KIT.haz = tex(c)); }
function signTex(text, bg = '#c8102e', fg = '#fff', w = 1024, h = 256) { const c = cv(w, h); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = `900 ${h * 0.55 | 0}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h * 0.54); return tex(c, { wrap: false }); }

function coastExtras(map, G, r, terrH, P, S, hw, coastX) {
  // lighthouse on a headland
  const lz = 330, lx = coastX(lz) - 26, ly = terrH(lx, lz);
  const lh = new THREE.Group(); lh.position.set(lx, ly - 0.5, lz);
  const white = std({ color: 0xf4f4f0, roughness: 0.6 }), red = std({ color: 0xc8202a, roughness: 0.5 });
  for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.3 - (i + 1) * 0.12, 2.3 - i * 0.12, 3, 24), i % 2 ? red : white); seg.position.y = 1.5 + i * 3; seg.castShadow = true; lh.add(seg); }
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 24), std({ color: 0x222 })); gal.position.y = 18.2; lh.add(gal);
  const lampM = std({ color: 0xfff4c0, emissive: 0xffe08a, emissiveIntensity: 0.3 }); map.nightMats.push({ m: lampM, day: 0.3, sunset: 2, night: 4 });
  const lan = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 16), std({ color: 0x9fc4d8, metalness: 0.4, roughness: 0.05, transparent: true, opacity: 0.5 })); lan.position.y = 19.5; lh.add(lan);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), lampM); bulb.position.y = 19.5; lh.add(bulb);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red); dome.position.y = 20.6; lh.add(dome);
  const beam = new THREE.Group(); beam.position.y = 19.5; const bg = new THREE.ConeGeometry(6, 90, 20, 1, true); bg.rotateZ(Math.PI / 2); bg.translate(45, 0, 0); const bm = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); beam.add(new THREE.Mesh(bg, bm)); lh.add(beam); map.beam = beam; map.nightObjs.push({ obj: beam });
  G.add(lh); map.colliders.add({ t: 'c', x: lx, z: lz, r: 2.5, kind: 'concrete', h: 21 });
  // sailboats
  map.boats = []; const hullM = std({ color: 0xf6f6f2, roughness: 0.4 }); const sailCols = [0xffffff, 0xf4e3c8, 0xd94b3b, 0x2f6db5];
  for (let k = 0; k < 9; k++) { const z = (r() - 0.5) * 1600; const x = coastX(z) + 160 + r() * 900; const b = new THREE.Group(); const sh = new THREE.Shape(); sh.moveTo(-1.2, 0); sh.lineTo(1.2, 0); sh.quadraticCurveTo(1.3, 3, 0, 5.5); sh.quadraticCurveTo(-1.3, 3, -1.2, 0); const hg = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.2 }); hg.rotateX(Math.PI / 2); hg.translate(0, 0.9, -2.7); b.add(new THREE.Mesh(hg, hullM));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 9, 6), std({ color: 0xcccccc })); mast.position.y = 5.3; b.add(mast); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.4, -0.1, 0, 9.4, -0.1, 0, 1.4, -3.2], 3)); sg.computeVertexNormals(); b.add(new THREE.Mesh(sg, std({ color: sailCols[k % 4], side: THREE.DoubleSide, roughness: 0.8 })));
    const sg2 = new THREE.BufferGeometry(); sg2.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0.2, 0, 8.6, 0.1, 0, 1.6, 2.4], 3)); sg2.computeVertexNormals(); b.add(new THREE.Mesh(sg2, std({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 })));
    b.position.set(x, 0, z); b.rotation.y = r() * 6; b.userData.p = r() * 6; G.add(b); map.boats.push(b); }
  // beach umbrellas
  const cols = [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0xffffff, 0xe67e22]; let n = 0;
  for (let i = 0; i < S.length && n < 26; i += 7) { const s = S[i]; for (const side of [1, -1]) { const o = side * (hw + 9 + r() * 10); const x = s.x + s.nx * o, z = s.z + s.nz * o; const y = terrH(x, z); if (y < 0.4 || y > 2.6 || r() < 0.5) continue; const u = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), std({ color: 0xdddddd })); pole.position.y = 1.2; u.add(pole); const cg = new THREE.ConeGeometry(1.3, 0.5, 12, 1, true); const cm = std({ color: cols[n % 6], side: THREE.DoubleSide, roughness: 0.7 }); const cone = new THREE.Mesh(cg, cm); cone.position.y = 2.45; cone.castShadow = true; u.add(cone); const towel = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.8), std({ color: cols[(n + 2) % 6], roughness: 0.9 })); towel.rotation.x = -Math.PI / 2; towel.position.set(1.0, 0.03, 0); u.add(towel); u.position.set(x, y, z); u.rotation.y = r() * 6; G.add(u); map.colliders.add({ t: 'c', x, z, r: 0.12, kind: 'pole', h: 2.6 }); n++; } }
}
function canyonExtras(map, G, r, P, S, hw) {
  const s0 = S[4]; const yaw = Math.atan2(s0.tx, s0.tz); const arch = new THREE.Group(); const m = std({ color: 0x2b2f36, metalness: 0.5, roughness: 0.4 });
  for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.5, 0.6), m); p.position.set(sd * (hw + 1.5), 3.25, 0); p.castShadow = true; arch.add(p); }
  const ban = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 3.6, 1.4, 0.3), [m, m, m, m, std({ map: signTex('AUTUMN RALLY · 가을 협곡', '#e0621b'), roughness: 0.6 }), std({ map: signTex('FINISH · 결승', '#1b1b1b'), roughness: 0.6 })]); ban.position.y = 6.2; arch.add(ban);
  arch.position.set(s0.x, s0.h, s0.z); arch.rotation.y = yaw; G.add(arch); for (const sd of [-1, 1]) map.colliders.add({ t: 'c', x: s0.x + s0.nx * sd * (hw + 1.5), z: s0.z + s0.nz * sd * (hw + 1.5), r: 0.45, kind: 'metal', h: 6.5 });
  // hay bales on corner outsides + chevrons
  const hay = [], chev = []; const kAbs = S.map(s => Math.abs(s.k));
  for (let i = 0; i < S.length; i += 3) { if (kAbs[i] < 1 / 45) continue; const side = -Math.sign(S[i].k); const s = S[i]; const o = side * (hw + 1.6); if (i % 9 === 0) hay.push({ x: s.x + s.nx * o, z: s.z + s.nz * o, y: s.h, kind: 'hay' }); if (i % 21 === 0) chev.push(mat4(s.x + s.nx * side * (hw + 3.2), s.h, s.z + s.nz * side * (hw + 3.2), Math.atan2(s.tx, s.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2))); }
  addCones(map, hay.slice(0, 70));
  if (chev.length) { const cg = new THREE.BoxGeometry(1.4, 0.7, 0.06); cg.translate(0, 1.2, 0); const ct = (() => { const c = cv(256, 128); const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#ffd200'; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(30 + k * 70, 14); x.lineTo(80 + k * 70, 64); x.lineTo(30 + k * 70, 114); x.lineTo(55 + k * 70, 114); x.lineTo(105 + k * 70, 64); x.lineTo(55 + k * 70, 14); x.fill(); } return tex(c, { wrap: false }); })(); const cm = std({ map: ct, roughness: 0.5, emissive: 0x332200, emissiveMap: ct, emissiveIntensity: 0.2 }); map.nightMats.push({ m: cm, day: 0.2, sunset: 0.5, night: 1.2 }); G.add(instanced(cg, cm, chev)); const pg = new THREE.CylinderGeometry(0.04, 0.04, 1, 6); pg.translate(0, 0.45, 0); G.add(instanced(pg, std({ color: 0x777 }), chev)); }
}

// ------------------------------------------------------------------ AIRPORT
function jetGeo(livery) {
  const key = 'jet' + livery; if (KIT[key]) return KIT[key];
  const L = 38, R = 2.0; const prof = []; for (let i = 0; i <= 40; i++) { const y = -L / 2 + L * i / 40; let r = R; const tn = (y - (L / 2 - 5.5)) / 5.5; if (tn > 0) r = R * Math.sqrt(Math.max(0, 1 - tn * tn)) * 0.98 + 0.02; const tt = ((-L / 2 + 10) - y) / 10; if (tt > 0) r = R * (1 - tt * 0.82); prof.push(new THREE.Vector2(Math.max(0.01, r), y)); }
  const fg = new THREE.LatheGeometry(prof, 32); fg.rotateX(Math.PI / 2);
  const c = cv(512, 1024); const x = c.getContext('2d'); x.fillStyle = '#f4f5f7'; x.fillRect(0, 0, 512, 1024); x.fillStyle = '#b9bec5'; x.fillRect(0, 0, 512 * 0.18, 1024); x.fillRect(512 * 0.82, 0, 512 * 0.18, 1024);
  x.fillStyle = livery; for (const u of [0.31, 0.69]) x.fillRect(512 * (u - 0.035), 1024 * 0.06, 512 * 0.03, 1024 * 0.88);
  x.fillStyle = '#1d2733'; for (const u of [0.27, 0.73]) for (let v = 0.2; v < 0.86; v += 0.016) { x.beginPath(); x.roundRect(512 * u - 5, 1024 * v, 10, 9, 3); x.fill(); }
  x.fillStyle = '#121820'; x.fillRect(512 * 0.4, 1024 * 0.93, 512 * 0.2, 1024 * 0.02);
  for (const [u, rot] of [[0.215, -Math.PI / 2], [0.785, Math.PI / 2]]) { x.save(); x.translate(512 * u, 1024 * 0.55); x.rotate(rot); x.fillStyle = livery; x.font = '900 30px sans-serif'; x.textAlign = 'center'; x.fillText('SKY KOREA', 0, 10); x.restore(); }
  const ft = tex(c, { wrap: false }); const fuseM = std({ map: ft, roughness: 0.35, metalness: 0.2 }); const liv = std({ color: livery, roughness: 0.35, metalness: 0.2 }); const wingM = std({ color: 0xd8dce1, roughness: 0.4, metalness: 0.4 }); const darkM = std({ color: 0x2a2d33, roughness: 0.5, metalness: 0.5 });
  const wing = (span, root, tip, sweep, thick) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(span, -sweep); s.lineTo(span, -sweep - tip); s.lineTo(0, -root); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g; };
  const wings = []; for (const sd of [1, -1]) { const w = wing(17, 7.5, 1.8, 7, 0.35); if (sd < 0) w.scale(-1, 1, 1); w.rotateZ(sd * 0.08); w.translate(0, 2.4, 4); wings.push(w); const st = wing(6.5, 3.6, 1.3, 3.2, 0.2); if (sd < 0) st.scale(-1, 1, 1); st.translate(0, 4.2, -14.5); wings.push(st); }
  const fin = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-6.5, 0); s.lineTo(-10, 7.5); s.lineTo(-7.6, 7.5); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(-0.15, 5.2, -13); return g; })();
  const eng = []; for (const sd of [1, -1]) { const n = new THREE.CylinderGeometry(1.25, 1.05, 4.2, 20, 1, true); n.rotateX(Math.PI / 2); n.translate(sd * 6.3, 1.9, 6.4); eng.push(n); const py = new THREE.BoxGeometry(0.3, 1.0, 3); py.translate(sd * 6.3, 2.8, 5.2); eng.push(py); }
  const fan = []; for (const sd of [1, -1]) { const f = new THREE.CircleGeometry(1.15, 20); f.translate(sd * 6.3, 1.9, 8.45); fan.push(f); }
  const gear = []; for (const [gx, gz] of [[0, 14], [2.8, 0.5], [-2.8, 0.5]]) { const leg = new THREE.CylinderGeometry(0.15, 0.15, 2.2, 8); leg.translate(gx, 1.3, gz); gear.push(leg); const wh = new THREE.CylinderGeometry(0.55, 0.55, 0.45, 16); wh.rotateZ(Math.PI / 2); wh.translate(gx, 0.55, gz); gear.push(wh); }
  const fuse = fg.clone(); fuse.translate(0, 3.6, 0);
  return (KIT[key] = [[fuse, fuseM], [mergeAll(wings), wingM], [mergeAll([fin]), liv], [mergeAll(eng), wingM], [mergeAll(fan), darkM], [mergeAll(gear), darkM]]);
}
function buildAirport(Q) {
  const map = baseMap('airport'); const G = map.group; const r = rng(404); map.fogDen = 0.0008; map.fog = { day: 0xc4d6e8, sunset: 0xe6a87e, night: 0x0b1020 };
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), normalMap: gt.normalMap.clone(), roughness: 0.95 }); gm.map.repeat.set(500, 500); gm.normalMap.repeat.set(500, 500); gm.map.needsUpdate = gm.normalMap.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground);
  const rects = []; const flat = (w, l, x, z, mat, rot = 0, y = 0.02, vLen = 0) => { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); if (vLen) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * l / vLen); } if (rot) g.rotateY(rot); g.translate(x, y, z); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; G.add(m); return m; };
  const rw = TEX.road('runway'); const rwm = std({ map: rw.map, normalMap: rw.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  flat(45, 2400, 0, 0, rwm, 0, 0.02, rw.len); rects.push([-22.5, -1200, 22.5, 1200]);
  const tx = TEX.road('taxi'); const txm = std({ map: tx.map, normalMap: tx.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  flat(23, 2200, -180, 0, txm, 0, 0.02, tx.len); rects.push([-191.5, -1100, -168.5, 1100]);
  for (const z of [-1090, -400, 300, 1000]) { flat(23, 158, -101, z, txm, Math.PI / 2, 0.021, tx.len); rects.push([-180, z - 11.5, -22, z + 11.5]); }
  const cc = TEX.concrete(); const apm = std({ map: cc.map.clone(), normalMap: cc.normalMap, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); apm.map.repeat.set(30, 90); apm.map.needsUpdate = true; flat(230, 760, -305, 0, apm, 0, 0.015); rects.push([-420, -380, -190, 380]);
  // markings
  const wm = std({ color: 0xf2f2f2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const mk = [];
  const bar = (w, l, x, z) => { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); g.translate(x, 0.03, z); mk.push(g); };
  for (const end of [-1, 1]) { for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) bar(1.8, 30, sd * (3 + i * 3.2), end * (1200 - 25)); for (const sd of [-1, 1]) { bar(9, 45, sd * 9, end * (1200 - 400)); for (let k = 0; k < 3; k++) bar(1.8, 22, sd * (7 + k * 2.6), end * (1200 - 180)); } }
  G.add(new THREE.Mesh(mergeAll(mk), wm));
  for (const [z, txt, rot] of [[-1120, '36', 0], [1120, '18', Math.PI]]) { const m = std({ map: signTex(txt, 'rgba(0,0,0,0)', '#f2f2f2', 256, 256), transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const g = new THREE.PlaneGeometry(14, 14); g.rotateX(-Math.PI / 2); if (rot) g.rotateY(rot); g.translate(0, 0.031, z); G.add(new THREE.Mesh(g, m)); }
  const ym = std({ color: 0xf2c200, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const yl = []; for (const z of [-220, 0, 220]) { const g = new THREE.PlaneGeometry(110, 0.3); g.rotateX(-Math.PI / 2); g.translate(-255, 0.03, z); yl.push(g); } G.add(new THREE.Mesh(mergeAll(yl), ym));
  // lights
  const lightG = new THREE.BoxGeometry(0.35, 0.3, 0.35); lightG.translate(0, 0.15, 0); const sets = { white: [], green: [], red: [], blue: [], amber: [] };
  for (let z = -1190; z <= 1190; z += 60) for (const sd of [-1, 1]) sets.white.push(mat4(sd * 24, 0, z)); for (let x = -21; x <= 21; x += 3) { sets.green.push(mat4(x, 0, -1203)); sets.red.push(mat4(x, 0, 1203)); }
  for (let z = -1100; z <= 1100; z += 50) for (const sd of [-1, 1]) sets.blue.push(mat4(-180 + sd * 12.5, 0, z)); for (let k = 1; k <= 10; k++) { sets.white.push(mat4(0, 0, -1200 - k * 30)); if (k % 3 === 0) for (let x = -12; x <= 12; x += 3) sets.white.push(mat4(x, 0, -1200 - k * 30)); }
  for (let k = 0; k < 4; k++) sets.amber.push(mat4(-30 - k * 3, 0, -900));
  const cols = { white: 0xfff6e0, green: 0x30ff70, red: 0xff2a20, blue: 0x3a6dff, amber: 0xffaa22 };
  for (const [k, list] of Object.entries(sets)) { const m = std({ color: 0x222222, emissive: cols[k], emissiveIntensity: 0.15 }); map.nightMats.push({ m, day: 0.15, sunset: 1.5, night: 3.5 }); G.add(instanced(lightG, m, list, false)); }
  // airliners
  const livs = [0x1b4f9c, 0xc8102e, 0x0f8b6e]; for (let i = 0; i < 3; i++) { const z = -220 + i * 220, x = -290; const jet = new THREE.Group(); for (const [g, m] of jetGeo(livs[i])) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; jet.add(mesh); } jet.position.set(x, 0, z); jet.rotation.y = -Math.PI / 2; G.add(jet);
    map.colliders.add({ t: 'b', x, z, hx: 19, hz: 2.1, a: 0, kind: 'metal', h: 5.6 }); for (const sd of [1, -1]) map.colliders.add({ t: 'c', x: x - 6.4, z: z + sd * 6.3, r: 1.3, kind: 'metal', h: 3.2 }); map.colliders.add({ t: 'c', x: x - 14, z, r: 0.5, kind: 'metal', h: 2 }); }
  // terminal + jet bridges
  const glassF = TEX.facade('glass'); const termM = std({ map: glassF.map.clone(), emissiveMap: glassF.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.12, metalness: 0.6 }); termM.map.repeat.set(1, 1); map.nightMats.push({ m: termM, day: 0, sunset: 0.3, night: 0.8 });
  const term = new THREE.Mesh(new THREE.BoxGeometry(60, 20, 700), [termM, termM, std({ map: TEX.roofTop().map, roughness: 0.9 }), termM, termM, termM]); term.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 1.4 : 30); }); term.position.set(-480, 10, 0); term.castShadow = true; term.receiveShadow = true; G.add(term); map.colliders.add({ t: 'b', x: -480, z: 0, hx: 30, hz: 350, a: 0, kind: 'building', h: 20 });
  const bridgeM = std({ color: 0xb8bcc3, roughness: 0.5, metalness: 0.5 }); for (let i = 0; i < 3; i++) { const z = -220 + i * 220 + 4; const b = new THREE.Mesh(new THREE.BoxGeometry(110, 3, 3.2), bridgeM); b.position.set(-395, 4.6, z); b.castShadow = true; G.add(b); const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3.5, 8), bridgeM); leg.position.set(-360, 1.7, z); G.add(leg); map.colliders.add({ t: 'c', x: -360, z, r: 0.5, kind: 'metal', h: 3.3 }); }
  // tower
  const tw = new THREE.Group(); const tm = std({ map: TEX.concrete().map, roughness: 0.8 }); const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.4, 46, 20), tm); shaft.position.y = 23; tw.add(shaft); const cab = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 5.2, 6, 8, 1), std({ color: 0x5f88a8, metalness: 0.6, roughness: 0.08 })); cab.position.y = 49; tw.add(cab); const rf = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.8, 8), tm); rf.position.y = 52.4; tw.add(rf); const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 8, 6), std({ color: 0xdddddd })); ant.position.y = 56.8; tw.add(ant);
  tw.children.forEach(c => (c.castShadow = true)); tw.position.set(-420, 0, 480); G.add(tw); map.colliders.add({ t: 'c', x: -420, z: 480, r: 3.4, kind: 'concrete', h: 53 }); map.nightObjs.push({ beacon: true, x: -420, y: 61, z: 480 });
  // hangars
  const hm = std({ color: 0xc9ccd1, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }); for (const z of [-640, -760]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 55, 32, 1, true, -Math.PI / 2, Math.PI), hm); h.rotation.z = Math.PI / 2; h.rotation.y = Math.PI / 2; h.position.set(-330, 0, z); h.castShadow = true; G.add(h); const back = new THREE.Mesh(new THREE.CircleGeometry(22, 32, 0, Math.PI), hm); back.position.set(-357.5, 0, z); back.rotation.y = Math.PI / 2; G.add(back); const door = new THREE.Mesh(new THREE.CircleGeometry(21.5, 32, 0, Math.PI), std({ color: 0x1a1c20, side: THREE.DoubleSide })); door.position.set(-302.6, 0, z); door.rotation.y = Math.PI / 2; G.add(door); map.colliders.add({ t: 'b', x: -330, z, hx: 27.5, hz: 22, a: 0, kind: 'building', h: 22 }); }
  // windsock
  const ws = new THREE.Group(); const wp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 8), std({ color: 0xdddddd })); wp.position.y = 3; ws.add(wp); const sock = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 12, 1, true), std({ color: 0xff6a00, side: THREE.DoubleSide })); sock.rotation.z = Math.PI / 2; sock.position.set(1.6, 5.8, 0); ws.add(sock); ws.position.set(40, 0, -950); G.add(ws); map.colliders.add({ t: 'c', x: 40, z: -950, r: 0.15, kind: 'pole', h: 6 });
  // service vehicles + floodlights
  parked(map, [{ x: -230, z: -300, yaw: 0.3 }, { x: -240, z: 140, yaw: -1.2 }, { x: -210, z: 330, yaw: 2 }, { x: -260, z: -40, yaw: 1.57 }], r);
  const lk = lampKit(); const fl = [], pools = []; for (let z = -360; z <= 360; z += 120) { fl.push(mat4(-200, 0, z, Math.PI, 2.2)); pools.push(mat4(-204.4, 0.05, z, 0, 40, 1, 40)); map.colliders.add({ t: 'c', x: -200, z, r: 0.4, kind: 'pole', h: 17 }); }
  G.add(instanced(lk.pole, std({ color: 0x5a5f66, metalness: 0.6, roughness: 0.4 }), fl)); const lensM = std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensM, day: 0, sunset: 1, night: 3.5 }); G.add(instanced(lk.lens, lensM, fl, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pm = instanced(pg, new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 }), pools, false); map.nightObjs.push({ obj: pm }); G.add(pm);
  hills(G, r, 1700, 0x5d7a55);
  for (const [ax, az, bx, bz] of [[-1500, -1500, 1500, -1500], [1500, -1500, 1500, 1500], [1500, 1500, -1500, 1500], [-1500, 1500, -1500, -1500]]) map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.5, kind: 'metal', h: 3 });
  const inR = (x, z) => rects.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  map.surface = (x, z) => (inR(x, z) ? SURF.asphalt : SURF.grass); map.height = () => 0;
  map.spawn = { x: 4, z: -1150, yaw: 0 }; map.heliSpawn = { x: -255, z: 345, yaw: Math.PI / 2 }; map.mini = { kind: 'rects', rects }; return map;
}

// ------------------------------------------------------------------ STUNT PARK
function buildStunt(Q) {
  const map = baseMap('stunt'); const G = map.group; const r = rng(808); map.fogDen = 0.0012; const HALF = 200, RAD = 60, BANK = 24, BH = 8;
  const asp = TEX.asphalt(); const am = std({ map: asp.map.clone(), normalMap: asp.normalMap.clone(), roughness: 0.82, color: 0xb0b0b0 }); am.map.repeat.set(90, 90); am.normalMap.repeat.set(90, 90); am.map.needsUpdate = am.normalMap.needsUpdate = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), am); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; G.add(floor);
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), roughness: 1 }); gm.map.repeat.set(200, 200); gm.map.needsUpdate = true; const outer = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), gm); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; G.add(outer);
  // painted drift circles
  const pm = std({ color: 0xf2f2f2, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const rings = []; for (const [cx, cz, rr] of [[0, -110, 22], [0, -110, 22.4]]) { const g = new THREE.RingGeometry(rr, rr + 0.35, 96); g.rotateX(-Math.PI / 2); g.translate(cx, 0.02, cz); rings.push(g); } G.add(new THREE.Mesh(mergeAll(rings), pm));
  // rounded-rect signed distance (negative inside)
  const sd = (x, z) => { const qx = Math.abs(x) - (HALF - RAD), qz = Math.abs(z) - (HALF - RAD); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RAD; };
  const bank = (x, z) => { const d = sd(x, z); if (d < -BANK) return 0; return Math.pow(clamp((d + BANK) / BANK, 0, 1), 1.7) * BH; };
  // bank mesh along perimeter
  const per = []; const segN = 400; for (let i = 0; i <= segN; i++) { const t = i / segN * Math.PI * 2; const c = Math.cos(t), s = Math.sin(t); const ex = Math.sign(c) * Math.pow(Math.abs(c), 0.18), ez = Math.sign(s) * Math.pow(Math.abs(s), 0.18); per.push([ex, ez]); }
  const rows = 10; const pos = [], uv = [], idx = []; let acc = 0;
  for (let i = 0; i <= segN; i++) { const [ex, ez] = per[i]; if (i) acc += Math.hypot(ex - per[i - 1][0], ez - per[i - 1][1]) * HALF; for (let k = 0; k <= rows; k++) { const f = 1 - (k / rows) * (BANK / HALF) * 1.0; let x = ex * HALF * f, z = ez * HALF * f; for (let it = 0; it < 4; it++) { const dd = sd(x, z) + (k / rows) * BANK; const len = Math.hypot(x, z) || 1; x -= x / len * dd; z -= z / len * dd; } pos.push(x, bank(x, z) + 0.01, z); uv.push(acc / 8, k / rows * 3); } }
  for (let i = 0; i < segN; i++) for (let k = 0; k < rows; k++) { const a = i * (rows + 1) + k, b = a + 1, c = a + rows + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals(); if (bg.attributes.normal.getY(0) < 0) { const ix = bg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } bg.computeVertexNormals(); }
  const cm = std({ map: TEX.concrete().map.clone(), roughness: 0.85, side: THREE.DoubleSide }); cm.map.repeat.set(1, 1); const bankM = new THREE.Mesh(bg, cm); bankM.receiveShadow = true; G.add(bankM);
  const wallPts = per.map(([ex, ez]) => { let x = ex * HALF, z = ez * HALF; for (let it = 0; it < 4; it++) { const dd = sd(x, z); const len = Math.hypot(x, z) || 1; x -= x / len * dd; z -= z / len * dd; } return [x, z]; });
  const wpos = [], wuv = [], widx = []; let wa = 0; for (let i = 0; i < wallPts.length; i++) { const [x, z] = wallPts[i]; if (i) wa += Math.hypot(x - wallPts[i - 1][0], z - wallPts[i - 1][1]); wpos.push(x, BH, z, x, BH + 1.4, z); wuv.push(wa / 8, 0, wa / 8, 1); if (i) { const q = (i - 1) * 2; widx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } if (i && i % 2 === 0) { const [px, pz] = wallPts[i - 2]; map.colliders.add({ t: 's', ax: px, az: pz, bx: x, bz: z, r: 0.4, kind: 'concrete', h: BH + 1.4 }); } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2)); wg.setIndex(widx); wg.computeVertexNormals(); G.add(new THREE.Mesh(wg, std({ map: barrierTex(), roughness: 0.8, side: THREE.DoubleSide })));
  // ramps: profile(zl) in local z from 0..len; all ramps aligned with +z
  const feats = []; const wood = std({ map: woodTex(), roughness: 0.75 }); const haz = std({ map: hazardTex(), roughness: 0.6 }); const cmat = std({ map: TEX.concrete().map, roughness: 0.85 });
  function ramp(cx, z0, w, len, prof, mat, hmax) {
    feats.push({ x0: cx - w / 2, x1: cx + w / 2, z0, z1: z0 + len, prof });
    const n = Math.max(8, Math.round(len * 1.5)); const P2 = [], U = [], I = []; const ys = []; for (let i = 0; i <= n; i++) ys.push(prof(len * i / n));
    for (let i = 0; i <= n; i++) for (const xx of [-w / 2, w / 2]) { P2.push(cx + xx, ys[i] + 0.01, z0 + len * i / n); U.push(xx > 0 ? 1 : 0, len * i / n / 3); }
    for (let i = 0; i < n; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); tg.setIndex(I); tg.computeVertexNormals(); if (tg.attributes.normal.getY(0) < 0) { const ix = tg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } tg.computeVertexNormals(); }
    const top = new THREE.Mesh(tg, mat); top.castShadow = true; top.receiveShadow = true; G.add(top);
    const sp = [], si = []; for (const xx of [-w / 2, w / 2]) { const base = sp.length / 3; for (let i = 0; i <= n; i++) { sp.push(cx + xx, 0, z0 + len * i / n, cx + xx, ys[i], z0 + len * i / n); } for (let i = 0; i < n; i++) { const a = base + i * 2; si.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    for (const [i, zz] of [[0, z0], [n, z0 + len]]) if (ys[i] > 0.05) { const base = sp.length / 3; sp.push(cx - w / 2, 0, zz, cx + w / 2, 0, zz, cx - w / 2, ys[i], zz, cx + w / 2, ys[i], zz); si.push(base, base + 1, base + 2, base + 2, base + 1, base + 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals(); const side = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x6b6f75, roughness: 0.8, side: THREE.DoubleSide })); side.castShadow = true; G.add(side);
    for (const xx of [-w / 2, w / 2]) map.colliders.add({ t: 's', ax: cx + xx, az: z0 + 0.5, bx: cx + xx, bz: z0 + len - 0.5, r: 0.15, kind: 'wood', h: hmax });
    if (ys[n] > 0.5) map.colliders.add({ t: 's', ax: cx - w / 2, az: z0 + len, bx: cx + w / 2, bz: z0 + len, r: 0.15, kind: 'wood', h: ys[n] });
    if (ys[0] > 0.5) map.colliders.add({ t: 's', ax: cx - w / 2, az: z0, bx: cx + w / 2, bz: z0, r: 0.15, kind: 'wood', h: ys[0] });
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.4), haz); const iMax = ys.indexOf(Math.max(...ys)); edge.position.set(cx, ys[iMax] + 0.03, z0 + len * iMax / n); G.add(edge);
  }
  const lin = (a, b, L) => (z) => lerp(a, b, z / L); const kick = (h, L) => (z) => h * Math.pow(z / L, 1.5);
  // 1. kicker over containers
  ramp(-90, -62, 9, 14, kick(2.6, 14), wood, 2.6); ramp(-90, -30, 9, 18, lin(2.6, 0, 18), wood, 2.6);
  const contCols = [0xc8432b, 0x2b6cb0, 0x2f855a]; for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.6, 6), std({ color: contCols[i], roughness: 0.6, metalness: 0.4 })); c.position.set(-93.5 + i * 3.5, 1.3, -39); c.castShadow = true; G.add(c); map.colliders.add({ t: 'b', x: -93.5 + i * 3.5, z: -39, hx: 1.22, hz: 3, a: 0, kind: 'metal', h: 2.6 }); }
  // 2. mega ramp over wrecks
  ramp(95, -110, 12, 32, kick(6.5, 32), wood, 6.5); ramp(95, -50, 12, 40, lin(5.8, 0, 40), wood, 5.8);
  parked(map, [-1, 0, 1].map((k, i) => ({ x: 95 + k * 3.5, z: -64 + (i % 2) * 2, yaw: Math.PI / 2 + k * 0.2 })), r);
  // 3. table-top
  ramp(0, 40, 10, 12, lin(0, 2.2, 12), cmat, 2.2); ramp(0, 52, 10, 20, () => 2.2, cmat, 2.2); ramp(0, 72, 10, 12, lin(2.2, 0, 12), cmat, 2.2);
  // 4. whoops
  ramp(-110, 40, 9, 72, (z) => 0.32 * (1 - Math.cos(z / 6 * Math.PI * 2)), cmat, 0.65);
  // 5. bowling pins, 6. barrels, 7. slalom
  const props = []; let row = 0; for (let k = 1; k <= 4; k++) for (let j = 0; j < k; j++) props.push({ x: 95 + (j - (k - 1) / 2) * 1.2, z: 90 + row * 1.0 + k * 1.05, kind: 'pin' }), row += 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) props.push({ x: -6 + j * 0.75, z: -40 + i * 0.75, kind: 'barrel' });
  for (let i = 0; i < 10; i++) props.push({ x: (i % 2 ? 4 : -4) + 60, z: 130 - i * 12 });
  addCones(map, props);
  parked(map, [{ x: -150, z: 140, yaw: 0.4 }, { x: -144, z: 146, yaw: 1.9 }, { x: -156, z: 151, yaw: 2.8 }, { x: -149, z: 160, yaw: 0.9 }], r);
  // decor: sign + grandstand + floodlights
  const sign = new THREE.Mesh(new THREE.BoxGeometry(46, 9, 0.6), [std({ color: 0x222 }), std({ color: 0x222 }), std({ color: 0x222 }), std({ color: 0x222 }), std({ map: signTex('STUNT PARK', '#111', '#ffcc00'), emissive: 0xffffff, emissiveMap: signTex('STUNT PARK', '#111', '#ffcc00'), emissiveIntensity: 0.2 }), std({ color: 0x222 })]); sign.position.set(0, BH + 12, -HALF - 3); G.add(sign); for (const sx of [-18, 18]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 14, 8), std({ color: 0x333 })); p.position.set(sx, BH + 3, -HALF - 3); G.add(p); }
  const crowd = std({ map: TEX.crowd(), roughness: 0.9 }); crowd.map.repeat.set(4, 1); for (let k = 0; k < 6; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(120, 1 + k * 1.2, 3), [std({ color: 0x555a61 }), std({ color: 0x555a61 }), crowd, std({ color: 0x444 }), std({ color: 0x555a61 }), std({ color: 0x555a61 })]); st.position.set(0, (1 + k * 1.2) / 2 + BH, HALF + 4 + k * 3); st.castShadow = true; G.add(st); }
  const lk = lampKit(); const fl = [], pools = []; for (const [x, z, ry] of [[-150, -150, Math.PI / 4], [150, -150, Math.PI * 3 / 4], [150, 150, -Math.PI * 3 / 4], [-150, 150, -Math.PI / 4], [0, -170, Math.PI / 2], [0, 170, -Math.PI / 2]]) { fl.push(mat4(x, 0, z, ry, 2.4)); pools.push(mat4(x - Math.cos(ry) * 4.8, 0.05, z + Math.sin(ry) * 4.8, 0, 60, 1, 60)); map.colliders.add({ t: 'c', x, z, r: 0.5, kind: 'pole', h: 19 }); }
  G.add(instanced(lk.pole, std({ color: 0x4a4f56, metalness: 0.6, roughness: 0.4 }), fl)); const lensM = std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensM, day: 0, sunset: 1, night: 3.5 }); G.add(instanced(lk.lens, lensM, fl, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pmm = instanced(pg, new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.38 }), pools, false); map.nightObjs.push({ obj: pmm }); G.add(pmm);
  hills(G, r, 900, 0x5d7a55);
  map.height = (x, z) => { let h = bank(x, z); for (const f of feats) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) h = Math.max(h, f.prof(z - f.z0)); return h; };
  map.surface = () => SURF.asphalt; map.spawn = { x: 0, z: -160, yaw: 0 }; map.mini = { kind: 'rects', rects: [[-HALF, -HALF, HALF, HALF], ...feats.map(f => [f.x0, f.z0, f.x1, f.z1])] };
  return map;
}

export function buildMap(id, Q) {
  TREE_SHADOW = Q.treeShadow !== false;
  if (id === 'city') return buildCity(Q);
  if (id === 'circuit') return buildCircuit(Q);
  if (id === 'airport') return buildAirport(Q);
  if (id === 'stunt') return buildStunt(Q);
  return buildLand(id, Q);
}
