// ALL DRIVE — space worlds: the seaside spaceport (launch pads, assembly building, runway), outer space with Earth / Moon / Mars,
// and two landable worlds: the cratered Moon and the dusty red Mars. Rockets fly between them (see rocket.js and main.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, clamp, lerp, smooth, rng, Perlin, pix, tex, tnoise, normalFromHeight } from './util.js?v=63';
import { Colliders } from './physics.js?v=63';
import { SURF, parked } from './maps.js?v=63';
import { buildRocket, ROCKETS } from './rocket.js?v=63';

const std = (o) => new THREE.MeshStandardMaterial(o);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c, rep = [1, 1], srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; return t; }
function ni(g) { return g.index ? g.toNonIndexed() : g; }
function baseMap(id, name) {
  return { id, name, group: new THREE.Group(), colliders: new Colliders(16), props: [], nightMats: [], nightObjs: [], dayObjs: [], update: null, height: () => 0, surface: () => SURF.asphalt,
    spawn: { x: 0, z: 0, yaw: 0 }, fog: { day: 0xb9cbe0, sunset: 0xe2a77c, night: 0x0a0f1c }, fogDen: 0.0012 };
}
class Batch { // static geometry merged per material (few draw calls for a big site)
  constructor() { this.m = new Map(); }
  add(mat, g) { if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(ni(g)); return g; }
  box(mat, w, h, d, x, y, z, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return this.add(mat, g); }
  cyl(mat, r0, r1, h, x, y, z, seg = 16) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(x, y + h / 2, z); return this.add(mat, g); }
  rod(mat, a, b, r, seg = 6) { const d = new THREE.Vector3().subVectors(b, a); const L = d.length(); const g = new THREE.CylinderGeometry(r, r, L, seg); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return this.add(mat, g); }
  flush(G, shadow = true) { for (const [mat, list] of this.m) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = shadow; mesh.receiveShadow = true; G.add(mesh); } this.m.clear(); }
}
// heightfield terrain whose triangles match height() exactly (same split as the land maps)
function gridTerrain(SZ, NG, hfn, colFn, mat, cx = 0, cz = 0) {
  const half = SZ / 2, cell = SZ / NG, N1 = NG + 1; const H = new Float32Array(N1 * N1);
  for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) H[j * N1 + i] = hfn(cx - half + i * cell, cz - half + j * cell);
  const pos = new Float32Array(N1 * N1 * 3), uv = new Float32Array(N1 * N1 * 2), col = new Float32Array(N1 * N1 * 3);
  for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) { const k = j * N1 + i, x = cx - half + i * cell, z = cz - half + j * cell; pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z; uv[k * 2] = x / 6; uv[k * 2 + 1] = z / 6; }
  const idx = new Uint32Array(NG * NG * 6); let n = 0; for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const a = j * N1 + i, b = a + 1, c = a + N1, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = d; idx[n++] = b; idx[n++] = c; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const nrm = g.attributes.normal; for (let k = 0; k < N1 * N1; k++) { const c = colFn(pos[k * 3], pos[k * 3 + 2], pos[k * 3 + 1], 1 - nrm.getY(k)); col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const terrH = (x, z) => { const fx = clamp((x - cx + half) / cell, 0, NG - 1e-4), fz = clamp((z - cz + half) / cell, 0, NG - 1e-4); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; const a = H[j * N1 + i], b = H[j * N1 + i + 1], c = H[(j + 1) * N1 + i], d = H[(j + 1) * N1 + i + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; return { mesh, terrH };
}
// flat ribbon along a polyline (roads, crawlerway, runway markings)
function ribbon(pts, w, y, vLen, hfn) {
  const pos = [], uv = [], idx = []; let dist = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let tx = b.x - a.x, tz = b.z - a.z; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L; const nx = -tz, nz = tx;
    if (i) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
    for (const s of [-1, 1]) { const x = p.x + nx * s * w / 2, z = p.z + nz * s * w / 2; pos.push(x, (hfn ? hfn(x, z) : 0) + y, z); uv.push(s < 0 ? 0 : 1, dist / vLen); }
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } } // counter-clockwise seen from above
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function segDist(px, pz, a, b) { const dx = b.x - a.x, dz = b.z - a.z; const L = dx * dx + dz * dz || 1; const t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / L, 0, 1); return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t); }
function polyDist(px, pz, pts, step = 1) { let d = 1e9; for (let i = step; i < pts.length; i += step) d = Math.min(d, segDist(px, pz, pts[i - step], pts[i])); return d; }

// ------------------------------------------------------------------ textures
function runwayTex() { // 60 m wide runway: centreline dashes, edge lines, touchdown zone bars (texture is 1 m = 8 px across, tiled along)
  const c = canvas(512, 1024), g = c.getContext('2d'); g.fillStyle = '#4a4c50'; g.fillRect(0, 0, 512, 1024); const r = rng(4);
  for (let i = 0; i < 6000; i++) { const v = 60 + r() * 40; g.fillStyle = `rgba(${v},${v},${v + 4},.35)`; g.fillRect(r() * 512, r() * 1024, 2, 2); }
  g.fillStyle = '#e8e8e8'; g.fillRect(14, 0, 8, 1024); g.fillRect(490, 0, 8, 1024); g.fillRect(252, 0, 8, 420); // edges + one centre dash per tile
  for (let i = 0; i < 3; i++) { g.fillRect(70 + i * 40, 600, 22, 260); g.fillRect(420 - i * 40, 600, 22, 260); } // touchdown bars
  g.fillStyle = 'rgba(20,20,20,.35)'; for (let i = 0; i < 40; i++) g.fillRect(200 + r() * 112, r() * 1024, 8 + r() * 30, 60 + r() * 200); // rubber marks
  return ctex(c);
}
function vabTex(w, h, door) { // assembly building facade: ribbed grey panels, a tall door slot and a painted logo
  const c = canvas(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, 1024, 1024);
  for (let x = 0; x < 1024; x += 16) { g.fillStyle = x % 64 ? 'rgba(0,0,0,.06)' : 'rgba(0,0,0,.14)'; g.fillRect(x, 0, 3, 1024); }
  for (let y = 0; y < 1024; y += 64) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, y, 1024, 3); }
  const r = rng(w | 0); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.04})`; g.fillRect(r() * 1024, r() * 1024, 2, 20 + r() * 200); }
  if (door) { g.fillStyle = '#596068'; g.fillRect(400, 80, 224, 944); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 80; y < 1024; y += 48) g.fillRect(400, y, 224, 4); g.fillStyle = '#3a4048'; g.fillRect(470, 700, 84, 324); }
  else { // emblem: blue disc + stripes + lettering
    g.fillStyle = '#16233f'; g.beginPath(); g.arc(300, 330, 170, 0, 7); g.fill(); g.strokeStyle = '#c8102e'; g.lineWidth = 26; g.beginPath(); g.arc(300, 330, 130, Math.PI * 0.85, Math.PI * 2.1); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 26 : 62; g.lineTo(300 + Math.cos(a) * rr, 330 + Math.sin(a) * rr); } g.fill();
    g.fillStyle = '#16233f'; g.font = '900 120px Rajdhani, "Arial Black", sans-serif'; g.textAlign = 'left'; g.fillText('ALL', 520, 300); g.fillText('DRIVE', 520, 420); g.font = '800 70px sans-serif'; g.fillText('우주 기지', 520, 520);
    g.fillStyle = '#c8102e'; g.fillRect(120, 640, 780, 26); g.fillStyle = '#1f5fb0'; g.fillRect(120, 680, 780, 26);
  }
  return ctex(c);
}
function officeTex() { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = '#d7d4cc'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 512; y += 64) { g.fillStyle = '#2d3a48'; g.fillRect(0, y + 14, 512, 34); g.fillStyle = 'rgba(160,200,230,.25)'; for (let x = 0; x < 512; x += 32) g.fillRect(x + 2, y + 16, 12, 30); } return ctex(c); }
function signTex(t1, t2) { const c = canvas(1024, 256), g = c.getContext('2d'); g.fillStyle = '#16233f'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#fff'; g.font = '900 110px Rajdhani, "Arial Black", sans-serif'; g.textAlign = 'center'; g.fillText(t1, 512, 120); g.font = '800 64px sans-serif'; g.fillStyle = '#f2b400'; g.fillText(t2, 512, 215); return ctex(c, [1, 1]); }
function fenceTex() { const c = canvas(64, 64), g = c.getContext('2d'); g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(190,195,200,.95)'; g.lineWidth = 2; for (let i = -64; i < 128; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } return ctex(c); }
function padTex() { // launch pad concrete: big slabs, scorch marks around the centre, yellow safety lines
  const c = canvas(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#b7b3aa'; g.fillRect(0, 0, 1024, 1024); const r = rng(77);
  for (let i = 0; i < 9000; i++) { const v = 150 + r() * 60; g.fillStyle = `rgba(${v},${v - 4},${v - 10},.25)`; g.fillRect(r() * 1024, r() * 1024, 3, 3); }
  g.strokeStyle = 'rgba(60,60,60,.35)'; g.lineWidth = 3; for (let i = 0; i <= 1024; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
  const gr = g.createRadialGradient(512, 512, 40, 512, 512, 430); gr.addColorStop(0, 'rgba(20,16,12,.85)'); gr.addColorStop(0.5, 'rgba(40,32,24,.35)'); gr.addColorStop(1, 'rgba(40,32,24,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = '#e2b400'; g.lineWidth = 10; g.beginPath(); g.arc(512, 512, 470, 0, 7); g.stroke(); return ctex(c);
}

// ------------------------------------------------------------------ structures
function latticeTower(B, mat, x, z, w, h, step = 4) { // square steel tower: corner columns, rings and X bracing
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * w / 2, z + b * w / 2]); const rr = w * 0.025;
  for (const [cx, cz] of c) B.rod(mat, V(cx, 0, cz), V(cx, h, cz), rr * 1.8, 6);
  for (let y = 0; y < h; y += step) for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; B.rod(mat, V(ax, y + step, az), V(bx, y + step, bz), rr, 4); B.rod(mat, V(ax, y, az), V(bx, y + step, bz), rr * 0.8, 4); B.rod(mat, V(bx, y, bz), V(ax, y + step, az), rr * 0.8, 4); }
}
function launchComplex(map, B, M, x, z, big) {
  const G = map.group; const R = big ? 120 : 55; const mountH = big ? 7 : 3; const mountW = big ? 26 : 11;
  const apron = new THREE.Mesh(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2), std({ map: padTex(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); apron.position.set(x, 0.04, z); apron.receiveShadow = true; G.add(apron);
  // launch mount: concrete table with a flame hole, the rocket stands on top
  const hw = mountW / 2, hole = big ? 6.5 : 2.6, legW = (mountW - hole * 2) / 2;
  for (const [ox, oz, w, d] of [[-(hole + legW / 2), 0, legW, mountW], [hole + legW / 2, 0, legW, mountW], [0, -(hole + legW / 2), hole * 2, legW], [0, hole + legW / 2, hole * 2, legW]]) B.box(M.concrete, w, mountH, d, x + ox, mountH / 2, z + oz);
  B.box(M.steel, hole * 2 + 1, 0.5, 1.2, x, mountH - 0.25, z - hole + 0.6); B.box(M.steel, hole * 2 + 1, 0.5, 1.2, x, mountH - 0.25, z + hole - 0.6); // hold-down beams
  map.colliders.add({ t: 'b', x, z, hx: hw, hz: hw, a: 0, kind: 'concrete', e: 0.15, h: mountH });
  // flame trench running toward +z and a scorched deflector
  const tl = big ? 90 : 40, tw = big ? 14 : 6; const tr = new THREE.Mesh(new THREE.PlaneGeometry(tw, tl).rotateX(-Math.PI / 2), std({ color: 0x1e1b18, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); tr.position.set(x, 0.06, z + hw + tl / 2); G.add(tr);
  for (const s of [1, -1]) B.box(M.concrete, 1.2, 2.2, tl, x + s * (tw / 2 + 0.6), 1.1, z + hw + tl / 2);
  for (const s of [1, -1]) map.colliders.add({ t: 'b', x: x + s * (tw / 2 + 0.6), z: z + hw + tl / 2, hx: 0.6, hz: tl / 2, a: 0, kind: 'concrete', e: 0.2, h: 2.2 });
  // service tower beside the rocket with a crew / umbilical arm
  const th = big ? 96 : 30, tw2 = big ? 10 : 4.5, tx = x - hw - tw2 / 2 - (big ? 4 : 2);
  latticeTower(B, M.tower, tx, z, tw2, th, big ? 5 : 3); B.box(M.tower, tw2 + 1, 1, tw2 + 1, tx, th, z); B.box(M.dark, tw2 * 0.8, 4, tw2 * 0.8, tx, th + 2, z);
  for (const ay of big ? [30, 52, 62] : [12, 17]) { const L = x - tx - (big ? 2.6 : 0.95) - tw2 / 2; B.box(M.tower, L, big ? 2.2 : 1.2, big ? 2.4 : 1.2, tx + tw2 / 2 + L / 2, ay, z); }
  map.colliders.add({ t: 'b', x: tx, z, hx: tw2 / 2 + 0.5, hz: tw2 / 2 + 0.5, a: 0, kind: 'metal', e: 0.2, h: th });
  // lightning masts with catenary wires, water tank, propellant spheres
  if (big) { const mh = 120; const ms = [[x - 70, z - 70], [x + 70, z - 70], [x + 70, z + 70], [x - 70, z + 70]]; for (const [mx, mz] of ms) { B.cyl(M.steel, 0.9, 0.5, mh, mx, 0, mz, 10); map.colliders.add({ t: 'c', x: mx, z: mz, r: 1.2, kind: 'pole', h: mh }); map.nightObjs.push({ beacon: true, x: mx, y: mh + 1, z: mz }); }
    const wire = []; for (let i = 0; i < 4; i++) { const [ax, az] = ms[i], [bx, bz] = ms[(i + 1) % 4]; for (let k = 0; k <= 16; k++) { const t = k / 16; wire.push(V(lerp(ax, bx, t), mh - 18 * 4 * t * (1 - t) - 2, lerp(az, bz, t))); } }
    const wl = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire.flatMap((p, i) => (i % 17 === 16 ? [] : [p, wire[i + 1]]))), new THREE.LineBasicMaterial({ color: 0x30343a })); G.add(wl);
    B.cyl(M.steel, 1.2, 1.2, 46, x + 160, 0, z - 110); for (const [ox, oz] of [[-6, -6], [6, -6], [6, 6], [-6, 6]]) B.rod(M.steel, V(x + 160 + ox, 0, z - 110 + oz), V(x + 160 + ox * 0.4, 46, z - 110 + oz * 0.4), 0.45); const tank = new THREE.SphereGeometry(11, 24, 16); tank.translate(x + 160, 56, z - 110); B.add(M.white, tank);
    map.colliders.add({ t: 'c', x: x + 160, z: z - 110, r: 7, kind: 'metal', h: 67 }); }
  for (const [ox, oz, rr] of big ? [[-150, 60, 13], [-150, 100, 13], [140, 90, 11]] : [[-60, 30, 6], [55, 35, 5]]) { const s = new THREE.SphereGeometry(rr, 24, 16); s.translate(x + ox, rr + 2.5, z + oz); B.add(M.white, s); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.cyl(M.steel, 0.35, 0.35, rr + 2.5, x + ox + Math.cos(a) * rr * 0.8, 0, z + oz + Math.sin(a) * rr * 0.8, 6); } map.colliders.add({ t: 'c', x: x + ox, z: z + oz, r: rr * 0.85, kind: 'metal', h: rr * 2 + 2.5 }); }
  // floodlight masts (glow at night)
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, fx = x + Math.cos(a) * R * 0.9, fz = z + Math.sin(a) * R * 0.9; const fh = big ? 30 : 16; B.cyl(M.steel, 0.35, 0.25, fh, fx, 0, fz, 8); B.box(M.lamp, 3, 1.4, 0.6, fx, fh, fz, -a + Math.PI / 2); map.colliders.add({ t: 'c', x: fx, z: fz, r: 0.5, kind: 'pole', h: fh }); }
  // perimeter fence
  const fpts = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; fpts.push(V(x + Math.cos(a) * (R + 30), 0, z + Math.sin(a) * (R + 30))); }
  for (let i = 0; i < fpts.length - 1; i++) { if (i % 12 === 3) continue; const a = fpts[i], b = fpts[i + 1]; const L = a.distanceTo(b); const f = new THREE.PlaneGeometry(L, 2.4); f.rotateY(-Math.atan2(b.z - a.z, b.x - a.x)); f.translate((a.x + b.x) / 2, 1.2, (a.z + b.z) / 2); B.add(M.fence, f); B.cyl(M.steel, 0.06, 0.06, 2.6, a.x, 0, a.z, 5); map.colliders.add({ t: 's', ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.2, kind: 'metal', e: 0.25, h: 2.4 }); }
  return { x, z, top: mountH };
}
function decoRocket(B, M, x, z, h, r, mat) { // rocket garden exhibit
  B.cyl(M.concrete, r * 2.2, r * 2.2, 1, x, 0, z, 16); B.cyl(mat, r, r, h * 0.78, x, 1, z, 24);
  const n = new THREE.ConeGeometry(r, h * 0.22, 24); n.translate(x, 1 + h * 0.78 + h * 0.11, z); B.add(M.red, n);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; const f = new THREE.BoxGeometry(r * 1.4, h * 0.14, 0.12); f.translate(r * 1.1, 1 + h * 0.07, 0); f.rotateY(a); f.translate(x, 0, z); B.add(M.dark, f); }
}

// ================================================================== the spaceport (Earth)
export function buildSpaceport(Q = {}) {
  const map = baseMap('spaceport', '우주 기지'); const G = map.group; const r = rng(2026); const pn = new Perlin(2026); const dens = Q.density ?? 1;
  map.fog = { day: 0xc3d7ea, sunset: 0xe7a985, night: 0x0b1426 }; map.fogDen = 0.00065; map.exitAlt = 1500; map.gravity = 9.81; map.dust = [0.9, 0.89, 0.86];
  const SZ = 12000; const shoreX = (z) => 3100 + 160 * Math.sin(z / 900) + 70 * Math.sin(z / 260 + 1.3);
  const hfn = (x, z) => { const d = shoreX(z) - x; let h = -9 + 9 * smooth(-360, 70, d); const rr = Math.hypot(x * 0.85, z);
    h += 45 * smooth(3600, 5600, rr) * (0.45 + 0.55 * pn.fbm(x / 900, z / 900, 4)) * smooth(300, 900, d); h += 1.2 * pn.fbm(x / 140, z / 140, 3) * smooth(2900, 3600, rr) * smooth(150, 400, d); return h; };
  const sand = [0.86, 0.79, 0.62];
  const colFn = (x, z, y, slope) => { const d = shoreX(z) - x; const nv = pn.noise(x / 55, z / 55) * 0.5 + 0.5, nb = pn.noise(x / 400 + 5, z / 400) * 0.5 + 0.5;
    const grass = [0.46 + nv * 0.12 + nb * 0.08, 0.55 + nv * 0.08, 0.3 + nb * 0.06]; const wet = smooth(0.62, 0.8, nb) * 0.5; let c = [lerp(grass[0], 0.36, wet), lerp(grass[1], 0.5, wet), lerp(grass[2], 0.33, wet)];
    const sb = smooth(170, 40, d); c = c.map((v, i) => lerp(v, sand[i] * (0.95 + nv * 0.08), sb)); if (y < -0.3) c = [0.72, 0.66, 0.52]; const t = smooth(0.15, 0.35, slope); return c.map(v => lerp(v, 0.55, t)); };
  const gt = TEX.grass(); const tmat = std({ map: gt.map, normalMap: gt.normalMap, vertexColors: true, roughness: 0.96 });
  const NG = Math.round(240 + 120 * Math.min(1, dens)); const T = gridTerrain(SZ, NG, hfn, colFn, tmat); G.add(T.mesh); const terrH = T.terrH;
  map.height = (x, z) => terrH(x, z);
  // sea
  const wm = std({ color: 0x175a7c, roughness: 0.05, metalness: 0.45, normalMap: TEX.water().clone(), normalScale: new THREE.Vector2(0.55, 0.55), transparent: true, opacity: 0.93 }); wm.normalMap.repeat.set(260, 260); wm.normalMap.wrapS = wm.normalMap.wrapT = THREE.RepeatWrapping; wm.normalMap.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 26000).rotateX(-Math.PI / 2), wm); sea.position.set(9500, 0, 0); sea.receiveShadow = true; G.add(sea);
  map.water = (x, z) => (x > 2300 && terrH(x, z) < -0.4 ? 0 : null); map.seabed = (x, z) => terrH(x, z);
  const B = new Batch(); const M = { concrete: std({ map: TEX.concrete().map, color: 0xd4d0c8, roughness: 0.9 }), steel: std({ color: 0x8e949b, metalness: 0.75, roughness: 0.4 }), tower: std({ color: 0xc4512a, metalness: 0.4, roughness: 0.55 }), dark: std({ color: 0x2a2d33, roughness: 0.6, metalness: 0.3 }),
    white: std({ color: 0xf0f0ec, roughness: 0.45, metalness: 0.1 }), red: std({ color: 0xc8102e, roughness: 0.45 }), lamp: std({ color: 0x333333, emissive: 0xfff2d8, emissiveIntensity: 0.1 }), fence: std({ map: fenceTex(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 }),
    office: std({ map: officeTex(), roughness: 0.7 }), roof: std({ color: 0x9da0a4, roughness: 0.85 }), hangar: std({ color: 0xdfe2e5, roughness: 0.5, metalness: 0.4 }) };
  M.fence.map.repeat.set(4, 1);
  map.nightMats.push({ m: M.lamp, night: 3.2, day: 0.1, sunset: 1.2 });
  // ---- roads: a long loop around the site, the entry boulevard, spurs to the pads, crawlerway, runway
  const loopCtrl = [[-1700, -300], [-900, -280], [-250, -430], [450, -420], [1000, -180], [1650, -260], [2350, -650], [2500, 300], [2050, 1050], [1100, 1250], [300, 950], [-500, 1100], [-1350, 900], [-2000, 450]];
  const curve = new THREE.CatmullRomCurve3(loopCtrl.map(([x, z]) => V(x, 0, z)), true, 'centripetal'); const loop = curve.getSpacedPoints(700);
  const entry = new THREE.CatmullRomCurve3([[-5200, -150], [-3600, -320], [-2700, -260], [-1700, -300]].map(([x, z]) => V(x, 0, z))).getSpacedPoints(160);
  const spurA = new THREE.CatmullRomCurve3([[-250, -430], [-120, -260], [-40, -160]].map(([x, z]) => V(x, 0, z))).getSpacedPoints(40);
  const spurB = new THREE.CatmullRomCurve3([[-500, 1100], [-470, 700], [-430, 330]].map(([x, z]) => V(x, 0, z))).getSpacedPoints(60);
  const beach = new THREE.CatmullRomCurve3([[2350, -650], [2700, -1500], [2800, -2600]].map(([x, z]) => V(x, 0, z))).getSpacedPoints(80);
  const roads = [loop, entry, spurA, spurB, beach]; const rt = TEX.road('highway'); const rmat = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const rg = roads.map((p, i) => ribbon(p, i === 1 ? 24 : 17, 0.06, rt.len, terrH)); const roadMesh = new THREE.Mesh(mergeGeometries(rg), rmat); roadMesh.receiveShadow = true; G.add(roadMesh);
  const crawl = [V(-1100, 0, -690), V(-40, 0, -150)]; const cw = []; for (let i = 0; i <= 60; i++) cw.push(crawl[0].clone().lerp(crawl[1], i / 60)); const gv = TEX.gravel(); const gmat = std({ map: gv.map, color: 0xd8cfc0, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const off = (pts, o) => { const dx = pts[pts.length - 1].x - pts[0].x, dz = pts[pts.length - 1].z - pts[0].z, L = Math.hypot(dx, dz); return pts.map(p => V(p.x - dz / L * o, 0, p.z + dx / L * o)); };
  const crawlMesh = new THREE.Mesh(mergeGeometries([ribbon(off(cw, 13), 12, 0.05, 20, terrH), ribbon(off(cw, -13), 12, 0.05, 20, terrH)]), gmat); crawlMesh.receiveShadow = true; G.add(crawlMesh);
  const RWX = -2500, RW0 = -2200, RW1 = 2200; const rwy = new THREE.Mesh(ribbon([V(RWX, 0, RW0), V(RWX, 0, RW1)], 60, 0.07, 128, terrH), std({ map: runwayTex(), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); rwy.receiveShadow = true; G.add(rwy);
  const taxi = new THREE.Mesh(ribbon(new THREE.CatmullRomCurve3([[RWX, 1900], [-2300, 1950], [-2000, 1500], [-2000, 450]].map(([x, z]) => V(x, 0, z))).getSpacedPoints(60), 22, 0.06, rt.len, terrH), rmat); G.add(taxi);
  map.runways = [{ x: RWX, z0: RW0, z1: RW1 }]; map.planeSpawn = { x: RWX, z: RW0 + 80, yaw: 0 }; map.heliSpawn = { x: -760, z: -470, yaw: Math.PI / 2 }; map.spawn = { x: loop[20].x, z: loop[20].z, yaw: Math.atan2(loop[22].x - loop[20].x, loop[22].z - loop[20].z) }; map.waterSpawn = { x: 3600, z: 0, yaw: Math.PI / 2 };
  // lamp posts along the roads
  for (const pts of [loop, entry]) for (let i = 0; i < pts.length; i += 9) { const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)]; const tx = q.x - p.x, tz = q.z - p.z, L = Math.hypot(tx, tz) || 1; const x = p.x - tz / L * 9, z = p.z + tx / L * 9; const y = terrH(x, z);
    B.cyl(M.steel, 0.12, 0.09, 9, x, y, z, 6); B.box(M.lamp, 1.4, 0.2, 0.5, x + tz / L * 0.7, y + 9, z - tx / L * 0.7); map.colliders.add({ t: 'c', x, z, r: 0.25, kind: 'pole', h: 9 }); }
  // ---- launch complexes
  const padA = launchComplex(map, B, M, 0, 0, true), padB = launchComplex(map, B, M, -430, 260, false);
  map.rocketSpawn = (sp) => (sp.rocket === 'L' ? { x: padA.x, z: padA.z, yaw: Math.PI } : { x: padB.x, z: padB.z, yaw: Math.PI });
  // ---- vehicle assembly building + annex + control centre + hangars + visitor centre
  const vab = (x, z, w, d, h, door) => { const mats = [std({ map: vabTex(w, h, false), roughness: 0.8 }), std({ map: vabTex(w + 1, h, false), roughness: 0.8 }), M.roof, M.roof, std({ map: vabTex(w + 2, h, door), roughness: 0.8 }), std({ map: vabTex(w + 3, h, door), roughness: 0.8 })];
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true; G.add(m); map.colliders.add({ t: 'b', x, z, hx: w / 2, hz: d / 2, a: 0, kind: 'building', e: 0.15, h }); map.nightObjs.push({ beacon: true, x, y: h + 2, z }); };
  vab(-1180, -830, 170, 140, 160, true); vab(-1050, -930, 70, 60, 62, false);
  const office = (x, z, w, d, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [M.office, M.office, M.roof, M.roof, M.office, M.office]); m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true; G.add(m); map.colliders.add({ t: 'b', x, z, hx: w / 2, hz: d / 2, a: 0, kind: 'building', e: 0.15, h }); };
  office(-880, -560, 70, 30, 22); office(-1480, 520, 90, 46, 14); office(-1640, 420, 40, 40, 9); office(-700, -640, 36, 24, 12);
  const hp = new THREE.Mesh(new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2), std({ map: signTex('H', ''), color: 0xdddddd, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); hp.position.set(-760, 0.07, -470); G.add(hp);
  for (let i = 0; i < 3; i++) { const z = -900 + i * 220, x = -2680; const hg = new THREE.CylinderGeometry(34, 34, 90, 32, 1, false, 0, Math.PI); hg.rotateZ(Math.PI / 2); hg.rotateY(Math.PI / 2); hg.translate(x, 0, z); B.add(M.hangar, hg); map.colliders.add({ t: 'b', x, z, hx: 34, hz: 45, a: 0, kind: 'building', e: 0.15, h: 34 }); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), std({ map: signTex('ALL DRIVE', '우주 기지 · SPACEPORT'), roughness: 0.6 })); sign.position.set(-1480, 22, 544); G.add(sign); B.box(M.dark, 41, 11, 0.6, -1480, 22, 543.6);
  for (const [dx, dz, h, rr] of [[-60, 120, 34, 1.6], [-20, 130, 26, 1.2], [20, 125, 42, 2.0], [60, 118, 22, 1.0]]) decoRocket(B, M, -1480 + dx, 520 + dz, h, rr, dz % 2 ? M.white : M.white);
  // viewing stands facing pad A
  for (let k = 0; k < 6; k++) B.box(M.concrete, 120, 1.2, 4, -700 + 0, 0.6 + k * 1.1, 520 + k * 3.2);
  map.colliders.add({ t: 'b', x: -700, z: 528, hx: 60, hz: 10, a: 0, kind: 'concrete', e: 0.2, h: 6.6 });
  B.flush(G);
  // ---- vegetation: low palms and scrub, kept off roads / pads / buildings
  const avoid = (x, z) => { if (Math.hypot(x, z) < 250 || Math.hypot(x + 430, z - 260) < 120) return true; if (x > -1300 && x < -950 && z > -960 && z < -700) return true; if (Math.abs(x - RWX) < 140 && z > RW0 - 200 && z < RW1 + 300) return true; if (terrH(x, z) < 0.3) return true;
    if (polyDist(x, z, entry, 4) < 22 || polyDist(x, z, loop, 4) < 22 || polyDist(x, z, spurA, 4) < 22 || polyDist(x, z, spurB, 4) < 22 || polyDist(x, z, beach, 4) < 22) return true; if (segDist(x, z, crawl[0], crawl[1]) < 40) return true; if (Math.abs(x + 1480) < 200 && Math.abs(z - 560) < 160) return true; if (Math.abs(x + 700) < 90 && Math.abs(z - 530) < 30) return true; return false; };
  const nP = Math.round(900 * dens), nS = Math.round(2600 * dens);
  const trunk = new THREE.CylinderGeometry(0.18, 0.3, 7, 6); trunk.translate(0, 3.5, 0); const fronds = []; for (let i = 0; i < 7; i++) { const f = new THREE.ConeGeometry(0.5, 4.2, 4); f.rotateX(Math.PI / 2 + 0.5); f.translate(0, 0.6, 2.0); f.rotateY(i / 7 * Math.PI * 2); f.translate(0, 7, 0); fronds.push(ni(f)); }
  const palmT = new THREE.InstancedMesh(trunk, std({ color: 0x7a6248, roughness: 0.9 }), nP), palmF = new THREE.InstancedMesh(mergeGeometries(fronds), std({ color: 0x3f6b2e, roughness: 0.8, side: THREE.DoubleSide }), nP);
  const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std({ color: 0x55663a, roughness: 1, flatShading: true }), nS); const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = V();
  let ip = 0, is = 0; for (let k = 0; k < nP * 6 && ip < nP; k++) { const x = (r() - 0.5) * 9000, z = (r() - 0.5) * 9000; const cl = pn.noise(x / 300, z / 300); if (cl < 0.05 || avoid(x, z)) continue; const s = 0.7 + r() * 0.6; qq.setFromAxisAngle(V(0, 1, 0), r() * 6.28); m4.compose(V(x, terrH(x, z) - 0.1, z), qq, sc.set(s, s, s)); palmT.setMatrixAt(ip, m4); palmF.setMatrixAt(ip, m4); map.colliders.add({ t: 'c', x, z, r: 0.35 * s, kind: 'tree', e: 0.12 }); ip++; }
  for (let k = 0; k < nS * 4 && is < nS; k++) { const x = (r() - 0.5) * 9000, z = (r() - 0.5) * 9000; if (avoid(x, z)) continue; const s = 0.6 + r() * 1.4; qq.setFromAxisAngle(V(0, 1, 0), r() * 6.28); m4.compose(V(x, terrH(x, z) + s * 0.25, z), qq, sc.set(s * 1.4, s * 0.7, s * 1.2)); bush.setMatrixAt(is++, m4); }
  palmT.count = palmF.count = ip; bush.count = is; for (const m of [palmT, palmF, bush]) { m.castShadow = !!Q.treeShadow; m.receiveShadow = true; G.add(m); }
  // surface lookup: roads rasterised once into a 4 m grid (1 = asphalt, 2 = gravel)
  const SC = 4, SN = 3000, SH = SN * SC / 2; const sg = new Uint8Array(SN * SN); const mark = (pts, hw, v) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const L = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.ceil(L / 2); for (let k = 0; k <= n; k++) { const x = lerp(a.x, b.x, k / n), z = lerp(a.z, b.z, k / n); for (let dz = -hw; dz <= hw; dz += SC) for (let dx = -hw; dx <= hw; dx += SC) { if (dx * dx + dz * dz > hw * hw) continue; const i2 = ((x + dx + SH) / SC) | 0, j2 = ((z + dz + SH) / SC) | 0; if (i2 >= 0 && j2 >= 0 && i2 < SN && j2 < SN) sg[j2 * SN + i2] = v; } } } };
  roads.forEach((p, i) => mark(p, i === 1 ? 10 : 7, 1)); mark(off(cw, 13), 7, 2); mark(off(cw, -13), 7, 2); mark([V(RWX, 0, RW0), V(RWX, 0, RW1)], 31, 1);
  map.surface = (x, z) => { const i = ((x + SH) / SC) | 0, j = ((z + SH) / SC) | 0; const v = i >= 0 && j >= 0 && i < SN && j < SN ? sg[j * SN + i] : 0; if (v === 1) return SURF.asphalt; if (v === 2) return SURF.gravel; if (Math.hypot(x, z) < 120 || Math.hypot(x + 430, z - 260) < 55) return SURF.concrete; if (map.water(x, z) !== null) return SURF.water; return terrH(x, z) < 1.2 && shoreX(z) - x < 170 ? SURF.sand : SURF.grass; };
  map.update = (dt, t) => { wm.normalMap.offset.set(t * 0.005, t * 0.003); };
  return map;
}

// ================================================================== textures for worlds seen from space
function sphTex(w, h, fn) { return ctex(pix(w, fn, h)); }
function earthTex() { const p = new Perlin(7); const W = 1536, H = 768;
  return sphTex(W, H, (x, y, i, o) => { const lon = x / W * Math.PI * 2, lat = (0.5 - y / H) * Math.PI; const cx = Math.cos(lat) * Math.cos(lon), cy = Math.sin(lat), cz = Math.cos(lat) * Math.sin(lon);
    const n = p.fbm(cx * 1.6 + 3, cy * 1.6 + cz * 1.3, 5) + 0.35 * p.fbm(cz * 3 + 1, cx * 3, 3); const land = n > 0.08; const ice = Math.abs(lat) > 1.22 + p.noise(cx * 4, cz * 4) * 0.12;
    if (ice) { o[0] = 236; o[1] = 242; o[2] = 248; return; } if (!land) { const d = clamp((0.08 - n) * 3, 0, 1); o[0] = lerp(30, 10, d); o[1] = lerp(90, 40, d); o[2] = lerp(150, 100, d); return; }
    const dry = clamp(0.5 - Math.abs(lat) * 1.2 + p.noise(cx * 5, cz * 5) * 0.6, 0, 1), hgt = clamp((n - 0.08) * 3, 0, 1); o[0] = lerp(lerp(60, 170, dry), 130, hgt * 0.5); o[1] = lerp(lerp(110, 140, dry), 115, hgt * 0.5); o[2] = lerp(lerp(50, 90, dry), 90, hgt * 0.5); }); }
function cloudTex() { const p = new Perlin(19); const W = 1536, H = 768; const c = pix(W, (x, y, i, o) => { const lon = x / W * Math.PI * 2, lat = (0.5 - y / H) * Math.PI; const cx = Math.cos(lat) * Math.cos(lon), cy = Math.sin(lat), cz = Math.cos(lat) * Math.sin(lon);
  const n = p.fbm(cx * 3 + 9, cy * 3 + cz * 2.2, 5); const a = clamp((n - 0.02) * 3.2, 0, 1) * (0.6 + 0.4 * Math.abs(Math.sin(lat * 3))); o[0] = o[1] = o[2] = 255; o[3] = a * 235; }, H); return ctex(c); }
function moonTex(dark) { // grey highlands, dark maria, craters painted as shaded rings (fast: no per-pixel crater loop)
  const W = 1024, H = 512; const n1 = tnoise(512, 8, dark ? 31 : 29, 5, 0.55), n2 = tnoise(512, 3, dark ? 32 : 30, 3, 0.5);
  const c = pix(W, (x, y, i, o) => { const k = (y >> 0) * 512 + ((x >> 1) % 512); let v = 150 + (n1[k] - 0.5) * 120; if (n2[k] > 0.56) v -= 50 * Math.min(1, (n2[k] - 0.56) * 8); v = clamp(v, 50, 230); o[0] = v; o[1] = v * 0.985; o[2] = v * 0.96; }, H);
  const g = c.getContext('2d'); const r = rng(dark ? 5 : 6);
  for (let i = 0; i < 260; i++) { const x = r() * W, y = H * 0.08 + r() * H * 0.84, rr = 3 + Math.pow(r(), 3) * 46; const sx = 1 / Math.max(0.25, Math.cos((0.5 - y / H) * Math.PI)); g.save(); g.translate(x, y); g.scale(sx, 1);
    const gr = g.createRadialGradient(-rr * 0.15, -rr * 0.15, 0, 0, 0, rr * 1.25); gr.addColorStop(0, 'rgba(40,40,40,.35)'); gr.addColorStop(0.7, 'rgba(60,60,60,.18)'); gr.addColorStop(0.82, 'rgba(235,235,230,.45)'); gr.addColorStop(1, 'rgba(235,235,230,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rr * 1.25, 0, 7); g.fill(); g.restore(); }
  return ctex(c); }
function marsTex() { const p = new Perlin(41); const W = 1024, H = 512; return sphTex(W, H, (x, y, i, o) => { const lon = x / W * Math.PI * 2, lat = (0.5 - y / H) * Math.PI; const cx = Math.cos(lat) * Math.cos(lon), cy = Math.sin(lat), cz = Math.cos(lat) * Math.sin(lon);
  const n = p.fbm(cx * 2 + 2, cy * 2 + cz * 1.7, 5); const dk = clamp((p.fbm(cx * 1.4, cz * 1.4 + 3, 3) - 0.05) * 3, 0, 1); let R = 190 + n * 50, Gc = 95 + n * 30, Bc = 55 + n * 20; R = lerp(R, 110, dk * 0.6); Gc = lerp(Gc, 60, dk * 0.6); Bc = lerp(Bc, 45, dk * 0.6);
  if (Math.abs(lat - 0.05) < 0.05 && lon > 1 && lon < 2.4) { R *= 0.7; Gc *= 0.7; Bc *= 0.7; } if (Math.abs(lat) > 1.3) { R = 235; Gc = 230; Bc = 225; } o[0] = R; o[1] = Gc; o[2] = Bc; }); }
function ringedTex() { const c = canvas(512, 512), g = c.getContext('2d'); g.clearRect(0, 0, 512, 512);
  const ring = (back) => { g.save(); g.translate(256, 256); g.rotate(-0.35); g.scale(1, 0.28); for (let r0 = 150; r0 < 245; r0 += 2) { const a = 0.25 + 0.35 * Math.abs(Math.sin(r0 * 0.21)) * (r0 > 205 && r0 < 212 ? 0.1 : 1); g.strokeStyle = `rgba(${220 - (r0 % 17)},${200 - (r0 % 11)},${160},${a})`; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI); g.stroke(); } g.restore(); };
  ring(true); const gr = g.createRadialGradient(220, 220, 10, 256, 256, 120); gr.addColorStop(0, '#f3d9a6'); gr.addColorStop(0.7, '#c99a5c'); gr.addColorStop(1, '#5e4428'); g.fillStyle = gr; g.beginPath(); g.arc(256, 256, 120, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(256, 256, 120, 0, 7); g.clip(); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${120 + i * 9},${80 + i * 6},40,.18)`; g.fillRect(100, 170 + i * 20, 320, 9); } g.restore(); ring(false); return ctex(c); }
function glowTex(inner, outer) { const c = canvas(256, 256), g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, inner); gr.addColorStop(0.18, inner); gr.addColorStop(0.4, outer); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return ctex(c); }
function milkyTex() { const c = canvas(2048, 1024), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); const r = rng(88);
  for (let i = 0; i < 2600; i++) { const x = r() * 2048, t = x / 2048 * Math.PI * 2; const y = 512 + Math.sin(t) * 260 + (r() - 0.5) * 220 * (0.4 + r()); const s = 8 + r() * 70; const gr = g.createRadialGradient(x, y, 0, x, y, s); const a = 0.03 + r() * 0.05; gr.addColorStop(0, `rgba(${200 + r() * 55},${190 + r() * 50},${220 + r() * 35},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); }
  for (let i = 0; i < 900; i++) { const x = r() * 2048, t = x / 2048 * Math.PI * 2; const y = 512 + Math.sin(t) * 260 + (r() - 0.5) * 90; const s = 10 + r() * 40; g.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.1})`; g.beginPath(); g.ellipse(x, y, s, s * 0.35, r(), 0, 7); g.fill(); }
  return ctex(c); }
function starfield(n, R, seed) { const r = rng(seed); const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n); for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); pos[i * 3] = Math.cos(a) * s * R; pos[i * 3 + 1] = u * R; pos[i * 3 + 2] = Math.sin(a) * s * R; const t = r(); const c = t < 0.15 ? [0.75, 0.82, 1] : t < 0.3 ? [1, 0.88, 0.75] : [1, 1, 1]; const b = 0.5 + Math.pow(r(), 3) * 1.5; col.set(c.map(v => v * b), i * 3); sz[i] = 1.2 + Math.pow(r(), 6) * 4.5; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { op: { value: 1 } }, vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vc; void main(){ vc=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float op; varying vec3 vc; void main(){ vec2 d=gl_PointCoord-.5; float a=smoothstep(.5,.05,length(d)); gl_FragColor=vec4(vc*a*op, a*op); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p; }
function atmoMat(col, k = 1) { return new THREE.ShaderMaterial({ transparent: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, toneMapped: false, uniforms: { c: { value: new THREE.Color(col) }, k: { value: k }, sd: { value: V(1, 0, 0) } },
  vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); vW=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform vec3 c; uniform float k; uniform vec3 sd; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float f=1.-max(0.,dot(vN,vV)); float lit=smoothstep(-.25,.35,dot(vW,sd)); float a=pow(f,3.)*k*(.15+.85*lit); gl_FragColor=vec4(c*a, a); }' }); }

// ================================================================== more world textures
function bandTex(seed, pal, opt = {}) { // gas-giant / cloud-world bands with turbulence (and Jupiter's great red spot)
  const p = new Perlin(seed); const W = 1024, H = 512;
  return sphTex(W, H, (x, y, i, o) => { const lon = x / W * Math.PI * 2, lat = (0.5 - y / H) * Math.PI; const cx = Math.cos(lat) * Math.cos(lon), cy = Math.sin(lat), cz = Math.cos(lat) * Math.sin(lon);
    const turb = p.fbm(cx * 3 + 1, cz * 3 + cy * 2, 4) * (opt.turb ?? 0.35); let t = Math.sin(lat * (opt.freq ?? 9) + turb * 6) * 0.5 + 0.5; t += p.noise(lat * 22, lon * 0.6) * 0.14;
    const k = clamp(t, 0, 0.999) * (pal.length - 1); const i0 = k | 0, f = k - i0; const a = pal[i0], b = pal[i0 + 1]; let R = lerp(a[0], b[0], f), Gc = lerp(a[1], b[1], f), B = lerp(a[2], b[2], f);
    if (opt.spot) { const [sl, so, sw, sh] = opt.spot; let dl = lon - so; dl = Math.atan2(Math.sin(dl), Math.cos(dl)); const e = (dl / sw) ** 2 + ((lat - sl) / sh) ** 2; if (e < 1) { const m = Math.min(1, (1 - e) * 1.6); R = lerp(R, 196, m); Gc = lerp(Gc, 88, m); B = lerp(B, 58, m); } }
    o[0] = R; o[1] = Gc; o[2] = B; }); }
function tintTex(t, k) { const c = t.image; const g = c.getContext('2d'); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${k[0] * 255 | 0},${k[1] * 255 | 0},${k[2] * 255 | 0})`; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; t.needsUpdate = true; return t; }
function ringTex() { const c = canvas(1024, 8), g = c.getContext('2d'); g.clearRect(0, 0, 1024, 8); const r = rng(14);
  for (let x = 0; x < 1024; x++) { const t = x / 1024; let a = 0.35 + 0.5 * Math.abs(Math.sin(t * 40 + Math.sin(t * 7) * 3)) * (0.6 + r() * 0.4); if (t > 0.56 && t < 0.62) a *= 0.08; if (t < 0.04 || t > 0.97) a *= 0.3; const v = 200 + 40 * Math.sin(t * 23); g.fillStyle = `rgba(${v | 0},${v * 0.9 | 0},${v * 0.72 | 0},${a.toFixed(3)})`; g.fillRect(x, 0, 1, 8); }
  const t = ctex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
function ringGeo(r0, r1) { const g = new THREE.RingGeometry(r0, r1, 160, 2); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - r0) / (r1 - r0), 0.5); g.rotateX(-Math.PI / 2); return g; }
function lumpyGeo(seed, det = 5, amp = 0.32) { const p = new Perlin(seed); const g = new THREE.IcosahedronGeometry(1, det); const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); const n = 1 + amp * p.fbm(x * 1.3 + 5, y * 1.3 + z * 1.1, 4) + 0.06 * p.noise(x * 6, z * 6 + y * 3); a.setXYZ(i, x * n, y * n * 0.82, z * n); } g.computeVertexNormals(); return g; }
function sunMat() { return new THREE.ShaderMaterial({ depthWrite: false, toneMapped: false, fog: false, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
  fragmentShader: `uniform float t; varying vec3 vP; varying vec3 vN; varying vec3 vV;
  float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
  float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y), mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y), f.z); }
  void main(){ vec3 p = vP * 9.0; float n = n3(p + t * 0.25) * 0.5 + n3(p * 2.3 - t * 0.3) * 0.3 + n3(p * 6.1 + t * 0.5) * 0.2; float limb = pow(max(0., dot(vN, vV)), 0.5);
    vec3 c = mix(vec3(1.0, 0.38, 0.04), vec3(1.0, 0.9, 0.55), smoothstep(0.25, 0.8, n)) * (0.45 + 0.85 * limb) * 1.7; gl_FragColor = vec4(c, 1.); }` }); }
function lavaMat() { return new THREE.ShaderMaterial({ toneMapped: false, fog: false, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec2 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `uniform float t; varying vec2 vW; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  void main(){ vec2 p = vW / 22.0; float n = n2(p + vec2(t * 0.05, t * 0.03)) * 0.55 + n2(p * 2.7 - vec2(t * 0.09, -t * 0.04)) * 0.3 + n2(p * 7.0 + t * 0.2) * 0.15;
    float crust = smoothstep(0.55, 0.72, n); vec3 hot = mix(vec3(1.0, 0.95, 0.5), vec3(1.0, 0.45, 0.06), smoothstep(0.2, 0.6, n)); vec3 c = mix(hot * 1.8, vec3(0.18, 0.05, 0.02), crust); gl_FragColor = vec4(c, 1.); }` }); }
function cloudSeaMat() { return new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 } }]),
  vertexShader: `varying vec2 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `uniform float t; varying vec2 vW; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  #include <fog_pars_fragment>
  void main(){ vec2 p = vW / 300.0; float sw = n2(p * 0.7 + t * 0.01) * 2.0; float b = sin(vW.y / 180.0 + sw * 2.5) * 0.5 + 0.5; float n = n2(p * 3.0 + vec2(t * 0.03, 0.0)) * 0.6 + n2(p * 9.0 - t * 0.05) * 0.4;
    vec3 c = mix(vec3(0.78, 0.55, 0.36), vec3(0.97, 0.9, 0.78), b); c = mix(c, vec3(0.62, 0.4, 0.28), smoothstep(0.55, 0.85, n) * 0.6); c *= 0.8 + 0.25 * n; gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
  }` }); }

// ================================================================== outer space: Earth, Moon, Mars, Venus, Mercury, Jupiter, Saturn, an asteroid field and the Sun
export function buildSpace() {
  const map = baseMap('space', '우주'); const G = map.group; map.space = true; map.vacuum = true; map.gravity = 0; map.height = () => -1e6; map.fogDen = 0; map.fog = { day: 0x000000, sunset: 0x000000, night: 0x000000 }; map.skyMode = 'space';
  const RE = 7600; const P = [
    { id: 'earth', name: '지구', c: V(0, -RE - 1400, 0), r: RE, cap: 320, tex: earthTex(), atmo: 0x5aa8ff, clouds: true },
    // true size ratios to the Earth (Moon 0.27, Mercury 0.38, Venus 0.95, Mars 0.53, Jupiter 11.2, Saturn 9.4, Sun 109); distances are squeezed so every world is reachable
    { id: 'station', name: '우주 정거장', c: V(1900, 350, -7400), r: 260, cap: 520, station: true },
    { id: 'moon', name: '달', c: V(6000, -4000, -38000), r: RE * 0.273, cap: 620, tex: moonTex(false), dw: true },
    { id: 'mars', name: '화성', c: V(-70000, 22000, -60000), r: RE * 0.532, cap: 900, tex: marsTex(), atmo: 0xffa070, dw: true },
    { id: 'venus', name: '금성', c: V(60000, 9000, -70000), r: RE * 0.949, cap: 1200, tex: bandTex(51, [[226, 196, 140], [246, 228, 178], [212, 172, 108], [238, 214, 160]], { freq: 4, turb: 0.9 }), atmo: 0xffd890, dw: true },
    { id: 'mercury', name: '수성', c: V(230000, 20000, 160000), r: RE * 0.383, cap: 700, tex: tintTex(moonTex(true), [0.86, 0.74, 0.62]), dw: true },
    { id: 'sun', name: '태양', c: V(1144000, 242000, 440000), r: RE * 109.2, cap: 14000, sun: true }, // true size, and close: it fills a huge part of the sky
    { id: 'jupiter', name: '목성', c: V(-400000, 90000, -380000), r: RE * 11.21, cap: 3200, tex: bandTex(61, [[198, 166, 128], [236, 222, 198], [168, 118, 84], [226, 200, 160], [150, 102, 72]], { freq: 15, turb: 0.55, spot: [-0.38, 1.1, 0.34, 0.11] }), atmo: 0xffe2b0, dw: true },
    { id: 'saturn', name: '토성', c: V(-60000, 160000, -820000), r: RE * 9.45, cap: 3000, tex: bandTex(71, [[226, 206, 160], [242, 230, 194], [206, 182, 132], [234, 216, 172]], { freq: 19, turb: 0.2 }), rings: true, atmo: 0xffeac8, dw: true },
    { id: 'asteroid', name: '소행성', c: V(-110000, 6000, -95000), r: 560, cap: 280, tex: tintTex(moonTex(true), [0.62, 0.6, 0.58]), lumpy: true, dw: true },
  ];
  const sunP = P.find(p => p.sun); map.sunDir = sunP.c.clone().normalize();
  const sky = new THREE.Group(); G.add(sky); // follows the camera: stars + galaxy band
  const band = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.MeshBasicMaterial({ map: milkyTex(), side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false })); band.rotation.set(0.6, 0.3, 0.9); band.renderOrder = -100; sky.add(band);
  const stars = starfield(6500, 950, 12); stars.renderOrder = -99; sky.add(stars);
  for (const p of P) { const g = new THREE.Group(); G.add(g); p.g = g;
    if (p.sun) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), sunMat()); g.add(m); p.mesh = m; const cor = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,244,214,1)', 'rgba(255,150,40,.32)'), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); cor.scale.setScalar(2.7); g.add(cor); p.cor = cor; continue; }
    if (p.station) { const m = stationModel(); g.add(m); p.mesh = m; p.model = true; g.quaternion.setFromUnitVectors(V(0, 1, 0), p.c.clone().sub(P[0].c).normalize()); continue; } // deck faces away from the Earth, like on the station map
    const m = new THREE.Mesh(p.lumpy ? lumpyGeo(9) : new THREE.SphereGeometry(1, 96, 64), std({ map: p.tex, roughness: 0.95, metalness: 0, depthWrite: !!p.dw, fog: false })); g.add(m); p.mesh = m;
    if (p.clouds) { const cl = new THREE.Mesh(new THREE.SphereGeometry(1.006, 96, 64), std({ map: cloudTex(), transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, roughness: 1, fog: false })); g.add(cl); p.cl = cl; }
    if (p.rings) { const rg = new THREE.Mesh(ringGeo(1.3, 2.35), std({ map: ringTex(), transparent: false, alphaTest: 0.04, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, roughness: 0.9, fog: false })); rg.rotation.set(0.42, 0, 0.18); g.add(rg); p.ring = rg; g.rotation.z = 0.12; }
    if (p.atmo) { const a = new THREE.Mesh(new THREE.SphereGeometry(1.03, 64, 48), atmoMat(p.atmo, p.id === 'earth' ? 1.6 : 0.8)); g.add(a); p.atmoM = a; } }
  // asteroid field around the small world: hundreds of tumbling rocks (drawn like the planets)
  const ast = P.find(p => p.id === 'asteroid'); const field = { id: 'belt', field: true, c: ast.c.clone(), r: 1, g: new THREE.Group() }; G.add(field.g);
  { const n = 420, rr = rng(33); const im = new THREE.InstancedMesh(lumpyGeo(21, 2, 0.4), std({ color: 0x77726c, roughness: 1, flatShading: true, fog: false }), n); const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = V();
    for (let i = 0; i < n; i++) { const a = rr() * Math.PI * 2, d = 1100 + Math.pow(rr(), 0.7) * 7000, y = (rr() - 0.5) * 1400 * (0.3 + rr()); const s = 12 + Math.pow(rr(), 4) * 160; qq.set(rr() - 0.5, rr() - 0.5, rr() - 0.5, rr() - 0.5).normalize(); m4.compose(V(Math.cos(a) * d, y, Math.sin(a) * d), qq, sc.set(s, s * (0.6 + rr() * 0.4), s * (0.8 + rr() * 0.4))); im.setMatrixAt(i, m4); }
    im.frustumCulled = false; field.g.add(im); field.mesh = im; }
  const bodies = [...P, field];
  map.planets = P; map.altOf = (x, y, z) => Math.max(0, Math.hypot(x - P[0].c.x, y - P[0].c.y, z - P[0].c.z) - RE);
  const tmp = V();
  map.onCam = (cam) => { // keep sky around the camera, shrink bodies into range (same look, never clipped), draw far ones first
    sky.position.copy(cam.position); sky.scale.setScalar(cam.far * 0.85 / 1000); const lim = cam.far * 0.62; const order = bodies.map(p => ({ p, d: cam.position.distanceTo(p.c) })).sort((a, b) => b.d - a.d);
    order.forEach(({ p, d }, k) => { const s = Math.min(1, lim / Math.max(1, d)); tmp.copy(p.c).sub(cam.position).multiplyScalar(s).add(cam.position); p.g.position.copy(tmp); p.g.scale.setScalar(p.r * s); const base = -90 + k * 4; p.dist = d - p.r;
      if (p.model) return; // the station is a real object: drawn with the rocket, not behind it
      if (p.dw) p.mesh.material.depthWrite = (d - p.r) * s > 120; // a huge world shrunk close to the camera must not hide the rocket
      p.mesh.renderOrder = base; if (p.ring) p.ring.renderOrder = base + 1; if (p.cl) p.cl.renderOrder = base + 1; if (p.atmoM) { p.atmoM.renderOrder = base + 2; p.atmoM.material.uniforms.sd.value.copy(map.sunDir); } if (p.cor) p.cor.renderOrder = base + 3; p.dist = d - p.r; }); };
  map.update = (dt, t) => { const e = P[0]; e.mesh.rotation.y = t * 0.0015; e.cl.rotation.y = t * 0.004; sunP.mesh.material.uniforms.t.value = t; for (const p of P) if (p.dw && !p.lumpy) p.mesh.rotation.y = t * 0.003; ast.mesh.rotation.y = t * 0.02; field.mesh.rotation.y = t * 0.004; };
  const tilt = new THREE.Euler(1.2, 0, 0.35); P[0].mesh.rotation.copy(tilt); P[0].cl.rotation.copy(tilt);
  map.light = (L) => { L.sunDir.copy(map.sunDir); L.sun.color.set(0xfff6ea); L.sun.intensity = 3.4; L.hemi.color.set(0x223044); L.hemi.groundColor.set(0x050608); L.hemi.intensity = 0.12; L.exposure = 0.95; };
  map.spawn = { x: 0, z: 0, yaw: 0 }; map.rocketSpawn = () => ({ x: 0, z: 0, yaw: 0, y: 0 });
  return map;
}

// ================================================================== landable worlds
function regolith(kind) { const seed = { mars: 61, ice: 71, basalt: 81, crust: 91, dark: 101 }[kind] || 51; const n1 = tnoise(512, 32, seed, 5, 0.55), n2 = tnoise(512, 8, seed + 1, 3, 0.5); const r = rng(seed + 2); const h = new Float32Array(512 * 512);
  const base = { mars: [200, 120, 80], ice: [235, 242, 250], basalt: [120, 108, 100], crust: [80, 60, 52], dark: [150, 146, 142] }[kind] || [170, 170, 165];
  const c = pix(512, (x, y, i, o) => { const pebble = r() > 0.985 ? 0.35 : 0; const v = n1[i] * 0.6 + n2[i] * 0.4 + pebble; h[i] = v; const b = 0.75 + v * 0.45; o[0] = base[0] * b; o[1] = base[1] * b; o[2] = base[2] * b; });
  const t = ctex(c); const nm = ctex(normalFromHeight(h, 512, kind === 'ice' ? 1.5 : 3), [1, 1], false); return { map: t, normalMap: nm }; }
function crackTex(seed) { const n = tnoise(512, 6, seed, 4, 0.5), n2 = tnoise(512, 24, seed + 3, 2, 0.5); const c = pix(512, (x, y, i, o) => { const d = Math.abs(n[i] - 0.5); const k = clamp(1 - d / 0.022, 0, 1) * (0.6 + 0.4 * n2[i]); o[0] = 255 * k; o[1] = 120 * k * k; o[2] = 30 * k * k; }); return ctex(c); }
function plateTex() { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = '#7d848c'; g.fillRect(0, 0, 512, 512); const r = rng(5);
  for (let y = 0; y < 512; y += 128) for (let x = 0; x < 512; x += 128) { const v = 110 + r() * 30; g.fillStyle = `rgb(${v},${v + 6},${v + 12})`; g.fillRect(x + 2, y + 2, 124, 124); g.fillStyle = 'rgba(0,0,0,.25)'; for (const [a, b] of [[8, 8], [116, 8], [8, 116], [116, 116]]) g.fillRect(x + a, y + b, 4, 4); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; g.fillRect(r() * 512, r() * 512, 2 + r() * 40, 1 + r() * 3); } g.strokeStyle = '#d8b400'; g.lineWidth = 6; g.setLineDash([24, 18]); g.beginPath(); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke(); return ctex(c, [1, 1]); }
const TH = {
  moon: { name: '달', g: 1.62, vac: 1, sky: 'black', earth: 1, sunS: 90, ter: 'craters', cr: 90, crK: 1, rg: 'grey', rock: 0x8c8a86, met: 0.05, exit: 1100, dust: [0.62, 0.61, 0.6], sd: [-0.62, 0.38, 0.68], L: [3.6, 0xffffff, 0.08, 0x1a1e26, 0x101012, 0.95] },
  mercury: { name: '수성', g: 3.7, vac: 1, sky: 'black', sunS: 300, ter: 'craters', cr: 150, crK: 0.8, rg: 'grey', tint: [0.86, 0.75, 0.64], rock: 0x6e6258, met: 0.06, exit: 1100, dust: [0.6, 0.55, 0.5], sd: [0.35, 0.22, -0.91], L: [4.6, 0xfff2dc, 0.07, 0x261e18, 0x100c0a, 0.9] },
  mars: { name: '화성', g: 3.71, thin: 1, sky: 'dome', hor: [0.86, 0.62, 0.45], zen: [0.52, 0.36, 0.3], fog: [0xd8a47a, 0.00055], sunS: 70, ter: 'mars', cr: 40, crK: 0.75, rg: 'mars', rock: 0x7a4a34, met: 0.02, exit: 1300, dust: [0.78, 0.5, 0.34], sd: [0.45, 0.62, -0.64], L: [2.6, 0xffe6cc, 0.55, 0xd09a78, 0x5a3a2a, 1.0] },
  venus: { name: '금성', g: 8.87, sky: 'dome', hor: [0.96, 0.78, 0.44], zen: [0.7, 0.48, 0.24], fog: [0xd9aa60, 0.0013], sunS: 0, ter: 'volcanic', cr: 0, rg: 'basalt', glow: [0xff5a10, 1.1], rock: 0x3a3330, met: 0, exit: 1400, dust: [0.7, 0.55, 0.35], sd: [0.2, 0.9, 0.3], L: [1.7, 0xffd9a0, 0.75, 0xe0b070, 0x5a4030, 1.05] },
  jupiter: { name: '목성', g: 12, sky: 'dome', hor: [0.93, 0.8, 0.62], zen: [0.55, 0.4, 0.28], fog: [0xd8b890, 0.00075], sunS: 40, ter: 'deck', cr: 0, rg: 'grey', rock: 0x777777, met: 0, exit: 1400, dust: [0.85, 0.78, 0.66], sd: [0.5, 0.55, -0.67], L: [2.5, 0xfff0d8, 0.62, 0xe0c8a0, 0x705038, 1.0] },
  saturn: { name: '토성', g: 10.4, sky: 'dome', hor: [0.93, 0.89, 0.76], zen: [0.38, 0.38, 0.42], fog: [0xe2dcc6, 0.0006], sunS: 40, saturn: 1, ter: 'ice', cr: 25, crK: 0.5, rg: 'ice', rock: 0xb8c8d8, met: 0.02, exit: 1400, dust: [0.92, 0.94, 0.98], sd: [-0.5, 0.42, -0.76], L: [2.8, 0xfff4e0, 0.6, 0xc8d4e8, 0x6a7080, 1.0] },
  asteroid: { name: '소행성', g: 0.9, vac: 1, sky: 'black', sunS: 70, floaters: 1, ter: 'rugged', cr: 70, crK: 0.7, rg: 'dark', rock: 0x5a5856, met: 0.16, exit: 900, dust: [0.5, 0.49, 0.48], sd: [0.62, 0.3, 0.72], L: [3.8, 0xffffff, 0.06, 0x20242c, 0x0c0c0e, 0.95] },
  sun: { name: '태양', g: 9.81, sky: 'solar', hor: [1, 0.78, 0.36], zen: [1, 0.5, 0.12], fog: [0xff9a40, 0.0011], sunS: 0, flares: 1, ter: 'crust', cr: 0, rg: 'crust', glow: [0xff6a10, 1.6], rock: 0x241812, met: 0, exit: 1400, dust: [0.45, 0.3, 0.22], sd: [0.1, 0.98, 0.1], L: [2.2, 0xffc070, 1.1, 0xffb060, 0x902800, 0.85] },
};
export const WORLD_IDS = Object.keys(TH); export const worldName = (id) => (TH[id] || {}).name || id;
export function buildPlanet(kind) {
  const T = TH[kind] || TH.moon; const map = baseMap(kind, T.name); const G = map.group; const seed = kind.length * 101 + kind.charCodeAt(0); const r = rng(seed); const pn = new Perlin(seed);
  map.gravity = T.g; map.vacuum = !!T.vac; map.thin = !!T.thin; map.exitAlt = T.exit; map.planet = kind; map.skyMode = T.sky === 'black' ? 'moon' : 'mars'; map.skyColor = T.fog ? T.fog[0] : 0x000000;
  map.fog = { day: T.fog ? T.fog[0] : 0, sunset: T.fog ? T.fog[0] : 0, night: T.fog ? T.fog[0] : 0 }; map.fogDen = T.fog ? T.fog[1] : 0; map.dust = T.dust; map.sunDir = V(...T.sd).normalize();
  const craters = []; for (let i = 0; i < T.cr; i++) { const R = 18 + Math.pow(r(), 2.4) * 420 * (T.crK || 1); const a = r() * 6.28, d = 170 + r() * 3200; craters.push([Math.cos(a) * d, Math.sin(a) * d, R]); }
  const crat = (x, z) => { let h = 0; for (const [cx, cz, R] of craters) { const d = Math.hypot(x - cx, z - cz) / R; if (d < 1.6) h += d < 1 ? -0.22 * R * (1 - d * d) + 0.07 * R * Math.pow(d, 6) : 0.07 * R * Math.exp(-(((d - 1) / 0.22) ** 2)); } return h; };
  const raw = { craters: (x, z) => 22 * pn.fbm(x / 900, z / 900, 5) + 3 * pn.fbm(x / 90, z / 90, 3) + crat(x, z),
    mars: (x, z) => 60 * pn.ridge(x / 2200, z / 2200, 3) + 10 * pn.fbm(x / 300, z / 300, 3) /* broad ridges, no small sharp creases that throw cars into the air */ + 2.2 * Math.sin(x / 38 + pn.noise(x / 200, z / 200) * 4) * smooth(400, 900, Math.hypot(x - 900, z + 700)) + crat(x, z),
    volcanic: (x, z) => { const d1 = Math.hypot(x - 1700, z + 1200), d2 = Math.hypot(x + 2000, z - 1500); return 30 * pn.fbm(x / 1500, z / 1500, 4) + 6 * pn.fbm(x / 160, z / 160, 3) + 360 * Math.exp(-((d1 / 1150) ** 2)) - 140 * Math.exp(-((d1 / 240) ** 2)) + 220 * Math.exp(-((d2 / 900) ** 2)) - 80 * Math.exp(-((d2 / 180) ** 2)); },
    deck: (x, z) => (Math.hypot(x, z) < 950 ? 0 : -460),
    ice: (x, z) => 48 * pn.ridge(x / 1300, z / 1300, 5) + 9 * pn.fbm(x / 140, z / 140, 3) - 18 * smooth(0.035, 0, Math.abs(pn.noise(x / 700 + 3, z / 700))) + crat(x, z),
    rugged: (x, z) => 120 * pn.ridge(x / 950, z / 950, 5) + 24 * pn.fbm(x / 120, z / 120, 4) + crat(x, z),
    crust: (x, z) => { const n = pn.fbm(x / 280, z / 280, 4); return n > -0.06 ? 3 + 9 * smooth(-0.06, 0.45, n) + 1.5 * pn.fbm(x / 35, z / 35, 2) : -7; } }[T.ter];
  const h0 = raw(0, 0); const hfn = T.ter === 'deck' ? raw : (x, z) => lerp(h0, raw(x, z), smooth(90, 230, Math.hypot(x, z)));
  // ---- ground
  const cn = (x, z) => pn.noise(x / 75, z / 75) * 0.5 + 0.5, cb = (x, z) => pn.noise(x / 650 + 9, z / 650) * 0.5 + 0.5;
  const colFn = { grey: (x, z) => { let v = lerp(0.95, 0.62, smooth(0.45, 0.7, cb(x, z))) * (0.9 + cn(x, z) * 0.14); for (const [cx, cz, R] of craters) { const d = Math.hypot(x - cx, z - cz) / R; if (d > 0.9 && d < 2.2) v *= 1 + 0.12 * (1 - Math.abs(d - 1.3) / 0.9); } const t = T.tint || [1, 0.985, 0.96]; return [v * t[0], v * t[1], v * t[2]]; },
    mars: (x, z, y, sl) => { const n = cn(x, z), dk = smooth(0.55, 0.8, cb(x, z)) * 0.4 + smooth(0.2, 0.45, sl) * 0.35; return [lerp(1, 0.55, dk) * (0.92 + n * 0.1), lerp(0.72, 0.42, dk) * (0.92 + n * 0.1), lerp(0.55, 0.36, dk)]; },
    basalt: (x, z, y, sl) => { const n = cn(x, z), b = cb(x, z); const pl = smooth(0.35, 0.65, b); return [lerp(0.32, 0.62, pl) * (0.9 + n * 0.15), lerp(0.27, 0.5, pl) * (0.9 + n * 0.15), lerp(0.24, 0.36, pl)]; },
    ice: (x, z, y, sl) => { const n = cn(x, z), s = smooth(0.12, 0.4, sl); return [lerp(0.92, 0.55, s) * (0.95 + n * 0.06), lerp(0.95, 0.72, s), lerp(1, 0.88, s)]; },
    dark: (x, z, y, sl) => { const n = cn(x, z), b = cb(x, z); const v = (0.5 + 0.25 * b) * (0.88 + n * 0.18) * (1 - 0.25 * smooth(0.2, 0.5, sl)); return [v, v * 0.97, v * 0.93]; },
    crust: (x, z, y) => { const hot = smooth(1.5, -3, y); const n = cn(x, z); return [lerp(0.16, 0.95, hot) * (0.85 + n * 0.2), lerp(0.1, 0.35, hot), lerp(0.08, 0.06, hot)]; } }[T.rg === 'grey' ? 'grey' : T.rg];
  const rgt = regolith(T.rg); const tm = std({ map: rgt.map, normalMap: rgt.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true, roughness: T.rg === 'ice' ? 0.45 : 1, metalness: 0 });
  if (T.glow) { tm.emissiveMap = crackTex(seed); tm.emissive = new THREE.Color(T.glow[0]); tm.emissiveIntensity = T.glow[1]; tm.emissiveMap.repeat.set(1, 1); }
  let terrH;
  if (T.ter === 'deck') terrH = raw; else { const Tg = gridTerrain(7000, 300, hfn, colFn, tm); G.add(Tg.mesh); terrH = Tg.terrH; }
  map.height = terrH; const packed = { grip: 0.86, roll: 0.03, type: 'gravel', rough: 0.01 }, redDust = { grip: 0.86, roll: 0.035, type: 'dirt', rough: 0.01 }, iceSheet = { grip: 0.62, roll: 0.025, type: 'snow', rough: 0.006 }; // packed ground: you can really drive on these worlds
  const surf = { grey: packed, mars: redDust, basalt: packed, ice: iceSheet, dark: packed, crust: packed }[T.rg] || packed; map.surface = T.ter === 'deck' ? () => SURF.concrete : () => surf;
  const B = new Batch(); const M = { steel: std({ color: 0xa7adb4, metalness: 0.8, roughness: 0.35 }), gold: std({ color: 0xd8a63a, metalness: 0.9, roughness: 0.3 }), white: std({ color: 0xeeeeea, roughness: 0.5 }), dark: std({ color: 0x24262a, roughness: 0.6, metalness: 0.4 }), panel: std({ color: 0x1c2a4a, metalness: 0.6, roughness: 0.3 }), lamp: std({ color: 0x222222, emissive: 0x66ccff, emissiveIntensity: 2 }), glass: std({ color: 0x9fd6ff, metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.55 }) };
  const gh = T.ter === 'deck' ? 0 : terrH(0, 0); const rx = (x, z) => terrH(x, z);
  // landing pad with a ring of lights
  const pad = new THREE.Mesh(new THREE.CircleGeometry(26, 64).rotateX(-Math.PI / 2), std({ map: padTex(), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); pad.position.set(0, gh + 0.06, 0); G.add(pad);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; B.box(M.lamp, 0.5, 0.25, 0.5, Math.cos(a) * 27, gh + 0.12, Math.sin(a) * 27); }
  // ---- world-specific scenery
  if (kind === 'moon') { const lx = 190, lz = -140, ly = rx(lx, lz); const dg = new THREE.BoxGeometry(4.2, 1.8, 4.2); dg.rotateY(Math.PI / 4); dg.translate(lx, ly + 2.2, lz); B.add(M.gold, dg); const asc = new THREE.CylinderGeometry(1.6, 1.9, 2.4, 8); asc.translate(lx, ly + 4.3, lz); B.add(M.white, asc);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; B.rod(M.steel, V(lx + Math.cos(a) * 1.6, ly + 2.4, lz + Math.sin(a) * 1.6), V(lx + Math.cos(a) * 4, ly + 0.2, lz + Math.sin(a) * 4), 0.1); const f = new THREE.CylinderGeometry(0.5, 0.55, 0.12, 12); f.translate(lx + Math.cos(a) * 4, ly + 0.1, lz + Math.sin(a) * 4); B.add(M.steel, f); } map.colliders.add({ t: 'c', x: lx, z: lz, r: 3, kind: 'metal', h: 6 }); }
  if (kind === 'mars' || kind === 'saturn') { const hx = -320, hz = 230, hy = rx(hx, hz); for (const [dx, dz, rr] of [[0, 0, 14], [30, 8, 9], [-24, 14, 8]]) { const d = new THREE.SphereGeometry(rr, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2); d.translate(hx + dx, hy - 0.5, hz + dz); B.add(kind === 'saturn' ? M.glass : M.white, d); map.colliders.add({ t: 'c', x: hx + dx, z: hz + dz, r: rr, kind: 'building', h: rr }); }
    for (let i = 0; i < 8; i++) { const g = new THREE.BoxGeometry(6, 0.15, 3.2); g.rotateX(-0.5); g.translate(hx + 50 + (i % 4) * 7, hy + 1.8, hz - 20 + ((i / 4) | 0) * 6); B.add(M.panel, g); B.cyl(M.steel, 0.1, 0.1, 1.6, hx + 50 + (i % 4) * 7, hy, hz - 20 + ((i / 4) | 0) * 6, 6); }
    B.cyl(M.steel, 0.25, 0.15, 16, hx - 40, hy, hz - 30, 8); const dish = new THREE.SphereGeometry(3, 16, 8, 0, Math.PI * 2, 0, 0.9); dish.rotateX(-1.1); dish.translate(hx - 40, hy + 16, hz - 30); B.add(M.white, dish); }
  if (kind === 'mars' || kind === 'mercury' || kind === 'asteroid') { const vx = 120, vz = 90, vy = rx(vx, vz); B.box(M.white, 2.8, 0.9, 2.0, vx, vy + 1.3, vz); for (let i = 0; i < 6; i++) { const w = new THREE.CylinderGeometry(0.4, 0.4, 0.35, 14); w.rotateZ(Math.PI / 2); w.translate(vx + (i % 2 ? 1.3 : -1.3), vy + 0.42, vz + ((i / 2) | 0) * 1.05 - 1.05); B.add(M.dark, w); } B.cyl(M.steel, 0.07, 0.07, 1.6, vx + 0.9, vy + 1.75, vz + 0.6, 6); B.box(M.dark, 0.5, 0.35, 0.3, vx + 0.9, vy + 3.4, vz + 0.6); }
  if (kind === 'venus' || kind === 'sun') { // a heat-shielded research station on stilts
    const sx = -150, sz = 120, sy = Math.max(rx(sx, sz), 2); B.cyl(M.gold, 12, 12, 7, sx, sy + 6, sz, 32); const dm = new THREE.SphereGeometry(12, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2); dm.translate(sx, sy + 13, sz); B.add(M.white, dm);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.cyl(M.steel, 0.6, 0.6, 7, sx + Math.cos(a) * 10, sy - 1, sz + Math.sin(a) * 10, 10); } map.colliders.add({ t: 'c', x: sx, z: sz, r: 12.5, kind: 'building', h: 20 }); }
  let lava = null, sea = null;
  if (T.ter === 'crust') { lava = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), lavaMat()); lava.position.y = -1.6; G.add(lava); map.water = (x, z) => (terrH(x, z) < -1.6 ? -1.6 : null); map.seabed = (x, z) => terrH(x, z); map.lava = true; }
  if (T.ter === 'deck') { // Jupiter: a floating station above endless cloud bands
    sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000, 1, 1).rotateX(-Math.PI / 2), cloudSeaMat()); sea.position.y = -300; G.add(sea);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(950, 930, 8, 128), std({ map: plateTex(), roughness: 0.55, metalness: 0.55 })); deck.material.map.repeat.set(60, 60); deck.position.y = -4; deck.receiveShadow = true; G.add(deck);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.cyl(M.dark, 40, 70, 260, Math.cos(a) * 620, -268, Math.sin(a) * 620, 24); }
    const N = 140; for (let i = 0; i < N; i++) { const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2; const R = 944; const ax = Math.cos(a0) * R, az = Math.sin(a0) * R, bx = Math.cos(a1) * R, bz = Math.sin(a1) * R; B.rod(M.steel, V(ax, 1.1, az), V(bx, 1.1, bz), 0.06, 5); B.cyl(M.steel, 0.07, 0.07, 1.2, ax, 0, az, 5); map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.3, kind: 'metal', e: 0.2, h: 1.2 }); }
    for (const [dx, dz, rr] of [[260, -180, 40], [330, -80, 26], [-300, 260, 34], [-380, -300, 22]]) { const d = new THREE.SphereGeometry(rr, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2); d.translate(dx, 0, dz); B.add(M.glass, d); B.cyl(M.white, rr + 1, rr + 1, 2, dx, 0, dz, 32); map.colliders.add({ t: 'c', x: dx, z: dz, r: rr, kind: 'building', h: rr }); }
    B.cyl(M.white, 9, 7, 60, 520, 0, 420, 24); B.cyl(M.glass, 14, 14, 8, 520, 60, 420, 24); map.colliders.add({ t: 'c', x: 520, z: 420, r: 10, kind: 'building', h: 68 }); map.nightObjs.push({ beacon: true, x: 520, y: 70, z: 420 });
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; B.box(M.lamp, 1.2, 0.3, 1.2, Math.cos(a) * 900, 0.15, Math.sin(a) * 900); } }
  B.flush(G);
  // rocks and boulders
  if (T.ter !== 'deck') { const nR = T.ter === 'rugged' ? 3200 : 2200; const rock = new THREE.InstancedMesh(lumpyGeo(seed + 3, 1, 0.35), std({ color: T.rock, roughness: 1, flatShading: true }), nR); const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = V(); let k = 0;
    for (let i = 0; i < nR * 2 && k < nR; i++) { const x = (r() - 0.5) * 5200, z = (r() - 0.5) * 5200; if (Math.hypot(x, z) < 70) continue; const y0 = rx(x, z); if (map.water && map.water(x, z) !== null) continue; const s = 0.25 + Math.pow(r(), 5) * (T.ter === 'rugged' ? 9 : 4.5); qq.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize(); m4.compose(V(x, y0 + s * 0.2, z), qq, sc.set(s * (0.8 + r() * 0.5), s * (0.55 + r() * 0.4), s)); rock.setMatrixAt(k++, m4); if (s > 1.6) map.colliders.add({ t: 'c', x, z, r: s * 0.8, kind: 'rock', h: s }); }
    rock.count = k; rock.castShadow = true; rock.receiveShadow = true; G.add(rock); }
  // ---- sky
  const sky = new THREE.Group(); G.add(sky);
  if (T.sky === 'black') { const st = starfield(4500, 950, seed + 7); st.renderOrder = -99; sky.add(st); }
  else { const hor = new THREE.Color(...T.hor), zen = new THREE.Color(...T.zen); const dome = new THREE.Mesh(new THREE.SphereGeometry(950, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { sd: { value: map.sunDir }, hor: { value: hor }, zen: { value: zen }, solar: { value: T.sky === 'solar' ? 1 : 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 sd; uniform vec3 hor; uniform vec3 zen; uniform float solar; varying vec3 vD; void main(){ float h=clamp(vD.y,0.,1.); vec3 c=mix(hor,zen,pow(h,.6)); float s=max(0.,dot(vD,sd)); c+=vec3(.55,.6,.7)*pow(s,40.)*.8*(1.-solar)+vec3(.4,.3,.25)*pow(s,6.)*.3; c*=1.+solar*.35; if(vD.y<0.) c=hor*.85; gl_FragColor=vec4(c,1.); }' })); dome.renderOrder = -100; sky.add(dome); }
  if (T.earth) { const e = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), std({ map: earthTex(), roughness: 1, depthWrite: false, fog: false })); e.position.set(-0.3, 0.55, 0.78).normalize().multiplyScalar(800); e.renderOrder = -90; sky.add(e); const ea = new THREE.Mesh(new THREE.SphereGeometry(41.2, 48, 32), atmoMat(0x5aa8ff, 1.4)); ea.position.copy(e.position); ea.renderOrder = -89; ea.material.uniforms.sd.value.copy(map.sunDir); sky.add(ea); }
  if (T.saturn) { const sp = V(0.35, 0.32, -0.88).normalize().multiplyScalar(820); const sg = new THREE.Mesh(new THREE.SphereGeometry(150, 64, 32), std({ map: bandTex(71, [[226, 206, 160], [242, 230, 194], [206, 182, 132], [234, 216, 172]], { freq: 19, turb: 0.2 }), roughness: 1, depthWrite: true, fog: false })); sg.position.copy(sp); sg.rotation.z = 0.35; sg.renderOrder = -91; sky.add(sg);
    const rg = new THREE.Mesh(ringGeo(190, 360), new THREE.MeshBasicMaterial({ map: ringTex(), transparent: false, alphaTest: 0.04, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, fog: false, toneMapped: false })); rg.position.copy(sp); rg.rotation.set(0.32, 0, 0.35); rg.renderOrder = -90; sky.add(rg); }
  if (T.sunS) { const sunS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,255,250,1)', T.fog ? 'rgba(255,230,200,.2)' : 'rgba(255,240,220,.15)'), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); sunS.scale.setScalar(T.sunS); sunS.position.copy(map.sunDir).multiplyScalar(900); sunS.renderOrder = -95; sky.add(sunS); }
  let floaters = null; if (T.floaters) { const n = 160; floaters = new THREE.InstancedMesh(lumpyGeo(seed + 9, 2, 0.4), std({ color: 0x6a6662, roughness: 1, flatShading: true }), n); const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = V();
    for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 6000, z = (r() - 0.5) * 6000; if (Math.hypot(x, z) < 300) continue; const s = 6 + Math.pow(r(), 3) * 60; qq.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize(); m4.compose(V(x, rx(x, z) + 260 + r() * 900, z), qq, sc.set(s, s * 0.7, s * 0.9)); floaters.setMatrixAt(i, m4); } G.add(floaters); }
  const flares = []; if (T.flares) { const fm = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    for (let i = 0; i < 7; i++) { const a = r() * Math.PI * 2, d = 900 + r() * 1800, w = 120 + r() * 260, hgt = 160 + r() * 380; const cx = Math.cos(a) * d, cz = Math.sin(a) * d, ta = a + Math.PI / 2; const p0 = V(cx - Math.cos(ta) * w, 0, cz - Math.sin(ta) * w), p2 = V(cx + Math.cos(ta) * w, 0, cz + Math.sin(ta) * w), p1 = V(cx, hgt * 2, cz);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, p1, p2), 48, 9 + r() * 14, 10, false), fm); G.add(tube); flares.push(tube); } }
  // ---- meteors: glowing rocks streaking in, flashing where they hit
  const met = []; let metT = 3 + r() * 4; const mGeo = new THREE.DodecahedronGeometry(1, 1), mMat = new THREE.MeshBasicMaterial({ color: 0xffc890, toneMapped: false, fog: false }); const trailM = new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,230,180,1)', 'rgba(255,120,40,.5)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const camP = V(); map.camPos = camP;
  map.onCam = (cam) => { camP.copy(cam.position); sky.position.copy(cam.position); sky.scale.setScalar((cam.far * 0.9) / 1000); };
  map.update = (dt, t) => {
    if (lava) lava.material.uniforms.t.value = t; if (sea) sea.material.uniforms.t.value = t; if (floaters) floaters.rotation.y = Math.sin(t * 0.02) * 0.01;
    for (const f of flares) f.scale.setScalar(1 + 0.06 * Math.sin(t * 0.8 + f.userData.ph));
    if (T.met) { metT -= dt; if (metT <= 0 && met.length < 3) { metT = (0.5 + r()) / T.met; const a = r() * 6.283, d = 120 + r() * 650; const tx = camP.x + Math.cos(a) * d, tz = camP.z + Math.sin(a) * d; const ty = rx(tx, tz); const dir = V(r() - 0.5, -0.75, r() - 0.5).normalize(); const sp = 130 + r() * 90; const s = 1.2 + r() * 3;
        const m = new THREE.Mesh(mGeo, mMat); m.scale.setScalar(s); const tr = new THREE.Sprite(trailM); tr.scale.set(s * 5, s * 5, 1); m.add(tr); const tail = new THREE.Mesh(new THREE.ConeGeometry(s * 1.2, s * 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa050, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }));
        tail.geometry.translate(0, s * 20, 0); tail.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().negate()); /* wide at the glowing head, thinning behind */ G.add(tail); const p = V(tx, ty, tz).addScaledVector(dir, -1100); m.position.copy(p); G.add(m); met.push({ m, tail, v: dir.multiplyScalar(sp), s }); }
      for (let i = met.length - 1; i >= 0; i--) { const e = met[i]; e.m.position.addScaledVector(e.v, dt); e.m.rotation.x += dt * 3; e.tail.position.copy(e.m.position); const gy = rx(e.m.position.x, e.m.position.z);
        if (e.m.position.y <= gy) { if (map.onImpact) map.onImpact(e.m.position.x, gy, e.m.position.z, e.s); G.remove(e.m); G.remove(e.tail); e.tail.geometry.dispose(); e.tail.material.dispose(); met.splice(i, 1); } } }
  };
  flares.forEach((f, i) => { f.userData.ph = i * 1.7; });
  map.light = (L) => { const [si, sc, hi, hc, gc, ex] = T.L; L.sunDir.copy(map.sunDir); L.sun.color.set(sc); L.sun.intensity = si; L.hemi.color.set(hc); L.hemi.groundColor.set(gc); L.hemi.intensity = hi; L.exposure = ex; };
  // flags planted next to the rocket after each landing
  const flagM = std({ map: signTex('ALL DRIVE', T.name + ' 착륙!'), side: THREE.DoubleSide, roughness: 0.7 }); map.flags = 0;
  map.plantFlag = (x, z) => { if (map.flags > 6) return; map.flags++; const y = rx(x, z); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 6), M.steel); pole.position.set(x, y + 1.5, z); G.add(pole); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), flagM); f.position.set(x + 0.92, y + 2.7, z); G.add(f); const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6), M.steel); bar.rotation.z = Math.PI / 2; bar.position.set(x + 0.92, y + 2.95, z); G.add(bar); };
  map.spawn = { x: 40, z: 40, yaw: Math.PI * 0.25 }; map.heliSpawn = { x: 60, z: -30, yaw: 0 }; map.planeSpawn = { x: 80, z: 60, yaw: 0 }; map.rocketSpawn = () => ({ x: 0, z: 0, yaw: Math.PI });
  return map;
}

// ------------------------------------------------------------------ planet labels shown while flying in space (name + distance; not buttons)
const mv = V();
export function updateMarks(el, map, cam, W, H) {
  if (!map || !map.space) { if (el.dataset.on) { el.innerHTML = ''; el.dataset.on = ''; } return; }
  if (!el.dataset.on) { el.dataset.on = '1'; el.innerHTML = map.planets.map(p => `<div class="smark" data-id="${p.id}"><i></i><span>${p.name}</span><b></b></div>`).join(''); }
  const kids = el.children; const offs = []; map.planets.forEach((p, i) => { const k = kids[i]; mv.copy(p.c).sub(cam.position).setLength(cam.far * 0.5).add(cam.position).project(cam); const behind = mv.z > 1; const x = mv.x, y = mv.y; const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.86;
    k.classList.toggle('off', off); if (off) offs.push(k); else k.style.transform = `translate(${((x + 1) / 2 * W) | 0}px,${((1 - y) / 2 * H) | 0}px)`;
    const d = Math.max(0, cam.position.distanceTo(p.c) - p.r); k.lastChild.textContent = d > 999 ? (d / 1000).toFixed(1) + 'km' : Math.round(d) + 'm'; });
  // plain labels only: a world that is off screen simply has no label (steer toward it by eye)
}
// ================================================================== the orbital station: a drivable deck with a hangar (차고) full of parked cars, the Earth far below
const ST = { plaza: 130, r0: 198, r1: 232, sw: 11, spokes: [Math.PI / 6, Math.PI * 5 / 6, Math.PI * 7 / 6, Math.PI * 11 / 6] };
function deckTex() { // ring road: dark metal plates, yellow edge lines, white centre dashes (u across the road, v along it)
  const c = canvas(512, 1024), g = c.getContext('2d'); g.fillStyle = '#3c4148'; g.fillRect(0, 0, 512, 1024); const r = rng(9);
  for (let i = 0; i < 6000; i++) { const v = 52 + r() * 40; g.fillStyle = `rgba(${v},${v + 4},${v + 8},.3)`; g.fillRect(r() * 512, r() * 1024, 2, 2); }
  for (let y = 0; y < 1024; y += 128) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y, 512, 3); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, y + 3, 512, 2); }
  for (let x = 64; x < 512; x += 128) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, 0, 2, 1024); }
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 30; i++) g.fillRect(120 + r() * 280, r() * 1024, 6 + r() * 20, 80 + r() * 200); // tyre marks
  g.fillStyle = '#e2b400'; g.fillRect(18, 0, 10, 1024); g.fillRect(484, 0, 10, 1024); g.fillStyle = '#e8e8e8'; g.fillRect(251, 0, 10, 480);
  return ctex(c);
}
function solarTex() { const c = canvas(256, 512), g = c.getContext('2d'); g.fillStyle = '#0d1a3a'; g.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 32) for (let x = 0; x < 256; x += 32) { const v = 30 + ((x * 7 + y * 3) % 23); g.fillStyle = `rgb(${v - 14},${v + 6},${v + 60})`; g.fillRect(x + 2, y + 2, 28, 28); g.fillStyle = 'rgba(160,190,255,.12)'; g.fillRect(x + 2, y + 2, 28, 3); }
  g.fillStyle = '#c9ccd2'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 509, 256, 3); g.fillRect(126, 0, 4, 512); return ctex(c); }
function hullTex() { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = '#e4e6ea'; g.fillRect(0, 0, 512, 512); const r = rng(31);
  for (let y = 0; y < 512; y += 64) for (let x = 0; x < 512; x += 128) { const v = 214 + r() * 26; g.fillStyle = `rgb(${v},${v + 2},${v + 5})`; g.fillRect(x + 2, y + 2, 124, 60); g.fillStyle = 'rgba(0,0,0,.18)'; for (const [a, b] of [[6, 6], [118, 6], [6, 54], [118, 54]]) g.fillRect(x + a, y + b, 3, 3); }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(80,70,60,${0.02 + r() * 0.05})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 10 + r() * 80); } return ctex(c); }
function bayTex() { // hangar floor: epoxy grey, white parking bays, yellow lane and the ALL DRIVE logo
  const c = canvas(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#5d636b'; g.fillRect(0, 0, 1024, 1024); const r = rng(12);
  for (let i = 0; i < 9000; i++) { const v = 80 + r() * 30; g.fillStyle = `rgba(${v},${v + 3},${v + 8},.25)`; g.fillRect(r() * 1024, r() * 1024, 3, 3); }
  g.strokeStyle = '#f2f2f2'; g.lineWidth = 6; const sx = 1024 / 84, sz = 1024 / 80; // texture spans the 84 x 80 m floor
  for (let k = -3; k <= 4; k++) { const x = (42 + k * 10.5 - 5.25) * sx; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 13 * sz); g.stroke(); }
  for (const s of [0, 1]) for (let k = 0; k <= 5; k++) { const z = (14 + k * 10) * sz, x0 = s ? 1024 : 0, x1 = s ? 1024 - 13 * sx : 13 * sx; g.beginPath(); g.moveTo(x0, z); g.lineTo(x1, z); g.stroke(); }
  g.fillStyle = '#e2b400'; for (let z = 16; z < 80; z += 6) g.fillRect(512 - 5, z * sz, 10, 3 * sz);
  g.fillStyle = 'rgba(255,255,255,.16)'; g.font = '900 120px Rajdhani, "Arial Black", sans-serif'; g.textAlign = 'center'; g.fillText('ALL DRIVE', 512, 640); return ctex(c, [1, 1]); }
function annulus(r0, r1, seg, vLen, a0 = 0, a1 = Math.PI * 2) { // flat ring with u across / v along the ring (counter-clockwise from above)
  const pos = [], uv = [], nrm = [], idx = []; for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, ca = Math.cos(a), sa = Math.sin(a), arc = a * (r0 + r1) / 2 / vLen; pos.push(ca * r0, 0, sa * r0, ca * r1, 0, sa * r1); uv.push(0, arc, 1, arc); nrm.push(0, 1, 0, 0, 1, 0); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g; }
function arcRail(B, M, map, R, a0, a1, glow) { // railing along an arc: posts, two rails, a glowing kick strip; colliders along it
  const L = (a1 - a0) * R; const np = Math.max(2, Math.ceil(L / 4));
  for (let i = 0; i <= np; i++) { const a = a0 + (a1 - a0) * i / np; B.box(M.rail, 0.18, 1.15, 0.18, Math.cos(a) * R, 0.57, Math.sin(a) * R); }
  for (const [y, t, mat] of [[1.12, 0.09, M.rail], [0.62, 0.06, M.rail], [0.06, 0.07, glow]]) { const g = new THREE.TorusGeometry(R, t, 5, Math.max(8, Math.ceil(np * 1.5)), a1 - a0); g.rotateX(Math.PI / 2); g.rotateY(-a0); g.translate(0, y, 0); B.add(mat, g); }
  const ns = Math.max(1, Math.ceil(L / 7)); for (let i = 0; i < ns; i++) { const p = a0 + (a1 - a0) * i / ns, q = a0 + (a1 - a0) * (i + 1) / ns; map.colliders.add({ t: 's', ax: Math.cos(p) * R, az: Math.sin(p) * R, bx: Math.cos(q) * R, bz: Math.sin(q) * R, r: 0.35, kind: 'metal', e: 0.25, h: 1.2 }); }
}
function lineRail(B, M, map, ax, az, bx, bz, glow) { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 4)), ang = Math.atan2(bz - az, bx - ax);
  for (let i = 0; i <= n; i++) { const t = i / n; B.box(M.rail, 0.18, 1.15, 0.18, lerp(ax, bx, t), 0.57, lerp(az, bz, t)); }
  for (const [y, t, mat] of [[1.12, 0.18, M.rail], [0.62, 0.12, M.rail], [0.06, 0.14, glow]]) B.box(mat, L, t, t, (ax + bx) / 2, y, (az + bz) / 2, -ang);
  map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.35, kind: 'metal', e: 0.25, h: 1.2 }); }
function stationParts(B, M, k = 1) { // the structure seen from far away and from the deck alike (k scales metres to model units)
  const s = (v) => v * k;
  const hub = new THREE.CylinderGeometry(s(34), s(24), s(70), 32); hub.translate(0, s(-2.4 - 35), 0); B.add(M.hull, hub);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; const g = new THREE.CylinderGeometry(s(7), s(7), s(60), 20); g.rotateZ(Math.PI / 2); g.translate(s(56), s(-30 - (i % 2) * 18), 0); g.rotateY(a); B.add(M.hull, g); }
  for (const a of ST.spokes) { const g = new THREE.BoxGeometry(s(ST.r1 - 20), s(5), s(5)); g.translate(s((ST.r1 - 20) / 2 + 10), s(-8), 0); g.rotateY(-a); B.add(M.truss, g); const d = new THREE.BoxGeometry(s(ST.r1 - 30), s(3), s(3)); d.rotateZ(0.32); d.translate(s((ST.r1 - 30) / 2 + 18), s(-30), 0); d.rotateY(-a); B.add(M.truss, d); }
  for (const sx of [1, -1]) { const g = new THREE.BoxGeometry(s(400), s(7), s(7)); g.translate(sx * s(ST.r1 + 200), s(-6), 0); B.add(M.truss, g);
    for (let i = 0; i < 4; i++) { const x = sx * s(ST.r1 + 70 + i * 92); for (const sz of [1, -1]) { const p = new THREE.BoxGeometry(s(62), s(0.6), s(150)); p.translate(0, 0, sz * s(84)); p.rotateX(-0.5); p.translate(x, s(-6), 0); B.add(M.solar, p); }
      const mast = new THREE.BoxGeometry(s(3), s(3), s(320)); mast.translate(x, s(-6), 0); B.add(M.truss, mast); }
    const rad = new THREE.BoxGeometry(s(30), s(70), s(0.8)); rad.translate(sx * s(ST.r1 + 34), s(-45), s(14)); B.add(M.hull, rad); }
}
function stationModel() { // small copy of the drivable station for the space map (1 unit = 260 m)
  const k = 1 / 260, G = new THREE.Group(), B = new Batch();
  const M = { hull: std({ map: hullTex(), roughness: 0.55, metalness: 0.2, fog: false }), truss: std({ color: 0x9aa0a8, roughness: 0.5, metalness: 0.6, fog: false }), solar: std({ map: solarTex(), roughness: 0.35, metalness: 0.5, side: THREE.DoubleSide, fog: false }), deck: std({ color: 0x5a6068, roughness: 0.8, metalness: 0.3, fog: false }), road: std({ color: 0x3c4148, roughness: 0.8, fog: false }), lamp: std({ color: 0x9fe8ff, emissive: 0x6fdfff, emissiveIntensity: 2, fog: false }) };
  const plaza = new THREE.CylinderGeometry(ST.plaza * k, ST.plaza * k, 2.4 * k, 48); plaza.translate(0, -1.2 * k, 0); B.add(M.deck, plaza);
  const ring = new THREE.LatheGeometry([new THREE.Vector2(ST.r0 * k, -2.4 * k), new THREE.Vector2(ST.r1 * k, -2.4 * k), new THREE.Vector2(ST.r1 * k, 0), new THREE.Vector2(ST.r0 * k, 0), new THREE.Vector2(ST.r0 * k, -2.4 * k)], 64); B.add(M.road, ring);
  for (const a of ST.spokes) { const g = new THREE.BoxGeometry((ST.r0 - ST.plaza + 8) * k, 2.4 * k, ST.sw * 2 * k); g.translate((ST.plaza + ST.r0) / 2 * k, -1.2 * k, 0); g.rotateY(-a); B.add(M.deck, g); }
  B.box(M.hull, 86 * k, 19 * k, 82 * k, 0, 9.5 * k, -76 * k); const glow = new THREE.TorusGeometry(ST.r1 * k, 0.6 * k, 4, 96); glow.rotateX(Math.PI / 2); B.add(M.lamp, glow);
  stationParts(B, M, k); B.flush(G, false); return G;
}
export function buildStation() {
  const map = baseMap('station', '우주 정거장'); const G = map.group; const B = new Batch();
  map.gravity = 5; map.vacuum = true; map.planet = 'station'; map.exitAlt = 700; map.skyMode = 'moon'; map.skyColor = 0x000000; map.voidY = -60;
  map.fog = { day: 0, sunset: 0, night: 0 }; map.fogDen = 0; map.sunDir = V(0.55, 0.5, 0.67).normalize(); map.surface = () => SURF.concrete;
  const M = { hull: std({ map: hullTex(), color: 0xc4c8ce, roughness: 0.55, metalness: 0.2 }), truss: std({ color: 0x9aa0a8, roughness: 0.45, metalness: 0.65 }), solar: std({ map: solarTex(), roughness: 0.32, metalness: 0.5, side: THREE.DoubleSide }),
    deck: std({ color: 0x4e545c, roughness: 0.75, metalness: 0.35 }), rail: std({ color: 0xc8ccd2, roughness: 0.4, metalness: 0.7 }), glow: std({ color: 0x0c2a33, emissive: 0x38d8ff, emissiveIntensity: 1.6 }), amber: std({ color: 0x332200, emissive: 0xffb020, emissiveIntensity: 1.4 }),
    inner: std({ color: 0xb8bec6, roughness: 0.6, metalness: 0.3 }), dark: std({ color: 0x24282e, roughness: 0.7, metalness: 0.4 }), lamp: std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.4 }), win: std({ color: 0x0a1420, emissive: 0x9fd8ff, emissiveIntensity: 0.9, roughness: 0.2 }) };
  // ---- deck: plaza, ring road, spokes (top surfaces carry the markings; slabs underneath give them thickness)
  const pt = plateTex(); pt.repeat.set(ST.plaza / 16, ST.plaza / 16); const top = new THREE.Mesh(new THREE.CircleGeometry(ST.plaza, 96).rotateX(-Math.PI / 2), std({ map: pt, color: 0x8c9198, roughness: 0.7, metalness: 0.35 })); top.receiveShadow = true; G.add(top);
  const road = new THREE.Mesh(annulus(ST.r0, ST.r1, 256, 64), std({ map: deckTex(), roughness: 0.78, metalness: 0.25 })); road.receiveShadow = true; G.add(road);
  for (const a of ST.spokes) { const L = ST.r0 - ST.plaza + 10; const g = new THREE.PlaneGeometry(ST.sw * 2, L, 1, 1).rotateX(-Math.PI / 2); g.rotateY(Math.PI / 2 - a); g.translate(Math.cos(a) * (ST.plaza + ST.r0) / 2, 0.02, Math.sin(a) * (ST.plaza + ST.r0) / 2); const t = deckTex(); t.repeat.set(1, L / 64); const m = new THREE.Mesh(g, std({ map: t, roughness: 0.78, metalness: 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; G.add(m); }
  const slab = new THREE.CylinderGeometry(ST.plaza, ST.plaza, 2.4, 96); slab.translate(0, -1.25, 0); B.add(M.deck, slab);
  B.add(M.deck, new THREE.LatheGeometry([new THREE.Vector2(ST.r0, -2.4), new THREE.Vector2(ST.r1, -2.4), new THREE.Vector2(ST.r1, -0.05), new THREE.Vector2(ST.r0, -0.05), new THREE.Vector2(ST.r0, -2.4)], 160));
  for (const a of ST.spokes) { const g = new THREE.BoxGeometry(ST.r0 - ST.plaza + 8, 2.4, ST.sw * 2); g.translate((ST.plaza + ST.r0) / 2, -1.25, 0); g.rotateY(-a); B.add(M.deck, g); }
  // ---- railings with gaps where the spokes join
  const gapP = Math.asin(ST.sw / ST.plaza) + 0.01, gapR = Math.asin(ST.sw / ST.r0) + 0.01; const sp = [...ST.spokes].sort((a, b) => a - b);
  for (let i = 0; i < sp.length; i++) { const a = sp[i], b = i + 1 < sp.length ? sp[i + 1] : sp[0] + Math.PI * 2; arcRail(B, M, map, ST.plaza, a + gapP, b - gapP, M.glow); arcRail(B, M, map, ST.r0, a + gapR, b - gapR, M.glow); }
  arcRail(B, M, map, ST.r1, 0, Math.PI * 2, M.glow);
  for (const a of ST.spokes) { const ca = Math.cos(a), sa = Math.sin(a); for (const s of [1, -1]) { const ox = -sa * ST.sw * s, oz = ca * ST.sw * s; const p0 = Math.sqrt(ST.plaza * ST.plaza - ST.sw * ST.sw), p1 = Math.sqrt(ST.r0 * ST.r0 - ST.sw * ST.sw); lineRail(B, M, map, ca * p0 + ox, sa * p0 + oz, ca * p1 + ox, sa * p1 + oz, M.glow); } }
  // ---- the hangar (차고): open front facing the plaza, parking bays inside
  const hx = 42, z0 = -116, z1 = -36, hh = 18;
  B.box(M.hull, hx * 2 + 2, hh, 1.2, 0, hh / 2, z0); for (const s of [1, -1]) B.box(M.hull, 1.2, hh, z1 - z0, s * hx, hh / 2, (z0 + z1) / 2); B.box(M.hull, hx * 2 + 4, 1.4, z1 - z0 + 4, 0, hh + 0.7, (z0 + z1) / 2 - 1);
  B.box(M.inner, hx * 2 - 1, hh - 0.6, 0.3, 0, hh / 2, z0 + 0.75); for (const s of [1, -1]) B.box(M.inner, 0.3, hh - 0.6, z1 - z0 - 1, s * (hx - 0.75), hh / 2, (z0 + z1) / 2); B.box(M.dark, hx * 2 - 1, 0.3, z1 - z0 - 1, 0, hh - 0.2, (z0 + z1) / 2);
  B.box(M.hull, hx * 2 + 2, 4, 1.6, 0, hh - 2, z1); for (const s of [1, -1]) B.box(M.dark, 2.4, hh - 4, 2, s * (hx - 0.6), (hh - 4) / 2, z1);
  for (let i = 0; i < 4; i++) B.box(M.lamp, 1.1, 0.25, z1 - z0 - 10, -27 + i * 18, hh - 0.45, (z0 + z1) / 2); // light strips on the ceiling
  for (const s of [1, -1]) B.box(M.amber, 0.5, 0.5, 1.2, s * (hx - 0.4), hh - 6, z1 + 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2 - 1.5, z1 - z0 - 1.5).rotateX(-Math.PI / 2), std({ map: bayTex(), color: 0xa4a8ae, roughness: 0.55, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); floor.position.set(0, 0.03, (z0 + z1) / 2); floor.receiveShadow = true; G.add(floor);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(36, 9), std({ map: signTex('ALL DRIVE', '우주 정거장 차고'), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.25, emissiveMap: signTex('ALL DRIVE', '우주 정거장 차고') })); sign.position.set(0, hh + 6, z1 + 0.2); G.add(sign); B.box(M.truss, 0.6, 6, 0.6, -14, hh + 3, z1); B.box(M.truss, 0.6, 6, 0.6, 14, hh + 3, z1);
  map.colliders.add({ t: 'b', x: 0, z: z0, hx: hx + 1, hz: 0.8, a: 0, kind: 'metal', e: 0.2, h: hh }); for (const s of [1, -1]) map.colliders.add({ t: 'b', x: s * hx, z: (z0 + z1) / 2, hx: 0.8, hz: (z1 - z0) / 2 + 0.5, a: 0, kind: 'metal', e: 0.2, h: hh });
  const hl = []; for (let i = 0; i < 3; i++) { const L = new THREE.PointLight(0xeaf4ff, 260, 70, 1.6); L.position.set(-26 + i * 26, hh - 2, -76); G.add(L); hl.push(L); }
  const slots = []; for (const x of [-36.75, -26.25, -15.75, 15.75, 26.25, 36.75]) slots.push({ x, z: z0 + 6.5, yaw: 0 }); for (let k = 0; k < 5; k++) for (const s of [1, -1]) slots.push({ x: s * (hx - 6.5), z: z0 + 19 + k * 10, yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
  parked(map, slots, rng(404));
  // ---- launch pad, crew modules, antenna, floodlights
  const pad = new THREE.Mesh(new THREE.CircleGeometry(22, 48).rotateX(-Math.PI / 2), std({ map: padTex(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); pad.position.set(0, 0.04, 72); pad.receiveShadow = true; G.add(pad);
  for (const sx of [1, -1]) { const x = sx * 96, zc = -10, L = 46, R = 7; const g = new THREE.CylinderGeometry(R, R, L, 28); g.rotateX(Math.PI / 2); g.translate(x, R + 1.6, zc); B.add(M.hull, g);
    for (const e of [-1, 1]) { const cap = new THREE.SphereGeometry(R, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); cap.rotateX(e * Math.PI / 2); cap.translate(x, R + 1.6, zc + e * L / 2); B.add(M.hull, cap); }
    for (const z of [zc - 15, zc, zc + 15]) B.box(M.dark, 2.2, 1.8, 4, x, 0.9, z); for (let i = 0; i < 6; i++) B.box(M.win, 0.3, 1.2, 2.6, x - sx * (R - 0.05), R + 2.6, zc - 15 + i * 6);
    map.colliders.add({ t: 'b', x, z: zc, hx: R, hz: L / 2 + R, a: 0, kind: 'metal', e: 0.2, h: R * 2 + 2 }); }
  { const x = -70, z = 62; B.cyl(M.truss, 1, 0.7, 14, x, 0, z, 12); const dish = new THREE.SphereGeometry(9, 32, 12, 0, Math.PI * 2, 0, 1.0); dish.rotateX(Math.PI); dish.rotateX(-0.7); dish.translate(x, 16, z); B.add(M.hull, dish); B.rod(M.truss, V(x, 14, z), V(x, 16, z + 5.5), 0.25); map.colliders.add({ t: 'c', x, z, r: 1.4, kind: 'pole', h: 14 }); map.nightObjs.push({ beacon: true, x, y: 23, z }); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.25, x = Math.cos(a) * (ST.plaza - 6), z = Math.sin(a) * (ST.plaza - 6); if (z < -30 && Math.abs(x) < 50) continue; B.cyl(M.truss, 0.35, 0.25, 12, x, 0, z, 8); B.box(M.lamp, 2.4, 1, 0.5, x, 12, z, -a + Math.PI / 2); map.colliders.add({ t: 'c', x, z, r: 0.5, kind: 'pole', h: 12 }); }
  stationParts(B, M, 1);
  B.flush(G, true);
  // ---- height: the deck is solid, everything else is the void above the Earth
  const onDeck = (x, z) => { const r = Math.hypot(x, z); if (r <= ST.plaza + 0.5 || (r >= ST.r0 - 0.5 && r <= ST.r1 + 0.5)) return true; for (const a of ST.spokes) { const al = x * Math.cos(a) + z * Math.sin(a), ac = -x * Math.sin(a) + z * Math.cos(a); if (al > ST.plaza - 5 && al < ST.r0 + 5 && Math.abs(ac) <= ST.sw + 0.3) return true; } return false; };
  map.height = (x, z) => (onDeck(x, z) ? 0 : -900);
  // ---- sky: stars, the Milky Way, the Sun, the Moon; the Earth below (shrunk into camera range like the planets in space)
  const sky = new THREE.Group(); G.add(sky);
  const band = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.MeshBasicMaterial({ map: milkyTex(), side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false })); band.rotation.set(0.6, 0.3, 0.9); band.renderOrder = -100; sky.add(band);
  const st = starfield(5000, 950, 77); st.renderOrder = -99; sky.add(st);
  const sunS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,255,250,1)', 'rgba(255,240,220,.15)'), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); sunS.scale.setScalar(80); sunS.position.copy(map.sunDir).multiplyScalar(900); sunS.renderOrder = -95; sky.add(sunS);
  const mo = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 24), std({ map: moonTex(false), roughness: 1, depthWrite: false, fog: false })); mo.position.set(-0.5, 0.35, -0.79).normalize().multiplyScalar(820); mo.renderOrder = -94; sky.add(mo);
  const RE2 = 64000, ALT = 4200; const earth = { c: V(0, -RE2 - ALT, 0), r: RE2 }; const eg = new THREE.Group(); G.add(eg);
  const em = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), std({ map: earthTex(), roughness: 0.9, metalness: 0, depthWrite: false, fog: false })); em.renderOrder = -90; eg.add(em);
  const ec = new THREE.Mesh(new THREE.SphereGeometry(1.004, 128, 64), std({ map: cloudTex(), transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, roughness: 1, fog: false })); ec.renderOrder = -89; eg.add(ec);
  const ea = new THREE.Mesh(new THREE.SphereGeometry(1.02, 96, 48), atmoMat(0x5aa8ff, 1.8)); ea.renderOrder = -88; ea.material.uniforms.sd.value.copy(map.sunDir); eg.add(ea);
  const tilt = new THREE.Euler(1.2, 0, 0.35); em.rotation.copy(tilt); ec.rotation.copy(tilt);
  const tmp = V();
  map.onCam = (cam) => { sky.position.copy(cam.position); sky.scale.setScalar((cam.far * 0.9) / 1000); const d = cam.position.distanceTo(earth.c), s = Math.min(1, cam.far * 0.62 / d); tmp.copy(earth.c).sub(cam.position).multiplyScalar(s).add(cam.position); eg.position.copy(tmp); eg.scale.setScalar(earth.r * s); };
  map.update = (dt, t) => { em.rotation.y = tilt.y + t * 0.0016; ec.rotation.y = tilt.y + t * 0.0024; const f = 0.85 + 0.15 * Math.sin(t * 2.2); M.glow.emissiveIntensity = 1.3 + 0.4 * f; };
  map.light = (L) => { L.sunDir.copy(map.sunDir); L.sun.color.set(0xfff6ea); L.sun.intensity = 2.7; L.hemi.color.set(0x4a5870); L.hemi.groundColor.set(0x2a4a78); L.hemi.intensity = 0.4; L.exposure = 1.0; };
  map.spawn = { x: 0, z: -84, yaw: 0 }; map.rocketSpawn = () => ({ x: 0, z: 72, yaw: 0 });
  return map;
}
export { ROCKETS, buildRocket };
