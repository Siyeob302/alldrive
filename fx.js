// Vehicle functions: one button per vehicle — hazard lights, siren, digging, dumping, pouring, forks, jumping, searchlight, smoke, photo, music
import * as THREE from 'three';
import { weirdFx, makeWeird } from './weird.js?v=63';

export function fxOf(sp) {
  if (!sp) return null; const id = sp.id, k = sp.kind;
  if (sp.tank) return sp.missile ? { t: 'missile', l: '유도탄' } : { t: 'fire', l: '발사', cool: true };
  if (sp.sat) return { t: 'sat', l: '위성 분리' };
  if (sp.weird) return weirdFx(sp); // 이상한 차: spin, flip, spikes, walls, size, ghost
  if (sp.rocket || sp.walk) return null; // rockets: thrust and the stick are all there is; people have no hazard lights
  if (sp.siren) return { t: 'siren', l: '사이렌', l2: '사이렌 끄기' };
  if (id === 'excavator') return { t: 'dig', l: '파기', l2: '멈추기' };
  if (sp.dump) return { t: 'dump', l: '붓기', l2: '내리기' };
  if (id === 'mixer') return { t: 'pour', l: '붓기', l2: '멈추기' };
  if (id === 'forklift') return { t: 'lift', l: '올리기', l2: '내리기' };
  if (id === 'icecream') return { t: 'music', l: '음악', l2: '음악 끄기' };
  if (id === 'skate' || id === 'kickboard' || k === 'bicycle') return { t: 'jump', l: '점프' };
  if (id === 'airshow') return { t: 'smoke', l: '연기', l2: '연기 끄기' };
  if (id === 'drone') return { t: 'photo', l: '사진' };
  if (id === 'kayak') return null;
  if (k === 'heli' || k === 'plane' || k === 'boat' || k === 'sub') return { t: 'light', l: '조명', l2: '조명 끄기' };
  return null; // ordinary road vehicles: the left/right turn signals (blinkOf) are their buttons
}
// a second button for vehicles with two jobs: the fire engine's siren and its ladder
export function fx2Of(sp) { if (!sp) return null; if (sp.id === 'firetruck') return { t: 'ladder', l: '사다리 올리기', l2: '사다리 내리기' }; if (sp.kind === 'plane' && !sp.vS && !sp.rocket) return { t: 'land', l: '자동 착륙', l2: '착륙 취소' }; return null; } // planes: 착륙 모드
// left/right turn signals for anything with lamps that drives on roads
export function blinkOf(sp) {
  if (!sp || sp.rocket || sp.walk || sp.tank || sp.cat === '공공' || sp.cat === '이상한') return false; const k = sp.kind, id = sp.id; /* public-service vehicles (taxi, police, ambulance, buses, fire engine, garbage truck): no turn-signal buttons */
  if (k === 'bicycle' || k === 'heli' || k === 'plane' || k === 'boat' || k === 'sub') return false;
  return !['skate', 'kickboard', 'kayak', 'drone'].includes(id);
}
const TOGGLE = new Set(['siren', 'dig', 'dump', 'pour', 'lift', 'music', 'smoke', 'light', 'hazard', 'ladder']);
export const fxToggles = (f) => !!f && TOGGLE.has(f.t);

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function radial(inner, outer) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner); gr.addColorStop(0.3, outer); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function beamTex() { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function makeFx(ctx) { // ctx: { W, audio, getHeight(x,z), getWater(x,z) }
  const { W, audio } = ctx;
  const amber = new THREE.SpriteMaterial({ map: radial('rgba(255,255,255,1)', 'rgba(255,170,40,0.85)'), color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffa21a, toneMapped: false });
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex(), color: 0xfff1c8, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const poolMat = new THREE.MeshBasicMaterial({ map: radial('rgba(255,250,230,1)', 'rgba(255,240,200,0.55)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const tmpV = V(), tmpV2 = V(), tmpQ = new THREE.Quaternion(), M = new THREE.Matrix4(), col = new THREE.Color();
  let scene = null;

  // ---------------- debris particles (dirt, concrete, smoke puffs share one pool each)
  function pool(geo, mat, max) {
    const mesh = new THREE.InstancedMesh(geo, mat, max); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < max; i++) mesh.setColorAt(i, col.setHex(0xffffff)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    return { mesh, max, P: [] };
  }
  const dirt = pool(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), 320);
  function spawn(pl, p) { if (pl.P.length >= pl.max) pl.P.shift(); pl.P.push(p); }
  const DIRT = [0x6b4a2b, 0x7a5533, 0x5c3f24, 0x8a6440], CONC = [0x9a9a96, 0x8c8c88, 0xa8a8a2];
  function dirtBits(x, y, z, vx, vy, vz, n, kind, spread = 0.6) {
    const pal = kind === 'concrete' ? CONC : DIRT; const gy = ctx.getHeight(x, z);
    for (let i = 0; i < n; i++) spawn(dirt, { x: x + (Math.random() - 0.5) * spread, y, z: z + (Math.random() - 0.5) * spread, vx: vx + (Math.random() - 0.5) * 1.2, vy: vy + Math.random() * 0.8, vz: vz + (Math.random() - 0.5) * 1.2, s: 0.6 + Math.random() * 1.1, c: pal[(Math.random() * pal.length) | 0], gy, life: 3, r: Math.random() * 6 });
  }
  function stepPool(pl, dt, kind) {
    const P = pl.P; let n = 0;
    for (let i = 0; i < P.length; i++) { const p = P[i]; p.life -= dt;
      if (kind === 'dirt') { p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += dt * 6; if (p.y < p.gy + 0.05) p.life = 0; }
      else { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 0.97; p.vy = p.vy * 0.97 + 0.15 * dt; p.vz *= 0.97; }
      if (p.life <= 0) continue; P[n++] = p; }
    P.length = n; const m = pl.mesh;
    for (let i = 0; i < n; i++) { const p = P[i]; let s = p.s; if (kind === 'puff') { const a = 1 - p.life / p.L; s = p.s * (0.35 + 2.6 * Math.sqrt(a)) * Math.min(1, p.life / 0.6); } else s *= 1;
      tmpQ.setFromAxisAngle(tmpV2.set(0.3, 1, 0.2).normalize(), p.r || 0); M.compose(tmpV.set(p.x, p.y, p.z), tmpQ, tmpV2.set(s, s, s)); m.setMatrixAt(i, M); m.setColorAt(i, col.setHex(p.c)); }
    m.count = n; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  // ---------------- piles that grow where dirt / concrete lands
  const piles = []; const pileGeo = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const pileMats = { dirt: new THREE.MeshStandardMaterial({ color: 0x6e4d2e, roughness: 1, flatShading: true }), concrete: new THREE.MeshStandardMaterial({ color: 0x9c9c98, roughness: 0.85 }) };
  { const p = pileGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.12 * Math.sin(x * 7.1 + z * 3.3) * Math.cos(z * 5.7 - x * 2.1) * (y > 0.02 ? 1 : 0); p.setXYZ(i, x * n, y * n, z * n); } pileGeo.computeVertexNormals(); }
  function feedPile(x, z, kind, amt) {
    let best = null, bd = 2.6; for (const p of piles) { if (p.kind !== kind) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    if (!best) { if (piles.length >= 8) { const old = piles.shift(); old.mesh.parent && old.mesh.parent.remove(old.mesh); } const mesh = new THREE.Mesh(pileGeo, pileMats[kind]); mesh.receiveShadow = true; mesh.castShadow = true; best = { x, z, kind, v: 0, age: 0, mesh }; piles.push(best); if (scene) scene.add(mesh); }
    best.v = Math.min(6, best.v + amt); best.age = 0; best.x += (x - best.x) * 0.05; best.z += (z - best.z) * 0.05;
    const r = 0.5 + 1.25 * Math.sqrt(best.v), h = (kind === 'concrete' ? 0.12 : 0.22) + (kind === 'concrete' ? 0.18 : 0.55) * Math.sqrt(best.v); best.mesh.scale.set(r, h, r * 0.9); best.mesh.position.set(best.x, ctx.getHeight(best.x, best.z) - 0.02, best.z);
  }
  function stepPiles(dt) { for (let i = piles.length - 1; i >= 0; i--) { const p = piles[i]; p.age += dt; if (p.age > 60) { p.mesh.position.y -= dt * 0.25; if (p.age > 66) { p.mesh.parent && p.mesh.parent.remove(p.mesh); piles.splice(i, 1); } } } }

  // ---------------- per-car rigs
  function canon(car, fn) { const r = car.root; const p0 = r.position.clone(), q0 = r.quaternion.clone(), s0 = r.scale.clone(); r.position.set(0, 0, 0); r.quaternion.identity(); r.updateMatrixWorld(true); try { return fn(); } finally { r.position.copy(p0); r.quaternion.copy(q0); r.scale.copy(s0); r.updateMatrixWorld(true); } }
  function rigHazard(car) {
    const body = car.body || car.root; const spots = canon(car, () => {
      const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(); const all = new THREE.Box3(); body.traverse(o => { if (o.isMesh && o.visible && o.geometry) { const b = new THREE.Box3().setFromObject(o); if (isFinite(b.min.x)) all.union(b); } }); all.applyMatrix4(inv);
      const W2 = (all.max.x - all.min.x) / 2, H = all.max.y - all.min.y; const tb = new THREE.Box3();
      const side = (kind) => { const best = {}; for (const l of car.lampGroups || []) { if (l.kind !== kind || !l.g) continue; tb.setFromObject(l.g); if (!isFinite(tb.min.x)) continue; tb.applyMatrix4(inv); const c = tb.getCenter(V()); const sz = tb.getSize(V()); if (Math.abs(c.x) < 0.12 || sz.x > W2 * 1.2) continue; const s = c.x > 0 ? 1 : -1; if (!best[s] || Math.abs(c.x) > Math.abs(best[s].c.x)) best[s] = { c, b: tb.clone() }; } return best; };
      const out = []; const fr = side('head'), rr = side('tail'); const yF = all.min.y + H * 0.38;
      for (const s of [1, -1]) { const f = fr[s], r = rr[s]; out.push(f ? V(f.c.x + s * 0.02, f.c.y, f.b.max.z + 0.03) : V(s * (W2 - 0.12), yF, all.max.z + 0.03)); out.push(r ? V(r.c.x + s * 0.02, r.c.y + 0.02, r.b.min.z - 0.03) : V(s * (W2 - 0.12), yF, all.min.z - 0.03)); }
      return { out, size: clamp(W2 * 0.36, 0.26, 0.75) };
    });
    const g = new THREE.Group(); g.name = 'hazard'; spots.out.forEach((p, i) => { const side = i < 2 ? 1 : -1; /* +x is the left side */ const sp = new THREE.Sprite(amber); sp.scale.setScalar(spots.size); sp.position.copy(p); sp.renderOrder = 3; sp.userData.side = side; g.add(sp); const dot = new THREE.Mesh(new THREE.SphereGeometry(spots.size * 0.14, 8, 6), lampMat); dot.position.copy(p); dot.userData.side = side; g.add(dot); });
    g.visible = false; body.add(g); return g;
  }
  function rigBeam(car) {
    const k = car.spec.kind, id = car.spec.id; const body = car.body || car.root;
    const r = canon(car, () => { const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(); const all = new THREE.Box3().setFromObject(body); all.applyMatrix4(inv); return all; });
    const L = id === 'drone' ? 14 : k === 'heli' ? 45 : k === 'plane' ? 70 : k === 'sub' ? 28 : (id === 'cruise' || id === 'cargo') ? 110 : 55;
    const down = k === 'heli' ? 0.85 : k === 'plane' ? 0.16 : k === 'sub' ? 0.08 : 0.1; const dir = V(0, -down, 1).normalize();
    const o = k === 'heli' ? V(0, r.min.y + 0.25, r.max.z * 0.45) : k === 'plane' ? V(0, r.min.y + (r.max.y - r.min.y) * 0.2, r.max.z - (r.max.z - r.min.z) * 0.12) : k === 'sub' ? V(0, (r.min.y + r.max.y) / 2, r.max.z - 0.2) : V(0, r.min.y + (r.max.y - r.min.y) * 0.62, r.max.z - (r.max.z - r.min.z) * 0.12);
    const geo = new THREE.CylinderGeometry(0.12, L * 0.2, L, 20, 1, true); geo.translate(0, -L / 2, 0); const cone = new THREE.Mesh(geo, beamMat); cone.position.copy(o); cone.quaternion.setFromUnitVectors(V(0, -1, 0), dir); cone.renderOrder = 4; cone.visible = false; cone.frustumCulled = false; body.add(cone);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.12, L * 0.006), 16), new THREE.MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false })); lamp.position.copy(o); lamp.quaternion.setFromUnitVectors(V(0, 0, 1), dir); lamp.visible = false; body.add(lamp);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat); pool.visible = false; pool.renderOrder = 4; if (scene) scene.add(pool);
    return { cone, lamp, pool, o, dir, L };
  }
  function smokeSpots(car) { const body = car.body || car.root; return canon(car, () => { const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(); const all = new THREE.Box3().setFromObject(body); all.applyMatrix4(inv); const w = (all.max.x - all.min.x) / 2; return [V(w * 0.45, (all.min.y + all.max.y) * 0.45, all.min.z + 0.4), V(0, (all.min.y + all.max.y) * 0.5, all.min.z + 0.2), V(-w * 0.45, (all.min.y + all.max.y) * 0.45, all.min.z + 0.4)]; }); }
  function st(car) { return car.fxs || (car.fxs = { on: false, t: 0, lastBlink: null, smokeAcc: 0, pourAcc: 0 }); }

  // ---------------- public
  const WD = makeWeird(ctx);
  return {
    setScene(s) { scene = s; for (const pl of [dirt]) { if (pl.mesh.parent) pl.mesh.parent.remove(pl.mesh); s.add(pl.mesh); } for (const p of piles) s.add(p.mesh); },
    weird: WD,
    clear() { WD.clear(); for (const pl of [dirt]) { pl.P.length = 0; pl.mesh.count = 0; } for (const p of piles) p.mesh.parent && p.mesh.parent.remove(p.mesh); piles.length = 0; audio.pour && audio.pour(false); audio.jingle && audio.jingle(false); },
    dropCar(car) { const s = car && car.fxs; if (!s) return; if (s.beam) { s.beam.pool.parent && s.beam.pool.parent.remove(s.beam.pool); } if (s.local) { audio.pour && audio.pour(false); if (s.music) audio.jingle(false); } car.fxs = null; },
    // the local player pressed the button
    press(car, veh, f) {
      if (!car || !f) return; const s = st(car); s.local = true;
      if (f.w) { const r = WD.press(car, veh, f); car.fxOn = WD.isOn(car, f); return r; }
      if (f.t === 'siren') { W.siren = !W.siren; return W.siren; }
      if (f.t === 'ladder') { car.ladderUp = !car.ladderUp; audio.clack && audio.clack(0.5); return car.ladderUp; }
      if (f.t === 'land') { if (!veh || !veh.startAutoLand) return false; if (veh.autoLand) { veh.stopAutoLand(); audio.clack && audio.clack(0.5); return false; } const ok = veh.startAutoLand(W.map); if (ok) audio.chime && audio.chime(); return ok; }
      if (f.t === 'dig' || f.t === 'dump' || f.t === 'lift' || f.t === 'pour') { car.dumpUp = !car.dumpUp; return car.dumpUp; }
      if (f.t === 'jump') { if (!veh || veh.airborne || veh.loop || (s.jt && performance.now() - s.jt < 650)) return false; s.jt = performance.now(); const hop = car.spec.id === 'skate' ? 3.7 : car.spec.kind === 'bicycle' ? 3.3 : 3.2; veh.vy = Math.max(veh.vy || 0, hop); veh.y += 0.04; car.ollie = 0.55; audio.clack && audio.clack(1); return false; }
      if (f.t === 'photo') { const el = document.getElementById('flash'); if (el) { el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); } audio.shutter && audio.shutter(); return false; }
      car.fxOn = !car.fxOn; if (f.t === 'music') { s.music = car.fxOn; audio.jingle(car.fxOn); } return car.fxOn;
    },
    isOn(car, f) { if (!car || !f) return false; if (f.w) return WD.isOn(car, f); if (f.t === 'siren') return !!W.siren; if (f.t === 'ladder') return !!car.ladderUp; if (f.t === 'land') return !!(W.veh && W.veh.autoLand && W.car === car); if (f.t === 'dig' || f.t === 'dump' || f.t === 'lift' || f.t === 'pour') return !!car.dumpUp; return !!car.fxOn; },
    // every frame, for the local car and every friend's car
    tickCar(car, dt, local, f) {
      if (!car || !f) return; if (f.w) { WD.tick(car, dt, local); if (local) car.fxOn = WD.isOn(car, f); return; } const s = st(car); if (local) s.local = true; const now = performance.now() / 1000; const body = car.body || car.root;
      if (f.t === 'jump' && local && W.veh) { const air = !!W.veh.airborne; if (s.wasAir && !air && s.jt && performance.now() - s.jt < 3000) { audio.clack && audio.clack(0.75); s.jt = 0; } s.wasAir = air; }
      if (f.t === 'hazard') { if (car.fxOn && !s.haz) s.haz = rigHazard(car); if (s.haz) { const on = car.fxOn && (now % 0.74) < 0.38; if (s.haz.visible !== on) { s.haz.visible = on; if (local && car.fxOn) audio.tick(on); if (local && ctx.onBlink) ctx.onBlink(on); } } }
      else if (f.t === 'light') { if (car.fxOn && !s.beam) s.beam = rigBeam(car); const b = s.beam; if (b) { const on = !!car.fxOn; b.cone.visible = b.lamp.visible = on; let hit = false;
          if (on) { if (b.pool.parent !== scene && scene) scene.add(b.pool); body.updateMatrixWorld(); const o = tmpV.copy(b.o).applyMatrix4(body.matrixWorld); const d = tmpV2.copy(b.dir).transformDirection(body.matrixWorld);
            for (let t = 2; t <= b.L; t += b.L / 28) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; const wl = ctx.getWater(x, z); const gy = Math.max(ctx.getHeight(x, z), wl == null ? -1e9 : wl); if (y <= gy + 0.05) { const r = Math.max(1.2, t * 0.2); b.pool.position.set(x, gy + 0.08, z); b.pool.scale.set(r * 1.6, 1, r * 1.6); b.pool.material.opacity = clamp(1.4 - t / b.L, 0.25, 1); hit = true; break; } } }
          b.pool.visible = hit; } }
      else if (f.t === 'smoke') { if (car.fxOn && ctx.smoke) { if (!s.smoke) s.smoke = smokeSpots(car); s.smokeAcc += dt; if (s.smokeAcc > 0.05) { s.smokeAcc = 0; body.updateMatrixWorld(); const cols = [[1, 0.25, 0.2], [1, 1, 1], [0.25, 0.45, 1]]; s.smoke.forEach((p, i) => { tmpV.copy(p).applyMatrix4(body.matrixWorld); const c = cols[i]; ctx.smoke.spawn(tmpV.x, tmpV.y, tmpV.z, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 1.4, 2.2, 5, c[0], c[1], c[2], 0.85, 0.4, 0); }); } } }
      // dirt and concrete: dump bodies, the mixer chute and the excavator bucket
      const rig = car.pourRig; if (rig) { const k = rig.kind || 'dirt';
        if (rig.mode === 'bed') { const tilt = rig.tilt(); const pouring = tilt > (rig.at || 0.4) && rig.left > 0.02;
          if (pouring) { const d = Math.min(rig.left, dt * (rig.rate || 0.22)); rig.left -= d; s.pourVol = (s.pourVol || 0) + d; s.pourAcc += dt; if (s.pourAcc > 0.05) { s.pourAcc = 0; rig.tip.getWorldPosition(tmpV); body.getWorldDirection(tmpV2); dirtBits(tmpV.x, tmpV.y, tmpV.z, -tmpV2.x * 1.6, -0.5, -tmpV2.z * 1.6, 3, k, rig.spread || 1.6); feedPile(tmpV.x - tmpV2.x * 1.4, tmpV.z - tmpV2.z * 1.4, k, s.pourVol * (rig.vol || 1.2) * 2.3); s.pourVol = 0; } }
          else if (tilt < 0.04 && rig.left < 1) rig.left = Math.min(1, rig.left + dt * 0.25); // back home: loaded again
          if (rig.load) { const L = rig.left; rig.load.visible = L > 0.03; rig.load.scale.y = rig.loadS[1] * Math.max(0.05, L); }
          if (local) audio.pour(pouring, rig.vol || 1); }
        else if (rig.mode === 'chute') { const pouring = !!car.dumpUp; if (pouring) { s.pourAcc += dt; if (s.pourAcc > 0.06) { s.pourAcc = 0; rig.tip.getWorldPosition(tmpV); body.getWorldDirection(tmpV2); dirtBits(tmpV.x, tmpV.y, tmpV.z, -tmpV2.x * 0.8, -0.3, -tmpV2.z * 0.8, 2, 'concrete', 0.3); feedPile(tmpV.x - tmpV2.x * 0.6, tmpV.z - tmpV2.z * 0.6, 'concrete', 0.012); } } if (local) audio.pour(pouring, 0.7); }
        else if (rig.mode === 'bucket') { const ph = rig.phase(); const dig = ph != null; if (rig.load) { rig.load.visible = dig && ph > 1.05 && ph < 4.85; if (rig.load.visible) { rig.tip.getWorldPosition(tmpV); tmpV.y += 0.42; rig.load.parent.updateMatrixWorld(); rig.load.position.copy(rig.load.parent.worldToLocal(tmpV)); } }
          if (dig) { const was = s.ph ?? ph; rig.tip.getWorldPosition(tmpV);
            if (ph > 0.55 && ph < 1.15) { s.pourAcc += dt; if (s.pourAcc > 0.08) { s.pourAcc = 0; dirtBits(tmpV.x, tmpV.y + 0.2, tmpV.z, 0, 2.2, 0, 3, 'dirt', 0.9); } }
            if (ph > 4.8 && ph < 5.4) { s.pourAcc += dt; if (s.pourAcc > 0.04) { s.pourAcc = 0; dirtBits(tmpV.x, tmpV.y, tmpV.z, 0, -0.5, 0, 4, 'dirt', 0.8); feedPile(tmpV.x, tmpV.z, 'dirt', 0.12); } }
            if (local && was < 4.8 && ph >= 4.8) audio.pour(true, 0.8); if (local && was < 5.5 && ph >= 5.5) audio.pour(false); s.ph = ph; } else if (s.ph != null) { s.ph = null; if (local) audio.pour(false); } }
      }
    },
    // turn signals: car.blink = 1 left, -1 right, 0 off; blinks the lamps on that side only
    tickBlink(car, local) {
      if (!car) return; const b = car.blink | 0; const s = st(car); if (!b && !s.haz) return; if (b && !s.haz) s.haz = rigHazard(car);
      const on = !!b && ((performance.now() / 1000) % 0.74) < 0.38; const key = on ? b : 0; if (s.blk === key) return; s.blk = key;
      s.haz.visible = true; for (const c of s.haz.children) c.visible = on && c.userData.side === b;
      if (local && b) { audio.tick(on); ctx.onBlink && ctx.onBlink(b, on); } else if (local) ctx.onBlink && ctx.onBlink(0, false);
    },
    tick(dt) { stepPool(dirt, dt, 'dirt'); stepPiles(dt); WD.tickAll(dt); },
  };
}
