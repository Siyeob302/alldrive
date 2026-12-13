// ALL DRIVE — vehicles 5: the very big (cruise ship, container ship, jumbo jet, mining truck, double-decker, motorhome,
// academy minibus) and the very small (kickboard, skateboard, golf cart, kids' car, drone, kayak) plus an aerobatic jet
import * as THREE from 'three';
import { TEX, clamp, lerp } from './util.js?v=63';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared, rod, canvasScreen, flattenByMaterial, HOOK, curve1D } from './cars.js?v=63';
import { buildRider, H } from './vehicles2.js?v=63';
import { buildCockpit } from './cockpit.js?v=63';
import { std, physPaint, glassM, interStub, canvasTex, LIGHT, truckWheels, spinWheels, rearLights, truckAnim, rbox, boatAnim } from './vehicles4.js?v=63';
const { loft, box, V, emissive, tireGeo, discGeo, finish, truckFront, rrShape } = H;

// ------------------------------------------------------------------ geometry helpers
// paint a flat colour into a geometry (for merged, vertex-coloured detail meshes)
function vc(g, col) { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); const c = new THREE.Color(col); const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function at(g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { g.scale(sx, sy, sz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; }
const BX = (w, h, d, x, y, z, col, ry = 0) => vc(at(new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry), col);
const CY = (r0, r1, h, seg, x, y, z, col, rx = 0, rz = 0) => vc(at(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, 0, rz), col);
function vcMesh(parts, o = {}) { const m = new THREE.Mesh(mergeGeometries(parts.filter(Boolean)), std({ vertexColors: true, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0.1, ...(o.mat || {}) })); m.castShadow = o.shadow ?? true; m.receiveShadow = !!o.recv; return m; }
// a rod between two points as geometry
function rodG(a, b, r, col, seg = 6) { const d = new THREE.Vector3().subVectors(b, a); const g = new THREE.CylinderGeometry(r, r, d.length(), seg); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); g.applyQuaternion(q); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return vc(g, col); }
// footprint in plan (x across, z along) with rounded corners; front radius rf, rear radius rr
function planShape(w, zr, zf, rf, rr) { const s = new THREE.Shape(); const hw = w / 2; rf = Math.min(rf, hw, (zf - zr) / 2); rr = Math.min(rr, hw, (zf - zr) / 2);
  s.moveTo(-hw + rr, zr); s.lineTo(hw - rr, zr); s.quadraticCurveTo(hw, zr, hw, zr + rr); s.lineTo(hw, zf - rf); s.quadraticCurveTo(hw, zf, hw - rf, zf); s.lineTo(-hw + rf, zf); s.quadraticCurveTo(-hw, zf, -hw, zf - rf); s.lineTo(-hw, zr + rr); s.quadraticCurveTo(-hw, zr, -hw + rr, zr); return s; }
// a vertical prism from a plan shape: y0..y0+h. Groups: 0 = top/bottom caps, 1 = walls (u = metres along the wall, v = metres up)
function prism(shape, y0, h, seg = 6) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: seg }); g.rotateX(Math.PI / 2); g.translate(0, y0 + h, 0); // shape (x, y) → world (x, z); extrusion → y0..y0+h
  const p = g.attributes.position, uv = g.attributes.uv; const pts = shape.extractPoints(seg).shape; const L = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; L.push(L[i - 1] + Math.hypot(b.x - a.x, b.y - a.y)); }
  const near = (x, z) => { let bi = 0, bt = 0, bd = 1e9; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const dx = b.x - a.x, dz = b.y - a.y; const l2 = dx * dx + dz * dz || 1; const t = clamp(((x - a.x) * dx + (z - a.y) * dz) / l2, 0, 1); const d = Math.hypot(x - a.x - dx * t, z - a.y - dz * t); if (d < bd) { bd = d; bi = i; bt = t; } } return L[bi] + (L[bi + 1] - L[bi]) * bt; };
  const g1 = g.groups.find(q => q.materialIndex === 1); if (g1) for (let i = g1.start; i < g1.start + g1.count; i++) uv.setXY(i, near(p.getX(i), p.getZ(i)), p.getY(i) - y0); // walls: metres along × metres up
  const g0 = g.groups.find(q => q.materialIndex === 0); if (g0) for (let i = g0.start; i < g0.start + g0.count; i++) uv.setXY(i, p.getX(i), p.getZ(i)); // caps: plan metres
  g.computeVertexNormals(); return g;
}
function prismParts(g) { const out = [null, null]; for (const q of g.groups) { const n = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k]; n.setAttribute(k, new THREE.BufferAttribute(a.array.slice(q.start * a.itemSize, (q.start + q.count) * a.itemSize), a.itemSize)); } out[q.materialIndex] = out[q.materialIndex] ? mergeGeometries([out[q.materialIndex], n]) : n; } return out; }
// thin vertical strip that follows a plan outline (railings, window bands): uv u = metres along, v = 0..1 up
function stripG(shape, y0, h, seg = 6, inset = 0) { const pts = shape.extractPoints(seg).shape; const pos = [], uv = [], idx = []; let L = 0;
  for (let i = 0; i <= pts.length; i++) { const p = pts[i % pts.length]; if (i) { const q = pts[i - 1]; L += Math.hypot(p.x - q.x, p.y - q.y); } const n = i % pts.length; const pa = pts[(n + pts.length - 1) % pts.length], pb = pts[(n + 1) % pts.length]; let nx = pb.y - pa.y, nz = -(pb.x - pa.x); const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const x = p.x - nx * inset, z = p.y - nz * inset; pos.push(x, y0, z, x, y0 + h, z); uv.push(L, 0, L, 1); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
// split a geometry into two material groups by triangle height (below y → group 0)
function splitY(g, y) { g = g.index ? g : g; const idx = Array.from(g.index.array), p = g.attributes.position; const lo = [], hi = []; for (let i = 0; i < idx.length; i += 3) { const cy = (p.getY(idx[i]) + p.getY(idx[i + 1]) + p.getY(idx[i + 2])) / 3; (cy < y ? lo : hi).push(idx[i], idx[i + 1], idx[i + 2]); } g.setIndex([...lo, ...hi]); g.clearGroups(); g.addGroup(0, lo.length, 0); g.addGroup(lo.length, hi.length, 1); return g; }
function splitY3(g, y1, y2) { const idx = Array.from(g.index.array), p = g.attributes.position; const A = [[], [], []]; const cap = g.userData.capAt ?? 1e12; for (let i = 0; i < idx.length; i += 3) { if (i >= cap) { A[2].push(idx[i], idx[i + 1], idx[i + 2]); continue; } const cy = (p.getY(idx[i]) + p.getY(idx[i + 1]) + p.getY(idx[i + 2])) / 3; A[cy < y1 ? 0 : cy < y2 ? 1 : 2].push(idx[i], idx[i + 1], idx[i + 2]); } g.setIndex([...A[0], ...A[1], ...A[2]]); g.clearGroups(); g.addGroup(0, A[0].length, 0); g.addGroup(A[0].length, A[1].length, 1); g.addGroup(A[0].length + A[1].length, A[2].length, 2); return g; }
// ship hull: stations [z, halfWidth, keelY, deckY, bilgeRadius] stern → bow. Flat bottom, round bilge, wall sides, flat deck,
// rows forced at the given heights (waterline bands), flat transom and bow caps. Returns geometry + width/deck interpolators
function hullGeo(secs, nz = 140, rows = [0.3, 1.0]) {
  const z0 = secs[0][0], z1 = secs[secs.length - 1][0]; const tn = secs.map(q => (q[0] - z0) / (z1 - z0)); const C = (k) => curve1D(secs.map((q, i) => [tn[i], q[k]]));
  const W = C(1), YB = C(2), YT = C(3), BR = C(4); const pos = [], idx = []; let ring = 0;
  const prof = (t) => { const w = Math.max(0.05, W(t)), yb = YB(t), yt = YT(t), br = Math.min(BR(t), w * 0.95, (yt - yb) * 0.45); const P = [];
    for (let i = 0; i <= 3; i++) P.push([(w - br) * i / 3, yb]); for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI / 2; P.push([w - br + Math.cos(a) * br, yb + br + Math.sin(a) * br]); }
    const ys = []; for (let i = 1; i <= 16; i++) ys.push(yb + br + (yt - yb - br) * i / 16); for (const r of rows) ys.push(clamp(r, yb + br + 0.01, yt - 0.01)); ys.sort((a, b) => a - b); for (const y of ys) P.push([w, y]);
    for (let i = 1; i <= 3; i++) P.push([w * (1 - i / 3), yt]); const full = P.map(([x, y]) => [x, y]); for (let i = P.length - 2; i >= 1; i--) full.push([-P[i][0], P[i][1]]); return full; };
  for (let i = 0; i <= nz; i++) { const t = i / nz; const z = lerp(z0, z1, t); const P = prof(t); ring = P.length; for (const [x, y] of P) pos.push(x, y, z); }
  for (let i = 0; i < nz; i++) for (let j = 0; j < ring; j++) { const a = i * ring + j, b = i * ring + (j + 1) % ring, c = a + ring, d = b + ring; idx.push(a, c, b, b, c, d); }
  const capAt = idx.length; for (const [i0, flip] of [[0, true], [nz, false]]) { const base = pos.length / 3; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < ring; j++) { cx += pos[(i0 * ring + j) * 3]; cy += pos[(i0 * ring + j) * 3 + 1]; cz += pos[(i0 * ring + j) * 3 + 2]; } pos.push(cx / ring, cy / ring, cz / ring);
    for (let j = 0; j < ring; j++) { const a = i0 * ring + j, b = i0 * ring + (j + 1) % ring; if (flip) idx.push(base, a, b); else idx.push(base, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.capAt = capAt;
  const tz = (z) => clamp((z - z0) / (z1 - z0), 0, 1); return { g, W: (z) => W(tz(z)), YT: (z) => YT(tz(z)), YB: (z) => YB(tz(z)) };
}
// paint bands by height in object space (crisp waterline / boot-top / load-line stripes on a single hull mesh)
function bandPaint(mat, bands) { // bands: [[y0, y1, [r,g,b]], ...]
  mat.onBeforeCompile = (sh) => { sh.vertexShader = 'varying float vHy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHy = position.y;');
    sh.fragmentShader = 'varying float vHy;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + bands.map(([a, b, c]) => `if (vHy > ${a.toFixed(3)} && vHy < ${b.toFixed(3)}) diffuseColor.rgb = vec3(${c.map(v => v.toFixed(3)).join(',')});`).join('\n')); };
  mat.customProgramCacheKey = () => 'bands' + JSON.stringify(bands); return mat; }
// knobby / lugged tyre
function lugTire(R, w, n = 22, lug = 0.07) { const t = tireGeo(R, w, 0.35, 44); const parts = [t.g]; for (let i = 0; i < n; i++) for (const side of [-1, 1]) { const b = new THREE.BoxGeometry(w * 0.5, lug, R * 0.13); b.rotateY(side * 0.45); b.translate(side * w * 0.22, R + lug * 0.3, side * R * 0.03); b.rotateX((i + (side > 0 ? 0.5 : 0)) / n * Math.PI * 2); parts.push(b); }
  return { g: mergeGeometries(parts.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); return g; })), rimR: t.rimR }; }
// simple instanced people (passengers on decks, in buses): body + head, coloured per instance
let PPL = null; function peopleGeo() { if (PPL) return PPL; const legs = vc(at(new THREE.CylinderGeometry(0.16, 0.13, 0.86, 7), 0, 0.43, 0), 0x2a2f3a); const torso = vc(at(new THREE.CylinderGeometry(0.2, 0.16, 0.62, 8), 0, 1.17, 0, 0, 0, 0, 1, 1, 0.62), 0xffffff);
  const arms = [1, -1].map(s => vc(at(new THREE.CylinderGeometry(0.05, 0.045, 0.6, 5), s * 0.24, 1.15, 0, 0, 0, s * 0.1), 0xffffff)); const head = vc(at(new THREE.SphereGeometry(0.115, 8, 6), 0, 1.64, 0, 0, 0, 0, 0.9, 1.1, 1), 0xffffff);
  const hair = vc(at(new THREE.SphereGeometry(0.12, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 1.665, -0.01, -0.4), 0x1a1410);
  const sitLegs = vc(mergeGeometries([at(new THREE.BoxGeometry(0.34, 0.16, 0.48), 0, 0.5, 0.18), at(new THREE.BoxGeometry(0.3, 0.46, 0.14), 0, 0.23, 0.4)]), 0x2a2f3a);
  PPL = { stand: mergeGeometries([legs, torso, ...arms]), sit: mergeGeometries([sitLegs, vc(at(new THREE.CylinderGeometry(0.2, 0.17, 0.6, 8), 0, 0.88, 0, 0, 0, 0, 1, 1, 0.62), 0xffffff), ...[1, -1].map(s => vc(at(new THREE.CylinderGeometry(0.05, 0.045, 0.5, 5), s * 0.23, 0.8, 0.12, -0.6), 0xffffff))]), head: mergeGeometries([head, hair]) }; return PPL; }
const SHIRT = [0xd62828, 0x1d4ed8, 0xe8c547, 0xf2f2f2, 0x1b1b1d, 0x2f7d4f, 0xe07a2e, 0x6c757d, 0x23395b, 0x8fb8de, 0xd98aa6, 0xc9c3b6];
const SKIN = [0xe2b394, 0xd9a27c, 0xc68d68, 0xeac2a4, 0xb97f5c];
function people(list, seated = false, seed = 5) { // list: [x, y, z, yaw]
  if (!list.length) return null; const G = peopleGeo(); let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); const grp = new THREE.Group(); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  const body = new THREE.InstancedMesh(seated ? G.sit : G.stand, std({ vertexColors: true, roughness: 0.8 }), list.length), head = new THREE.InstancedMesh(G.head, std({ vertexColors: true, roughness: 0.7 }), list.length);
  list.forEach(([x, y, z, yaw], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (r() - 0.5) * 0.4); const k = 0.92 + r() * 0.14; m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(k, k, k)); body.setMatrixAt(i, m4); head.setMatrixAt(i, m4); body.setColorAt(i, c.setHex(SHIRT[(r() * SHIRT.length) | 0])); head.setColorAt(i, c.setHex(SKIN[(r() * SKIN.length) | 0])); });
  for (const m of [body, head]) { m.castShadow = false; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); grp.add(m); } return grp; }
// ------------------------------------------------------------------ textures
const TX = {};
function memo(k, f) { return TX[k] || (TX[k] = f()); }
// cruise-ship cabin bays: white slab, glass balcony rail, sliding door; lit cabins in the emissive map
function balconyTex(lit) { return memo('balc' + lit, () => canvasTex(1024, 256, (x, w, h) => { let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); x.fillStyle = lit ? '#000' : '#f4f4f2'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { const x0 = i * 256; if (!lit) { const gr = x.createLinearGradient(0, 40, 0, 210); gr.addColorStop(0, '#3a5a78'); gr.addColorStop(1, '#16283a'); x.fillStyle = gr; x.fillRect(x0 + 14, 36, 228, 176); x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(x0 + 14, 36, 228, 10); x.fillStyle = '#e8eef2'; x.fillRect(x0 + 126, 36, 5, 176);
      x.fillStyle = 'rgba(190,220,235,.55)'; x.fillRect(x0 + 10, 132, 236, 80); x.fillStyle = '#d0d4d6'; x.fillRect(x0 + 10, 128, 236, 6); x.fillStyle = '#f8f8f6'; x.fillRect(x0, 0, 10, h); x.fillRect(x0 + 246, 0, 10, h); }
    else if (r() < 0.62) { x.fillStyle = `rgb(255,${200 + (r() * 40) | 0},${120 + (r() * 60) | 0})`; x.fillRect(x0 + 14, 36, 112, 176); x.fillRect(x0 + 131, 36, 111, 176); } }
  if (!lit) { x.fillStyle = '#e4e6e6'; x.fillRect(0, 212, w, 44); x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, 212, w, 4); } })); }
function bandTex(kind, lit) { return memo('band' + kind + lit, () => canvasTex(512, 128, (x, w, h) => { let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); x.fillStyle = lit ? '#000' : '#f2f2f0'; x.fillRect(0, 0, w, h);
  const n = kind === 'bridge' ? 8 : 4; for (let i = 0; i < n; i++) { const x0 = i * w / n + 4, ww = w / n - 8; if (lit) { if (kind !== 'bridge' && r() < 0.8) { x.fillStyle = '#ffd9a0'; x.fillRect(x0, 22, ww, 84); } else if (kind === 'bridge') { x.fillStyle = '#3a6a8a'; x.fillRect(x0, 30, ww, 60); } continue; }
    const gr = x.createLinearGradient(0, 20, 0, 108); gr.addColorStop(0, kind === 'bridge' ? '#0e1a24' : '#2e4d68'); gr.addColorStop(1, kind === 'bridge' ? '#05090d' : '#132331'); x.fillStyle = gr; x.fillRect(x0, kind === 'bridge' ? 18 : 22, ww, kind === 'bridge' ? 92 : 84); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(x0, kind === 'bridge' ? 18 : 22, ww, 8); } })); }
function portholeTex(lit) { return memo('port' + lit, () => { const t = canvasTex(256, 64, (x, w, h) => { x.clearRect(0, 0, w, h); let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 4; i++) { const cx = i * 64 + 32; x.beginPath(); x.arc(cx, 32, 17, 0, Math.PI * 2); x.fillStyle = lit ? (r() < 0.6 ? '#ffd9a0' : '#000') : '#cfd6db'; x.fill(); if (!lit) { x.beginPath(); x.arc(cx, 32, 13, 0, Math.PI * 2); x.fillStyle = '#1b2e3e'; x.fill(); } } }); return t; }); }
function railTex() { return memo('rail', () => canvasTex(128, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, w, 7); x.fillRect(0, 26, w, 3); x.fillRect(0, 44, w, 3); for (const px of [0, 64]) x.fillRect(px, 0, 6, h); })); }
function glassRailTex() { return memo('grail', () => canvasTex(128, 64, (x, w, h) => { x.fillStyle = 'rgba(170,215,235,.45)'; x.fillRect(0, 8, w, h - 8); x.fillStyle = '#d8dcde'; x.fillRect(0, 0, w, 8); for (const px of [0, 64]) x.fillRect(px, 0, 4, h); })); }
function teakTex() { return memo('teak', () => { const t = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#a77a4c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(${i % 2 ? '60,35,15' : '255,230,190'},.12)`; x.fillRect(0, i * 16, w, 16); x.fillStyle = '#4a3220'; x.fillRect(0, i * 16 + 15, w, 1.5); } for (let i = 0; i < 400; i++) { x.fillStyle = 'rgba(70,40,20,.15)'; x.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 40, 1); } }); return t; }); }
function containerTex() { return memo('cont', () => canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h); for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.18)'; x.fillRect(i * 4, 4, 2, h - 8); } x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, w, 4); x.fillRect(0, h - 4, w, 4); x.fillRect(0, 0, 4, h); x.fillRect(w - 4, 0, 4, h); x.fillStyle = 'rgba(255,255,255,.55)'; x.font = 'bold 14px sans-serif'; x.fillText('ADRV 204518 2', 14, 22); })); }
function textTex(lines, o = {}) { return canvasTex(o.w || 512, o.h || 128, (x, w, h) => { x.fillStyle = o.bg || '#ffffff'; x.fillRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach(([t, size, col, y]) => { x.fillStyle = col; x.font = `900 ${size}px sans-serif`; x.fillText(t, w / 2, y * h); }); if (o.border) { x.strokeStyle = o.border; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8); } }); }


// ------------------------------------------------------------------ specs
const SVG = (inner, stroke = false) => `<svg viewBox="0 0 60 34" ${stroke ? 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"' : 'fill="currentColor"'}>${inner}</svg>`;
const W2 = (a, b, y = 27, r = 4.5) => `<circle cx="${a}" cy="${y}" r="${r}" fill="#0b0c0f"/><circle cx="${a}" cy="${y}" r="${r * 0.45}"/><circle cx="${b}" cy="${y}" r="${r}" fill="#0b0c0f"/><circle cx="${b}" cy="${y}" r="${r * 0.45}"/>`;
export const EXTRA5 = [
  // ---- the very big
  { id: 'cruise', v5: true, cat: '바다', tags: ['초대형'], maps: ['coast', 'harbor'], kind: 'boat', badge: 'C', name: '오션 퀸', cls: '초대형 유람선', engine: '디젤-전기 4 × 12,000kW', hp: 64000, torque: 0, mass: 2600000, drive: '포드 추진기 2기', top: 42, z100: '—',
    desc: '길이 96m, 객실 발코니와 수영장·워터슬라이드가 있는 유람선. 해안 도로·컨테이너 항구의 넓은 바다에서 출발', gears: [1], final: 1, redline: 720, idle: 380, grip: 1, cgz: 0, hcg: 8, curve: 'na',
    thrust: 1300000, ship: true, turn: 0.13, waveK: 0.12, sound: { type: 'diesel', cyl: 12, rough: 0.45, formant: 0.22, turbo: 0.3, pops: 0, sc: 0 }, paints: ['#f4f4f4', '#14284e', '#7a1020', '#1d1f22'], metal: 0.1,
    shape: { L: 96, W: 15.2, wr: 5.0, ww: 0.1, zf: 30, zr: -30, track: 12, clear: 0, H: 31 }, float: [0, 0], draft: 4.2, style: { hlY: 10, tlY: 10 }, inter: { accent: 0x40c8ff },
    icon: SVG('<path d="M2 22h56l-6 7H8z"/><path d="M8 21V15h40v6zM12 14V10h30v4zM17 9V6h18v3z" opacity=".75"/><path d="M38 9V2h6v7z"/>') },
  { id: 'cargo', v5: true, cat: '바다', tags: ['초대형'], maps: ['coast', 'harbor'], kind: 'boat', badge: 'X', name: '블루 오션 익스프레스', cls: '초대형 컨테이너선', engine: '저속 2행정 디젤 8기통', hp: 48000, torque: 0, mass: 3400000, drive: '대형 프로펠러', top: 38, z100: '—',
    desc: '컨테이너를 가득 실은 길이 112m의 화물선. 해안 도로·컨테이너 항구의 넓은 바다에서 출발', gears: [1], final: 1, redline: 105, idle: 60, grip: 1, cgz: 0, hcg: 8, curve: 'na',
    thrust: 1600000, ship: true, turn: 0.1, waveK: 0.1, sound: { type: 'diesel', cyl: 8, rough: 0.55, formant: 0.16, turbo: 0.25, pops: 0, sc: 0 }, paints: ['#1d3f7a', '#8c1d22', '#1f5a3a', '#26282c'], metal: 0.15,
    shape: { L: 112, W: 17.4, wr: 5.2, ww: 0.1, zf: 34, zr: -34, track: 14, clear: 0, H: 30 }, float: [0, 0], draft: 4.6, style: { hlY: 10, tlY: 10 }, inter: { accent: 0x40c8ff },
    icon: SVG('<path d="M2 21h56l-5 8H7z"/><path d="M6 20v-5h7v5zM14 20v-8h7v8zM22 20v-6h7v6zM30 20v-8h7v8z" opacity=".75"/><path d="M42 20V7h9v13z"/>') },
  { id: 'jumbo', v5: true, cat: '하늘', tags: ['초대형'], maps: ['airport'], kind: 'plane', badge: 'A', name: '스카이 점보', cls: '초대형 여객기', engine: '터보팬 엔진 4기', hp: 0, torque: 0, mass: 120000, drive: '터보팬', top: 900, z100: '—',
    desc: '날개 길이 56m, 엔진 4개의 대형 여객기. 긴 활주로가 필요해서 국제공항에서만 출발', gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 3, curve: 'na',
    wing: 540, thrust: 430000, vmax: 200, agility: 0.42, vauth: 55, collK: 4, wheelR: 0.62, sound: { type: 'turbine' }, paints: ['#f4f4f4', '#1b3a6b', '#c8102e', '#e8b400', '#2e7d32'], metal: 0.25,
    shape: { L: 58, W: 56, wr: 0.62, ww: 0.4, zf: 22, zr: 0, track: 11, clear: 0.6, H: 18.5 }, cam: [74, 15], style: { hlY: 4, tlY: 10 }, inter: { accent: 0x40c8ff },
    icon: SVG('<path d="M4 17c0-2 3-3 7-3h37c4 0 8 1.5 8 3s-4 3-8 3H11c-4 0-7-1-7-3z"/><path d="M22 15l8-12h5l-3 12zM22 19l8 12h5l-3-12zM6 15L3 6h4l5 9z"/>') },
  { id: 'airshow', v5: true, cat: '하늘', kind: 'plane', badge: 'J', name: '블루 스톰', cls: '에어쇼 제트기', engine: '애프터버너 터보팬', hp: 0, torque: 0, mass: 7200, drive: '제트 추진', top: 1100, z100: '—',
    desc: '빠르고 날렵한 에어쇼 제트기. 꼬리에서 불꽃이 나와요. 공항 활주로에서 이륙', gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 1, curve: 'na',
    wing: 30, thrust: 78000, vmax: 210, agility: 1.55, vauth: 38, collK: 1.2, wheelR: 0.3, sound: { type: 'turbine' }, paints: ['#1f5fb0', '#c8102e', '#f2f2f2', '#121314', '#f2b400'], metal: 0.35,
    shape: { L: 13.4, W: 9.4, wr: 0.3, ww: 0.2, zf: 4.2, zr: -1.0, track: 2.6, clear: 0.3, H: 4.4 }, cam: [19, 4.6], style: { hlY: 1.2, tlY: 2 }, inter: { accent: 0x40c8ff },
    icon: SVG('<path d="M2 17l14-3h30l12 3-12 3H16z"/><path d="M24 15l12-11h4l-6 11zM24 19l12 11h4l-6-11zM46 14l6-8h3l-3 8z"/>') },
  { id: 'haul', v5: true, cat: '공사', tags: ['초대형'], kind: 'truck', badge: 'T', name: '타이탄 X', cls: '초대형 광산 덤프트럭', engine: '78L V16 디젤', hp: 3500, torque: 15000, mass: 230000, drive: 'RWD', top: 64, z100: '—',
    desc: '바퀴 하나가 4m! 키 7.6m의 광산용 초대형 덤프트럭. 계단을 올라가야 운전석이에요', gears: [5.2, 3.3, 2.25, 1.6, 1.2, 0.92, 0.72], final: 30, redline: 1900, idle: 650, grip: 0.95, cgz: -0.4, hcg: 3.1, curve: 'turbo', maxSteer: 0.55,
    susp: { sag: 0.16, travel: 0.26 }, airbrake: true, dump: true, sound: { type: 'diesel', cyl: 16, rough: 0.6, formant: 0.24, turbo: 0.7, pops: 0, sc: 0 }, paints: ['#f2b400', '#e8e8e8', '#c8102e', '#2b2d31'], metal: 0.2,
    shape: { L: 15.2, W: 9.8, wr: 2.0, ww: 1.4, zf: 4.6, zr: -2.9, track: 7.2, clear: 1.2, H: 7.6 }, style: { hlY: 4.8, tlY: 3.2 }, inter: { accent: 0xffb020 },
    icon: SVG(`<path d="M2 6h34l-2 13H6z"/><path d="M38 9h12l6 8v4H36z"/>${W2(13, 46, 26, 7)}`) },
  { id: 'double', v5: true, cat: '일상', tags: ['초대형'], kind: 'truck', badge: 'D', name: '시티 더블데커', cls: '2층 시티투어 버스', engine: '9L 직렬6 디젤', hp: 330, torque: 1500, mass: 14500, drive: 'RWD', top: 90, z100: 38,
    desc: '위층 맨 앞자리가 명당! 시티투어 2층 버스', gears: [4.7, 2.8, 1.8, 1.3, 1.0, 0.8], final: 5.4, redline: 2300, idle: 600, grip: 0.92, cgz: -0.2, hcg: 1.75, curve: 'turbo', maxSteer: 0.62, governor: 90,
    susp: { sag: 0.12, travel: 0.15 }, airbrake: true, sound: { type: 'diesel', cyl: 6, rough: 0.7, formant: 0.42, turbo: 0.55, pops: 0, sc: 0 }, paints: ['#c8102e', '#1f5fb0', '#2e7d32', '#1d1f22', '#f2b400'], metal: 0.2,
    shape: { L: 11.4, W: 2.55, wr: 0.52, ww: 0.3, zf: 3.7, zr: -2.6, track: 2.1, clear: 0.32, H: 4.32 }, style: { hlY: 0.8, tlY: 0.95 }, inter: { accent: 0xff9020 },
    icon: SVG(`<path d="M3 4h50c2 0 4 2 4 4v16H3z"/><path d="M6 7h8v5H6zM16 7h8v5h-8zM26 7h8v5h-8zM36 7h8v5h-8zM46 7h8v5h-8zM6 14h8v5H6zM16 14h8v5h-8zM26 14h8v5h-8zM36 14h8v5h-8zM46 14h8v5h-8z" fill="#0b0c0f" opacity=".55"/>${W2(13, 45)}`) },
  { id: 'camper', v5: true, cat: '일상', tags: ['초대형'], kind: 'truck', badge: 'R', name: '노마드 하우스', cls: '대형 캠핑카', engine: '6.8L V10 가솔린', hp: 360, torque: 640, mass: 9500, drive: 'RWD', top: 125, z100: 19,
    desc: '침대·주방·화장실까지 있는 움직이는 집. 뒤에는 자전거 2대', gears: [4.2, 2.6, 1.6, 1.15, 0.85, 0.67], final: 4.3, redline: 4600, idle: 650, grip: 0.95, cgz: -0.2, hcg: 1.35, curve: 'na', maxSteer: 0.6,
    susp: { sag: 0.12, travel: 0.15 }, sound: { type: 'v8', cyl: 10, rough: 0.35, formant: 0.7, turbo: 0, pops: 0, sc: 0 }, paints: ['#1b3a6b', '#8c1d22', '#2e6b3a', '#8a5a2b', '#3a3d42'], metal: 0.15,
    shape: { L: 9.8, W: 2.55, wr: 0.5, ww: 0.28, zf: 3.15, zr: -2.45, track: 2.06, clear: 0.28, H: 3.78 }, style: { hlY: 0.9, tlY: 1.0 }, inter: { accent: 0x40c8ff },
    icon: SVG(`<path d="M3 6h44c4 0 9 6 10 11v7H3z"/><path d="M47 9h3l4 6h-7zM8 10h10v6H8zM24 10h14v6H24z" fill="#0b0c0f" opacity=".55"/>${W2(12, 46)}`) },
  { id: 'academy', v5: true, cat: '공공', tags: ['초대형'], kind: 'truck', badge: 'S', name: '해피 학원차', cls: '어린이 통학 승합차', engine: '2.5L 직렬4 디젤', hp: 175, torque: 441, mass: 3300, drive: 'RWD', top: 140, z100: 14,
    desc: '노란 차체, 지붕의 "어린이 보호차량" 표시등, 멈추면 펼쳐지는 정지 표지판', gears: [4.4, 2.6, 1.6, 1.25, 1.0, 0.78], final: 3.9, redline: 4200, idle: 750, grip: 0.95, cgz: -0.1, hcg: 0.95, curve: 'turbo', maxSteer: 0.62,
    susp: { sag: 0.1, travel: 0.14 }, sound: { type: 'diesel', cyl: 4, rough: 0.6, formant: 0.6, turbo: 0.55, pops: 0, sc: 0 }, paints: ['#f5c400', '#ffd52e'], metal: 0.2,
    shape: { L: 5.95, W: 2.02, wr: 0.36, ww: 0.24, zf: 1.95, zr: -1.6, track: 1.72, clear: 0.2, H: 2.42 }, style: { hlY: 0.92, tlY: 1.0 }, inter: { accent: 0xffd000 },
    icon: SVG(`<path d="M4 9c0-3 2-5 5-5h32c4 0 9 6 13 11v9H4z"/><path d="M20 1h12v3H20z"/><path d="M9 8h7v6H9zM19 8h7v6h-7zM29 8h7v6h-7zM40 8h5l6 7h-11z" fill="#0b0c0f" opacity=".55"/>${W2(14, 45)}`) },
  // ---- the very small
  { id: 'kickboard', v5: true, cat: '이륜', tags: ['미니'], kind: 'bike', badge: 'K', name: '줌 킥보드', cls: '전동 킥보드', engine: '350W 허브 모터', hp: 0.5, torque: 3.5, mass: 95, drive: 'FWD', top: 25, z100: '—', ev: true,
    desc: '서서 타는 전동 킥보드. 작지만 골목에서 제일 빨라요', gears: [1], final: 5, redline: 3100, idle: 0, grip: 1.0, cgz: 0, hcg: 0.95, curve: 'na', maxSteer: 0.42, susp: { sag: 0.015, travel: 0.02 },
    sound: { type: 'ev' }, paints: ['#1fb5a8', '#1d1f22', '#f2f2f2', '#ff6a00', '#c8102e'], metal: 0.2,
    shape: { L: 1.16, W: 0.5, wr: 0.11, ww: 0.06, zf: 0.43, zr: -0.43, track: 0.22, clear: 0.06, H: 1.8 }, cam: [3.6, 1.9], style: { hlY: 0.9, tlY: 0.2 }, inter: { accent: 0x1fb5a8 },
    icon: SVG('<circle cx="12" cy="26" r="5"/><circle cx="48" cy="26" r="5"/><path d="M12 25h36M46 25L40 4M34 4h12"/>', true) },
  { id: 'skate', v5: true, cat: '이륜', tags: ['미니'], kind: 'bike', badge: 'S', name: '보드 일렉트릭', cls: '전동 스케이트보드', engine: '듀얼 1000W 벨트 모터', hp: 2.6, torque: 10, mass: 80, drive: 'RWD', top: 30, z100: '—', ev: true,
    desc: '리모컨으로 달리는 전동 스케이트보드. 몸을 기울여 커브를 타요', gears: [1], final: 1, redline: 1650, idle: 0, grip: 0.95, cgz: 0, hcg: 0.95, curve: 'na', maxSteer: 0.3, susp: { sag: 0.006, travel: 0.01 },
    sound: { type: 'ev' }, paints: ['#ff6a00', '#1f8fff', '#18c964', '#e85d9a', '#f5d90a', '#1d1f22'], metal: 0.1,
    shape: { L: 0.96, W: 0.3, wr: 0.05, ww: 0.05, zf: 0.3, zr: -0.3, track: 0.19, clear: 0.05, H: 1.78 }, cam: [3.4, 1.8], style: { hlY: 0.1, tlY: 0.1 }, inter: { accent: 0xff6a00 },
    icon: SVG('<path d="M6 21c3 3 45 3 48 0" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="15" cy="27" r="3.5"/><circle cx="45" cy="27" r="3.5"/>') },
  { id: 'golf', v5: true, cat: '일상', tags: ['미니'], kind: 'kart', badge: 'G', name: '그린 버디', cls: '골프 카트', engine: '48V 전기 모터', hp: 6, torque: 30, mass: 520, drive: 'RWD', top: 28, z100: '—', ev: true,
    desc: '골프백 2개를 싣고 잔디밭을 달리는 조용한 전기 카트', gears: [1], final: 12, redline: 3900, idle: 0, grip: 0.95, cgz: 0, hcg: 0.6, curve: 'na', maxSteer: 0.62, susp: { sag: 0.05, travel: 0.07 },
    sound: { type: 'ev' }, paints: ['#f2f2f2', '#1f3f2a', '#c8102e', '#1b3a6b', '#e8d9b0'], metal: 0.15,
    shape: { L: 2.5, W: 1.22, wr: 0.23, ww: 0.18, zf: 0.82, zr: -0.82, track: 0.98, clear: 0.12, H: 1.86 }, style: { hlY: 0.6, tlY: 0.62 }, inter: { accent: 0x40ff90 },
    icon: SVG(`<path d="M8 4h40v2H8z"/><path d="M10 6h2v12h-2zM44 6h2v12h-2z"/><path d="M6 17h46v6H6z"/><path d="M8 14h12v4H8z"/>${W2(14, 44, 26, 4)}`) },
  { id: 'kidcar', v5: true, cat: '스포츠', tags: ['미니'], kind: 'kart', badge: 'k', name: '꼬마 로드스터', cls: '어린이 전동차', engine: '12V 모터 2개', hp: 0.6, torque: 4, mass: 62, drive: 'RWD', top: 14, z100: '—', ev: true,
    desc: '진짜 같은 미니 스포츠카에 꼬마 운전자가 타요. 느리지만 귀여움 최고', gears: [1], final: 3.8, redline: 1200, idle: 0, grip: 0.85, cgz: 0, hcg: 0.28, curve: 'na', maxSteer: 0.55, susp: { sag: 0.012, travel: 0.02 },
    sound: { type: 'ev' }, paints: ['#e0102a', '#ff7eb6', '#1f8fff', '#f5d90a', '#f2f2f2', '#18c964'], metal: 0.15,
    shape: { L: 1.24, W: 0.72, wr: 0.12, ww: 0.08, zf: 0.38, zr: -0.38, track: 0.6, clear: 0.05, H: 0.82 }, cam: [2.7, 1.25], style: { hlY: 0.25, tlY: 0.27 }, inter: { accent: 0xff7eb6 },
    icon: SVG(`<path d="M6 19c2-5 8-7 14-7h8l6-5h6l4 5c6 0 10 2 11 7v4H6z"/>${W2(15, 44, 25, 4.5)}`) },
  { id: 'drone', v5: true, cat: '하늘', tags: ['미니'], kind: 'heli', badge: 'Q', name: '스카이 아이', cls: '촬영용 미니 드론', engine: '브러시리스 모터 4개', hp: 0.3, torque: 0, mass: 1.2, drive: '프로펠러 4개', top: 70, z100: '—',
    desc: '손바닥만 한 드론. 1인칭으로 바꾸면 드론 카메라 화면이 돼요', gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 0.1, curve: 'na',
    heliK: { climb: 5, sink: 4, tilt: 0.45, yaw: 1.7, coll: 0.35 }, sound: { type: 'drone' }, paints: ['#e8e8e8', '#1d1f22', '#c8102e', '#f2b400'], metal: 0.2,
    shape: { L: 0.46, W: 0.46, wr: 0.02, ww: 0.02, zf: 0.1, zr: -0.1, track: 0.3, clear: 0.04, H: 0.16 }, cam: [2.6, 0.85], style: { hlY: 0.05, tlY: 0.05 }, inter: { accent: 0x40ff90 },
    icon: SVG('<path d="M18 16h24v5H18z"/><path d="M18 17L8 10M42 17l10-7M18 20L8 27M42 20l10 7" stroke="currentColor" stroke-width="2.4"/><path d="M1 9h14M45 9h14M1 28h14M45 28h14" stroke="currentColor" stroke-width="2.2"/>') },
  { id: 'kayak', v5: true, cat: '바다', tags: ['미니'], kind: 'boat', badge: 'Y', name: '리버 패들', cls: '1인용 카약', engine: '사람 팔 힘 (노)', hp: 0.3, torque: 0, mass: 110, drive: '양날 노', top: 11, z100: '—',
    desc: '노를 저어 나아가는 카약. 조용한 강과 호수에서 출발해요', gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 0.3, curve: 'na',
    thrust: 300, disp: true, turn: 1.1, sound: { type: 'none' }, paints: ['#ff6a00', '#f5d90a', '#18c964', '#1f8fff', '#c8102e'], metal: 0.1,
    shape: { L: 3.7, W: 0.72, wr: 0.32, ww: 0.1, zf: 1, zr: -1, track: 0.6, clear: 0, H: 1.15 }, float: [0.06, 0.06], draft: 0.22, cam: [6.2, 2.3], style: { hlY: 0.3, tlY: 0.3 }, inter: { accent: 0xff6a00 },
    icon: SVG('<path d="M2 21c10-5 46-5 56 0-10 4-46 4-56 0z"/><circle cx="30" cy="10" r="3"/><path d="M30 13v6M14 4l32 20" stroke="currentColor" stroke-width="2.4"/>') },
];
export function buildExtra5(spec, opt = {}) {
  return ({ cruise: buildCruise, cargo: buildCargo, jumbo: buildJumbo, airshow: buildJet, haul: buildHaul, double: buildDouble, camper: buildCamper, academy: buildAcademy, kickboard: buildKick, skate: buildSkate, golf: buildGolf, kidcar: buildKidCar, drone: buildDrone, kayak: buildKayak })[spec.id](spec, opt);
}


// ------------------------------------------------------------------ shared ship parts
function texRep(t, rx, ry) { t.repeat.set(rx, ry); return t; }
function winMat(dayT, nightT, col = 0xffd9a0, o = {}) { return std({ map: dayT, emissive: col, emissiveMap: nightT, emissiveIntensity: 0, roughness: 0.4, metalness: 0.05, ...o }); }
// strip of railing following a list of deck-edge points
function railAlong(pts, h, mat) { const pos = [], uv = [], idx = []; let L = 0; pts.forEach((p, i) => { if (i) L += p.distanceTo(pts[i - 1]); pos.push(p.x, p.y, p.z, p.x, p.y + h, p.z); uv.push(L / 1.6, 0, L / 1.6, 1); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return new THREE.Mesh(g, mat); }
function lifeboatGeo(L = 6.8) { const h = loft([[-L / 2, 0.5, -0.5, 0.45, 3], [-L * 0.35, 1.15, -0.85, 0.5, 3], [L * 0.3, 1.2, -0.85, 0.5, 3], [L / 2, 0.35, -0.3, 0.55, 3]]); const c = loft([[-L * 0.45, 0.5, 0.4, 0.9, 3], [-L * 0.32, 1.05, 0.4, 1.45, 2.6], [L * 0.28, 1.05, 0.4, 1.45, 2.6], [L * 0.44, 0.4, 0.4, 0.95, 3]]);
  return mergeGeometries([vc(h.patch(0, 1, 0, 1, 14, 16), 0xff6a10), vc(c.patch(0, 1, 0, 1, 12, 14), 0xf2f2f0), vc(new THREE.BoxGeometry(0.9, 0.06, 0.5).translate(0, 1.5, L * 0.1), 0x1b1d20)]); }
function anchorG(x, y, z, s) { return [vc(at(new THREE.CylinderGeometry(0.75, 0.75, 0.25, 16), x, y, z, 0, 0, Math.PI / 2), 0x1b1d20), vc(at(new THREE.BoxGeometry(0.2, 1.8, 0.35), x + s * 0.12, y - 1.0, z), 0x2a2c30), vc(at(new THREE.BoxGeometry(0.2, 0.3, 1.4), x + s * 0.12, y - 1.9, z), 0x2a2c30)]; }
function shipStand(zs, y0, yb, w) { const g = new THREE.Group(); const m = std({ color: 0x3d4148, roughness: 0.85 }), pad = std({ color: 0x23262b, roughness: 0.6 }); for (const z of zs) { const b = box(w, yb - y0, 3, m); b.position.set(0, (y0 + yb) / 2, z); g.add(b); const p = box(w * 0.7, 0.2, 2.6, pad); p.position.set(0, yb - 0.1, z); g.add(p); } return g; }
function shipBridgeInter(eye, steer, cl) { return interStub(eye, { steer, cluster: cl, accent: std({ emissive: 0x40c8ff }) }); }

// ------------------------------------------------------------------ CRUISE SHIP
function buildCruise(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.6, roughness: 0.32, metalness: 0.1 });
  const capM = std({ color: 0xdfe2e4, roughness: 0.55 }), antifoul = std({ color: 0x7a1b17, roughness: 0.7 }), lampGroups = [];
  // hull (red antifouling below the waterline, painted topsides above)
  const hull = hullGeo([[-47.6, 6.4, 2.4, 8.9, 1.5], [-45.5, 7.2, -0.8, 8.8, 2.2], [-41, 7.5, -3.4, 8.6, 2.6], [-20, 7.58, -4.2, 8.5, 2.6], [18, 7.58, -4.2, 8.6, 2.6], [30, 7.3, -4.1, 8.95, 2.6], [38, 6.0, -3.8, 9.5, 2.6], [44, 3.6, -3.0, 10.0, 2.2], [47.8, 0.35, -0.8, 10.4, 0.3]], 140, [0.3, 1.1]);
  const hm = new THREE.Mesh(hull.g, bandPaint(paint, [[-99, 0.3, [0.42, 0.08, 0.07]], [0.3, 1.1, [0.03, 0.03, 0.035]]])); hm.castShadow = true; hm.receiveShadow = true; body.add(hm);
  // portholes and lower windows along the topsides
  const pd = winMat(texRep(portholeTex(false), 17, 1), texRep(portholeTex(true), 17, 1), 0xffd9a0, { transparent: true, alphaTest: 0.5 }); pd.map.wrapS = pd.emissiveMap.wrapS = THREE.RepeatWrapping;
  for (const s of [1, -1]) for (const y of [4.0, 6.4]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(68, 0.9), pd); p.position.set(s * 7.6, y, -6); p.rotation.y = s * Math.PI / 2; body.add(p); }
  // hull name at the bow
  const nameT = textTex([['OCEAN QUEEN', 72, '#14284e', 0.55]], { w: 1024, h: 128, bg: 'rgba(0,0,0,0)' }); const nameM = std({ map: nameT, transparent: true, alphaTest: 0.4, roughness: 0.4 });
  { const z = 36, w = hull.W(z), dw = hull.W(z + 1) - w, l = Math.hypot(dw, 1); for (const sg of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), nameM); const nx = sg / l, nz = -dw / l; p.position.set(sg * w + nx * 0.06, 7.6, z + nz * 0.06); p.rotation.y = Math.atan2(sg, -dw); body.add(p); } }
  // superstructure: stacked decks (rounded fronts), balcony cabins, promenade, bridge and the sun deck
  const T = { balc: winMat(texRep(balconyTex(false), 1 / 16, 1 / 2.8), texRep(balconyTex(true), 1 / 16, 1 / 2.8)), prom: winMat(texRep(bandTex('prom', false), 1 / 12, 1 / 3), texRep(bandTex('prom', true), 1 / 12, 1 / 3)),
    bridge: winMat(texRep(bandTex('bridge', false), 1 / 16, 1 / 2.8), texRep(bandTex('bridge', true), 1 / 16, 1 / 2.8), 0x8ad0ff), win: winMat(texRep(bandTex('win', false), 1 / 12, 1 / 2.5), texRep(bandTex('win', true), 1 / 12, 1 / 2.5)) };
  const decks = [[8.5, 3.0, 7.3, -41, 33, 7, 2.5, 'prom'], [11.5, 2.8, 7.62, -43.6, 31.6, 7.4, 2.5, 'balc'], [14.3, 2.8, 7.62, -43.6, 30.6, 7.4, 2.5, 'balc'], [17.1, 2.8, 7.62, -42.2, 29.6, 7.2, 2.5, 'balc'], [19.9, 2.8, 7.42, -39.2, 28.3, 6.6, 2.5, 'bridge'], [22.7, 2.5, 6.0, -31, 13, 3, 2, 'win']];
  const byKind = {}, caps = []; for (const [y0, h, w, zr, zf, rf, rr, k] of decks) { const [c, wl] = prismParts(prism(planShape(w * 2, zr, zf, rf, rr), y0, h, 8)); caps.push(c); (byKind[k] = byKind[k] || []).push(wl); }
  { const m = new THREE.Mesh(mergeGeometries(caps), capM); m.castShadow = true; m.receiveShadow = true; body.add(m); }
  for (const k in byKind) { const m = new THREE.Mesh(mergeGeometries(byKind[k]), T[k]); m.castShadow = true; m.receiveShadow = true; body.add(m); }
  // deck railings (white bars) around each deck top
  const railM = std({ map: texRep(railTex(), 1, 1), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 }); railM.map.wrapS = THREE.RepeatWrapping; railM.map.repeat.set(1 / 1.6, 1);
  const rails = []; for (const [y0, h, w, zr, zf, rf, rr] of decks) rails.push(stripG(planShape(w * 2, zr, zf, rf, rr), y0 + h, 1.05, 8, 0.15)); body.add(new THREE.Mesh(mergeGeometries(rails), railM));
  // bridge wings with dark glass
  const wingG = []; for (const s of [1, -1]) { wingG.push(BX(2.3, 2.8, 3.4, s * 8.55, 21.3, 26.6, 0xf2f2f0)); wingG.push(BX(2.32, 1.1, 0.05, s * 8.55, 21.9, 28.32, 0x101820)); wingG.push(BX(0.05, 1.1, 3.0, s * 9.71, 21.9, 26.6, 0x101820)); }
  // funnel: company colours, emblem, black top
  const funT = canvasTex(1024, 256, (x, w, h) => { x.fillStyle = '#f4f4f2'; x.fillRect(0, 0, w, h); x.fillStyle = '#14284e'; x.fillRect(0, 0, w, h * 0.78); x.fillStyle = '#111'; x.fillRect(0, 0, w, h * 0.12); for (const cx of [w * 0.25, w * 0.75]) { x.beginPath(); x.arc(cx, h * 0.45, h * 0.2, 0, Math.PI * 2); x.fillStyle = '#e8b400'; x.fill(); x.fillStyle = '#14284e'; x.font = `900 ${h * 0.22}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('OQ', cx, h * 0.46); } });
  funT.repeat.set(-1 / 24, 1 / 6.6); const fun = new THREE.Mesh(prism(planShape(5.2, -26.5, -16.5, 2.6, 2.6), 25.2, 6.6, 10), [std({ color: 0x121314, roughness: 0.7 }), std({ map: funT, roughness: 0.35, metalness: 0.1 })]); fun.castShadow = true; body.add(fun);
  const det = []; for (const [x, z] of [[0.9, -23], [-0.9, -23], [0, -20.6]]) det.push(CY(0.42, 0.42, 1.4, 12, x, 32.4, z, 0x1b1d20));
  // mast, radar scanners, satcom domes, horn
  det.push(CY(0.2, 0.28, 6.5, 10, 0, 28.4, 21, 0xf2f2f0), BX(4.2, 0.18, 0.18, 0, 30.4, 21, 0xf2f2f0), BX(2.6, 0.12, 0.12, 0, 31.4, 21, 0xf2f2f0));
  for (const s of [1, -1]) det.push(vc(at(new THREE.SphereGeometry(0.85, 16, 10), s * 3.2, 26.2, 18.5), 0xf4f4f4), CY(0.5, 0.6, 0.9, 12, s * 3.2, 25.6, 18.5, 0xf4f4f4));
  const radar = []; for (const [y, L] of [[30.75, 4.2], [31.75, 3.2]]) { const g = new THREE.Group(); g.position.set(0, y, 21); const bar = box(L, 0.22, 0.32, std({ color: 0x2a2c30, roughness: 0.5 })); g.add(bar); body.add(g); radar.push(g); }
  // sun deck, pools, slides, loungers, umbrellas
  const teak = std({ map: texRep(teakTex(), 1 / 4, 1 / 4), roughness: 0.75 }); teak.map.wrapS = teak.map.wrapT = THREE.RepeatWrapping;
  const teakG = []; for (const [w, z0, z1, y] of [[13.4, 13.2, 27.6, 22.715], [13.4, -38.8, -31.2, 22.715], [11.6, -30.6, 12.6, 25.215]]) teakG.push(at(new THREE.PlaneGeometry(w, z1 - z0), 0, y, (z0 + z1) / 2, -Math.PI / 2));
  body.add(new THREE.Mesh(mergeGeometries(teakG), teak));
  const water = std({ color: 0x2bb7e8, emissive: 0x0a6a9a, emissiveIntensity: 0.35, roughness: 0.05, metalness: 0.1 }); const pools = [];
  for (const [x, z, w, d, y] of [[0, 18.6, 6.4, 7, 22.74], [0, -35, 5.2, 4.6, 22.74], [3.6, -4, 3.2, 3.2, 25.24]]) { pools.push(at(new THREE.PlaneGeometry(w, d), x, y, z, -Math.PI / 2)); det.push(BX(w + 0.6, 0.35, 0.3, x, y, z - d / 2 - 0.15, 0x6ec6e6), BX(w + 0.6, 0.35, 0.3, x, y, z + d / 2 + 0.15, 0x6ec6e6), BX(0.3, 0.35, d, x - w / 2 - 0.15, y, z, 0x6ec6e6), BX(0.3, 0.35, d, x + w / 2 + 0.15, y, z, 0x6ec6e6)); }
  body.add(new THREE.Mesh(mergeGeometries(pools), water));
  for (const [x, z] of [[-4.2, -36.5], [-4.2, -33.4]]) det.push(CY(1.2, 1.2, 0.5, 18, x, 22.95, z, 0x6ec6e6));
  // twin water slides spiralling down from the slide tower
  det.push(BX(2.4, 5.2, 2.4, 4.6, 27.8, -28.4, 0xf2f2f0), BX(2.8, 0.2, 2.8, 4.6, 30.5, -28.4, 0xd8dadc));
  const slideM = std({ color: 0xffd21f, roughness: 0.25, metalness: 0.05 }), slideM2 = std({ color: 0x1f8fff, roughness: 0.25, metalness: 0.05 });
  for (const [col, ph, r] of [[slideM, 0, 2.6], [slideM2, Math.PI, 3.3]]) { const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60; const a = ph + t * Math.PI * 3.2; pts.push(new THREE.Vector3(4.6 + Math.cos(a) * r, 30.2 - t * 7.0, -28.4 + Math.sin(a) * r - t * 6.5)); } const tb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.45, 10), col); tb.castShadow = true; body.add(tb); }
  for (let i = 0; i < 18; i++) { const x = -4.6 + (i % 6) * 1.85, z = (i < 6 ? 14.2 : i < 12 ? 24.4 : -32) + 0; det.push(BX(0.62, 0.12, 1.75, x, 22.95, z + (i % 2) * 0.1, 0xf2f2f0), BX(0.62, 0.5, 0.1, x, 23.15, z - 0.86, 0xf2f2f0)); }
  for (let i = 0; i < 10; i++) { const x = -4.4 + (i % 5) * 2.2, z = i < 5 ? -26 : 6; det.push(BX(0.62, 0.12, 1.75, x, 25.45, z, 0xf2f2f0)); if (i % 2 === 0) { det.push(CY(0.03, 0.03, 2.2, 6, x + 0.9, 26.3, z, 0xdddddd), vc(at(new THREE.ConeGeometry(1.3, 0.55, 12), x + 0.9, 27.4, z), i % 4 ? 0x1f5fb0 : 0xffffff)); } }
  // sports court on the sun deck
  const court = new THREE.Mesh(new THREE.PlaneGeometry(8, 10), std({ map: canvasTex(256, 320, (x, w, h) => { x.fillStyle = '#2e7d4f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 5; x.strokeRect(14, 14, w - 28, h - 28); x.beginPath(); x.moveTo(14, h / 2); x.lineTo(w - 14, h / 2); x.stroke(); x.beginPath(); x.arc(w / 2, h / 2, 40, 0, Math.PI * 2); x.stroke(); }), roughness: 0.8 }));
  court.rotation.x = -Math.PI / 2; court.position.set(-0.6, 25.23, -16); body.add(court);
  // lifeboats on davits along the promenade
  const lbG = lifeboatGeo(); const lbs = [], dav = [];
  for (const s of [1, -1]) for (let i = 0; i < 8; i++) { const z = -30 + i * 7.3; lbs.push(at(lbG.clone(), s * 8.6, 9.7, z)); for (const dz of [-2.4, 2.4]) { dav.push(BX(1.6, 0.25, 0.25, s * 8.0, 11.3, z + dz, 0xf2f2f0), BX(0.25, 2.1, 0.25, s * 7.35, 10.4, z + dz, 0xf2f2f0)); } }
  const lbm = vcMesh(lbs, { rough: 0.45 }); body.add(lbm); det.push(...dav);
  // bow: anchors, winches, mast; stern flag
  for (const s of [1, -1]) det.push(...anchorG(s * 4.6, 7.4, 41.5, s));
  for (const [x, z] of [[2.2, 38], [-2.2, 38], [2.8, -45], [-2.8, -45]]) det.push(CY(0.55, 0.55, 1.0, 14, x, 9.3, z, 0x2a2c30, 0, Math.PI / 2));
  det.push(CY(0.12, 0.16, 5, 8, 0, 12.2, 44.5, 0xf2f2f0), CY(0.06, 0.06, 4.5, 6, 0, 11.4, -46.2, 0xdddddd));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4, 8, 1), std({ map: canvasTex(128, 80, (x, w, h) => { x.fillStyle = '#14284e'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8b400'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 11 : 26; x.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } x.fill(); }), side: THREE.DoubleSide, roughness: 0.7 }));
  flag.position.set(0, 13.0, -47.35); flag.rotation.y = Math.PI / 2; body.add(flag);
  // bow rail
  const bowPts = s => { const out = []; for (let i = 0; i <= 14; i++) { const z = 33 + i / 14 * 14.6; out.push(new THREE.Vector3(s * hull.W(z) * 0.985, hull.YT(z), z)); } return out; };
  for (const s of [1, -1]) body.add(railAlong(bowPts(s), 1.05, railM));
  // passengers along the rails and on the pool decks
  const ppl = []; let sd = 9; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) { const k = rr(); if (k < 0.45) { const s = rr() < 0.5 ? 1 : -1; ppl.push([s * (5.3 + rr() * 1.2), 22.73, 13.6 + rr() * 13, s > 0 ? Math.PI / 2 : -Math.PI / 2]); } else if (k < 0.75) ppl.push([(rr() - 0.5) * 10, 25.23, -29 + rr() * 40, rr() * 6.28]); else ppl.push([(rr() - 0.5) * 11, 22.73, -38.5 + rr() * 7, Math.PI]); }
  body.add(people(ppl, false, 21));
  // navigation lights: masthead (white), red port / green starboard on the bridge wings, stern light
  const mastL = LIGHT(0xffffff, 1.2), sternL = LIGHT(0xffffff, 0.8), red = emissive(0xff2020, 1.6), green = emissive(0x20ff60, 1.6);
  const ml = box(0.35, 0.35, 0.35, mastL); ml.position.set(0, 31.9, 21.1); body.add(ml); const sl = box(0.4, 0.3, 0.2, sternL); sl.position.set(0, 9.6, -47.5); body.add(sl);
  const pr = box(0.3, 0.3, 0.4, red); pr.position.set(9.75, 22.9, 26.6); body.add(pr); const pg = box(0.3, 0.3, 0.4, green); pg.position.set(-9.75, 22.9, 26.6); body.add(pg);
  lampGroups.push({ g: ml, mats: [mastL], kind: 'head', c: V(0, 31.9, 21.1) }, { g: sl, mats: [sternL], kind: 'tail', c: V(0, 9.6, -47.5) });
  body.add(vcMesh([...wingG, ...det], { rough: 0.5 }));
  // bridge console (first-person view from the bridge)
  const swg = new THREE.Group(); swg.position.set(1.6, 21.25, 27.3); swg.rotation.x = -0.35; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 28), std({ color: 0x6b4a2b, roughness: 0.5 }))); for (let i = 0; i < 8; i++) { const sp = box(0.03, 0.78, 0.03, std({ color: 0x6b4a2b })); sp.rotation.z = i * Math.PI / 8; swg.add(sp); }
  const cons = box(6, 1.1, 0.8, std({ color: 0x1c1f23, roughness: 0.6 })); cons.position.set(0, 20.45, 27.6); body.add(cons); const cl = canvasScreen(512, 200);
  const stand = shipStand([-30, -10, 10, 30], -spec.shape.wr, -4.2, 6); body.add(stand);
  const winMats = Object.values(T).concat([pd]); let rt = 0;
  const extra = { stand, inter: shipBridgeInter(V(1.6, 22.0, 26.6), swg, cl), animate(v, dt, fp, night) {
    boatAnim(root, v); swg.rotation.z = (v.steer || 0) * 2.2; rt += dt; radar[0].rotation.y = rt * 2.4; radar[1].rotation.y = -rt * 1.7;
    const e = night ? 1.25 : 0; for (const m of winMats) m.emissiveIntensity = e; red.emissiveIntensity = green.emissiveIntensity = night ? 3 : 1.2; water.emissiveIntensity = night ? 1.2 : 0.35;
  } };
  return finish(spec, { root, body, paint, deform: [], glass: std({ transparent: true, opacity: 0.4 }), lampGroups, lamps: { head: [mastL], tail: [sternL], rev: [] }, extra });
}

// ------------------------------------------------------------------ CONTAINER SHIP
function buildCargo(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.3, roughness: 0.45, metalness: 0.2 });
  const antifoul = std({ color: 0x8a1f1a, roughness: 0.75 }), capM = std({ color: 0x5c6066, roughness: 0.7 }), white = std({ color: 0xf2f2f0, roughness: 0.5 }), lampGroups = [];
  const hull = hullGeo([[-55.8, 7.0, 1.8, 6.4, 1.5], [-53.5, 8.2, -1.6, 6.3, 2.2], [-48, 8.65, -4.0, 6.2, 2.4], [-20, 8.72, -4.6, 6.2, 2.4], [26, 8.72, -4.6, 6.3, 2.4], [38, 8.4, -4.4, 6.7, 2.4], [46, 6.6, -4.0, 7.4, 2.4], [52, 3.6, -3.4, 8.2, 2.0], [56.2, 0.35, -1.6, 8.6, 0.3]], 150, [0.4, 1.7, 2.1]);
  const hm = new THREE.Mesh(hull.g, bandPaint(paint, [[-99, 0.4, [0.45, 0.09, 0.07]], [1.7, 2.1, [0.85, 0.85, 0.85]]])); hm.castShadow = true; hm.receiveShadow = true; body.add(hm);
  const nameT = textTex([['BLUE OCEAN EXPRESS', 64, '#ffffff', 0.55]], { w: 1024, h: 128, bg: 'rgba(0,0,0,0)' }); const nameM = std({ map: nameT, transparent: true, alphaTest: 0.4 });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(16, 2), nameM); p.position.set(s * 8.75, 4.4, 8); p.rotation.y = s * Math.PI / 2; body.add(p); }
  // hatch covers and containers (instanced, random company colours, corrugated)
  const det = []; for (let b = 0; b < 7; b++) det.push(BX(16.2, 0.5, 12.2, 0, 6.45, -30 + b * 12.8, 0x4f555c));
  const COLS = [0xb7312c, 0x1f5fb0, 0x2e7d4f, 0xe07a2e, 0x8d99ae, 0xe8e8e8, 0x6b3a2a, 0x1f8a8a, 0xc9a227, 0x3a3d42, 0x8c1d6a];
  const cg = new THREE.BoxGeometry(2.42, 2.58, 12.1); const ct = containerTex(); const cmat = std({ map: ct, roughness: 0.6, metalness: 0.25 });
  let sd = 77; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); const slots = [];
  for (let b = 0; b < 7; b++) { const tiers = b === 0 ? 3 : 3 + ((r() * 3) | 0); for (let c = 0; c < 6; c++) { const top = tiers - (c === 0 || c === 5 ? 1 : 0); for (let t = 0; t < top; t++) slots.push([-6.15 + c * 2.46, 6.7 + 1.29 + t * 2.6, -30 + b * 12.8]); } }
  const inst = new THREE.InstancedMesh(cg, cmat, slots.length); const m4 = new THREE.Matrix4(), col = new THREE.Color(); slots.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); inst.setMatrixAt(i, m4); inst.setColorAt(i, col.setHex(COLS[(r() * COLS.length) | 0])); });
  inst.castShadow = true; inst.receiveShadow = true; inst.computeBoundingSphere(); body.add(inst);
  // lashing bridges between bays, forecastle breakwater, mooring gear
  for (let b = 0; b < 6; b++) det.push(BX(16, 2.6, 0.5, 0, 7.9, -23.6 + b * 12.8, 0x8a9096));
  det.push(BX(16.8, 3.2, 0.5, 0, 8.2, 36.5, 0xb03030)); for (const x of [-5, 0, 5]) det.push(BX(0.3, 3, 1.6, x, 8.1, 35.6, 0xb03030));
  for (const [x, z] of [[2.6, 44], [-2.6, 44], [3, -52], [-3, -52], [3.4, 40], [-3.4, 40]]) det.push(CY(0.6, 0.6, 1.1, 14, x, 7.3, z, 0x2a2c30, 0, Math.PI / 2));
  for (const s of [1, -1]) det.push(...anchorG(s * 5.2, 5.4, 49.5, s));
  // accommodation block and bridge at the stern
  const accT = winMat(texRep(bandTex('win', false), 1 / 12, 1 / 2.6), texRep(bandTex('win', true), 1 / 12, 1 / 2.6));
  const acc = new THREE.Mesh(prism(planShape(14, -50.5, -40.5, 1.2, 1.2), 6.4, 15.6, 4), [white, accT]); acc.castShadow = true; body.add(acc);
  const brT = winMat(texRep(bandTex('bridge', false), 1 / 16, 1 / 2.6), texRep(bandTex('bridge', true), 1 / 16, 1 / 2.6), 0x8ad0ff);
  const br = new THREE.Mesh(prism(planShape(19.4, -48.5, -41.2, 0.6, 0.6), 22.0, 2.6, 4), [white, brT]); br.castShadow = true; body.add(br);
  det.push(BX(19.8, 0.25, 7.6, 0, 24.75, -44.8, 0xe0e0de)); for (let i = 0; i < 5; i++) det.push(BX(14, 0.2, 0.2, 0, 9.1 + i * 2.6, -40.42, 0xd0d0ce));
  // funnel with company band, mast and radars
  const fT = canvasTex(512, 256, (x, w, h) => { x.fillStyle = '#f2f2f0'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d3f7a'; x.fillRect(0, h * 0.25, w, h * 0.45); x.fillStyle = '#fff'; x.font = `900 ${h * 0.3}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BOX', w * 0.25, h * 0.48); x.fillText('BOX', w * 0.75, h * 0.48); x.fillStyle = '#111'; x.fillRect(0, 0, w, h * 0.1); });
  fT.repeat.set(-1 / 17, 1 / 6); const fun = new THREE.Mesh(prism(planShape(4.2, -54.4, -49.6, 1.6, 1.6), 21.6, 6, 8), [std({ color: 0x121314 }), std({ map: fT, roughness: 0.4 })]); fun.castShadow = true; body.add(fun);
  det.push(CY(0.14, 0.2, 6, 8, 0, 27.8, -44, 0xf2f2f0), BX(5, 0.16, 0.16, 0, 29.8, -44, 0xf2f2f0));
  const radar = []; for (const [y, L] of [[30.2, 4.0], [25.4, 3.2]]) { const g = new THREE.Group(); g.position.set(0, y, y > 28 ? -44 : -42.5); g.add(box(L, 0.2, 0.3, std({ color: 0x2a2c30 }))); body.add(g); radar.push(g); }
  // freefall lifeboat on its ramp at the stern
  const lb = vcMesh([at(lifeboatGeo(7.2), 0, 14.6, -52.8, 0.5)], { rough: 0.45 }); body.add(lb); det.push(BX(0.3, 0.3, 8, 2.2, 13.8, -52.6, 0xf2f2f0), BX(0.3, 0.3, 8, -2.2, 13.8, -52.6, 0xf2f2f0));
  const railM = std({ map: texRep(railTex(), 1 / 1.6, 1), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }); railM.map.wrapS = THREE.RepeatWrapping;
  for (const sg of [1, -1]) { const pts = []; for (let i = 0; i <= 40; i++) { const z = -50 + i / 40 * 104; pts.push(new THREE.Vector3(sg * hull.W(z) * 0.99, hull.YT(z), z)); } body.add(railAlong(pts, 1.1, railM)); }
  const mastL = LIGHT(0xffffff, 1.2), sternL = LIGHT(0xffffff, 0.8), red = emissive(0xff2020, 1.6), green = emissive(0x20ff60, 1.6);
  const ml = box(0.35, 0.35, 0.35, mastL); ml.position.set(0, 31, -44); body.add(ml); const sl = box(0.4, 0.3, 0.2, sternL); sl.position.set(0, 7.4, -55.9); body.add(sl);
  const pr = box(0.3, 0.3, 0.4, red); pr.position.set(9.75, 24.2, -42); body.add(pr); const pg = box(0.3, 0.3, 0.4, green); pg.position.set(-9.75, 24.2, -42); body.add(pg);
  const bowL = LIGHT(0xffffff, 1); const bl = box(0.3, 0.3, 0.3, bowL); bl.position.set(0, 12.8, 50); body.add(bl); det.push(CY(0.1, 0.14, 4.5, 8, 0, 10.6, 50, 0xf2f2f0));
  lampGroups.push({ g: ml, mats: [mastL], kind: 'head', c: V(0, 31, -44) }, { g: sl, mats: [sternL], kind: 'tail', c: V(0, 7.4, -55.9) });
  body.add(vcMesh(det, { rough: 0.55, metal: 0.2 }));
  const swg = new THREE.Group(); swg.position.set(1.4, 23.2, -41.6); swg.rotation.x = -0.35; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 28), std({ color: 0x6b4a2b })));
  const cl = canvasScreen(512, 200); const stand = shipStand([-40, -15, 10, 35], -spec.shape.wr, -4.6, 7); body.add(stand);
  const winMats = [accT, brT]; let rt = 0;
  const extra = { stand, inter: shipBridgeInter(V(1.4, 24.0, -41.8), swg, cl), animate(v, dt, fp, night) { boatAnim(root, v); swg.rotation.z = (v.steer || 0) * 2.2; rt += dt; radar[0].rotation.y = rt * 2.2; radar[1].rotation.y = -rt * 1.6; const e = night ? 1.25 : 0; for (const m of winMats) m.emissiveIntensity = e; red.emissiveIntensity = green.emissiveIntensity = night ? 3 : 1.2; } };
  return finish(spec, { root, body, paint, deform: [], glass: std({ transparent: true, opacity: 0.4 }), lampGroups, lamps: { head: [mastL, bowL], tail: [sternL], rev: [] }, extra });
}


// ------------------------------------------------------------------ aircraft parts
// tapered, swept airfoil surface (NACA-style thickness). Horizontal: span along s·x. Vertical: span along +y
function wingGeo({ semi, cr, ct, sweep, dih = 0, th = 0.12, x0 = 0, y0 = 0, z0 = 0, n = 10, m = 12, s = 1, vertical = false }) {
  const foil = (c) => 5 * th * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
  const cs = []; for (let k = 0; k <= m; k++) cs.push((1 - Math.cos(k / m * Math.PI)) / 2);
  const ring = [...cs.map((_, k) => [cs[m - k], 1]), ...cs.slice(1, m).map(c => [c, -1])]; const R = ring.length; const pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const f = i / n, ch = lerp(cr, ct, f), sp = semi * f, le = z0 - Math.tan(sweep) * sp, yy = y0 + Math.tan(dih) * sp;
    for (const [c, sd] of ring) { const t = foil(c) * ch * sd, z = le - c * ch; if (vertical) pos.push(x0 + t, y0 + sp, z); else pos.push(s * (x0 + sp), yy + t, z); } }
  const flip = vertical || s < 0; for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R, c = a + R, d = b + R; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  const tip = pos.length / 3; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < R; j++) { cx += pos[(n * R + j) * 3]; cy += pos[(n * R + j) * 3 + 1]; cz += pos[(n * R + j) * 3 + 2]; } pos.push(cx / R, cy / R, cz / R);
  for (let j = 0; j < R; j++) { const a = n * R + j, b = n * R + (j + 1) % R; if (flip) idx.push(tip, b, a); else idx.push(tip, a, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// where a wing's leading edge sits at a given span (for engines, lights)
const wingLE = (w, span) => ({ z: w.z0 - Math.tan(w.sweep) * span, y: (w.y0 || 0) + Math.tan(w.dih || 0) * span, ch: lerp(w.cr, w.ct, span / w.semi) });
// turbofan nacelle along +z (inlet at the front), fan disc + spinner, exhaust cone
function nacelle(L, R, paint, lipM) {
  const g = new THREE.Group(); const pr = [[R * 0.62, 0], [R * 0.8, L * 0.18], [R * 0.97, L * 0.55], [R, L * 0.86], [R * 0.95, L * 0.97], [R * 0.86, L], [R * 0.8, L * 0.96], [R * 0.79, L * 0.84]].map(([r, y]) => new THREE.Vector2(r, y));
  const lg = new THREE.LatheGeometry(pr, 32); lg.rotateX(Math.PI / 2); const shell = new THREE.Mesh(lg, paint); shell.castShadow = true; g.add(shell);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * 0.89, R * 0.075, 10, 36), lipM); lip.position.z = L * 0.985; g.add(lip);
  const fan = new THREE.Group(); fan.position.z = L * 0.84; g.add(fan); const dark = std({ color: 0x24272b, roughness: 0.45, metalness: 0.7 });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R * 0.79, 32), std({ color: 0x15171a, roughness: 0.6 })); disc.position.z = -0.02; fan.add(disc);
  const bl = []; for (let i = 0; i < 18; i++) { const b = new THREE.BoxGeometry(0.06, R * 0.66, 0.12); b.translate(0, R * 0.42, 0); b.rotateY(0.5); b.rotateZ(i / 18 * Math.PI * 2); bl.push(b); } fan.add(new THREE.Mesh(mergeGeometries(bl), dark));
  const sp = new THREE.Mesh(new THREE.ConeGeometry(R * 0.26, R * 0.5, 20), std({ color: 0xe8e8e8, roughness: 0.3, metalness: 0.4 })); sp.rotation.x = Math.PI / 2; sp.position.z = R * 0.22; fan.add(sp);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(R * 0.5, R * 1.1, 20), std({ color: 0x5a5e63, metalness: 0.8, roughness: 0.35 })); cone.rotation.x = -Math.PI / 2; cone.position.z = -R * 0.45; g.add(cone);
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.6, R * 0.64, 0.25, 28, 1, true), std({ color: 0x2a2c30, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide })); ex.rotation.x = Math.PI / 2; ex.position.z = 0.05; g.add(ex);
  return { g, fan };
}
// gear leg with a bogie of wheels: returns group (pivot at the top of the strut)
function gearLeg(x, z, top, R, axles, track, M, metal) { const g = new THREE.Group(); g.position.set(x, top, z); const L = top - R; const parts = [rodG(V(0, 0, 0), V(0, -L + 0.05, 0), 0.16, 0xb8bcc2, 10)];
  const wheels = []; for (const az of axles) { parts.push(BX(track + 0.3, 0.16, 0.16, 0, -L, az, 0x8a9096)); for (const sx of [1, -1]) { const w = new THREE.Group(); w.position.set(sx * track / 2, -L, az); const tg = tireGeo(R, 0.42, 0.4, 30); w.add(new THREE.Mesh(tg.g, M.tire)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(tg.rimR, tg.rimR, 0.3, 18), metal); hub.rotation.z = Math.PI / 2; w.add(hub); g.add(w); wheels.push(w); } }
  if (axles.length > 1) parts.push(BX(0.2, 0.2, Math.abs(axles[0] - axles[axles.length - 1]) + 0.4, 0, -L, (axles[0] + axles[axles.length - 1]) / 2, 0x8a9096));
  g.add(vcMesh(parts, { rough: 0.4, metal: 0.6 })); return { g, wheels }; }
function livery(w, h, draw) { const t = canvasTex(w, h, draw); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }

// ------------------------------------------------------------------ JUMBO JET (four-engine wide-body)
// the Korean flag drawn to the official construction (3:2, taegeuk = half the height, trigrams on the diagonals), with 대한민국 below
let TGK = null;
function taegukgiTex() { if (TGK) return TGK; const c = document.createElement('canvas'); c.width = 520; c.height = 450; const g = c.getContext('2d');
  const fx = 20, fy = 12, W = 480, H = 320, cx = fx + W / 2, cy = fy + H / 2, D = H / 2, r = D / 2, th = Math.atan2(H, W);
  g.fillStyle = '#ffffff'; g.fillRect(fx, fy, W, H); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; g.strokeRect(fx, fy, W, H);
  g.fillStyle = '#0047a0'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  const ux = Math.cos(th), uy = Math.sin(th); g.fillStyle = '#cd2e3a'; g.beginPath(); g.arc(cx, cy, r, th + Math.PI, th + Math.PI * 2, false);
  g.arc(cx + ux * r / 2, cy + uy * r / 2, r / 2, th, th - Math.PI, true); g.arc(cx - ux * r / 2, cy - uy * r / 2, r / 2, th, th + Math.PI, false); g.closePath(); g.fill();
  const L = D / 2, t = D / 12, gap = D / 24, dist = r + D / 4 + D / 6; g.fillStyle = '#000000';
  const tri = (ang, pat) => { g.save(); g.translate(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist); g.rotate(ang);
    pat.forEach((solid, k) => { const x = -D / 6 + k * (t + gap); if (solid) g.fillRect(x, -L / 2, t, L); else { g.fillRect(x, -L / 2, t, L / 2 - gap / 2); g.fillRect(x, gap / 2, t, L / 2 - gap / 2); } }); g.restore(); };
  tri(th + Math.PI, [1, 1, 1]); tri(th, [0, 0, 0]); tri(-th, [0, 1, 0]); tri(Math.PI - th, [1, 0, 1]); // 건 upper-left, 곤 lower-right, 감 upper-right, 이 lower-left
  g.fillStyle = '#1b2a4a'; g.font = '800 62px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('대한민국', cx, 396);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return (TGK = tx); }
function buildJumbo(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.9, roughness: 0.25, metalness: 0.15 });
  const metal = std({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.3 }), wingM = std({ color: 0xc9cdd2, metalness: 0.35, roughness: 0.38 }), lampGroups = [];
  const Z0 = -28.6, Z1 = 29.6, LEN = Z1 - Z0;
  const fus = loft([[Z0, 0.3, 6.8, 7.4, 2], [-26.2, 0.95, 5.7, 7.65, 2], [-21, 2.0, 4.0, 7.95, 2], [-14, 2.85, 2.6, 8.35, 2], [-8, 3.06, 2.38, 8.48, 2], [18, 3.06, 2.38, 8.48, 2], [22.5, 2.95, 2.45, 8.4, 2], [25.6, 2.55, 2.7, 8.05, 2], [27.6, 1.9, 3.15, 7.55, 2], [28.9, 1.1, 3.75, 6.9, 2], [Z1, 0.3, 4.6, 5.9, 2]]);
  const uz = (z) => (z - Z0) / LEN;
  const skinT = livery(2048, 512, (x, w, h) => { x.fillStyle = '#f6f6f4'; x.fillRect(0, 0, w, h); const X = (z) => uz(z) * w, Y = (v) => (1 - v) * h;
    // window rows (+x side v≈0.305, −x side v≈0.695) with door gaps
    const doors = [24.2, 13.5, 1.5, -12.5]; for (const vc0 of [0.305, 0.695]) { for (let z = -19.5; z < 23.6; z += 0.52) { if (doors.some(d => Math.abs(z - d) < 0.9)) continue; x.fillStyle = '#1a2430'; const xx = X(z), yy = Y(vc0); x.beginPath(); x.ellipse(xx, yy, 3.2, 9, 0, 0, Math.PI * 2); x.fill(); }
      for (const d of doors) { x.strokeStyle = '#9aa0a6'; x.lineWidth = 2; x.strokeRect(X(d) - 9, Y(vc0) - 26 * (vc0 < 0.5 ? 1 : -1) - (vc0 < 0.5 ? 0 : 52), 18, 52); } }
    // cockpit glazing
    x.fillStyle = '#0f1820'; for (const [v0, v1] of [[0.37, 0.43], [0.57, 0.63]]) { x.beginPath(); x.moveTo(X(27.2), Y(v0)); x.lineTo(X(28.3), Y(v0 + 0.01)); x.lineTo(X(28.6), Y(v1)); x.lineTo(X(27.4), Y(v1)); x.fill(); }
    x.fillRect(X(28.35), Y(0.56), X(29.0) - X(28.35), Y(0.44) - Y(0.56));
    // titles: +x side mirrored horizontally, −x side flipped vertically
    x.font = '900 46px sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#1b3a6b';
    x.save(); x.translate(X(16), Y(0.37)); x.scale(-1, 1); x.textAlign = 'center'; x.fillText('SKY JUMBO', 0, 0); x.restore();
    x.save(); x.translate(X(16), Y(0.63)); x.scale(1, -1); x.textAlign = 'center'; x.fillText('SKY JUMBO', 0, 0); x.restore();
    x.font = '700 22px sans-serif'; x.fillStyle = '#333'; x.save(); x.translate(X(-21), Y(0.33)); x.scale(-1, 1); x.textAlign = 'center'; x.fillText('HL7700', 0, 0); x.restore(); x.save(); x.translate(X(-21), Y(0.67)); x.scale(1, -1); x.textAlign = 'center'; x.fillText('HL7700', 0, 0); x.restore();
    // panel lines and a grey belly
    x.fillStyle = 'rgba(0,0,0,.05)'; for (let z = -24; z < 28; z += 2.6) x.fillRect(X(z), 0, 1.5, h); x.fillStyle = '#d9dcdf'; x.fillRect(0, Y(0.1), w, h - Y(0.1)); x.fillRect(0, 0, w, Y(0.9)); });
  const skin = std({ map: skinT, roughness: 0.3, metalness: 0.1 }); const fm = new THREE.Mesh(fus.patch(0, 1, 0, 1, 160, 56), skin); fm.castShadow = true; body.add(fm);
  // 태극기 with 대한민국 written small underneath, on both sides just behind the cockpit (below the window line)
  { const tex = taegukgiTex(); for (const [a0, a1, side] of [[0.175, 0.292, 1], [0.708, 0.825, -1]]) { const t = tex.clone(); t.needsUpdate = true; if (side > 0) { t.repeat.x = -1; t.offset.x = 1; } else { t.repeat.y = -1; t.offset.y = 1; }
    const dm = new THREE.Mesh(fus.patch(uz(21.2), uz(23.8), a0, a1, 12, 12), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.35, metalness: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); body.add(dm); } }
  // painted belly sweep + cheat line (follows the garage paint colour)
  for (const [a0, a1] of [[0.83, 1.0], [0.0, 0.17]]) { const b = new THREE.Mesh(fus.patch(0.08, 0.9, a0, a1, 120, 10), paint); b.scale.setScalar(1.002); body.add(b); }
  for (const [a0, a1] of [[0.268, 0.278], [0.722, 0.732]]) { const b = new THREE.Mesh(fus.patch(0.14, 0.93, a0, a1, 110, 1), paint); b.scale.setScalar(1.003); body.add(b); }
  // wings, winglets, flap-track fairings
  const WG = { semi: 26.5, cr: 12.5, ct: 3.0, sweep: 0.62, dih: 0.09, th: 0.11, x0: 2.4, y0: 3.4, z0: 6.5 };
  const parts = []; for (const s of [1, -1]) { const wg = new THREE.Mesh(wingGeo({ ...WG, s, n: 14, m: 14 }), wingM); wg.castShadow = true; wg.receiveShadow = true; body.add(wg);
    const tip = wingLE(WG, WG.semi); const wl = new THREE.Mesh(wingGeo({ semi: 3.2, cr: 2.6, ct: 1.0, sweep: 0.75, th: 0.1, x0: s * (WG.x0 + WG.semi) - 0.05 * s, y0: tip.y + 0.02, z0: tip.z, vertical: true, n: 4, m: 10 }), paint); body.add(wl);
    for (const sp of [6, 11, 16, 21]) { const le = wingLE(WG, sp); parts.push(vc(at(new THREE.CapsuleGeometry(0.35, 2.6, 4, 8), s * (WG.x0 + sp), le.y - 0.25, le.z - le.ch * 0.92, Math.PI / 2), 0xc9cdd2)); } }
  // wing-body fairing
  parts.push(vc(at(new THREE.SphereGeometry(1, 24, 12), 0, 2.9, 2.0, 0, 0, 0, 3.6, 1.2, 10.5), 0xd9dcdf));
  // four turbofans on pylons
  const fans = []; for (const s of [1, -1]) for (const sp of [9.2, 17.0]) { const le = wingLE(WG, sp); const n = nacelle(5.6, 1.42, paint, metal); n.g.position.set(s * (WG.x0 + sp), le.y - 1.85, le.z - 2.6); body.add(n.g); fans.push(n.fan);
    parts.push(BX(0.35, 1.2, 4.6, s * (WG.x0 + sp), le.y - 0.7, le.z - 1.8, 0xc9cdd2)); }
  // tail: fin with logo, stabilisers, APU exhaust
  const fin = new THREE.Mesh(wingGeo({ semi: 11.2, cr: 9.6, ct: 3.6, sweep: 0.72, th: 0.1, x0: 0, y0: 7.2, z0: -17.6, vertical: true, n: 10, m: 14 }), paint); fin.castShadow = true; body.add(fin);
  const logoT = canvasTex(256, 256, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(w / 2, h / 2, 100, 0, Math.PI * 2); x.fill(); x.fillStyle = '#e8b400'; x.beginPath(); x.moveTo(40, 170); x.quadraticCurveTo(128, 40, 220, 96); x.quadraticCurveTo(140, 90, 40, 170); x.fill(); x.fillStyle = '#1b3a6b'; x.beginPath(); x.moveTo(52, 196); x.quadraticCurveTo(140, 110, 214, 140); x.quadraticCurveTo(140, 140, 52, 196); x.fill(); });
  const logoM = std({ map: logoT, transparent: true, alphaTest: 0.3, roughness: 0.35 }); for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), logoM); p.position.set(s * 0.42, 12.6, -23.4); p.rotation.y = s * Math.PI / 2 + (s > 0 ? 0 : 0); p.rotation.x = 0; p.scale.x = s; body.add(p); }
  for (const s of [1, -1]) { const st = new THREE.Mesh(wingGeo({ semi: 10.4, cr: 6.8, ct: 2.6, sweep: 0.66, dih: 0.12, th: 0.1, x0: 0.9, y0: 6.9, z0: -19.6, s, n: 8, m: 12 }), wingM); st.castShadow = true; body.add(st); }
  parts.push(CY(0.32, 0.24, 0.6, 14, 0, 7.12, -28.6, 0x3a3d42, Math.PI / 2));
  // landing gear (retracts in flight)
  const gear = [gearLeg(0, 23.6, 3.0, 0.55, [0], 0.7, M, metal), ...[1, -1].flatMap(s => [gearLeg(s * 1.95, 0.6, 2.6, 0.62, [-0.85, 0.85], 0.95, M, metal), gearLeg(s * 5.7, 3.2, 3.1, 0.62, [-0.85, 0.85], 0.95, M, metal)])];
  for (const gl of gear) body.add(gl.g); const wheels = gear.flatMap(gl => gl.wheels);
  // lights: landing (wing roots), nav red/green, white strobes, red beacons
  const land = LIGHT(0xfff6e0, 0.6), red = emissive(0xff2020, 1.6), green = emissive(0x20ff60, 1.6), strobe = emissive(0xffffff, 0.2), beacon = emissive(0xff2a1a, 0.3), cabin = std({ color: 0x000000, emissive: 0xffd9a0, emissiveIntensity: 0, transparent: true, opacity: 0 });
  for (const s of [1, -1]) { const le = wingLE(WG, 3.2); const l = box(0.5, 0.18, 0.12, land); l.position.set(s * (WG.x0 + 3.2), le.y, le.z + 0.05); body.add(l); lampGroups.push({ g: l, mats: [land], kind: 'head', c: l.position.clone() });
    const tip = wingLE(WG, WG.semi); const nv = box(0.2, 0.2, 0.3, s > 0 ? red : green); nv.position.set(s * (WG.x0 + WG.semi + 0.1), tip.y, tip.z - 0.6); body.add(nv); const sb = box(0.16, 0.16, 0.16, strobe); sb.position.set(s * (WG.x0 + WG.semi + 0.1), tip.y, tip.z - tip.ch); body.add(sb); }
  for (const y of [8.55, 2.3]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), beacon); b.position.set(0, y, 4); body.add(b); }
  // cockpit for the first-person view: panel, yokes, glare shield
  const panel = box(3.4, 0.9, 0.7, std({ color: 0x1c1f23, roughness: 0.7 })); panel.position.set(0, 6.25, 27.4); body.add(panel); const cl = canvasScreen(512, 200);
  const yoke = new THREE.Group(); yoke.position.set(0.6, 6.4, 26.9); body.add(yoke); yoke.add(box(0.42, 0.06, 0.05, std({ color: 0x15171a }))); yoke.add(box(0.05, 0.2, 0.05, std({ color: 0x15171a })));
  body.add(vcMesh(parts, { rough: 0.4, metal: 0.3 }));
  let ft = 0, gearK = 1;
  const extra = { inter: interStub(V(0.6, 7.05, 26.4), { steer: yoke, cluster: cl, accent: std({ emissive: 0x40c8ff }) }), animate(v, dt, fp, night) {
    root.position.set(v.x, v.y, v.z); const q = v.q || [0, 0, 0, 1]; root.quaternion.set(q[0], q[1], q[2], q[3]); ft += dt;
    for (const f of fans) f.rotation.z -= dt * (4 + (v.thr || 0) * 40); for (const w of wheels) w.rotation.x = v.wheels ? v.wheels[0].rot : 0;
    const up = v.onGround === false && (v.alt || 0) > 12; gearK = clamp(gearK + (up ? -dt * 0.4 : dt * 0.5), 0, 1); for (const gl of gear) { gl.g.scale.y = 0.05 + 0.95 * gearK; gl.g.visible = gearK > 0.02; }
    yoke.rotation.z = -(v.joyX || 0) * 0.6; strobe.emissiveIntensity = (ft % 1.2) < 0.06 ? 9 : 0.2; beacon.emissiveIntensity = (ft % 1.0) < 0.12 ? 5 : 0.3; red.emissiveIntensity = green.emissiveIntensity = night ? 3 : 1.4; void cabin;
    ck.update(v, fp, dt); panel.visible = yoke.visible = !fp;
  } };
  const ck = buildCockpit('airliner', V(0.6, 7.05, 26.4)); root.add(ck.group);
  return finish(spec, { root, body, paint, deform: [], glass: std({ transparent: true, opacity: 0.4 }), lampGroups, lamps: { head: [land], tail: [red, green], rev: [] }, extra });
}

// ------------------------------------------------------------------ AEROBATIC JET
function buildJet(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 1, roughness: 0.2, metalness: 0.3 });
  const white = std({ color: 0xf4f4f2, roughness: 0.3 }), dark = std({ color: 0x1c1e22, roughness: 0.5, metalness: 0.5 }), metal = std({ color: 0x9a9ea4, metalness: 0.9, roughness: 0.3 }), lampGroups = [];
  const fus = loft([[-6.4, 0.48, 1.3, 2.25, 2.3], [-5.2, 0.62, 1.15, 2.4, 2.4], [-2.0, 0.78, 1.05, 2.5, 2.6], [1.0, 0.8, 1.05, 2.55, 2.6], [3.4, 0.62, 1.15, 2.42, 2.3], [5.2, 0.38, 1.4, 2.12, 2.1], [6.6, 0.12, 1.65, 1.85, 2], [7.0, 0.02, 1.74, 1.78, 2]]);
  const fm = new THREE.Mesh(fus.patch(0, 1, 0, 1, 70, 36), paint); fm.castShadow = true; body.add(fm);
  // white flash along the spine and a belly stripe
  const sp1 = new THREE.Mesh(fus.patch(0.05, 0.9, 0.47, 0.53, 50, 4), white); sp1.scale.setScalar(1.004); body.add(sp1);
  for (const [a0, a1] of [[0.2, 0.235], [0.765, 0.8]]) { const st = new THREE.Mesh(fus.patch(0.1, 0.95, a0, a1, 60, 2), white); st.scale.setScalar(1.005); body.add(st); }
  // canopy bubble + frame
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x1d2a38, roughness: 0.03, metalness: 0.3, transparent: true, opacity: 0.55 })); can.scale.set(0.56, 0.58, 2.1); can.position.set(0, 2.42, 2.9); body.add(can);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 6, 24, Math.PI), dark); frame.position.set(0, 2.42, 2.1); body.add(frame);
  // intakes
  const parts = []; for (const s of [1, -1]) { parts.push(vc(at(new THREE.CylinderGeometry(0.34, 0.38, 2.4, 14, 1, false, 0, Math.PI), s * 0.72, 1.7, 0.6, Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2), 0x1d3a6b)); parts.push(vc(at(new THREE.CircleGeometry(0.3, 14), s * 0.8, 1.7, 1.81), 0x0b0c0f)); }
  // wings, tailplanes, fin
  const WG = { semi: 3.9, cr: 4.4, ct: 1.3, sweep: 0.64, dih: -0.03, th: 0.07, x0: 0.7, y0: 1.45, z0: 1.8 };
  for (const s of [1, -1]) { const w = new THREE.Mesh(wingGeo({ ...WG, s, n: 8, m: 12 }), paint); w.castShadow = true; body.add(w); const tipLE = wingLE(WG, WG.semi);
    const tipW = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), white); tipW.rotation.x = Math.PI / 2; tipW.position.set(s * (WG.x0 + WG.semi), tipLE.y, tipLE.z - 0.6); body.add(tipW);
    const t = new THREE.Mesh(wingGeo({ semi: 2.1, cr: 2.0, ct: 0.85, sweep: 0.7, th: 0.07, x0: 0.45, y0: 1.75, z0: -4.4, s, n: 5, m: 10 }), paint); body.add(t); }
  const fin = new THREE.Mesh(wingGeo({ semi: 2.3, cr: 2.8, ct: 1.0, sweep: 0.8, th: 0.07, x0: 0, y0: 2.3, z0: -3.4, vertical: true, n: 6, m: 12 }), paint); fin.castShadow = true; body.add(fin);
  const numT = canvasTex(128, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '900 100px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7', w / 2, h / 2 + 6); }); const numM = std({ map: numT, transparent: true, alphaTest: 0.4 });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), numM); p.position.set(s * 0.1, 3.3, -4.6); p.rotation.y = s * Math.PI / 2; body.add(p); }
  // nozzle and afterburner flame
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 20, 1, true), std({ color: 0x3a3d42, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide })); noz.rotation.x = Math.PI / 2; noz.position.set(0, 1.78, -6.55); body.add(noz);
  const flameM = new THREE.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }), coreM = new THREE.MeshBasicMaterial({ color: 0x8ab8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3.2, 16, 1, true), flameM); flame.rotation.x = -Math.PI / 2; flame.position.set(0, 1.78, -8.4); body.add(flame); const core = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.6, 14, 1, true), coreM); core.rotation.x = -Math.PI / 2; core.position.set(0, 1.78, -7.6); body.add(core);
  // pitot, gear
  parts.push(CY(0.02, 0.02, 0.7, 6, 0, 1.76, 7.3, 0x9a9ea4, Math.PI / 2));
  const gear = []; for (const [x, z, h] of [[0, 4.4, 1.3], [1.15, -0.6, 1.2], [-1.15, -0.6, 1.2]]) { const g = new THREE.Group(); g.position.set(x, h, z); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h - 0.3, 8), metal).translateY(-(h - 0.3) / 2)); const w = new THREE.Group(); w.position.y = -(h - 0.3); const tg = tireGeo(0.3, 0.16, 0.45, 24); w.add(new THREE.Mesh(tg.g, M.tire)); g.add(w); body.add(g); gear.push({ g, w }); }
  // pilot (helmet), stick and throttle
  const pilot = buildRider({ suit: 0x2f4f6f, suit2: 0x1a1d22, helmet: 0xf2f2f2, kind: 'moto' }); body.add(pilot.group);
  const stick = new THREE.Group(); stick.position.set(0, 1.62, 3.55); body.add(stick); stick.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), dark).translateY(0.17));
  const panel = box(0.7, 0.32, 0.3, dark); panel.position.set(0, 2.18, 4.15); body.add(panel); const cl = canvasScreen(512, 200);
  const land = LIGHT(0xfff6e0, 0.6), red = emissive(0xff2020, 1.4), green = emissive(0x20ff60, 1.4), strobe = emissive(0xffffff, 0.2); const ll = box(0.14, 0.08, 0.06, land); ll.position.set(0, 1.25, 4.45); body.add(ll); lampGroups.push({ g: ll, mats: [land], kind: 'head', c: ll.position.clone() });
  for (const s of [1, -1]) { const tipLE = wingLE(WG, WG.semi); const nv = box(0.08, 0.08, 0.14, s > 0 ? red : green); nv.position.set(s * (WG.x0 + WG.semi + 0.08), tipLE.y, tipLE.z - 0.3); body.add(nv); }
  const sb = box(0.08, 0.08, 0.08, strobe); sb.position.set(0, 4.6, -5.6); body.add(sb);
  body.add(vcMesh(parts, { rough: 0.35, metal: 0.3 }));
  let ft = 0, gearK = 1;
  const extra = { inter: interStub(V(0, 2.93, 2.65), { steer: stick, cluster: cl, accent: std({ emissive: 0x40c8ff }), hideInFP: [pilot.head, pilot.parts.torso] }), rider: pilot, animate(v, dt, fp, night) {
    root.position.set(v.x, v.y, v.z); const q = v.q || [0, 0, 0, 1]; root.quaternion.set(q[0], q[1], q[2], q[3]); ft += dt; const thr = v.thr || 0;
    flameM.opacity = clamp((thr - 0.55) * 2.2, 0, 0.9) * (0.85 + Math.random() * 0.15); coreM.opacity = clamp(thr * 1.2, 0, 0.8); flame.scale.set(1, 0.7 + thr * 0.5 + Math.random() * 0.1, 1); flame.visible = flameM.opacity > 0.02; core.visible = coreM.opacity > 0.02;
    const up = v.onGround === false && (v.alt || 0) > 6; gearK = clamp(gearK + (up ? -dt * 0.8 : dt), 0, 1); for (const gr of gear) { gr.g.scale.y = 0.05 + 0.95 * gearK; gr.g.visible = gearK > 0.03; gr.w.rotation.x = v.wheels ? v.wheels[0].rot : 0; }
    stick.rotation.set((v.joyY || 0) * 0.35, 0, -(v.joyX || 0) * 0.4); strobe.emissiveIntensity = (ft % 1.1) < 0.06 ? 9 : 0.2; red.emissiveIntensity = green.emissiveIntensity = night ? 3 : 1.2;
    root.updateMatrixWorld(true); pilot.pose({ hip: V(0, 1.55, 2.35), neck: V(0, 2.25, 2.62), hands: [V(0.22, 1.75, 2.95), V(-0.06, 1.8, 3.5)], feet: [V(0.14, 1.25, 3.85), V(-0.14, 1.25, 3.85)], kneeOut: 0.12, headPitch: 0.05 });
    pilot.head.visible = pilot.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) pilot.parts[k].visible = !fp;
    ck.update(v, fp, dt); panel.visible = stick.visible = pilot.group.visible = !fp;
  } };
  const ck = buildCockpit('fighter', V(0, 2.93, 2.65)); root.add(ck.group);
  return finish(spec, { root, body, paint, deform: [fm], glass: can.material, lampGroups, lamps: { head: [land], tail: [red, green], rev: [] }, extra });
}


// ------------------------------------------------------------------ road vehicle parts
function rrect(x, x0, y0, w, h, r) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x0 + w, y0, x0 + w, y0 + h, r); x.arcTo(x0 + w, y0 + h, x0, y0 + h, r); x.arcTo(x0, y0 + h, x0, y0, r); x.arcTo(x0, y0, x0 + w, y0, r); x.closePath(); }
function wheelSet(body, list, M, rimM, hubM) { // list: [x, z, R, w, front, lug?]
  const out = []; for (const [x, z, R, w, front, lug, dual] of list) { const piv = new THREE.Group(); piv.position.set(x, R, z); body.add(piv); const spin = new THREE.Group(); piv.add(spin);
    for (const off of dual ? [-w * 0.55, w * 0.55] : [0]) { const tg = lug ? lugTire(R, w, 24, R * 0.06) : tireGeo(R, w, 0.35, 36); const t = new THREE.Mesh(tg.g, M.tire); t.position.x = off; t.castShadow = true; spin.add(t);
      const rim = new THREE.Mesh(discGeo(tg.rimR * 0.97, lug ? 8 : 10), rimM); rim.position.x = off + Math.sign(x) * w * 0.42; rim.rotation.y = Math.sign(x) * Math.PI / 2; spin.add(rim); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.26, w * (dual ? 2.3 : 1.05), 16), hubM); hub.rotation.z = Math.PI / 2; spin.add(hub); out.push({ piv, spin, front, R }); }
  return out; }
function sideProfile(pts, w) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const [z, y] of pts.slice(1)) s.lineTo(z, y); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 4 }); g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0); g.computeVertexNormals(); return g; } // shape (z, y) extruded across x
function quad(a, b, c, d) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; }
// perimeter texture painter for prism walls: p = metres along the outline, drawn mirrored so both sides read correctly
function wallTex(P, Hm, draw, px = 96) { const W = Math.min(4096, Math.ceil(P * px)), Hh = Math.ceil(Hm * px); const t = canvasTex(W, Hh, (x, w, h) => draw(x, w, h, (p) => (1 - p / P) * w, (y) => (1 - y / Hm) * h, w / P)); t.repeat.set(-1 / P, 1 / Hm); t.wrapS = THREE.RepeatWrapping; return t; }
function seatsG(list, col = 0x2f4f8f) { const g = []; for (const [x, y, z, ry = 0] of list) { g.push(at(new THREE.BoxGeometry(0.44, 0.12, 0.44), x, y, z, 0, ry)); g.push(at(new THREE.BoxGeometry(0.44, 0.5, 0.09), x - Math.sin(ry) * 0.2, y + 0.3, z - Math.cos(ry) * 0.2, -0.12, ry)); } return vc(mergeGeometries(g.map(q => q.index ? q.toNonIndexed() : q)), col); }
function mirrorArm(s, x, y, z, len, M) { return [rodG(V(s * x, y, z), V(s * (x + len), y + 0.15, z + 0.25), 0.025, 0x15171a), BX(0.05, 0.36, 0.22, s * (x + len), y + 0.12, z + 0.25, 0x15171a)]; }

// ------------------------------------------------------------------ MINING HAUL TRUCK
function buildHaul(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.4, roughness: 0.45, metalness: 0.2 });
  const dark = std({ color: 0x1c1d20, roughness: 0.7, metalness: 0.3 }), steel = std({ color: 0x3a3d42, metalness: 0.55, roughness: 0.5 }), rimM = std({ color: 0xd9a400, metalness: 0.3, roughness: 0.45 }), glass = glassM(0.45), lampGroups = [];
  const P = []; const Y = 0xf2b400, D = 0x1c1d20, G = 0x3a3d42;
  // frame rails, axles, engine/radiator housing, bumper
  P.push(BX(0.6, 1.0, 12.5, 1.3, 2.6, 0.4, D), BX(0.6, 1.0, 12.5, -1.3, 2.6, 0.4, D), BX(6.2, 0.9, 1.0, 0, 2.0, -2.9, G), BX(5.8, 0.8, 0.9, 0, 2.0, 4.6, G));
  const hous = rbox(3.4, 3.1, 2.4, 0.15, paint); hous.position.set(0, 3.1, 6.1); hous.castShadow = true; body.add(hous);
  const grille = box(3.0, 2.3, 0.1, std({ map: canvasTex(256, 192, (x, w, h) => { x.fillStyle = '#16181b'; x.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? '#2a2d31' : '#0b0c0e'; x.fillRect(0, i * 8, w, 8); } x.fillStyle = '#f2b400'; x.fillRect(0, 0, w, 22); x.fillStyle = '#111'; x.font = '900 18px sans-serif'; x.textAlign = 'center'; x.fillText('TITAN X', w / 2, 17); }), roughness: 0.6, metalness: 0.3 })); grille.position.set(0, 3.0, 7.32); body.add(grille);
  P.push(BX(5.0, 0.7, 0.8, 0, 1.55, 7.4, D), BX(1.4, 0.4, 0.5, 2.0, 1.55, 7.9, D), BX(1.4, 0.4, 0.5, -2.0, 1.55, 7.9, D));
  // upper deck (the whole front at cab height) with yellow handrails
  P.push(BX(9.2, 0.25, 2.6, 0, 4.75, 6.05, Y), BX(9.2, 0.6, 0.25, 0, 4.4, 7.3, Y));
  for (const [a, b] of [[V(-4.6, 4.9, 7.3), V(4.6, 4.9, 7.3)], [V(-4.6, 4.9, 4.8), V(-4.6, 4.9, 7.3)], [V(4.6, 4.9, 3.4), V(4.6, 4.9, 7.3)]]) { P.push(rodG(a.clone().setY(5.95), b.clone().setY(5.95), 0.05, Y), rodG(a.clone().setY(5.45), b.clone().setY(5.45), 0.04, Y)); const n = Math.round(a.distanceTo(b) / 1.2); for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); P.push(rodG(p, p.clone().setY(5.95), 0.04, Y)); } }
  // diagonal access stairway across the front (ground → deck)
  { const a = V(-4.3, 0.55, 7.9), b = V(-1.2, 4.75, 7.9); const n = 12; for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); P.push(BX(0.62, 0.06, 0.9, p.x, p.y, p.z, G)); }
    for (const dz of [-0.46, 0.46]) { P.push(rodG(a.clone().add(V(0, 0, dz)), b.clone().add(V(0, 0, dz)), 0.06, Y)); P.push(rodG(a.clone().add(V(0, 1.0, dz)), b.clone().add(V(0, 1.0, dz)), 0.035, Y)); } }
  // cab on the left of the deck
  const cab = rbox(2.7, 2.5, 2.9, 0.1, paint); cab.position.set(3.0, 6.12, 5.0); cab.castShadow = true; body.add(cab);
  const gw = []; gw.push(at(new THREE.PlaneGeometry(2.3, 1.15), 3.0, 6.55, 6.47)); for (const s of [1, -1]) gw.push(at(new THREE.PlaneGeometry(2.5, 1.1), 3.0 + s * 1.36, 6.55, 5.0, 0, s * Math.PI / 2)); gw.push(at(new THREE.PlaneGeometry(2.3, 1.1), 3.0, 6.55, 3.53, 0, Math.PI));
  body.add(new THREE.Mesh(mergeGeometries(gw), glass)); P.push(BX(2.9, 0.18, 3.1, 3.0, 7.45, 5.0, D));
  // dump body with a canopy over the cab, ribbed sides, tail chute
  const bed = new THREE.Group(); bed.position.set(0, 3.25, -5.6); body.add(bed);
  const prof = [[-2.0, 0.2], [0, 0], [10.0, 0], [10.2, 4.3], [13.0, 4.55], [13.0, 4.9], [9.6, 4.9], [-1.2, 3.6], [-2.4, 3.2]];
  const bg = sideProfile(prof.map(([z, y]) => [z, y]), 8.8); const bm = new THREE.Mesh(bg, paint); bm.castShadow = true; bm.receiveShadow = true; bed.add(bm);
  const inner = box(8.2, 0.08, 9.6, std({ color: 0x7a6a55, roughness: 0.95 })); inner.position.set(0, 3.0, 4.3); inner.rotation.x = -0.12; bed.add(inner);
  const load = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x6e4d2e, roughness: 1, flatShading: true })); load.scale.set(3.7, 2.0, 4.5); load.position.set(0, 2.85, 4.6); load.castShadow = true; bed.add(load); const tip = new THREE.Object3D(); tip.position.set(0, 1.6, -0.6); bed.add(tip); // load floor look from above
  const BR = []; for (const s of [1, -1]) { for (let i = 0; i < 6; i++) BR.push(BX(0.18, 3.6, 0.35, s * 4.46, 1.9, -0.6 + i * 2.0, 0xd9a000)); BR.push(BX(0.22, 0.3, 11.5, s * 4.48, 3.75, 4.0, 0xd9a000)); }
  for (const s of [1, -1]) BR.push(BX(0.6, 0.6, 1.0, s * 3.6, -0.2, 0.2, D)); bed.add(vcMesh(BR, { rough: 0.5, metal: 0.25 }));
  const tl = canvasTex(512, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#16181b'; x.font = '900 104px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TITAN', w / 2, h / 2 + 6); }); const tm = std({ map: tl, transparent: true, alphaTest: 0.4 });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), tm); p.position.set(s * 4.62, 2.2, 3.4); p.rotation.y = s * Math.PI / 2; bed.add(p); }
  // hoist cylinders, fuel tank, mufflers, mirrors, whip flag, beacon, ladders
  for (const s of [1, -1]) P.push(CY(0.22, 0.22, 3.2, 12, s * 1.9, 3.2, -0.6, 0x9aa0a6, 0.5), CY(0.75, 0.75, 2.4, 16, s * 3.4, 3.3, 1.5, 0x2a2c30, Math.PI / 2));
  for (const s of [1, -1]) P.push(...mirrorArm(s, 4.55, 6.2, 7.1, 0.7, M));
  P.push(CY(0.03, 0.03, 4.0, 6, -4.4, 6.9, 7.1, 0xdddddd)); const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), std({ color: 0xff5a00, side: THREE.DoubleSide })); flag.position.set(-4.1, 8.7, 7.1); body.add(flag);
  const amber = emissive(0xffa020, 0.6); const bc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.28, 16), amber); bc.position.set(3.0, 7.7, 5.0); body.add(bc);
  for (let i = 0; i < 6; i++) P.push(BX(0.7, 0.06, 0.3, 4.4, 1.0 + i * 0.62, 3.2, G)); P.push(rodG(V(4.75, 0.9, 3.2), V(4.75, 4.7, 3.2), 0.04, Y), rodG(V(4.05, 0.9, 3.2), V(4.05, 4.7, 3.2), 0.04, Y));
  // lights: four headlamps on the deck edge, fog lamps, tail lamps
  const head = LIGHT(0xfff4e0, 1.0); for (const x of [3.2, 1.2, -1.2, -3.2]) { const l = box(0.55, 0.32, 0.12, head); l.position.set(x, 4.35, 7.45); body.add(l); lampGroups.push({ g: l, mats: [head], kind: 'head', c: l.position.clone() }); }
  const tail = emissive(0xff1a1a, 0.3), rev = emissive(0xffffff, 0); for (const s of [1, -1]) { const t = box(0.5, 0.3, 0.1, tail); t.position.set(s * 2.4, 2.6, -6.3); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: t.position.clone() }); const r = box(0.3, 0.25, 0.1, rev); r.position.set(s * 1.6, 2.6, -6.3); body.add(r); }
  body.add(vcMesh(P, { rough: 0.5, metal: 0.25 }));
  // tyres: 4 m lugged giants, duals at the rear
  const wheels = wheelSet(body, [[3.6, 4.6, 2.0, 1.45, true, true], [-3.6, 4.6, 2.0, 1.45, true, true], [3.55, -2.9, 2.0, 1.25, false, true, true], [-3.55, -2.9, 2.0, 1.25, false, true, true]], M, rimM, steel);
  // driver up in the cab
  const swg = new THREE.Group(); swg.position.set(3.0, 5.95, 5.95); swg.rotation.x = -0.55; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 28), dark));
  const seat = box(0.6, 0.14, 0.6, dark); seat.position.set(3.0, 5.25, 4.6); body.add(seat); const sb = box(0.6, 0.8, 0.12, dark); sb.position.set(3.0, 5.7, 4.25); body.add(sb); const dash = box(2.4, 0.5, 0.5, dark); dash.position.set(3.0, 5.55, 6.25); body.add(dash);
  const dv = HOOK.seat({ group: body }, { hip: V(3.0, 5.42, 4.6), head: V(3.0, 6.22, 4.72), sw0: swg, R: 0.22, hz: 0.02, suit: 0xff7a00, suit2: 0x2a3550, feet: [V(3.12, 5.0, 5.55), V(2.88, 5.0, 5.55)] }, spec); swg.userData.drv = dv;
  P.length = 0; const cl = canvasScreen(512, 200); let tilt = 0;
  const extra = { dumpUp: false, pourRig: { mode: 'bed', tip, load, loadS: [3.7, 2.0, 4.5], left: 1, tilt: () => tilt, at: 0.45, rate: 0.12, vol: 2.4, spread: 3.2 }, inter: interStub(V(3.0, 6.55, 4.85), { steer: swg, cluster: cl }), animate(v, dt) {
    truckAnim(root, v); spinWheels(wheels, v); swg.rotation.z = (v.steer || 0) * 2.6; amber.emissiveIntensity = (performance.now() / 1000) % 0.8 < 0.4 ? 2.4 : 0.3;
    tilt = lerp(tilt, this && this.dumpUp ? 0.85 : 0, 1 - Math.exp(-dt * 0.6)); bed.rotation.x = -tilt; flag.rotation.y = Math.sin(performance.now() / 300) * 0.25;
  } };
  return finish(spec, { root, body, paint, deform: [cab], glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [rev] }, extra });
}

// ------------------------------------------------------------------ DOUBLE-DECKER BUS
function buildDouble(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.8, roughness: 0.3 });
  const dark = std({ color: 0x17181b, roughness: 0.6 }), glass = glassM(0.32), lampGroups = []; const HL = 5.7, HW = 1.275;
  // shell bands (paint): skirt, belt between decks, roof; window pillars
  for (const [h, y, r] of [[0.95, 0.865, 0.1], [0.46, 2.56, 0.06], [0.46, 4.09, 0.22]]) { const b = rbox(2.55, h, 11.4, r, paint); b.position.y = y; b.castShadow = true; body.add(b); }
  const roofW = rbox(2.3, 0.06, 10.6, 0.02, std({ color: 0xf2f2f0, roughness: 0.5 })); roofW.position.set(0, 4.33, 0); body.add(roofW);
  const pil = []; for (const s of [1, -1]) { for (let z = -5.15; z <= 4.3; z += 1.35) { if (s < 0 && ((z > 3.9 && z < 5.6) || (z > 0.2 && z < 1.7))) continue; pil.push(at(new THREE.BoxGeometry(0.09, 1.0, 0.13), s * 1.235, 1.84, z)); } for (let z = -5.3; z <= 5.35; z += 1.325) pil.push(at(new THREE.BoxGeometry(0.09, 1.08, 0.13), s * 1.235, 3.33, z)); }
  pil.push(at(new THREE.BoxGeometry(2.5, 1.0, 0.12), 0, 1.84, -5.63), at(new THREE.BoxGeometry(0.16, 1.08, 0.12), 0, 3.33, 5.63), at(new THREE.BoxGeometry(2.5, 0.16, 0.12), 0, 3.82, 5.63), at(new THREE.BoxGeometry(2.5, 0.12, 0.12), 0, 2.86, -5.63));
  for (const s of [1, -1]) { pil.push(at(new THREE.BoxGeometry(0.14, 1.06, 0.12), s * 1.2, 1.84, 5.63), at(new THREE.BoxGeometry(0.14, 1.08, 0.12), s * 1.2, 3.33, 5.63), at(new THREE.BoxGeometry(0.14, 1.08, 0.12), s * 1.2, 3.33, -5.63)); }
  const pm = new THREE.Mesh(mergeGeometries(pil), paint); pm.castShadow = true; body.add(pm);
  // glazing (sides, front windscreen, upper front panes, rear)
  const gl = []; for (const s of [1, -1]) { gl.push(at(new THREE.PlaneGeometry(10.5, 0.98), s * 1.25, 1.84, -0.45, 0, s * Math.PI / 2), at(new THREE.PlaneGeometry(11.0, 1.06), s * 1.25, 3.33, 0, 0, s * Math.PI / 2)); }
  gl.push(at(new THREE.PlaneGeometry(2.35, 1.05), 0, 1.84, 5.66), at(new THREE.PlaneGeometry(2.4, 1.05), 0, 3.33, 5.66), at(new THREE.PlaneGeometry(2.3, 0.85), 0, 3.35, -5.66, 0, Math.PI));
  body.add(new THREE.Mesh(mergeGeometries(gl), glass));
  // front face: grille, headlamps, bumper, destination display; rear: engine grille, lamps, plate
  const P = []; P.push(BX(2.2, 0.3, 0.1, 0, 0.98, 5.72, 0x15171a), BX(2.6, 0.24, 0.16, 0, 0.5, 5.73, 0x202226), BX(2.6, 0.24, 0.16, 0, 0.5, -5.73, 0x202226), BX(1.6, 0.55, 0.06, 0, 0.95, -5.72, 0x15171a));
  const destT = canvasTex(512, 64, (x, w, h) => { x.fillStyle = '#0a0a0a'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffa020'; x.font = '900 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('1100  시티투어 순환', w / 2, h / 2 + 2); });
  const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.28), std({ map: destT, emissive: 0xffffff, emissiveMap: destT, emissiveIntensity: 0.9, toneMapped: false })); dest.position.set(0, 4.04, 5.705); body.add(dest);
  const sideT = canvasTex(1024, 96, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.font = '900 64px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CITY TOUR  시티투어', w / 2, h / 2 + 4); });
  const sm = std({ map: sideT, transparent: true, alphaTest: 0.4 }); for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.6), sm); p.position.set(s * 1.285, 2.56, -0.6); p.rotation.y = s * Math.PI / 2; body.add(p); }
  const head = LIGHT(0xfff4e0, 1.2); for (const s of [1, -1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 18), head); l.rotation.x = Math.PI / 2; l.position.set(s * 0.95, 0.78, 5.72); body.add(l); lampGroups.push({ g: l, mats: [head], kind: 'head', c: l.position.clone() }); }
  const tail = emissive(0xff1a1a, 0.3), rev = emissive(0xffffff, 0); for (const s of [1, -1]) { const t = box(0.16, 0.7, 0.06, tail); t.position.set(s * 1.13, 1.0, -5.72); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: t.position.clone() }); const r = box(0.14, 0.14, 0.06, rev); r.position.set(s * 1.13, 0.55, -5.72); body.add(r); }
  // doors on the kerb side (−x): front and middle
  for (const [z0, z1] of [[4.35, 5.45], [0.35, 1.6]]) { P.push(BX(0.06, 1.95, 0.08, -1.27, 1.33, z0, 0x15171a), BX(0.06, 1.95, 0.08, -1.27, 1.33, z1, 0x15171a), BX(0.06, 1.95, 0.05, -1.27, 1.33, (z0 + z1) / 2, 0x15171a)); }
  for (const [z0, z1] of [[4.35, 5.45], [0.35, 1.6]]) body.add(new THREE.Mesh(at(new THREE.PlaneGeometry(z1 - z0, 1.9), -1.272, 1.33, (z0 + z1) / 2, 0, -Math.PI / 2), glass));
  // mirrors, wheel arches
  for (const s of [1, -1]) { P.push(rodG(V(s * 1.27, 2.15, 5.5), V(s * 1.45, 2.3, 5.95), 0.025, 0x15171a), BX(0.07, 0.42, 0.24, s * 1.48, 2.05, 6.0, 0x15171a)); for (const z of [3.7, -2.6]) P.push(vc(at(new THREE.TorusGeometry(0.62, 0.07, 6, 16, Math.PI), s * 1.28, 0.52, z, 0, Math.PI / 2), 0x0d0e10)); }
  // interior: floors, stairs, seats, handrails, passengers
  P.push(BX(2.4, 0.06, 11.1, 0, 0.42, 0, 0x2b2e33), BX(2.4, 0.08, 11.1, 0, 2.38, 0, 0x2b2e33));
  for (let i = 0; i < 7; i++) P.push(BX(0.65, 0.28, 0.3, -0.75, 0.56 + i * 0.28, -3.3 - i * 0.26, 0x3a3d42));
  const st = []; for (let z = -4.9; z < 3.2; z += 0.82) { if (z > -4.9 && z < -3.0) { st.push([0.72, 0.85, z]); continue; } st.push([0.72, 0.85, z], [0.28, 0.85, z]); if (!(z > 0.1 && z < 1.9)) st.push([-0.72, 0.85, z], [-0.28, 0.85, z]); }
  for (let z = -5.1; z < 5.2; z += 0.8) { st.push([0.72, 2.75, z], [0.28, 2.75, z]); if (z > -4.2 || true) st.push([-0.72, 2.75, z], [-0.28, 2.75, z]); }
  P.push(seatsG(st, 0x2f4f8f)); for (const z of [-2, 0, 2.6]) P.push(rodG(V(0.0, 0.45, z), V(0.0, 2.33, z), 0.025, 0xf2c200));
  const ppl = []; let sd = 31; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (const [x, y, z] of st) if (rr() < 0.35) ppl.push([x, y - 0.38, z + 0.02, 0]); body.add(people(ppl, true, 44));
  body.add(vcMesh(P, { rough: 0.55, metal: 0.15 }));
  const wheels = wheelSet(body, [[1.07, 3.7, 0.52, 0.3, true], [-1.07, 3.7, 0.52, 0.3, true], [0.88, -2.6, 0.52, 0.27, false, false, true], [-0.88, -2.6, 0.52, 0.27, false, false, true]], M, std({ color: 0xd8d8d8, metalness: 0.8, roughness: 0.3 }), M.chrome);
  // driver (front left), nearly flat bus wheel
  const swg = new THREE.Group(); swg.position.set(0.72, 1.45, 5.12); swg.rotation.x = 1.0; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 28), dark));
  const ds = box(0.55, 0.5, 0.55, dark); ds.position.set(0.72, 0.7, 4.38); body.add(ds); const dash = box(1.0, 0.7, 0.4, dark); dash.position.set(0.72, 0.9, 5.4); body.add(dash);
  const dv = HOOK.seat({ group: body }, { hip: V(0.72, 1.05, 4.45), head: V(0.72, 1.92, 4.58), sw0: swg, R: 0.235, hz: -0.02, suit: 0xf2f2f2, suit2: 0x1f2a44, feet: [V(0.84, 0.5, 5.12), V(0.6, 0.5, 5.12)] }, spec); swg.userData.drv = dv;
  const cl = canvasScreen(512, 200);
  const extra = { inter: interStub(V(0.72, 1.98, 4.66), { steer: swg, cluster: cl }), animate(v, dt, fp, night) { truckAnim(root, v); spinWheels(wheels, v); swg.rotation.z = (v.steer || 0) * 2.4; dest.material.emissiveIntensity = night ? 1.6 : 0.9; } };
  void HL; void HW;
  return finish(spec, { root, body, paint, deform: [], glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [rev] }, extra });
}

// ------------------------------------------------------------------ MOTORHOME
function buildCamper(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.8, roughness: 0.3 });
  const white = std({ color: 0xf3f3f1, roughness: 0.4 }), dark = std({ color: 0x17181b, roughness: 0.6 }), glass = glassM(0.35), lampGroups = [];
  // body box: perimeter texture = tinted windows, entry door, swoosh graphics (drawn white base; swooshes in paint colour live in a second layer)
  const Z0 = -4.9, Z1 = 2.4, W = 2.55, Y0 = 0.55, HH = 3.2; const shape = planShape(W, Z0, Z1, 0.3, 0.25); const per = shape.getLength();
  const sideW = (L) => L; const pRear = (x) => x + W / 2, pL = (z) => W + (z - Z0), pF = (x) => W + (Z1 - Z0) + (W / 2 - x), pR = (z) => 2 * W + (Z1 - Z0) + (Z1 - z); void sideW;
  const T = wallTex(per, HH, (x, w, h, X, Yp, k) => { x.fillStyle = '#f3f3f1'; x.fillRect(0, 0, w, h); const win = (p0, p1, y0, y1) => { const a = X(p0), b = X(p1); const gr = x.createLinearGradient(0, Yp(y1), 0, Yp(y0)); gr.addColorStop(0, '#2a3440'); gr.addColorStop(1, '#0e1318'); x.fillStyle = gr; rrect(x, Math.min(a, b), Yp(y1), Math.abs(b - a), Yp(y0) - Yp(y1), 10); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 5; x.stroke(); };
    for (const [z0, z1] of [[0.9, 1.9], [-1.4, 0.0], [-3.9, -2.6]]) { win(pL(z0), pL(z1), 1.4, 2.25); win(pR(z1), pR(z0), 1.4, 2.25); }
    win(pRear(-0.7), pRear(0.7), 1.6, 2.4); // rear window
    // door on the kerb side (−x)
    const d0 = X(pR(0.2)), d1 = X(pR(0.95)); x.strokeStyle = '#9aa0a6'; x.lineWidth = 6; x.strokeRect(Math.min(d0, d1), Yp(2.45), Math.abs(d1 - d0), Yp(0.05) - Yp(2.45)); win(pR(0.9), pR(0.25), 1.6, 2.25);
    x.fillStyle = '#333'; x.fillRect(Math.min(d0, d1) + 10, Yp(1.25), 26, 10);
    // name
    x.font = `900 ${0.34 * h / HH}px sans-serif`; x.fillStyle = '#5a6066'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('NOMAD HOUSE', X(pL(-2.2)), Yp(2.7)); x.fillText('NOMAD HOUSE', X(pR(-2.2)), Yp(2.7)); });
  const wallM = std({ map: T, roughness: 0.4 }); const [capG, wallG] = prismParts(prism(shape, Y0, HH, 6)); const capM = new THREE.Mesh(capG, white); capM.castShadow = true; body.add(capM); const wm = new THREE.Mesh(wallG, wallM); wm.castShadow = true; body.add(wm);
  // swoosh graphics in paint colour along both sides (curved ribbons)
  const sw = []; for (const s of [1, -1]) { for (const [o, h] of [[0, 0.34], [0.5, 0.12]]) { const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; const z = lerp(Z0 + 0.4, Z1 - 0.2, t); const y = 0.95 + o + 0.9 * Math.pow(t, 1.8); pts.push([s * (W / 2 + 0.012), y, z]); } const pos = [], idx = []; pts.forEach(([x, y, z], i) => { pos.push(x, y, z, x, y + h * (1 - i / 30), z); if (i) { const a = (i - 1) * 2; if (s > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); sw.push(g); } }
  body.add(new THREE.Mesh(mergeGeometries(sw), paint));
  // front cap: lower nose, raked windscreen, over-screen cap
  const nose = new THREE.Mesh(sideProfile([[2.35, 0.5], [4.85, 0.5], [4.95, 1.25], [4.62, 1.52], [2.35, 1.52]], 2.45), white); nose.castShadow = true; body.add(nose);
  const capF = new THREE.Mesh(sideProfile([[2.35, 2.88], [3.92, 2.88], [3.62, 3.55], [3.32, 3.75], [2.35, 3.75]], 2.45), white); capF.castShadow = true; body.add(capF);
  const gls = [quad([1.2, 1.55, 4.6], [-1.2, 1.55, 4.6], [-1.17, 2.88, 3.93], [1.17, 2.88, 3.93])]; for (const sg of [1, -1]) gls.push(quad([sg * 1.25, 1.55, 2.45], [sg * 1.25, 1.55, 4.55], [sg * 1.25, 2.85, 3.92], [sg * 1.25, 2.85, 2.45]));
  body.add(new THREE.Mesh(mergeGeometries(gls), glass));
  for (const sg of [1, -1]) body.add(new THREE.Mesh(mergeGeometries([rodG(V(sg * 1.22, 1.52, 4.62), V(sg * 1.22, 2.9, 3.9), 0.05, 0x15171a), rodG(V(sg * 1.25, 1.52, 3.15), V(sg * 1.25, 2.9, 3.15), 0.04, 0x15171a), rodG(V(sg * 1.25, 1.52, 2.42), V(sg * 1.25, 2.9, 2.42), 0.05, 0x15171a)]), std({ vertexColors: true, roughness: 0.5 })));
  const P = []; P.push(BX(2.2, 0.45, 0.1, 0, 0.95, 4.93, 0x15171a), BX(2.6, 0.28, 0.25, 0, 0.55, 4.9, 0x202226), BX(2.5, 0.3, 0.3, 0, 0.55, -4.95, 0x202226));
  for (const s of [1, -1]) { const g = new THREE.BufferGeometry(); P.push(...mirrorArm(s, 1.2, 2.2, 4.3, 0.35, M)); void g; }
  // roof: A/C, vents, solar panels, ladder; rear: bike rack with two bikes, spare cover
  P.push(BX(0.9, 0.32, 1.1, 0, 3.92, 0.6, 0xe8e8e6), BX(0.5, 0.12, 0.5, 0, 3.81, -2.6, 0xd0d0ce));
  for (const z of [-1.4, -3.6]) P.push(BX(1.0, 0.05, 1.6, 0.55, 3.79, z, 0x1b2a4a), BX(1.0, 0.05, 1.6, -0.55, 3.79, z, 0x1b2a4a));
  for (let i = 0; i < 9; i++) P.push(BX(0.4, 0.04, 0.05, -0.85, 0.9 + i * 0.33, -4.97, 0x9aa0a6)); P.push(rodG(V(-1.05, 0.8, -4.97), V(-1.05, 3.75, -4.97), 0.025, 0x9aa0a6), rodG(V(-0.65, 0.8, -4.97), V(-0.65, 3.75, -4.97), 0.025, 0x9aa0a6));
  P.push(rodG(V(0.9, 1.3, -4.95), V(0.9, 1.3, -5.35), 0.03, 0x2a2c30), rodG(V(0.1, 1.3, -4.95), V(0.1, 1.3, -5.35), 0.03, 0x2a2c30), rodG(V(1.1, 1.3, -5.35), V(-0.1, 1.3, -5.35), 0.03, 0x2a2c30));
  for (const [dz, col] of [[-5.3, 0xc8102e], [-5.48, 0x1f8fff]]) { for (const x of [0.95, 0.05]) P.push(vc(at(new THREE.TorusGeometry(0.3, 0.03, 6, 22), x, 1.05, dz, 0, Math.PI / 2), 0x15171a)); P.push(rodG(V(0.95, 1.05, dz), V(0.55, 1.5, dz), 0.022, col), rodG(V(0.55, 1.5, dz), V(0.05, 1.05, dz), 0.022, col), rodG(V(0.55, 1.5, dz), V(0.3, 1.55, dz), 0.022, col), rodG(V(0.3, 1.55, dz), V(0.05, 1.05, dz), 0.022, col)); }
  // awning roll on the door side, entry step
  P.push(CY(0.09, 0.09, 4.2, 10, -1.3, 3.55, -0.9, 0x9aa0a6, Math.PI / 2), BX(0.3, 0.06, 0.8, -1.4, 0.42, 0.22, 0x2a2c30));
  // lights
  const head = LIGHT(0xfff4e0, 1.2); for (const s of [1, -1]) { const l = box(0.42, 0.18, 0.08, head); l.position.set(s * 0.86, 0.98, 4.9); l.rotation.y = s * 0.12; body.add(l); lampGroups.push({ g: l, mats: [head], kind: 'head', c: l.position.clone() }); }
  const tail = emissive(0xff1a1a, 0.3), rev = emissive(0xffffff, 0); for (const s of [1, -1]) { const t = box(0.14, 0.8, 0.06, tail); t.position.set(s * 1.15, 1.3, -4.93); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: t.position.clone() }); const r = box(0.12, 0.14, 0.06, rev); r.position.set(s * 1.15, 0.8, -4.93); body.add(r); }
  // cab interior: dash, captain chairs, driver
  P.push(BX(2.3, 0.5, 0.6, 0, 1.25, 4.15, 0x202226), BX(2.4, 0.05, 2.2, 0, 0.95, 3.45, 0x2b2e33), seatsG([[-0.62, 1.15, 2.9]], 0x6b5a45));
  body.add(vcMesh(P, { rough: 0.5, metal: 0.2 }));
  const wheels = wheelSet(body, [[1.03, 3.15, 0.5, 0.3, true], [-1.03, 3.15, 0.5, 0.3, true], [0.86, -2.45, 0.5, 0.26, false, false, true], [-0.86, -2.45, 0.5, 0.26, false, false, true]], M, std({ color: 0xd8d8d8, metalness: 0.8, roughness: 0.3 }), M.chrome);
  const swg = new THREE.Group(); swg.position.set(0.62, 1.72, 3.62); swg.rotation.x = 0.75; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 8, 28), dark));
  const cs = box(0.55, 0.14, 0.55, std({ color: 0x6b5a45, roughness: 0.7 })); cs.position.set(0.62, 1.15, 2.9); body.add(cs); const cb = box(0.55, 0.8, 0.12, cs.material); cb.position.set(0.62, 1.6, 2.6); body.add(cb);
  const dv = HOOK.seat({ group: body }, { hip: V(0.62, 1.3, 2.95), head: V(0.62, 2.12, 3.08), sw0: swg, R: 0.2, hz: -0.02, feet: [V(0.74, 0.92, 3.8), V(0.5, 0.92, 3.8)] }, spec); swg.userData.drv = dv;
  const cl = canvasScreen(512, 200);
  const extra = { inter: interStub(V(0.62, 2.18, 3.15), { steer: swg, cluster: cl }), animate(v, dt) { truckAnim(root, v); spinWheels(wheels, v); swg.rotation.z = (v.steer || 0) * 2.4; } };
  return finish(spec, { root, body, paint, deform: [nose], glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [rev] }, extra });
}

// ------------------------------------------------------------------ ACADEMY MINIBUS (Korean children's shuttle)
function buildAcademy(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.9, roughness: 0.25 });
  const dark = std({ color: 0x17181b, roughness: 0.6 }), glass = glassM(0.38), lampGroups = [];
  const Z0 = -2.98, Z1 = 0.3, W = 2.0, Y0 = 0.45, HH = 1.97; const shape = planShape(W, Z0, Z1, 0.12, 0.22); const per = shape.getLength();
  const pRear = (x) => x + W / 2, pL = (z) => W + (z - Z0), pR = (z) => 2 * W + (Z1 - Z0) + (Z1 - z);
  const T = wallTex(per, HH, (x, w, h, X, Yp) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); const dk = (p0, p1, y0, y1, r = 8) => { const a = X(p0), b = X(p1); x.fillStyle = '#121619'; rrect(x, Math.min(a, b), Yp(y1), Math.abs(b - a), Yp(y0) - Yp(y1), r); x.fill(); };
    // tinted side windows, rear window
    for (const [z0, z1] of [[-0.85, 0.2], [-2.05, -1.0], [-2.85, -2.2]]) { dk(pL(z0), pL(z1), 1.12, 1.82); dk(pR(z1), pR(z0), 1.12, 1.82); } dk(pRear(-0.8), pRear(0.8), 1.12, 1.8);
    // sliding door outline (kerb side)
    x.strokeStyle = '#555'; x.lineWidth = 4; x.strokeRect(Math.min(X(pR(0.25)), X(pR(-0.95))), Yp(1.95), Math.abs(X(pR(-0.95)) - X(pR(0.25))), Yp(0.1) - Yp(1.95));
    // academy name, phone, 어린이 보호차량 on the back
    x.textAlign = 'center'; x.textBaseline = 'middle'; const big = 0.3 * h / HH; x.fillStyle = '#c8102e'; x.font = `900 ${big}px sans-serif`;
    x.fillText('해피 영어학원', X(pL(-1.35)), Yp(0.78)); x.fillText('해피 영어학원', X(pR(-1.35)), Yp(0.78)); x.fillStyle = '#1b3a6b'; x.font = `800 ${big * 0.55}px sans-serif`; x.fillText('TEL 02-1234-5678', X(pL(-1.35)), Yp(0.45)); x.fillText('TEL 02-1234-5678', X(pR(-1.35)), Yp(0.45));
    x.fillStyle = '#111'; x.font = `900 ${big * 0.62}px sans-serif`; x.fillText('어린이 보호차량', X(pRear(0)), Yp(0.82)); x.font = `700 ${big * 0.42}px sans-serif`; x.fillText('어린이가 타고 있어요', X(pRear(0)), Yp(0.52)); });
  const wallM = physPaint(spec, opt, { clearcoat: 0.9, roughness: 0.25, map: T }); const [capG, wallG] = prismParts(prism(shape, Y0, HH, 6)); const capM = new THREE.Mesh(capG, paint); capM.castShadow = true; body.add(capM); const wm = new THREE.Mesh(wallG, wallM); wm.castShadow = true; body.add(wm);
  // front: short hood and raked windscreen
  const front = new THREE.Mesh(sideProfile([[0.25, 0.45], [2.97, 0.45], [2.99, 0.95], [2.78, 1.12], [2.15, 1.3], [0.25, 1.3]], 1.96), paint); front.castShadow = true; body.add(front);
  const capF = new THREE.Mesh(sideProfile([[0.25, 2.28], [1.56, 2.28], [1.42, 2.42], [0.25, 2.42]], 1.96), paint); body.add(capF);
  const gls = [quad([0.94, 1.33, 2.13], [-0.94, 1.33, 2.13], [-0.9, 2.27, 1.57], [0.9, 2.27, 1.57])]; for (const sg of [1, -1]) gls.push(quad([sg * 0.99, 1.32, 0.32], [sg * 0.99, 1.32, 2.1], [sg * 0.99, 2.25, 1.55], [sg * 0.99, 2.25, 0.32]));
  body.add(new THREE.Mesh(mergeGeometries(gls), glass)); for (const sg of [1, -1]) body.add(new THREE.Mesh(mergeGeometries([rodG(V(sg * 0.96, 1.3, 2.14), V(sg * 0.96, 2.3, 1.55), 0.035, 0xf5c400), rodG(V(sg * 0.98, 1.3, 0.3), V(sg * 0.98, 2.3, 0.3), 0.04, 0xf5c400), rodG(V(sg * 0.98, 1.3, 1.2), V(sg * 0.98, 2.3, 1.2), 0.03, 0xf5c400)]), paint));
  const P = []; P.push(BX(1.3, 0.28, 0.06, 0, 0.82, 3.0, 0x15171a), BX(2.04, 0.28, 0.24, 0, 0.5, 3.0, 0x202226), BX(2.04, 0.28, 0.24, 0, 0.5, -3.0, 0x202226), BX(0.52, 0.11, 0.02, 0, 0.5, 3.13, 0xf2f2f2));
  for (const s of [1, -1]) P.push(...mirrorArm(s, 1.0, 1.55, 1.6, 0.22, M));
  // roof signs "어린이 보호차량" front and back, with red/amber warning lamps
  const signT = canvasTex(512, 128, (x, w, h) => { x.fillStyle = '#ffd400'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = '900 70px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('어린이 보호차량', w / 2, h / 2 + 4); x.strokeStyle = '#111'; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8); });
  const signM = std({ map: signT, roughness: 0.4 }); const red = emissive(0xff2010, 0.3), amb = emissive(0xffa010, 0.3);
  for (const [z, ry] of [[1.25, 0], [-2.85, Math.PI]]) { const sg = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.3, 0.1), [dark, dark, dark, dark, signM, signM]); sg.position.set(0, 2.62, z); sg.rotation.y = ry; body.add(sg); P.push(BX(0.08, 0.2, 0.08, 0.4, 2.47, z, 0x2a2c30), BX(0.08, 0.2, 0.08, -0.4, 2.47, z, 0x2a2c30));
    for (const s of [1, -1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 14), s > 0 ? red : amb); l.rotation.x = Math.PI / 2; l.position.set(s * 0.72, 2.62, z + (ry ? -0.03 : 0.03)); body.add(l); } }
  // stop arm (opens when the bus stops)
  const arm = new THREE.Group(); arm.position.set(1.02, 1.35, 0.85); body.add(arm); const oct = new THREE.Mesh(new THREE.CircleGeometry(0.24, 8), std({ map: canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#d0101e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; x.lineTo(w / 2 + Math.cos(a) * 56, h / 2 + Math.sin(a) * 56); } x.closePath(); x.stroke(); x.fillStyle = '#fff'; x.font = '900 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('정지', w / 2, h / 2 + 2); }), side: THREE.DoubleSide, roughness: 0.4 }));
  oct.rotation.set(0, Math.PI / 2, Math.PI / 8); oct.position.set(0.02, 0, -0.3); arm.add(oct); arm.add(box(0.03, 0.04, 0.1, dark));
  // lights, wheels
  const head = LIGHT(0xfff4e0, 1.2); for (const s of [1, -1]) { const l = box(0.36, 0.16, 0.06, head); l.position.set(s * 0.72, 0.95, 2.95); l.rotation.y = s * 0.1; body.add(l); lampGroups.push({ g: l, mats: [head], kind: 'head', c: l.position.clone() }); }
  const tail = emissive(0xff1a1a, 0.3), rev = emissive(0xffffff, 0); for (const s of [1, -1]) { const t = box(0.12, 0.5, 0.05, tail); t.position.set(s * 0.93, 1.05, -2.99); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: t.position.clone() }); const r = box(0.1, 0.12, 0.05, rev); r.position.set(s * 0.93, 0.72, -2.99); body.add(r); }
  for (const s of [1, -1]) for (const z of [1.95, -1.6]) P.push(vc(at(new THREE.TorusGeometry(0.42, 0.05, 6, 16, Math.PI), s * 1.0, 0.36, z, 0, Math.PI / 2), 0x0d0e10));
  // cab interior + seats visible through the windscreen
  P.push(BX(1.8, 0.4, 0.5, 0, 1.12, 2.05, 0x202226), seatsG([[-0.48, 0.85, 0.85], [0.6, 0.85, -0.2], [0.15, 0.85, -0.2], [-0.4, 0.85, -0.2], [0.6, 0.85, -1.2], [0.15, 0.85, -1.2], [-0.4, 0.85, -1.2]], 0x3a4a6a));
  body.add(vcMesh(P, { rough: 0.5, metal: 0.15 }));
  const wheels = wheelSet(body, [[0.86, 1.95, 0.36, 0.24, true], [-0.86, 1.95, 0.36, 0.24, true], [0.86, -1.6, 0.36, 0.24, false], [-0.86, -1.6, 0.36, 0.24, false]], M, std({ color: 0xcfd2d6, metalness: 0.8, roughness: 0.3 }), M.chrome);
  const swg = new THREE.Group(); swg.position.set(0.48, 1.38, 1.6); swg.rotation.x = 0.55; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.024, 8, 28), dark));
  const ds = box(0.5, 0.14, 0.5, dark); ds.position.set(0.48, 0.85, 0.85); body.add(ds); const db = box(0.5, 0.7, 0.1, dark); db.position.set(0.48, 1.25, 0.58); body.add(db);
  const dv = HOOK.seat({ group: body }, { hip: V(0.48, 1.0, 0.9), head: V(0.48, 1.82, 1.02), sw0: swg, R: 0.19, hz: -0.02, feet: [V(0.6, 0.52, 1.8), V(0.36, 0.52, 1.8)] }, spec); swg.userData.drv = dv;
  const cl = canvasScreen(512, 200); let armK = 0, ft = 0;
  const extra = { inter: interStub(V(0.48, 1.88, 1.08), { steer: swg, cluster: cl }), setPaint(hex) { paint.color.set(hex); wallM.color.set(hex); }, animate(v, dt) {
    truckAnim(root, v); spinWheels(wheels, v); swg.rotation.z = (v.steer || 0) * 2.4; ft += dt; const stop = Math.abs(v.vLong || 0) < 0.8 && (v.speed ?? 0) < 0.8;
    armK = clamp(armK + (stop ? dt * 2 : -dt * 3), 0, 1); arm.rotation.y = armK * 1.45; const blink = (ft % 0.8) < 0.4; red.emissiveIntensity = stop && blink ? 3 : 0.3; amb.emissiveIntensity = !stop && (v.speed || 0) < 4 && blink ? 2.4 : 0.3;
  } };
  return finish(spec, { root, body, paint, deform: [front], glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [rev] }, extra });
}


// ------------------------------------------------------------------ small-vehicle helpers
function smallWheel(R, w, tireM, rimCol, spokes = 0) { const g = new THREE.Group(); const tg = tireGeo(R, w, 0.5, 28); const t = new THREE.Mesh(tg.g, tireM); t.castShadow = true; g.add(t);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(tg.rimR, tg.rimR, w * 0.82, 20), std({ color: rimCol, metalness: 0.6, roughness: 0.3 })); rim.rotation.z = Math.PI / 2; g.add(rim);
  if (spokes) for (let i = 0; i < spokes; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, tg.rimR * 1.7, R * 0.08), std({ color: 0x2a2c30, metalness: 0.5 })); sp.rotation.x = i * Math.PI / spokes; g.add(sp); } return g; }
function leanOf(st, v, dt, k = 1.0, max = 0.6) { const target = clamp(-Math.atan2(v.ayLat || 0, 9.81) * k, -max, max) * clamp((v.speed || 0) / 2.5, 0, 1); st.lean = lerp(st.lean, target, 1 - Math.exp(-dt * 7)); return st.lean; }
function riderVis(r, fp) { r.head.visible = r.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) r.parts[k].visible = !fp; }

// ------------------------------------------------------------------ ELECTRIC KICKBOARD
function buildKick(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.9, roughness: 0.25 });
  const dark = std({ color: 0x1a1b1e, roughness: 0.55, metalness: 0.3 }), grip = std({ color: 0x111214, roughness: 0.95 }), lampGroups = [];
  const deck = rbox(0.17, 0.055, 0.76, 0.02, dark); deck.position.set(0, 0.135, -0.03); deck.castShadow = true; body.add(deck); const tape = box(0.15, 0.005, 0.66, grip); tape.position.set(0, 0.165, -0.04); body.add(tape);
  const P = []; P.push(BX(0.12, 0.05, 0.12, 0, 0.17, 0.36, 0x2a2c30));
  const steer = new THREE.Group(); steer.position.set(0, 0.11, 0.43); steer.rotation.x = 0.12; body.add(steer);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.0, 12), paint); stem.position.y = 0.52; stem.castShadow = true; steer.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 10), dark); bar.rotation.z = Math.PI / 2; bar.position.y = 1.02; steer.add(bar);
  const grips = []; for (const s of [1, -1]) { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.11, 10), grip); g.rotation.z = Math.PI / 2; g.position.set(s * 0.22, 1.02, 0); steer.add(g); const mk = new THREE.Object3D(); mk.position.set(s * 0.21, 1.02, 0); steer.add(mk); grips.push(mk); }
  const disp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.06), std({ color: 0x0c0d0f, emissive: 0x40c8ff, emissiveIntensity: 0.6 })); disp.position.set(0, 1.04, 0.0); steer.add(disp);
  const head = LIGHT(0xffffff, 1.0); const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 14), head); hl.rotation.x = Math.PI / 2; hl.position.set(0, 0.72, 0.03); steer.add(hl);
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), dark); fork.position.set(0.04, 0.0, 0); steer.add(fork);
  const fw = smallWheel(0.11, 0.06, M.tire, 0x2a2c30, 5); steer.add(fw);
  const rw = smallWheel(0.11, 0.06, M.tire, 0x2a2c30, 5); rw.position.set(0, 0.11, -0.43); body.add(rw);
  const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.07, 18, 1, true, -0.2, 2.0), paint); fender.rotation.z = Math.PI / 2; fender.position.set(0, 0.11, -0.43); body.add(fender);
  const tail = emissive(0xff1a1a, 0.4); const tl = box(0.05, 0.02, 0.015, tail); tl.position.set(0, 0.2, -0.56); body.add(tl); lampGroups.push({ g: tl, mats: [tail], kind: 'tail', c: tl.position.clone() });
  P.push(rodG(V(0.06, 0.12, -0.2), V(0.11, 0.02, -0.28), 0.008, 0x2a2c30)); body.add(vcMesh(P));
  const rider = buildRider({ suit: 0xf2f2ee, suit2: 0x3d5a80, helmet: new THREE.Color(opt.paint || spec.paints[0]).getHex(), cap: 0xffffff, hat: 'helmet', shoe: 0x22252b, sole: 0xf4f4f2, hair: 0x2b1d14, kind: 'street' }); body.add(rider.group);
  const cl = canvasScreen(512, 200); const st = { lean: 0 };
  const extra = { inter: interStub(V(0, 1.62, -0.02), { steer, cluster: cl, hideInFP: [rider.head, rider.parts.torso] }), rider, animate(v, dt, fp) {
    const ln = leanOf(st, v, dt, 1.0, 0.5); root.position.set(v.x, v.y - v.wr, v.z); root.rotation.set(-(v.pitch || 0) * 0.4, v.yaw, ln, 'YXZ');
    steer.rotation.y = (v.steerAngle || 0); const w = v.wheels || []; fw.rotation.x = (w[0] && w[0].rot) || 0; rw.rotation.x = (w[2] && w[2].rot) || 0;
    root.updateMatrixWorld(true); const hands = grips.map(g => body.worldToLocal(g.getWorldPosition(V(0, 0, 0))));
    rider.pose({ hip: V(-ln * 0.05, 0.97, -0.08), neck: V(-ln * 0.1, 1.52, 0.02), hands, feet: [V(0.05, 0.2, 0.1), V(-0.05, 0.2, -0.22)], knee: [0.1, 0.2, 1], elbow: [0.6, -1, -0.2], headPitch: 0.05, footPitch: 0 }); riderVis(rider, fp);
  } };
  return finish(spec, { root, body, paint, deform: [], lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, extra });
}

// ------------------------------------------------------------------ ELECTRIC SKATEBOARD
function buildSkate(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.6, roughness: 0.3 });
  const grip = std({ color: 0x141517, roughness: 0.95 }), metal = std({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 }), urethane = std({ color: 0xe8f0d0, roughness: 0.5 }), lampGroups = [];
  const deckG = []; const flat = new THREE.BoxGeometry(0.24, 0.02, 0.64); flat.translate(0, 0.12, 0); deckG.push(flat); for (const s of [1, -1]) { const k = new THREE.BoxGeometry(0.24, 0.02, 0.16); k.translate(0, 0, s * 0.08); k.rotateX(-s * 0.32); k.translate(0, 0.12, s * 0.32); deckG.push(k); }
  const deck = new THREE.Mesh(mergeGeometries(deckG.map(g => g.toNonIndexed ? g.toNonIndexed() : g)), paint); deck.castShadow = true; body.add(deck); const top = new THREE.Mesh(mergeGeometries(deckG.map(g => g.clone().toNonIndexed())), grip); top.scale.set(0.98, 1, 0.99); top.position.y = 0.006; body.add(top);
  const P = []; for (const z of [0.27, -0.27]) { P.push(BX(0.08, 0.02, 0.1, 0, 0.1, z, 0x9aa0a6), BX(0.2, 0.03, 0.04, 0, 0.065, z, 0xb8bcc2)); }
  P.push(BX(0.16, 0.04, 0.4, 0, 0.088, 0, 0x1a1b1e), CY(0.025, 0.025, 0.07, 12, 0.06, 0.05, -0.22, 0x2a2c30, 0, Math.PI / 2)); body.add(vcMesh(P, { metal: 0.5, rough: 0.35 }));
  const led = emissive(0x40c8ff, 1.2); const ls = box(0.12, 0.006, 0.36, led); ls.position.set(0, 0.066, 0); body.add(ls);
  const wheels = []; for (const z of [0.27, -0.27]) for (const s of [1, -1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 18), urethane); w.rotation.z = Math.PI / 2; const g = new THREE.Group(); g.position.set(s * 0.115, 0.05, z); g.add(w); body.add(g); wheels.push({ g, front: z > 0 }); }
  const rider = buildRider({ suit: 0x23262c, suit2: 0x5d7fae, cap: 0xd62828, shoe: 0xd62828, sole: 0xf4f4f2, hair: 0x2b1d14, skin: 0xd6a07a, kind: 'street' }); rider.group.rotation.y = -Math.PI / 2; body.add(rider.group);
  const remote = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.035), std({ color: 0x1a1b1e })); body.add(remote);
  const cl = canvasScreen(512, 200); const st = { lean: 0 }; const steer = new THREE.Group(); body.add(steer);
  const extra = { inter: interStub(V(0, 1.58, 0), { steer, cluster: cl, hideInFP: [rider.head, rider.parts.torso] }), rider, animate(v, dt, fp) {
    const ln = leanOf(st, v, dt, 1.1, 0.45); root.position.set(v.x, v.y - v.wr, v.z);
    // ollie: the tail snaps down (nose up), the board levels out, knees tuck while airborne
    const o = this && this.ollie > 0 ? this.ollie : 0; if (o) this.ollie = Math.max(0, o - dt); const u = o ? 1 - o / 0.55 : 1;
    const pop = o ? (u < 0.16 ? Math.sin(u / 0.16 * Math.PI / 2) : Math.max(0, 1 - (u - 0.16) / 0.3)) : 0, tuck = o ? Math.sin(Math.min(1, u / 0.8) * Math.PI) : 0;
    root.rotation.set(-(v.pitch || 0) * 0.3 - pop * 0.36, v.yaw, ln * 0.6, 'YXZ');
    const w = v.wheels || []; for (const q of wheels) q.g.rotation.x = ((q.front ? w[0] : w[2]) || { rot: 0 }).rot || 0;
    // rider is turned sideways: local +x = board nose (+z), local +z = board's left (−x)
    const sway = Math.sin(performance.now() / 600) * 0.015; rider.pose({ hip: V(0.01, 0.97 - tuck * 0.16, sway), neck: V(0.06 + tuck * 0.05, 1.5 - tuck * 0.18, 0.04 + ln * 0.3), hands: [V(0.42, 1.02, 0.12), V(-0.36, 0.98, 0.1)], feet: [V(0.21, 0.15, 0), V(-0.22, 0.15, 0)], knee: [0.05, 0.25, 1], elbow: [0.8, -1, 0.2], headPitch: 0.05, footPitch: 0 });
    rider.group.updateMatrixWorld(true); const hp = rider.parts.hR.getWorldPosition(V(0, 0, 0)); remote.position.copy(body.worldToLocal(hp)); riderVis(rider, fp);
  } };
  return finish(spec, { root, body, paint, deform: [], lampGroups, lamps: { head: [led], tail: [], rev: [] }, extra });
}

// ------------------------------------------------------------------ GOLF CART
function buildGolf(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.9, roughness: 0.22 });
  const white = std({ color: 0xf4f4f2, roughness: 0.35 }), dark = std({ color: 0x1a1b1e, roughness: 0.6 }), tan = std({ color: 0xc9b48a, roughness: 0.7 }), glass = glassM(0.25), lampGroups = [];
  // tub, front cowl, rear body under the seat
  const cowl = rbox(1.14, 0.55, 0.6, 0.16, paint); cowl.position.set(0, 0.6, 0.92); cowl.castShadow = true; body.add(cowl);
  const rearB = rbox(1.16, 0.46, 1.0, 0.1, paint); rearB.position.set(0, 0.52, -0.45); rearB.castShadow = true; body.add(rearB);
  const floor = box(1.06, 0.06, 0.7, dark); floor.position.set(0, 0.3, 0.3); body.add(floor);
  const P = []; for (const s of [1, -1]) P.push(BX(0.08, 0.18, 2.3, s * 0.57, 0.3, 0.05, 0x2a2c30));
  // bench seat with backrest
  const seat = rbox(1.08, 0.12, 0.48, 0.05, tan); seat.position.set(0, 0.82, -0.12); body.add(seat); const back = rbox(1.08, 0.45, 0.1, 0.04, tan); back.position.set(0, 1.08, -0.38); back.rotation.x = -0.12; body.add(back);
  // canopy on four posts, folding windscreen
  const roof = rbox(1.26, 0.06, 1.75, 0.03, white); roof.position.set(0, 1.85, 0.05); roof.castShadow = true; body.add(roof);
  for (const s of [1, -1]) { P.push(rodG(V(s * 0.52, 0.86, 0.78), V(s * 0.55, 1.83, 0.62), 0.022, 0x2a2c30), rodG(V(s * 0.55, 0.76, -0.8), V(s * 0.56, 1.83, -0.66), 0.022, 0x2a2c30)); }
  body.add(new THREE.Mesh(quad([0.52, 0.95, 0.77], [-0.52, 0.95, 0.77], [-0.54, 1.75, 0.64], [0.54, 1.75, 0.64]), glass));
  // bag holder and two golf bags with clubs
  P.push(BX(1.0, 0.08, 0.5, 0, 0.8, -0.98, 0x2a2c30), BX(1.0, 0.5, 0.06, 0, 1.05, -1.2, 0x2a2c30));
  for (const [x, col] of [[0.25, 0x1f3f8a], [-0.25, 0xc8102e]]) { P.push(vc(at(new THREE.CylinderGeometry(0.13, 0.12, 0.85, 14), x, 1.2, -1.02, -0.35), col), vc(at(new THREE.CylinderGeometry(0.135, 0.135, 0.06, 14), x, 1.62, -0.87, -0.35), 0x15171a));
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const cx = x + Math.cos(a) * 0.06, cz = -0.86 + Math.sin(a) * 0.05; P.push(rodG(V(cx, 1.55, cz), V(cx, 1.82, cz + 0.07), 0.008, 0x9aa0a6), BX(0.035, 0.05, 0.08, cx, 1.85, cz + 0.1, 0x3a3d42)); } }
  // dash, steering column, cupholders, lights
  P.push(BX(0.9, 0.12, 0.28, 0, 0.92, 0.66, 0x1a1b1e));
  const swg = new THREE.Group(); swg.position.set(0.28, 1.1, 0.5); swg.rotation.x = 0.85; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 8, 26), dark)); P.push(rodG(V(0.28, 0.78, 0.74), V(0.28, 1.08, 0.52), 0.022, 0x1a1b1e));
  const head = LIGHT(0xfff4e0, 1.0); for (const s of [1, -1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), head); l.rotation.x = Math.PI / 2; l.position.set(s * 0.36, 0.72, 1.22); body.add(l); lampGroups.push({ g: l, mats: [head], kind: 'head', c: l.position.clone() }); }
  const tail = emissive(0xff1a1a, 0.3); for (const s of [1, -1]) { const t = box(0.1, 0.06, 0.03, tail); t.position.set(s * 0.45, 0.6, -0.96); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: t.position.clone() }); }
  body.add(vcMesh(P, { rough: 0.5, metal: 0.25 }));
  const wheels = wheelSet(body, [[0.49, 0.82, 0.23, 0.18, true], [-0.49, 0.82, 0.23, 0.18, true], [0.49, -0.82, 0.23, 0.18, false], [-0.49, -0.82, 0.23, 0.18, false]], M, std({ color: 0xe8e8e8, metalness: 0.85, roughness: 0.25 }), M.chrome);
  const dv = HOOK.seat({ group: body }, { hip: V(0.27, 0.92, -0.12), head: V(0.27, 1.68, -0.04), sw0: swg, R: 0.17, hz: -0.02, suit: 0xf2f2f2, suit2: 0x6b5a45, feet: [V(0.38, 0.35, 0.58), V(0.16, 0.35, 0.58)] }, spec); swg.userData.drv = dv;
  const mate = buildRider({ kind: 'driver', suit: 0x1f8fff, suit2: 0x2a2f3a, skin: 0xe2b394, hair: 0x2e2118 }); body.add(mate.group); mate.group.traverse(o => { if (o.isMesh) o.castShadow = false; });
  mate.pose({ hip: V(-0.28, 0.92, -0.12), neck: V(-0.28, 1.47, -0.08), hands: [V(-0.14, 0.95, 0.12), V(-0.42, 0.95, 0.12)], feet: [V(-0.18, 0.35, 0.5), V(-0.38, 0.35, 0.5)], knee: [0.1, 1, 0.15], elbow: [0.6, -1, -0.2], footPitch: -0.35 });
  const cl = canvasScreen(512, 200);
  const extra = { inter: interStub(V(0.27, 1.6, 0.22), { steer: swg, cluster: cl }), animate(v, dt) { truckAnim(root, v); spinWheels(wheels, v); swg.rotation.z = (v.steer || 0) * 2.2; } };
  return finish(spec, { root, body, paint, deform: [cowl], glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, extra });
}

// ------------------------------------------------------------------ KIDS' RIDE-ON ROADSTER
function buildKidCar(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 1, clearcoatRoughness: 0.05, roughness: 0.18, metalness: 0.05 });
  const black = std({ color: 0x141517, roughness: 0.55 }), silver = std({ color: 0xd8dadc, metalness: 0.7, roughness: 0.25 }), glass = glassM(0.3), lampGroups = [];
  const hood = loft([[0.02, 0.33, 0.08, 0.36, 3.2], [0.25, 0.345, 0.08, 0.37, 3.4], [0.48, 0.32, 0.09, 0.33, 3.2], [0.62, 0.25, 0.11, 0.27, 2.8]]); const hm = new THREE.Mesh(hood.patch(0, 1, 0, 1, 20, 24), paint); hm.castShadow = true; body.add(hm);
  const tailL = loft([[-0.63, 0.27, 0.1, 0.34, 2.8], [-0.5, 0.34, 0.08, 0.4, 3.3], [-0.3, 0.35, 0.08, 0.42, 3.4], [-0.22, 0.34, 0.08, 0.41, 3.4]]); const tm = new THREE.Mesh(tailL.patch(0, 1, 0, 1, 14, 24), paint); tm.castShadow = true; body.add(tm);
  const P = []; for (const s of [1, -1]) P.push(BX(0.05, 0.26, 0.3, s * 0.32, 0.22, -0.09, 0xffffff)); const sides = new THREE.Mesh(mergeGeometries(P.splice(0).map(g => { g.deleteAttribute('color'); return g; })), paint); body.add(sides);
  const seatM = box(0.4, 0.08, 0.3, black); seatM.position.set(0, 0.16, -0.12); body.add(seatM); const sb = box(0.4, 0.26, 0.06, black); sb.position.set(0, 0.3, -0.25); body.add(sb);
  const ws = new THREE.Mesh(quad([0.26, 0.36, 0.05], [-0.26, 0.36, 0.05], [-0.24, 0.52, -0.02], [0.24, 0.52, -0.02]), glass); body.add(ws);
  // toy details: grille, headlight decals, spoiler, exhaust tips, plate
  P.push(BX(0.26, 0.07, 0.02, 0, 0.19, 0.625, 0x15171a), BX(0.56, 0.03, 0.1, 0, 0.44, -0.6, 0x15171a), BX(0.03, 0.08, 0.05, 0.22, 0.4, -0.58, 0x15171a), BX(0.03, 0.08, 0.05, -0.22, 0.4, -0.58, 0x15171a));
  for (const s of [1, -1]) P.push(CY(0.02, 0.02, 0.05, 10, s * 0.12, 0.13, -0.64, 0xb8bcc2, Math.PI / 2));
  const plateT = textTex([['꼬마-1', 60, '#111', 0.55]], { w: 256, h: 96, bg: '#f2f2f2', border: '#111' }); const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), std({ map: plateT })); plate.position.set(0, 0.24, -0.635); plate.rotation.y = Math.PI; body.add(plate);
  const head = LIGHT(0xffffff, 0.8); for (const s of [1, -1]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), head); l.position.set(s * 0.19, 0.27, 0.605); l.rotation.x = -0.4; body.add(l); lampGroups.push({ g: l, mats: [head], kind: 'head', c: l.position.clone() }); }
  const tail = emissive(0xff1a1a, 0.3); for (const s of [1, -1]) { const t = box(0.08, 0.03, 0.01, tail); t.position.set(s * 0.2, 0.3, -0.632); body.add(t); }
  body.add(vcMesh(P, { rough: 0.4 }));
  const wheels = []; for (const [x, z, f] of [[0.33, 0.38, true], [-0.33, 0.38, true], [0.33, -0.38, false], [-0.33, -0.38, false]]) { const piv = new THREE.Group(); piv.position.set(x, 0.12, z); body.add(piv); const spin = smallWheel(0.12, 0.08, M.tire, 0xd8dadc, 5); piv.add(spin); wheels.push({ piv, spin, front: f, R: 0.12 }); }
  // small steering wheel + child driver (scaled rider)
  const swg = new THREE.Group(); swg.position.set(0, 0.42, 0.12); swg.rotation.x = 0.6; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.013, 8, 24), black)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 12), silver); hub.rotation.x = Math.PI / 2; swg.add(hub);
  const K = 0.58; const kid = buildRider({ kind: 'driver', suit: 0xffd21f, suit2: 0x1f5fb0, skin: 0xeac2a4, hair: 0x2e2118, shoe: 0xe8e8e8 }); kid.group.scale.setScalar(K); body.add(kid.group); kid.head.scale.setScalar(1.3);
  const S = (x, y, z) => V(x / K, y / K, z / K); const rz0 = swg.rotation.z; swg.rotation.z = 0; swg.updateMatrix(); const M0 = swg.matrix.clone(); swg.rotation.z = rz0; let last = 1e9;
  const pose = (a) => { const c = Math.cos(a), sn = Math.sin(a); const h0 = V(c * 0.075, sn * 0.075, -0.01).applyMatrix4(M0), h1 = V(-c * 0.075, -sn * 0.075, -0.01).applyMatrix4(M0);
    kid.pose({ hip: S(0, 0.26, -0.14), neck: S(0, 0.6, -0.1), hands: [h0.divideScalar(K), h1.divideScalar(K)], feet: [S(0.08, 0.14, 0.34), S(-0.08, 0.14, 0.34)], knee: [0.1, 1, 0.2], elbow: [0.6, -1, -0.2], footPitch: -0.5 }); };
  pose(0); const cl = canvasScreen(512, 200);
  const extra = { inter: interStub(V(0, 0.68, -0.06), { steer: swg, cluster: cl, hideInFP: [kid.head, kid.parts.torso] }), rider: kid, animate(v, dt, fp) { truckAnim(root, v); for (const w of wheels) { const pw = (v.wheels || [])[w.front ? 0 : 2] || { rot: 0 }; w.piv.rotation.y = w.front ? v.steerAngle || 0 : 0; w.spin.rotation.x = pw.rot || 0; }
    const a = clamp((v.steer || 0) * 2.2, -1.2, 1.2); swg.rotation.z = a; if (Math.abs(a - last) > 0.004) { last = a; pose(a); } riderVis(kid, fp); } };
  return finish(spec, { root, body, paint, deform: [hm], glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, extra });
}

// ------------------------------------------------------------------ MINI DRONE
function buildDrone(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.9, roughness: 0.25, metalness: 0.1 });
  const dark = std({ color: 0x1a1b1e, roughness: 0.45, metalness: 0.3 }), lampGroups = [];
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), paint); shell.scale.set(0.085, 0.04, 0.13); shell.position.set(0, 0.105, 0); shell.castShadow = true; body.add(shell);
  const base = rbox(0.15, 0.05, 0.24, 0.02, dark); base.position.set(0, 0.085, 0); body.add(base);
  const P = []; P.push(BX(0.06, 0.012, 0.1, 0, 0.142, -0.03, 0x2a2c30));
  const props = []; for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const mx = sx * 0.165, mz = sz * 0.15; P.push(rodG(V(sx * 0.05, 0.1, sz * 0.06), V(mx, 0.11, mz), 0.011, 0x1a1b1e), CY(0.017, 0.019, 0.03, 12, mx, 0.125, mz, 0x2a2c30), rodG(V(mx, 0.11, mz), V(mx, 0.0, mz), 0.005, 0x1a1b1e));
    const g = new THREE.Group(); g.position.set(mx, 0.145, mz); body.add(g); const bl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.003, 0.018), dark); g.add(bl); const bl2 = bl.clone(); bl2.rotation.y = Math.PI / 2; g.add(bl2);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), new THREE.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })); disc.rotation.x = -Math.PI / 2; disc.position.set(mx, 0.146, mz); body.add(disc); props.push({ g, disc, dir: sx * sz }); }
  // gimbal camera under the nose
  P.push(vc(at(new THREE.SphereGeometry(0.022, 14, 10), 0, 0.055, 0.1), 0x1a1b1e), CY(0.012, 0.012, 0.012, 14, 0, 0.055, 0.12, 0x0c0d0f, Math.PI / 2)); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.009, 14), std({ color: 0x3060a0, metalness: 0.9, roughness: 0.05 })); lens.position.set(0, 0.055, 0.127); body.add(lens);
  body.add(vcMesh(P, { rough: 0.45, metal: 0.25 }));
  const front = LIGHT(0xffffff, 1.2), back = emissive(0xff2a1a, 1.2); for (const [sx, sz, m] of [[1, 1, front], [-1, 1, front], [1, -1, back], [-1, -1, back]]) { const l = box(0.012, 0.008, 0.012, m); l.position.set(sx * 0.165, 0.105, sz * 0.15 + sz * 0.015); body.add(l); if (m === front) lampGroups.push({ g: l, mats: [front], kind: 'head', c: l.position.clone() }); }
  const cl = canvasScreen(512, 200); const steer = new THREE.Group(); body.add(steer); let pa = 0, ft = 0;
  const extra = { inter: interStub(V(0, 0.05, 0.14), { steer, cluster: cl }), animate(h, dt, fp, night) {
    root.position.set(h.x, h.y, h.z); root.rotation.set(h.pitch || 0, h.yaw || 0, h.roll || 0, 'YXZ'); const r = h.rotor || 0; pa += dt * r * 90; ft += dt;
    for (const p of props) { p.g.rotation.y = pa * p.dir; p.disc.visible = r > 0.4; p.g.visible = r < 0.9; } back.emissiveIntensity = (ft % 1) < 0.5 ? 2.5 : 0.3; front.emissiveIntensity = night ? 2 : 1.2;
  } };
  return finish(spec, { root, body, paint, deform: [], lampGroups, lamps: { head: [front], tail: [back], rev: [] }, extra });
}

// ------------------------------------------------------------------ KAYAK
function buildKayak(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.9, roughness: 0.25, metalness: 0.0 });
  const dark = std({ color: 0x1a1b1e, roughness: 0.6 }), lampGroups = [];
  const hull = loft([[-1.86, 0.03, 0.12, 0.2, 2.4], [-1.45, 0.22, -0.02, 0.26, 2.6], [-0.55, 0.35, -0.08, 0.3, 2.8], [0.35, 0.36, -0.08, 0.3, 2.8], [1.25, 0.23, -0.03, 0.28, 2.6], [1.86, 0.03, 0.12, 0.3, 2.4]]);
  const hm = new THREE.Mesh(hull.patch(0, 1, 0, 1, 50, 30), paint); hm.castShadow = true; body.add(hm);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 28), dark); well.scale.set(0.24, 1, 0.55); well.position.set(0, 0.29, -0.15); body.add(well);
  const P = []; P.push(BX(0.4, 0.3, 0.06, 0, 0.42, -0.52, 0x23262b));
  for (const z of [0.9, -1.05]) { for (const s of [1, -1]) P.push(rodG(V(s * 0.2, 0.3, z - 0.25), V(-s * 0.2, 0.3, z + 0.25), 0.006, 0x111111)); }
  for (const z of [1.8, -1.8]) P.push(vc(at(new THREE.TorusGeometry(0.05, 0.012, 6, 14), 0, 0.25, z, 0, Math.PI / 2), 0x111111)); P.push(BX(0.02, 0.12, 0.2, 0, -0.08, -1.55, 0x23262b));
  body.add(vcMesh(P));
  // paddler with life vest and a feathered double-bladed paddle
  const pad = buildRider({ kind: 'driver', suit: 0xff5a1f, suit2: 0x2a2f3a, skin: 0xd9a27c, hair: 0x17120e }); body.add(pad.group); pad.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const paddle = new THREE.Group(); paddle.position.set(0, 0.78, 0.15); body.add(paddle); const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.2, 8), std({ color: 0x2a2c30, metalness: 0.4 })); shaft.rotation.z = Math.PI / 2; paddle.add(shaft);
  const bladeM = std({ color: 0xf2f2f2, roughness: 0.4, side: THREE.DoubleSide }); for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.CircleGeometry(1, 20), bladeM); b.scale.set(0.24, 0.085, 1); b.position.x = s * 1.0; b.rotation.y = Math.PI / 2; b.rotation.x = s > 0 ? 0.4 : -0.4; paddle.add(b); }
  const hm1 = new THREE.Object3D(), hm2 = new THREE.Object3D(); hm1.position.x = 0.36; hm2.position.x = -0.36; paddle.add(hm1, hm2);
  const stand = new THREE.Group(); for (const z of [-0.8, 0.8]) { const b = box(0.5, 0.3, 0.12, std({ color: 0x3d4148, roughness: 0.85 })); b.position.set(0, -0.2, z); stand.add(b); } stand.position.y = -0.0; body.add(stand);
  const cl = canvasScreen(512, 200); const steer = new THREE.Group(); body.add(steer); let ph = 0;
  const extra = { stand, inter: interStub(V(0, 0.95, -0.05), { steer, cluster: cl, hideInFP: [pad.head, pad.parts.torso] }), rider: pad, animate(v, dt, fp) {
    boatAnim(root, v); const go = Math.abs(v.thr || 0) > 0.05 || Math.abs(v.vLong || 0) > 0.3; ph += dt * (go ? 2.2 + Math.abs(v.thr || 0) * 1.8 : 0.4) * Math.sign((v.thr || 0) + 0.01);
    const st = (v.steer || 0); paddle.rotation.set(0, Math.cos(ph) * 0.55 - st * 0.3, Math.sin(ph) * (go ? 0.5 : 0.12) + 0.02); paddle.position.y = 0.78 + Math.abs(Math.sin(ph)) * 0.04;
    root.updateMatrixWorld(true); const hands = [body.worldToLocal(hm1.getWorldPosition(V(0, 0, 0))), body.worldToLocal(hm2.getWorldPosition(V(0, 0, 0)))];
    pad.pose({ hip: V(0, 0.36, -0.28), neck: V(Math.sin(ph) * 0.03, 0.9, -0.16), hands, feet: [V(0.13, 0.22, 0.5), V(-0.13, 0.22, 0.5)], knee: [0.25, 1, 0.1], elbow: [0.8, -0.8, -0.2], headPitch: 0.05, footPitch: -0.6 }); riderVis(pad, fp);
  } };
  return finish(spec, { root, body, paint, deform: [], lampGroups, lamps: { head: [], tail: [], rev: [] }, extra });
}
