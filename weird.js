// ALL DRIVE — 이상한 차: ordinary-looking cars whose button does something weird.
// 팽이차 keeps spinning, 뒤집개차 flips in the air, 고슴도치차 grows spikes and drops spike traps, 벽돌차 builds walls,
// 고무줄차 turns giant or tiny, 유령차 drives through walls. Each one is a normal car model with a pivot added so it can spin and flip.
import * as THREE from 'three';
import { lerp } from './util.js?v=63';
import { std } from './vehicles4.js?v=63';
import { CARS, buildCar } from './cars.js?v=63';
const V = (x, y, z) => new THREE.Vector3(x, y, z); const TAU = Math.PI * 2;

// ------------------------------------------------------------------ specs: a normal car underneath, an odd button on top
const WEIRD = [
  ['topcar', 'hatch', 'spin', 'S', '팽이차', '빙글빙글 차', '버튼을 누르면 팽이처럼 빙글빙글 계속 돌면서 달려요', '#ff5a1f'],
  ['flipcar', 'muscle', 'flip', 'F', '뒤집개차', '공중 뒤집기 차', '버튼을 누르면 펄쩍 뛰어 공중에서 한 바퀴 뒤집기를 해요', '#2563eb'],
  ['spikecar', 'suv', 'spike', 'H', '고슴도치차', '가시 뿜뿜 차', '버튼을 누르면 차에서 가시가 쑥 나오고, 뒤에 가시 덫을 떨어뜨려요. 덫을 밟으면 펑! 튀어 올라요', '#4d7c0f'],
  ['wallcar', 'pickup', 'wall', 'B', '벽돌차', '벽 쌓기 트럭', '버튼을 누르면 차 뒤에 벽돌 벽이 쑥 솟아요. 벽은 10초 뒤에 사라져요', '#b91c1c'],
  ['rubbercar', 'mini', 'size', 'R', '고무줄차', '커졌다 작아졌다 차', '버튼을 누를 때마다 거인처럼 커졌다가, 꼬마처럼 작아졌다가, 원래대로 돌아와요', '#ec4899'],
  ['ghostcar', 'retro', 'ghost', 'G', '유령차', '벽 통과 차', '버튼을 누르면 10초 동안 투명해져서 벽도 나무도 건물도 그냥 지나가요', '#e5e7eb'],  ['roadster', 'gt', 'fly', 'R', '스카이 로드스터', '하늘을 나는 오픈카', '날기 버튼을 누르면 하늘로 떠올라 날아다니고, 한 번 더 누르면 사뿐히 내려와요. 연습장 루프에서는 아무리 느려도 떨어지지 않아요', '#e11d48', { cat: '스포츠', loopGrip: true, open: true }],
];
export const WEIRD_CARS = WEIRD.map(([id, from, weird, badge, name, cls, desc, color, o = {}]) => { const b = CARS.find(c => c.id === from);
  const shape = o.open ? { ...b.shape, cab: { ...b.shape.cab, open: true } } : b.shape; // the roadster: the GT with its roof taken off
  return { ...b, id, weird, badge, name, short: name, cls, desc, cat: o.cat || '이상한', loopGrip: !!o.loopGrip, shape, paints: [color, ...b.paints.filter(p => p.toLowerCase() !== color)], style: { ...b.style, rimFrac: b.style.rimFrac ?? (from === 'pickup' ? 0.62 : undefined) } }; });
const LABEL = { spin: ['빙글빙글', '그만 돌기'], flip: ['뒤집기'], spike: ['가시'], wall: ['벽 만들기'], size: ['크기 바꾸기'], ghost: ['유령'], fly: ['날기', '내리기'] };
export function weirdFx(sp) { const l = LABEL[sp.weird]; return { t: 'w' + sp.weird, w: true, l: l[0], l2: l[1] || l[0] }; }

// ------------------------------------------------------------------ small helpers
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c, rep = [1, 1]) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; return t; }
const rnd = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
let BRICK = null; function brickTex() { if (BRICK) return BRICK; const c = canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#e9dccb'; g.fillRect(0, 0, 256, 256); const r = rnd(9);
  for (let row = 0; row < 8; row++) for (let k = -1; k < 4; k++) { const x = k * 64 + (row % 2) * 32 + 3, y = row * 32 + 3; const v = 150 + r() * 50; g.fillStyle = `rgb(${v + 40},${v * 0.45 | 0},${v * 0.3 | 0})`; g.fillRect(x, y, 58, 26); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x, y + 20, 58, 6); }
  return (BRICK = ctex(c)); }

// chrome spikes that follow the real body shape: rays find the panels along the sides, both ends and the roof line.
// They stay hidden until the button is pressed.
function makeSpikes(car, bb) {
  const meshes = []; car.body.traverse(o => { if (o.isMesh && o.material === car.paint) meshes.push(o); }); if (!meshes.length) car.body.traverse(o => { if (o.isMesh && !(o.material && o.material.transparent)) meshes.push(o); });
  const ray = new THREE.Raycaster(); const hits = []; const y0 = bb.min.y, h = bb.max.y - bb.min.y, W2 = bb.max.x + 1, L2 = bb.max.z + 1;
  const cast = (o, d, need) => { ray.set(o, d); const r = ray.intersectObjects(meshes, false)[0]; if (!r || !r.face) return; const n = r.face.normal.clone().transformDirection(r.object.matrixWorld); if (n.dot(d) > 0) n.negate(); if (need(n)) hits.push({ p: r.point.clone(), n }); };
  for (let z = bb.min.z + 0.4; z < bb.max.z - 0.3; z += 0.36) for (const fy of [0.3, 0.5]) for (const s of [1, -1]) cast(V(s * W2, y0 + fy * h, z), V(-s, 0, 0), n => Math.abs(n.x) > 0.45);
  for (let x = bb.min.x + 0.3; x < bb.max.x - 0.25; x += 0.3) for (const s of [1, -1]) cast(V(x, y0 + 0.33 * h, s * L2), V(0, 0, -s), n => Math.abs(n.z) > 0.45);
  for (let z = bb.min.z + 0.2; z < bb.max.z - 0.2; z += 0.28) cast(V(0, bb.max.y + 1, z), V(0, -1, 0), n => n.y > 0.6);
  const cg = new THREE.ConeGeometry(0.055, 0.36, 8); cg.translate(0, 0.17, 0);
  const spikes = new THREE.InstancedMesh(cg, std({ color: 0xd9dde3, metalness: 0.95, roughness: 0.18 }), Math.max(1, hits.length)); spikes.castShadow = true; spikes.visible = false; car.body.add(spikes);
  car.body.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(car.body.matrixWorld).invert(), invQ = new THREE.Quaternion().setFromRotationMatrix(inv);
  const base = hits.map(({ p, n }) => { const d = n.clone().applyQuaternion(invQ); d.z -= 0.25; d.normalize(); return { p: p.clone().applyMatrix4(inv), q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d) }; });
  const mm = new THREE.Matrix4(), sc = new THREE.Vector3();
  spikes.userData.grow = (k) => { spikes.visible = k > 0.03; if (!spikes.visible) return; for (let i = 0; i < base.length; i++) { sc.set(0.5 + k * 0.5, k, 0.5 + k * 0.5); mm.compose(base[i].p, base[i].q, sc); spikes.setMatrixAt(i, mm); } spikes.instanceMatrix.needsUpdate = true; };
  spikes.userData.grow(0); spikes.count = base.length; return spikes;
}

// a normal car, with a pivot slipped between the root and the body so the car can spin and flip about its middle
export function buildWeird(spec, opt = {}) {
  const car = buildCar(spec, opt); const root = car.root; root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(car.body); const h0 = (bb.min.y + bb.max.y) / 2;
  const pivot = new THREE.Group(), off = new THREE.Group(); pivot.position.y = h0; off.position.y = -h0;
  for (const c of [...root.children]) off.add(c); pivot.add(off); root.add(pivot); car.pivot = pivot;
  if (spec.weird === 'spike') car.wSpikes = makeSpikes(car, bb);
  return car;
}

// ------------------------------------------------------------------ abilities
// back to normal: a car taken out of the garage again starts plain (cars are cached between drives)
export function resetWeird(car) { if (!car || !car.pivot) return; car.wSpin = false; car.wSpinA = 0; car.wFlip = null; car.wSpikeT = 0; car.wSizeI = 0; car.wScaleTo = car.wScale = 1; car.wGhostT = 0; car._wOn = false;
  car.wFly = false; car.pivot.rotation.set(0, 0, 0); car.root.scale.setScalar(1); if (car.wSpikes) { car.wSpikes.userData.grow(0); car.wSpikeK = 0; }
  ghostOff(car); }
// ghost look: while fading, every mesh wears a see-through copy of its material (originals are shared with other cars), then gets its own back
function ghostOn(car, a) {
  if (!car._ghost) { car._ghost = { list: [], copies: new Map() }; car.root.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material) && o !== car.wSpikes) car._ghost.list.push({ o, m: o.material }); }); }
  const G = car._ghost; if (!G.on) { G.on = true; for (const e of G.list) { let c = G.copies.get(e.m); if (!c) { c = e.m.clone(); G.copies.set(e.m, c); } else c.copy(e.m); c.userData.op = e.m.opacity ?? 1; c.transparent = true; c.depthWrite = false; e.o.material = c; } }
  for (const c of G.copies.values()) c.opacity = Math.min(c.userData.op, a);
}
function ghostOff(car) { const G = car && car._ghost; if (!G || !G.on) return; G.on = false; for (const e of G.list) e.o.material = e.m; }
export function makeWeird(ctx) {
  const { W, audio } = ctx; const walls = [], traps = [], stuck = new Set();
  // what this player makes is sent to the others (with the world it is in), so friends see it and run into it too
  const out = (t, d) => { if (ctx.weirdOut && W.map) ctx.weirdOut(t, { ...d, m: W.map.id }); };
  const r2 = (x) => Math.round(x * 100) / 100, uid = () => Math.random().toString(36).slice(2, 9);
  const trapG = (() => { const g = new THREE.Group(); const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.08, 18), std({ color: 0x2a2c30, metalness: 0.6, roughness: 0.4 })); plate.position.y = 0.04; g.add(plate);
    const sm = std({ color: 0xd6dadf, metalness: 0.8, roughness: 0.25 }); for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), sm); const a = i / 9 * TAU, r = i === 8 ? 0 : 0.42; c.position.set(Math.cos(a) * r, 0.29, Math.sin(a) * r); g.add(c); } return g; })();
  const WH = 2.2; const wallGeo = new THREE.BoxGeometry(6, WH, 0.5); wallGeo.translate(0, WH / 2, 0); let wallMat = null;
  const stuckG = new THREE.ConeGeometry(0.035, 0.2, 6); stuckG.translate(0, 0.09, 0); const stuckM = std({ color: 0xd6dadf, metalness: 0.85, roughness: 0.25 });
  function addTraps(list, own) {
    for (const [x, z, id] of list) { if (!isFinite(x) || !isFinite(z)) continue; const m = trapG.clone(); m.position.set(x, W.map.height(x, z) + 0.01, z); W.scene.add(m); traps.push({ m, x, z, id, own, age: 0 }); }
    const cap = (own, n) => { let k = traps.filter(t => t.own === own).length; for (let i = 0; i < traps.length && k > n; i++) if (traps[i].own === own) { W.scene.remove(traps[i].m); traps.splice(i, 1); i--; k--; } };
    cap(true, 9); cap(false, 18); }
  function dropTraps(veh) { const hx = Math.sin(veh.yaw), hz = Math.cos(veh.yaw); const list = [];
    for (const [back, side] of [[2.8, 0], [4.6, -1.2], [4.6, 1.2]]) list.push([r2(veh.x - hx * back + hz * side), r2(veh.z - hz * back - hx * side), uid()]);
    addTraps(list, true); out('wt', { p: list }); }
  function removeTrap(id) { const i = traps.findIndex(t => t.id === id); if (i >= 0) { W.scene.remove(traps[i].m); traps.splice(i, 1); } }
  function addWall(x, z, yaw, own) { if (!isFinite(x) || !isFinite(z) || !isFinite(yaw)) return; if (!wallMat) wallMat = std({ map: brickTex(), roughness: 0.85 }); const y0 = W.map.height(x, z);
    const m = new THREE.Mesh(wallGeo, wallMat.clone()); m.material.transparent = true; m.rotation.y = yaw; m.position.set(x, y0 - WH, z); m.castShadow = m.receiveShadow = true; W.scene.add(m);
    const c = { t: 'b', x, z, hx: 3, hz: 0.25, a: -yaw, kind: 'concrete', e: 0.3, noCam: true, h: y0 + WH }; W.map.colliders.add(c);
    walls.push({ m, c, own, age: 0, y0, x, z, ca: Math.cos(-yaw), sa: Math.sin(-yaw), fade: 1 });
    const cap = (own, n) => { let k = walls.filter(w => w.own === own).length; for (let i = 0; i < walls.length && k > n; i++) if (walls[i].own === own) { killWall(walls[i]); walls.splice(i, 1); i--; k--; } };
    cap(true, 5); cap(false, 15); audio.clack && audio.clack(1); }
  function makeWall(veh) { const hx = Math.sin(veh.yaw), hz = Math.cos(veh.yaw); const back = (veh.d0 || veh.d).L / 2 + 1.8; const x = r2(veh.x - hx * back), z = r2(veh.z - hz * back), a = Math.round(veh.yaw * 1000) / 1000;
    addWall(x, z, a, true); out('ww', { x, z, a }); }
  function blocksView(w) { // does the wall stand between the chase camera and the car?
    const cam = W.cam && W.cam.position, v = W.veh; if (!cam || !v) return false; const loc = (px, pz) => { const dx = px - w.x, dz = pz - w.z; return [dx * w.ca + dz * w.sa, -dx * w.sa + dz * w.ca]; };
    const [cu, cv] = loc(cam.x, cam.z), [pu, pv] = loc(v.x, v.z); if (cv * pv > 0) return false; const t = cv / (cv - pv); return Math.abs(cu + (pu - cu) * t) < 3.6 && cam.y < w.y0 + WH + 1.5; }
  function killWall(w) { W.scene && W.scene.remove(w.m); w.m.material.dispose(); w.c.h = -1; if (W.map && W.map.colliders.remove) W.map.colliders.remove(w.c); }
  // spikes stuck in a car that drove over a trap: little steel spikes in the tyres and sills for a few seconds
  function stick(car, T = 6) { if (!car || !car.root) return;
    if (!car._stuck) { const d = car.dims || {}, sh = (car.spec && car.spec.shape) || {}; const wr = d.wr || 0.35, tr = (sh.track || d.W * 0.85 || 1.6) / 2 + 0.12, zf = sh.zf ?? (d.L || 4.4) * 0.3, zr = sh.zr ?? -(d.L || 4.4) * 0.3; const pts = [];
      for (const z of [zf, zr]) for (const s of [1, -1]) for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.3; pts.push([V(s * tr, wr + Math.sin(a) * wr * 0.95, z + Math.cos(a) * wr * 0.95), V(s, Math.sin(a) * 0.6, Math.cos(a) * 0.6).normalize()]); }
      for (let k = 0; k < 6; k++) for (const s of [1, -1]) pts.push([V(s * (d.W || 1.9) * 0.49, wr * 1.1, zr + (zf - zr) * (k + 0.5) / 6), V(s, 0.3, -0.2).normalize()]);
      const im = new THREE.InstancedMesh(stuckG, stuckM, pts.length); const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1);
      pts.forEach(([p, n], i) => { q.setFromUnitVectors(V(0, 1, 0), n); mm.compose(p, q, one); im.setMatrixAt(i, mm); }); car._stuck = im; (car.pivot || car.root).add(im); }
    car._stuck.visible = true; car._stuckT = T; stuck.add(car); }
  function hitTrap(t, veh) { veh.vy = Math.max(veh.vy || 0, 7.5); veh.yawRate = (veh.yawRate || 0) + (Math.random() < 0.5 ? -1 : 1) * 7; veh.stuckT = 6; audio.boing && audio.boing(); audio.crash && audio.crash(6, 'metal');
    stick(W.car, 6); out('wh', { tid: t.id }); }
  return {
    press(car, veh, f) { if (!car || !veh) return false;
      switch (f.t) {
        case 'wspin': car.wSpin = !car.wSpin; audio.zoom && audio.zoom(); return car.wSpin;
        case 'wflip': if (car.wFlip == null && !veh.loop) { veh.vy = Math.max(veh.vy || 0, 9); car.wFlip = 0; audio.boing && audio.boing(); } return false;
        case 'wspike': car.wSpikeT = 8; dropTraps(veh); audio.clack && audio.clack(1); return true;
        case 'wwall': makeWall(veh); return false;
        case 'wsize': { car.wSizeI = ((car.wSizeI || 0) + 1) % 3; car.wScaleTo = [1, 2, 0.5][car.wSizeI]; audio.boing && audio.boing(); if (!veh.d0) veh.d0 = { ...veh.d }; const s = car.wScaleTo; veh.d = { ...veh.d0, L: veh.d0.L * s, W: veh.d0.W * s, H: veh.d0.H * s }; return car.wSizeI !== 0; }
        case 'wghost': car.wGhostT = 10; veh.ghost = true; audio.zoom && audio.zoom(); return true;
        case 'wfly': if (veh.loop) return false; if (!veh.flying) { veh.flying = { up: true }; veh.vy = Math.max(veh.vy || 0, 5); } else veh.flying.up = !veh.flying.up; car.wFly = veh.flying.up; audio.zoom && audio.zoom(); return car.wFly;
      } return false; },
    isOn(car, f) { if (!car) return false; return f.t === 'wspin' ? !!car.wSpin : f.t === 'wspike' ? (car.wSpikeT || 0) > 0 : f.t === 'wsize' ? (car.wSizeI || 0) !== 0 : f.t === 'wghost' ? (car.wGhostT || 0) > 0 : f.t === 'wfly' ? !!car.wFly : false; },
    tick(car, dt, local) { if (!car || !car.pivot) return; const veh = local ? W.veh : null;
      if (!local) { car.wSpin = !!car.fxOn && car.spec.weird === 'spin'; car.wSpikeT = car.fxOn && car.spec.weird === 'spike' ? 1 : 0; car.wScaleTo = car.fxOn && car.spec.weird === 'size' ? 2 : 1; car.wGhostT = car.fxOn && car.spec.weird === 'ghost' ? 1 : 0; }
      else if (car.spec.weird === 'fly') car.wFly = !!(veh && veh.flying && veh.flying.up);
      // spin: keeps turning; when stopped it settles back facing forward
      if (car.wSpin) car.wSpinA = ((car.wSpinA || 0) + dt * 9) % TAU; else if (car.wSpinA) { const left = TAU - car.wSpinA; car.wSpinA = left < dt * 9 ? 0 : car.wSpinA + dt * 9; }
      car.pivot.rotation.y = car.wSpinA || 0;
      // flip: one full roll over the nose while in the air
      if (car.wFlip != null) { car.wFlip += dt / 0.85; if (car.wFlip >= 1) car.wFlip = null; } car.pivot.rotation.x = car.wFlip != null ? -car.wFlip * TAU : 0;
      // spikes grow out, then go back in
      if (car.wSpikeT > 0) car.wSpikeT -= dt; if (car.wSpikes) { const want = car.wSpikeT > 0 ? 1 : 0; const k = lerp(car.wSpikeK || 0, want, 1 - Math.exp(-dt * 10)); if (Math.abs(k - (car.wSpikeK || 0)) > 0.002) car.wSpikes.userData.grow(k); car.wSpikeK = k; }
      // size: grow or shrink smoothly (the camera follows car.wScale)
      car.wScale = lerp(car.wScale || 1, car.wScaleTo || 1, 1 - Math.exp(-dt * 6)); car.root.scale.setScalar(car.wScale);
      // ghost: fade, and stop colliding until the time is up
      if (car.wGhostT > 0) { car.wGhostT -= dt; if (car.wGhostT > 0) ghostOn(car, car.wGhostT < 1 ? 0.35 + (1 - car.wGhostT) * 0.6 : 0.35); else { ghostOff(car); if (veh) veh.ghost = false; } } else ghostOff(car);
    },
    // every frame, whatever car this player drives: traps, walls and stuck spikes (mine and my friends')
    tickAll(dt) { if (!W.map) return; const veh = W.veh;
      for (let i = traps.length - 1; i >= 0; i--) { const t = traps[i]; t.age += dt; if (t.age > 30) { W.scene.remove(t.m); traps.splice(i, 1); continue; }
        if (t.age > 1.0 && veh && !veh.ghost && !veh.airborne && !veh.isRocket && Math.hypot(veh.x - t.x, veh.z - t.z) < 1.5) { W.scene.remove(t.m); traps.splice(i, 1); hitTrap(t, veh); } }
      for (let i = walls.length - 1; i >= 0; i--) { const w = walls[i]; w.age += dt; w.m.position.y = w.y0 - WH * Math.max(0, 1 - w.age / 0.35); if (w.age > 10) { killWall(w); walls.splice(i, 1); continue; }
        const want = blocksView(w) ? 0.3 : 1; w.fade += (want - w.fade) * Math.min(1, dt * 8); w.m.material.opacity = w.fade; w.m.material.depthWrite = w.fade > 0.95; }
      for (const c of stuck) { c._stuckT -= dt; if (c._stuckT <= 0) { c._stuck.visible = false; stuck.delete(c); } }
      if (veh && veh.stuckT > 0) veh.stuckT = Math.max(0, veh.stuckT - dt);
    },
    // a friend's wall, traps or trap hit arrived over the network
    remote(type, d, car) { if (!d || !W.map) return; if (type === 'wh') { if (d.tid) removeTrap(String(d.tid)); if (car) stick(car, 6); return; } if (d.m !== W.map.id) return;
      if (type === 'ww') addWall(+d.x, +d.z, +d.a, false); else if (type === 'wt' && Array.isArray(d.p)) addTraps(d.p.slice(0, 6).map(e => [+e[0], +e[1], String(e[2])]), false); },
    stick,
    clear() { for (const t of traps) W.scene && W.scene.remove(t.m); traps.length = 0; for (const w of walls) killWall(w); walls.length = 0; for (const c of stuck) { c._stuck.visible = false; } stuck.clear(); resetWeird(W.car); if (W.veh) { W.veh.ghost = false; W.veh.flying = null; W.veh.stuckT = 0; if (W.veh.d0) { W.veh.d = { ...W.veh.d0 }; } } },
    counts() { return { walls: walls.length, traps: traps.length }; },
  };
}
