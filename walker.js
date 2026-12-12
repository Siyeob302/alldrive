// ALL DRIVE — on foot: a person who walks, runs, jumps, climbs onto low things and swims.
// The body is the game's street-style character (smooth limbs, real proportions) driven by a procedural gait:
// feet plant and swing, the hips rise and fall with the stride, arms swing opposite the legs, the body leans into a run.
import * as THREE from 'three';
import { clamp, lerp } from './util.js?v=56';
import { Heli } from './physics.js?v=56';
import { buildRider } from './vehicles2.js?v=56';
import { interStub } from './vehicles4.js?v=56';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const base = { kind: 'walk', walk: true, hp: 0, torque: 0, z100: '—', gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 1, curve: 'na', collK: 1, wheelR: 0.3, metal: 0, style: { hlY: 1, tlY: 1 }, inter: { accent: 0x40c8ff },
  drive: '두 다리', engine: '튼튼한 다리', sound: { type: 'none' }, mass: 62, top: 22, cat: '사람', tags: [], shape: { L: 0.6, W: 0.6, wr: 0.3, ww: 0.2, zf: 0.2, zr: -0.2, track: 0.4, clear: 0.1, H: 1.75 }, cam: [4.4, 1.9] };
export const WALKERS = [
  { ...base, id: 'walkM', badge: 'P', name: '도윤', short: '사람', cls: '걷고 뛰는 사람', desc: '조이스틱으로 걷고, 뛰기 버튼으로 달리고, 점프 버튼으로 뛰어올라요. 물에서는 헤엄쳐요', paints: ['#2b6cb0', '#c8102e', '#2e8b57', '#f2b400', '#2a2c30'], jeans: 0x3d5a80, skin: 0xd9a27c, hair: 0x1d1510, shoe: 0xf2f2f0 },
  { ...base, id: 'walkF', badge: 'P', name: '하은', short: '사람', cls: '걷고 뛰는 사람', desc: '조이스틱으로 걷고, 뛰기 버튼으로 달리고, 점프 버튼으로 뛰어올라요. 달에서는 아주 높이 뛰어요', paints: ['#e5739b', '#7a5cc4', '#f4f1ea', '#2b9bb0', '#f08a24'], jeans: 0x2e3440, skin: 0xe3b090, hair: 0x2a1a12, shoe: 0xffffff, long: true },
];

function longHair(head, col) { // back-of-head hair, a ponytail with a tie, side locks
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 });
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.109, 28, 18, Math.PI, Math.PI, 0, Math.PI * 0.78), m); back.scale.set(0.94, 1.1, 1.04); back.position.set(0, -0.012, -0.006); head.add(back);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.17, 4, 12), m); tail.position.set(0, -0.06, -0.13); tail.rotation.x = 0.42; head.add(tail);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 8, 16), new THREE.MeshStandardMaterial({ color: 0xe0405a, roughness: 0.5 })); tie.position.set(0, 0.03, -0.112); tie.rotation.x = 1.2; head.add(tie);
  for (const s of [1, -1]) { const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.09, 4, 8), m); lock.position.set(s * 0.083, -0.05, 0.03); lock.rotation.z = s * 0.12; head.add(lock); }
  return tail;
}

// ------------------------------------------------------------------ model + gait
export function buildWalker(spec, opt = {}) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); let hex = new THREE.Color(opt.paint || spec.paints[0]).getHex(); let rider = null, pony = null;
  const paint = new THREE.MeshStandardMaterial({ color: hex }); // stands for the hoodie colour (the body is rebuilt when it changes)
  const hip = V(0, 0.93, 0), neck = V(0, 1.49, 0.02), hands = [V(0.23, 0.87, 0.03), V(-0.23, 0.87, 0.03)], feet = [V(0.105, 0.085, 0.02), V(-0.105, 0.085, -0.01)];
  const make = () => { if (rider) { body.remove(rider.group); rider.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); } }); }
    rider = buildRider({ kind: 'street', suit: hex, suit2: spec.jeans, skin: spec.skin, hair: spec.hair, hat: 'none', shoe: spec.shoe, sole: 0xf4f4f2 }); pony = spec.long ? longHair(rider.head, spec.hair) : null;
    rider.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); body.add(rider.group); doPose(0); };
  let ph = 0, t = 0, landK = 0, swimK = 0, wasAir = false;
  function doPose(headPitch) { rider.pose({ hip, neck, hands, feet, knee: [0.06, 0.05, 1], elbow: [0.2, -0.35, -1], headPitch, footPitch: 0 }); }
  function gait(v, dt) {
    const sp = Math.min(v.speed || 0, 9); const run = clamp((sp - 2.0) / 2.6, 0, 1); const mv = clamp(sp / 1.1, 0, 1); t += dt;
    const air = !v.onGround && !v.swim; swimK += ((v.swim ? 1 : 0) - swimK) * clamp(dt * 4, 0, 1);
    if (wasAir && !air) landK = Math.max(landK, clamp(-(v.lastVy || 0) / 7, 0.25, 1)); wasAir = air; landK = Math.max(0, landK - dt * 3.2);
    if (swimK > 0.5) { // freestyle: arms windmill overhead, legs flutter (the whole body lies forward)
      ph += dt * (2.6 + sp * 1.2); body.rotation.x = lerp(body.rotation.x, 1.3, clamp(dt * 4, 0, 1)); body.position.y = lerp(body.position.y, 0.95, clamp(dt * 4, 0, 1));
      hip.set(0, 0.93, 0); neck.set(0, 1.49, 0.03); for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, a = ph + i * Math.PI; hands[i].set(s * 0.24, 1.42 + Math.cos(a) * 0.5, 0.1 + Math.sin(a) * 0.42); feet[i].set(s * 0.1, 0.09, 0.0 + Math.sin(ph * 2.3 + i * Math.PI) * 0.12); }
      doPose(-0.6); return; }
    body.rotation.x = lerp(body.rotation.x, 0, clamp(dt * 6, 0, 1)); body.position.y = lerp(body.position.y, 0, clamp(dt * 6, 0, 1));
    if (air) { // jump / fall: knees tuck at the top, legs reach for the ground on the way down, arms rise for balance
      const up = clamp((v.vy || 0) / 4, -1, 1); const tuck = 1 - Math.abs(up) * 0.5; hip.set(0, 0.95, 0); neck.set(0, 1.51, 0.04 + run * 0.08);
      for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; const st = Math.cos(ph + i * Math.PI) * 0.28 * mv; feet[i].set(s * 0.11, 0.2 + tuck * 0.32, st + 0.04); hands[i].set(s * 0.3, 1.18 + 0.22 * Math.max(0, up), 0.1 + 0.08 * tuck); }
      doPose(-0.05); return; }
    const cyc = lerp(1.32, 2.5, run); ph += (sp * dt / cyc) * Math.PI * 2; if (sp < 0.08) ph = lerp(ph, Math.round(ph / Math.PI) * Math.PI + Math.PI / 2, clamp(dt * 3, 0, 1));
    const A = lerp(0.28, 0.5, run) * mv, lift = lerp(0.09, 0.28, run) * mv, lean = lerp(0.03, 0.2, run) * mv; let hy = 0.935 - (v.crouch || 0) * 0.14 - landK * 0.2;
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; const f = ph + i * Math.PI; const swing = Math.max(0, -Math.sin(f)); const kick = run * 0.2 * swing * (Math.cos(f) < 0 ? 1 : 0.25);
      feet[i].set(s * 0.105, 0.085 + lift * Math.pow(swing, 0.9) + kick, A * Math.cos(f) + (1 - mv) * (i ? -0.01 : 0.02)); const reach = 0.875 * 0.992; const dz = feet[i].z; const top = feet[i].y + Math.sqrt(Math.max(0, reach * reach - dz * dz)); hy = Math.min(hy, top); }
    if (sp < 0.08) { hy += 0.004 * Math.sin(t * 1.7); } // breathing
    hip.set(0, hy, -lean * 0.1); neck.set(0, hy + 0.56 * Math.cos(lean), 0.56 * Math.sin(lean) + 0.02);
    const aA = lerp(0.17, 0.32, run) * mv; const hy0 = lerp(0.6, 0.42, run);
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; const az = -aA * Math.cos(ph + i * Math.PI); hands[i].set(s * lerp(0.23, 0.2, run), neck.y - hy0 + run * 0.12 * Math.max(0, az / Math.max(0.01, aA)) + (sp < 0.08 ? 0.003 * Math.sin(t * 1.7) : 0), neck.z + 0.02 + az + run * 0.06); }
    if (pony) pony.rotation.x = 0.42 + Math.sin(ph * 2) * 0.12 * mv + run * 0.25;
    doPose(0.04 + run * 0.08);
  }
  const eye = V(0, 1.62, 0.12); const inter = Object.assign(interStub(eye, { accent: new THREE.MeshStandardMaterial({ emissive: 0x40c8ff }) }), { lookPitch: -0.05 });
  make();
  const S = spec.shape;
  return { spec, root, body, paint, glassParts: [], lampGroups: [], lamps: { head: [], tail: [], rev: [] }, deformables: [], special: {}, kind: spec.kind, glass: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.4 }), inter,
    wheels: [[S.zf, true, 1], [S.zf, true, -1], [S.zr, false, 1], [S.zr, false, -1]].map(([z, f, s]) => ({ x: s * S.track / 2, z, front: f, s, misalign: 0, flip: 1 })),
    dims: { L: S.L, W: S.W, wr: S.wr, zf: S.zf, zr: S.zr, track: S.track, H: S.H }, damage: { front: 0, rear: 0, left: 0, right: 0, total: 0 },
    setPaint(h) { hex = new THREE.Color(h).getHex(); paint.color.set(h); make(); }, deformAt() { return 0; }, repair() { },
    animate(v, dt, fp) { root.position.set(v.x || 0, v.y || 0, v.z || 0); root.rotation.set(0, v.yaw || 0, 0); if (v.isWalker) v.fp = !!fp; rider.group.visible = !fp; gait(v, Math.min(dt || 0.016, 0.05)); } };
}

// ------------------------------------------------------------------ physics: walk / run / jump / stand on things / swim
export class Walker {
  constructor(spec, model) { this.spec = spec; this.model = model; this.isWalker = true; this.events = []; this.wheels = []; this.reset(0, 0, 0, 0); }
  reset(x, g, z, yaw) { Object.assign(this, { x, y: g, z, yaw, vx: 0, vy: 0, vz: 0, speed: 0, kmh: 0, vLong: 0, rpm: 0, thr: 0, load: 0, boost: 0, gear: 1, steer: 0, steerAngle: 0, pitch: 0, roll: 0, onGround: true, airborne: false,
    run: 0, swim: false, crouch: 0, jumpHeld: false, alt: 0, camYaw: yaw, wr: 0, skid: 0, scrape: 0, wreck: false, lastVy: 0, stepD: 0, foot: 0, ayLat: 0, axLong: 0 }); }
  ground(map, x, z) { // the terrain, or the top of something low enough to step / jump onto
    let g = map.height(x, z); for (const c of map.colliders.query(x, z, 0.6, this._q || (this._q = []))) { if (c.h === undefined || c.kind === 'tree' || c.kind === 'pole') continue; let inside = false;
      if (c.t === 'b') { const dx = x - c.x, dz = z - c.z; const u = dx * c.c + dz * c.s, w = -dx * c.s + dz * c.c; inside = Math.abs(u) < c.hx + 0.2 && Math.abs(w) < c.hz + 0.2; }
      else if (c.t === 'c') inside = Math.hypot(x - c.x, z - c.z) < c.r + 0.15;
      if (inside && this.y >= c.h - 0.5) g = Math.max(g, c.h); } return g; }
  update(dt, inp, map) {
    this.events.length = 0; dt = Math.min(dt, 0.05); const g = map.gravity ?? 9.81;
    const jx = inp.joyX || 0, jy = inp.joyY || 0; let dx, dz, mag;
    if (this.fp) { this.yaw -= jx * 2.3 * dt; mag = Math.abs(jy); dx = Math.sin(this.yaw) * Math.sign(jy); dz = Math.cos(this.yaw) * Math.sign(jy); } // first person: stick turns, pushes forward / back
    else { const cy = this.camYaw; const wx = Math.sin(cy) * jy - Math.cos(cy) * jx, wz = Math.cos(cy) * jy + Math.sin(cy) * jx; mag = Math.min(1, Math.hypot(jx, jy)); const L = Math.hypot(wx, wz) || 1; dx = wx / L; dz = wz / L; }
    const runB = !!inp.up; this.run += ((runB ? 1 : 0) - this.run) * clamp(dt * 5, 0, 1);
    const lowG = g < 5; const maxS = this.swim ? lerp(1.1, 1.9, this.run) : lowG ? lerp(2.4, 9.5, this.run) : lerp(1.7, 6.4, this.run); const tvx = dx * mag * maxS, tvz = dz * mag * maxS; const acc = this.swim ? 2.5 : this.onGround ? 9 : lowG ? 4.5 : 1.6; /* on the Moon you bound along in long hops */
    this.vx += (tvx - this.vx) * clamp(dt * acc, 0, 1); this.vz += (tvz - this.vz) * clamp(dt * acc, 0, 1);
    if (!this.fp && mag > 0.15) { const want = Math.atan2(dx, dz); let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += clamp(d, -9 * dt, 9 * dt); }
    // jump (the 점프 button): a short crouch, then up; very high on the Moon
    const jp = !!inp.down; const req = this.jumpReq && performance.now() - this.jumpReq < 350; if ((jp && !this.jumpHeld || req) && this.onGround && !this.swim) { this.jumpReq = 0; this.vy = 4.4; this.onGround = false; this.y += 0.02; this.events.push({ t: 'jump' }); } this.jumpHeld = jp;
    if (!this.swim) this.vy -= g * dt; const px = this.x, pz = this.z; this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    this.obstacles(map, 0.3, px, pz, Math.sin(this.yaw), Math.cos(this.yaw)); for (let i = this.events.length - 1; i >= 0; i--) if (this.events[i].t === 'impact') this.events.splice(i, 1);
    let gy = this.ground(map, this.x, this.z);
    const wl = map.water ? map.water(this.x, this.z) : null; const bed = map.seabed ? map.seabed(this.x, this.z) : map.height(this.x, this.z); const deep = wl !== null && bed < wl - 1.3;
    if (deep && (this.swim || this.y < wl - 0.25)) { if (!this.swim) this.events.push({ t: 'splash', v: Math.max(2, -this.vy) }); this.swim = true; this.y = lerp(this.y, wl - 1.12, clamp(dt * 5, 0, 1)); this.vy = 0; this.onGround = false; }
    else { if (this.swim && !deep) this.swim = false; if (this.swim && this.y >= wl - 0.9) this.swim = false;
      if (this.onGround && gy > this.y && gy - this.y < 0.45) this.y = gy; // step up kerbs and stairs
      if (this.y <= gy) { if (!this.onGround) { this.lastVy = this.vy; if (this.vy < -3) this.events.push({ t: 'land', v: -this.vy }); } this.y = gy; this.vy = 0; this.onGround = true; }
      else if (this.y > gy + 0.06) { if (this.onGround && this.y - gy < 0.5 && this.vy <= 0) this.y = gy; else this.onGround = false; } }
    this.speed = Math.hypot(this.vx, this.vz); this.kmh = this.speed * 3.6; this.vLong = this.speed; this.alt = this.y - gy; this.airborne = !this.onGround && !this.swim; this.thr = mag; this.rpm = 0; this.vs = this.vy;
    if (this.onGround && this.speed > 0.3) { this.stepD += this.speed * dt; const half = lerp(0.66, 1.25, clamp((this.speed - 2) / 2.6, 0, 1)); if (this.stepD > half) { this.stepD -= half; this.foot ^= 1; const sf = map.surface ? map.surface(this.x, this.z) : null; this.events.push({ t: 'step', s: sf && sf.type || 'asphalt', run: this.speed > 3 }); } }
    if (this.swim && this.speed > 0.2) { this.stepD += dt; if (this.stepD > 0.7) { this.stepD = 0; this.events.push({ t: 'stroke' }); } }
  }
}
Walker.prototype.obstacles = Heli.prototype.obstacles; // same push-out-of-walls as the helicopter, without the crash

// ------------------------------------------------------------------ third-person camera: over the shoulder, swings round behind you as you walk
const cT = V(), cP = V(), off = V(0, 1.2, -4.2);
export function walkerCamera(cam, car, v, map, look, snap, dt) {
  if (!snap && v.speed > 0.5 && !look.drag) { let d = v.yaw - v.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); v.camYaw += d * (1 - Math.exp(-dt * 1.7)); } else if (snap) v.camYaw = v.yaw;
  const yaw = v.camYaw + (look.yaw || 0); const dist = 4.1 + Math.min(v.speed, 7) * 0.16 + (v.swim ? 1 : 0); const hgt = 1.05 + (look.pitch || 0) * 3;
  cT.set(v.x, v.y + (v.swim ? 1.0 : 1.42), v.z); const want = V(-Math.sin(yaw) * dist, hgt + 0.35, -Math.cos(yaw) * dist); off.lerp(want, snap ? 1 : 1 - Math.exp(-dt * 8)); cP.copy(cT).add(off);
  const gy = map.height(cP.x, cP.z) + 0.5; if (cP.y < gy) cP.y = gy; const wl = map.water ? map.water(cP.x, cP.z) : null; if (wl !== null && cP.y < wl + 0.4) cP.y = wl + 0.4;
  cam.position.copy(cP); cam.up.set(0, 1, 0); cam.lookAt(cT); const fov = 62 + Math.min(v.speed, 7) * 0.7; if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); }
}
