// ALL DRIVE — 이상한 차: ordinary-looking cars whose button does something weird.
// 팽이차 keeps spinning, 뒤집개차 flips in the air, 고슴도치차 grows spikes and drops spike traps, 벽돌차 builds walls,
// 고무줄차 turns giant or tiny, 유령차 drives through walls. Each one is a normal car model with a pivot added so it can spin and flip.
import * as THREE from 'three';
import { lerp } from './util.js?v=57';
import { std } from './vehicles4.js?v=57';
import { CARS, buildCar } from './cars.js?v=57';
const V = (x, y, z) => new THREE.Vector3(x, y, z); const TAU = Math.PI * 2;

// ------------------------------------------------------------------ specs: a normal car underneath, an odd button on top
const WEIRD = [
  ['topcar', 'hatch', 'spin', 'S', '팽이차', '빙글빙글 차', '버튼을 누르면 팽이처럼 빙글빙글 계속 돌면서 달려요', '#ff5a1f'],
  ['flipcar', 'muscle', 'flip', 'F', '뒤집개차', '공중 뒤집기 차', '버튼을 누르면 펄쩍 뛰어 공중에서 한 바퀴 뒤집기를 해요', '#2563eb'],
  ['spikecar', 'suv', 'spike', 'H', '고슴도치차', '가시 뿜뿜 차', '버튼을 누르면 차에서 가시가 쑥 나오고, 뒤에 가시 덫을 떨어뜨려요. 덫을 밟으면 펑! 튀어 올라요', '#4d7c0f'],
  ['wallcar', 'pickup', 'wall', 'B', '벽돌차', '벽 쌓기 트럭', '버튼을 누르면 차 뒤에 벽돌 벽이 쑥 솟아요. 벽은 10초 뒤에 사라져요', '#b91c1c'],
  ['rubbercar', 'mini', 'size', 'R', '고무줄차', '커졌다 작아졌다 차', '버튼을 누를 때마다 거인처럼 커졌다가, 꼬마처럼 작아졌다가, 원래대로 돌아와요', '#ec4899'],
  ['ghostcar', 'retro', 'ghost', 'G', '유령차', '벽 통과 차', '버튼을 누르면 10초 동안 투명해져서 벽도 나무도 건물도 그냥 지나가요', '#e5e7eb'],
];
export const WEIRD_CARS = WEIRD.map(([id, from, weird, badge, name, cls, desc, color]) => { const b = CARS.find(c => c.id === from);
  return { ...b, id, weird, badge, name, short: name, cls, desc, cat: '이상한', paints: [color, ...b.paints.filter(p => p.toLowerCase() !== color)], style: { ...b.style, rimFrac: b.style.rimFrac ?? (from === 'pickup' ? 0.62 : undefined) } }; });
const LABEL = { spin: ['빙글빙글', '그만 돌기'], flip: ['뒤집기'], spike: ['가시'], wall: ['벽 만들기'], size: ['크기 바꾸기'], ghost: ['유령'] };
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
  car.pivot.rotation.set(0, 0, 0); car.root.scale.setScalar(1); if (car.wSpikes) { car.wSpikes.userData.grow(0); car.wSpikeK = 0; }
  ghostOff(car); }
// ghost look: while fading, every mesh wears a see-through copy of its material (originals are shared with other cars), then gets its own back
function ghostOn(car, a) {
  if (!car._ghost) { car._ghost = { list: [], copies: new Map() }; car.root.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material) && o !== car.wSpikes) car._ghost.list.push({ o, m: o.material }); }); }
  const G = car._ghost; if (!G.on) { G.on = true; for (const e of G.list) { let c = G.copies.get(e.m); if (!c) { c = e.m.clone(); G.copies.set(e.m, c); } else c.copy(e.m); c.userData.op = e.m.opacity ?? 1; c.transparent = true; c.depthWrite = false; e.o.material = c; } }
  for (const c of G.copies.values()) c.opacity = Math.min(c.userData.op, a);
}
function ghostOff(car) { const G = car && car._ghost; if (!G || !G.on) return; G.on = false; for (const e of G.list) e.o.material = e.m; }
export function makeWeird(ctx) {
  const { W, audio } = ctx; const walls = [], traps = [];
  const trapG = (() => { const g = new THREE.Group(); const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.08, 18), std({ color: 0x2a2c30, metalness: 0.6, roughness: 0.4 })); plate.position.y = 0.04; g.add(plate);
    const sm = std({ color: 0xd6dadf, metalness: 0.8, roughness: 0.25 }); for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), sm); const a = i / 9 * TAU, r = i === 8 ? 0 : 0.42; c.position.set(Math.cos(a) * r, 0.29, Math.sin(a) * r); g.add(c); } return g; })();
  const WH = 2.2; const wallGeo = new THREE.BoxGeometry(6, WH, 0.5); wallGeo.translate(0, WH / 2, 0); let wallMat = null; // low enough that the chase camera sees over it
  function dropTraps(veh) { const hx = Math.sin(veh.yaw), hz = Math.cos(veh.yaw);
    for (const [back, side] of [[2.8, 0], [4.6, -1.2], [4.6, 1.2]]) { const x = veh.x - hx * back + hz * side, z = veh.z - hz * back - hx * side; const m = trapG.clone(); m.position.set(x, W.map.height(x, z) + 0.01, z); W.scene.add(m); traps.push({ m, x, z, age: 0 }); }
    while (traps.length > 9) { const t = traps.shift(); W.scene.remove(t.m); } }
  function makeWall(veh) { if (!wallMat) wallMat = std({ map: brickTex(), roughness: 0.85 }); const hx = Math.sin(veh.yaw), hz = Math.cos(veh.yaw); const back = (veh.d0 || veh.d).L / 2 + 1.8; const x = veh.x - hx * back, z = veh.z - hz * back;
    const m = new THREE.Mesh(wallGeo, wallMat.clone()); m.material.transparent = true; m.rotation.y = veh.yaw; m.position.set(x, W.map.height(x, z) - WH, z); m.castShadow = m.receiveShadow = true; W.scene.add(m);
    const c = { t: 'b', x, z, hx: 3, hz: 0.25, a: -veh.yaw, kind: 'concrete', e: 0.3, noCam: true, h: W.map.height(x, z) + WH }; W.map.colliders.add(c); walls.push({ m, c, age: 0, y0: W.map.height(x, z), x, z, ca: Math.cos(-veh.yaw), sa: Math.sin(-veh.yaw), fade: 1 });
    while (walls.length > 5) killWall(walls.shift()); audio.clack && audio.clack(1); }
  function blocksView(w) { // does the wall stand between the chase camera and the car?
    const cam = W.cam && W.cam.position, v = W.veh; if (!cam || !v) return false; const loc = (px, pz) => { const dx = px - w.x, dz = pz - w.z; return [dx * w.ca + dz * w.sa, -dx * w.sa + dz * w.ca]; };
    const [cu, cv] = loc(cam.x, cam.z), [pu, pv] = loc(v.x, v.z); if (cv * pv > 0) return false; const t = cv / (cv - pv); return Math.abs(cu + (pu - cu) * t) < 3.6 && cam.y < w.y0 + WH + 1.5; }
  function killWall(w) { W.scene && W.scene.remove(w.m); w.m.material.dispose(); w.c.h = -1; if (W.map && W.map.colliders.remove) W.map.colliders.remove(w.c); }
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
      if (car.wSpikeT > 0) car.wSpikeT -= dt; if (car.wSpikes) { const want = car.wSpikeT > 0 ? 1 : 0; const k = lerp(car.wSpikeK || 0, want, 1 - Math.exp(-dt * 10)); if (Math.abs(k - (car.wSpikeK || 0)) > 0.002) car.wSpikes.userData.grow(k); car.wSpikeK = k; }
      // size: grow or shrink smoothly (the camera follows car.wScale)
      car.wScale = lerp(car.wScale || 1, car.wScaleTo || 1, 1 - Math.exp(-dt * 6)); car.root.scale.setScalar(car.wScale);
      // ghost: fade, and stop colliding until the time is up
      if (car.wGhostT > 0) { car.wGhostT -= dt; if (car.wGhostT > 0) ghostOn(car, car.wGhostT < 1 ? 0.35 + (1 - car.wGhostT) * 0.6 : 0.35); else { ghostOff(car); if (veh) veh.ghost = false; } } else ghostOff(car);
      if (!local) return;
      // spike traps: armed after a moment; driving over one throws you up and spins you
      for (let i = traps.length - 1; i >= 0; i--) { const t = traps[i]; t.age += dt; if (t.age > 30) { W.scene.remove(t.m); traps.splice(i, 1); continue; }
        if (t.age > 1.0 && veh && !veh.ghost && Math.hypot(veh.x - t.x, veh.z - t.z) < 1.5 && !veh.airborne) { veh.vy = Math.max(veh.vy || 0, 7.5); veh.yawRate = (veh.yawRate || 0) + (Math.random() < 0.5 ? -1 : 1) * 7; audio.boing && audio.boing(); W.scene.remove(t.m); traps.splice(i, 1); } }
      // walls rise out of the ground, stay 10 seconds, then vanish
      for (let i = walls.length - 1; i >= 0; i--) { const w = walls[i]; w.age += dt; w.m.position.y = w.y0 - WH * Math.max(0, 1 - w.age / 0.35); if (w.age > 10) { killWall(w); walls.splice(i, 1); continue; }
        const want = blocksView(w) ? 0.3 : 1; w.fade += (want - w.fade) * Math.min(1, dt * 8); w.m.material.opacity = w.fade; w.m.material.depthWrite = w.fade > 0.95; }
    },
    clear() { for (const t of traps) W.scene && W.scene.remove(t.m); traps.length = 0; for (const w of walls) killWall(w); walls.length = 0; resetWeird(W.car); if (W.veh) { W.veh.ghost = false; if (W.veh.d0) { W.veh.d = { ...W.veh.d0 }; } } },
    counts() { return { walls: walls.length, traps: traps.length }; },
  };
}
