import { clamp, lerp } from './util.js?v=63';

let G = 9.81, GT = 9.81, GV = 9.81; const RHO = 1.225;
// GT: the gravity the tyres feel. On the Moon or Mars real grip would be a fraction of Earth's and cars would crawl; here they still bite
// (as if pressed down), while everything that flies, bounces and falls keeps the real, floaty low gravity
export function setGravity(g) { G = g > 0 ? g : 9.81; GT = Math.max(G, 7.5); GV = G; } // GV: what a car's body feels: the real gravity, so on the Moon and Mars cars bounce and fly high // the Moon, Mars... every vehicle feels the world it is on

// ------------------------------------------------------------------ static colliders (2D, XZ plane)
// t:'c' circle {x,z,r}; t:'b' oriented box {x,z,hx,hz,a}; t:'s' capsule segment {ax,az,bx,bz,r}
export class Colliders {
  constructor(cell = 16) { this.cell = cell; this.grid = new Map(); this.list = []; this.stamp = 0; }
  key(ix, iz) { return (ix + 4096) * 8192 + (iz + 4096); }
  add(c) {
    let x0, x1, z0, z1;
    if (c.t === 'c') { x0 = c.x - c.r; x1 = c.x + c.r; z0 = c.z - c.r; z1 = c.z + c.r; }
    else if (c.t === 'b') { c.c = Math.cos(c.a || 0); c.s = Math.sin(c.a || 0); const ex = Math.abs(c.c) * c.hx + Math.abs(c.s) * c.hz, ez = Math.abs(c.s) * c.hx + Math.abs(c.c) * c.hz; x0 = c.x - ex; x1 = c.x + ex; z0 = c.z - ez; z1 = c.z + ez; }
    else { x0 = Math.min(c.ax, c.bx) - c.r; x1 = Math.max(c.ax, c.bx) + c.r; z0 = Math.min(c.az, c.bz) - c.r; z1 = Math.max(c.az, c.bz) + c.r; }
    const cs = this.cell;
    for (let ix = Math.floor(x0 / cs); ix <= Math.floor(x1 / cs); ix++) for (let iz = Math.floor(z0 / cs); iz <= Math.floor(z1 / cs); iz++) {
      const k = this.key(ix, iz); let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); } a.push(c);
    }
    c._q = 0; this.list.push(c); return c;
  }
  remove(c) { // runtime colliders (the brick car's walls) go away again
    for (const a of this.grid.values()) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } const j = this.list.indexOf(c); if (j >= 0) this.list.splice(j, 1);
  }
  query(x, z, r, out) {
    out.length = 0; const st = ++this.stamp; const cs = this.cell;
    for (let ix = Math.floor((x - r) / cs); ix <= Math.floor((x + r) / cs); ix++) for (let iz = Math.floor((z - r) / cs); iz <= Math.floor((z + r) / cs); iz++) {
      const a = this.grid.get(this.key(ix, iz)); if (!a) continue; for (const c of a) if (c._q !== st) { c._q = st; out.push(c); }
    }
    return out;
  }
}

const CURVES = {
  turbo: [[0, .45], [.15, .72], [.25, .98], [.35, 1], [.7, 1], [.85, .92], [1, .8]],
  na: [[0, .5], [.2, .68], [.4, .83], [.6, .94], [.75, 1], [.88, .97], [1, .88]],
  sc: [[0, .62], [.2, .86], [.35, .97], [.55, 1], [.8, .96], [1, .86]],
};
function pw(pts, x) { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); } return pts[pts.length - 1][1]; }

// ------------------------------------------------------------------ vehicle
export class Vehicle {
  constructor(spec, car) {
    this.spec = spec; this.car = car; const d = car.dims; this.d = d;
    this.m = spec.mass; this.wr = d.wr; this.hcg = spec.hcg;
    this.wb = d.zf - d.zr;
    this.wheels = car.wheels.map(w => ({ x: w.x, z: w.z - spec.cgz, front: w.front, s: w.s, susp: 0, sPrev: 0, Fz: 0, grounded: true, rot: 0, slip: 0, spin: 0, surf: null, ref: w, gy: 0 }));
    const su = spec.susp || {}; this.sag = su.sag || 0.11; this.travel = su.travel || 0.14; this.k = this.m * GV / 4 / this.sag; this.cDamp = 2 * 0.38 * Math.sqrt(this.k * this.m / 4);
    this.Iyaw = this.m * (d.L * d.L + d.W * d.W) / 12 * 1.05; this.Ip = this.m * (d.L * d.L + 1.3) / 12; this.Ir = this.m * (d.W * d.W + 1.0) / 12;
    this.ev = !!spec.ev; this.curve = CURVES[spec.curve] || CURVES.na;
    this.shiftDur = spec.shiftT ?? (spec.airbrake ? 0.75 : spec.sound && spec.sound.type === 'diesel' ? 0.35 : 0.16); this.Tmax = spec.torque; this.redline = spec.redline; this.idle = spec.idle || 0;
    this.Pev = spec.hp * 745.7;
    // peak power -> drag area so the car tops out near spec top speed
    this.pedal = spec.pedal || null; let Pp = this.pedal ? this.pedal.P : this.Pev; if (!this.ev && !this.pedal) { Pp = 0; for (let r = 1000; r <= this.redline; r += 100) Pp = Math.max(Pp, this.torqueAt(r, 1) * r * Math.PI / 30); }
    this.Ppeak = Pp; const vt = spec.top / 3.6; this.CdA = clamp(2 * (Pp * (this.pedal ? 1 : 0.86) - 0.012 * this.m * GV * vt) / (RHO * vt * vt * vt), 0.25, 7);
    this.maxSteer = spec.maxSteer || 0.6; this.assist = true;
    this.reset(0, 0, 0, 0);
  }
  torqueAt(rpm, thr) {
    if (this.ev) { if (rpm > this.redline) return 0; const w = Math.max(rpm * Math.PI / 30, 1); return Math.min(this.Tmax, this.Pev / w) * thr * (rpm > this.redline * 0.97 ? (this.redline - rpm) / (this.redline * 0.03) : 1); }
    const x = clamp(rpm / this.redline, 0, 1); const t = this.Tmax * pw(this.curve, x);
    return thr > 0 ? t * thr : -this.Tmax * 0.13 * (rpm / this.redline) - 15;
  }
  reset(x, y, z, yaw) {
    Object.assign(this, { x, y: y + this.wr, z, yaw, vx: 0, vz: 0, vy: 0, yawRate: 0, pitch: 0, pitchRate: 0, roll: 0, rollRate: 0 });
    this.gear = 1; this.rpm = this.idle || 0; this.shiftT = 0; this.shiftCool = 0; this.limiter = 0; this.revHold = 0;
    this.thr = 0; this.brk = 0; this.steer = 0; this.steerAngle = 0; this.hb = 0;
    this.speed = 0; this.vLong = 0; this.vLat = 0; this.axLong = 0; this.ayLat = 0; this.skid = 0; this.spinAmt = 0; this.airborne = false; this.boost = 0;
    this.events = []; this.scrape = 0; this.offroad = 0; this.surfType = 'asphalt'; this.onRoad = true;
    for (const w of this.wheels) { w.susp = 0; w.sPrev = null; w.Fz = this.m * GV / 4; w.grounded = true; w.slip = 0; w.spin = 0; }
  }
  get kmh() { return Math.abs(this.vLong) * 3.6; }

  update(dt, inp, map, props) {
    if (this.kG !== GV) { this.kG = GV; this.k = this.m * GV / 4 / this.sag; this.cDamp = 2 * (GV < 5 ? 0.16 : 0.38) * Math.sqrt(this.k * this.m / 4); } // springs sized for the world the car is in now; soft and springy (통통) where gravity is weak
    this.events.length = 0; this.scrape = Math.max(0, this.scrape - dt * 4);
    // input smoothing
    const fwd = this.gear >= 0;
    let wantT = fwd ? inp.throttle : inp.brake, wantB = fwd ? inp.brake : inp.throttle;
    // auto reverse switching
    if (Math.abs(this.vLong) < 0.6 && !this.pedal) {
      if (fwd && inp.brake > 0.5 && inp.throttle < 0.1) { this.revHold += dt; if (this.revHold > 0.3) { this.gear = -1; this.revHold = 0; this.events.push({ t: 'shift' }); } }
      else if (!fwd && inp.throttle > 0.5 && inp.brake < 0.1) { this.revHold += dt; if (this.revHold > 0.15) { this.gear = 1; this.revHold = 0; this.events.push({ t: 'shift' }); } }
      else this.revHold = 0;
    } else this.revHold = 0;
    if ((fwd && this.vLong < -0.8) || (!fwd && this.vLong > 0.8)) { const t = wantT; wantT = wantB; wantB = t; wantT = 0; }
    this.thr += clamp(wantT - this.thr, -dt * 7, dt * 5); this.brk += clamp(wantB - this.brk, -dt * 8, dt * 8);
    this.hb = inp.handbrake || (this.driftHelp && Math.abs(this.steer) > 0.7 && this.speed > 7) ? 1 : 0; // driftHelp: tutorial makes a hard turn kick the tail out
    const sr = inp.steer - this.steer; const srate = (this.spec.kind === 'bike' || this.spec.kind === 'bicycle') ? 2.6 : 3.8; this.steer += clamp(sr, -dt * srate, dt * srate); // cars answer a bit quicker, bikes calmer
    if (this.loop) { this.loopStep(dt, inp, map); return; }
    if (this.flying) { this.flyStep(dt, inp, map, props); return; }
    const n = Math.max(1, Math.round(dt / (1 / 120))); const h = dt / n; const z0 = this.z, x0 = this.x;
    this._cand = map.colliders.query(this.x, this.z, Math.max(this.d.L, 4) + Math.hypot(this.vx, this.vz) * dt + 2, this._cand || []);
    for (let i = 0; i < n; i++) { const zs = this.z; this.step(h, map, props); if (map.loops && this.checkLoop(map, zs)) break; }
    // gearbox (per frame)
    this.gearbox(dt);
  }
  // 스카이 로드스터 in the air: it keeps a height over the ground, gas pushes it along, the wheel turns it; landing sets it down softly
  flyStep(dt, inp, map, props) {
    const f = this.flying, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const thr = clamp(inp.throttle, 0, 1), brk = clamp(inp.brake, 0, 1);
    let vF = this.vx * sy + this.vz * cy; vF += (thr * 15 - brk * 12) * dt; vF -= vF * 0.22 * dt; if (!thr && !brk) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 2 * dt); vF = clamp(vF, -8, 46);
    this.yawRate += (-this.steer * 1.5 * clamp(0.45 + Math.abs(vF) / 18, 0.45, 1.25) - this.yawRate) * Math.min(1, dt * 3); this.yaw += this.yawRate * dt;
    const g = map.height(this.x, this.z), bot = this.y - this.wr; const want = f.up ? g + 16 : g - 0.5;
    this.vy += ((want - bot) * 1.4 - this.vy * 1.9) * dt; this.vy = clamp(this.vy, f.up ? -7 : -3.2, 7);
    const ny = Math.sin(this.yaw), nyc = Math.cos(this.yaw); this.vx = ny * vF; this.vz = nyc * vF;
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    this._cand = map.colliders.query(this.x, this.z, Math.max(this.d.L, 4) + Math.abs(vF) * dt + 2, this._cand || []); this.collide(map, props, dt);
    this.pitch += (clamp(this.vy * 0.025 + (thr - brk) * 0.04, -0.2, 0.2) - this.pitch) * Math.min(1, dt * 3); this.roll += (clamp(this.yawRate * 0.25, -0.35, 0.35) - this.roll) * Math.min(1, dt * 3);
    this.speed = Math.hypot(this.vx, this.vz); this.vLong = vF; this.vLat = 0; this.axLong = 0; this.ayLat = 0; this.skid = 0; this.airborne = true; this.onGround = false;
    this.thr = thr; this.brk = brk; this.rpm = lerp(this.rpm || this.idle, this.idle + (this.redline - this.idle) * (0.35 + 0.55 * thr), clamp(dt * 3, 0, 1));
    if (!f.up && this.y - this.wr <= g + 0.05) { this.y = g + this.wr; this.vy = 0; this.pitch = this.roll = 0; this.flying = null; this.airborne = false; this.onGround = true; this.events.push({ t: 'land', v: 2 }); }
  }
  checkLoop(map, zs) {
    for (const L of map.loops) {
      const lx = L.cx - L.Wsh / 2;
      if (zs < L.cz && this.z >= L.cz && Math.abs(this.x - lx) < L.w / 2 + 0.3 && Math.cos(this.yaw) > 0.55 && this.vz > 1.5 && this.y - this.wr < L.y0 + 0.8) { this.enterLoop(L, Math.hypot(this.vx, this.vz)); return true; } /* forgiving entry: anywhere across the lane, up to ~55 degrees off */
    }
    return false;
  }
  // ---------------------------------------------------------------- loop-the-loop (scripted along a helix)
  loopPoint(L, th, out) { const R = L.R; out.x = L.cx - L.Wsh / 2 + L.Wsh * th / (Math.PI * 2); out.y = L.y0 + R - R * Math.cos(th); out.z = L.cz + R * Math.sin(th); return out; }
  enterLoop(L, s) {
    s = Math.max(s, 27); /* booster: every vehicle has enough speed to get round, so slow ones no longer rock back and forth at the entry (braking inside can still make you fall) */
    this.loop = { L, th: 0, s, fall: null, pos: { x: 0, y: 0, z: 0 }, q: [0, 0, 0, 1] };
    this.pitch = this.roll = this.pitchRate = this.rollRate = 0; this.yaw = 0; this.yawRate = 0; this.vx = 0; this.vz = s; this.events.push({ t: 'loop', on: true });
  }
  loopStep(dt, inp, map) {
    const lp = this.loop, L = lp.L, R = L.R, k = L.Wsh / (Math.PI * 2), Lp = Math.sqrt(R * R + k * k); this.events.length = 0;
    this.thr += clamp(inp.throttle - this.thr, -dt * 7, dt * 5); this.brk += clamp(inp.brake - this.brk, -dt * 8, dt * 8); this.steer += clamp(inp.steer - this.steer, -dt * 3.2, dt * 3.2);
    if (lp.fall) { // fell off the loop: ballistic until it hits the ground
      const f = lp.fall; f.vy -= GV * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.pitch += f.spin * dt;
      const g = map.height(f.x, f.z);
      this.x = f.x; this.z = f.z; this.y = f.y + this.wr; this.speed = Math.hypot(f.vx, f.vy, f.vz); this.vLong = f.vz; this.vx = f.vx; this.vz = f.vz; this.vy = f.vy;
      lp.pos.x = f.x; lp.pos.y = f.y; lp.pos.z = f.z; const hp = -f.pitch / 2; lp.q[0] = Math.sin(hp); lp.q[1] = 0; lp.q[2] = 0; lp.q[3] = Math.cos(hp);
      if (f.y <= g + 0.05) {
        const up = Math.cos(f.pitch); // >0 wheels down, <0 roof down
        void up; this.events.push({ t: 'impact', v: Math.min(24, Math.abs(f.vy) * 0.85 + 5), kind: 'metal', x: f.x, z: f.z, lx: 0, lz: -0.2, dlx: 0, dlz: 0, ly: (this.d.H || 1.3) * 0.95, dly: -1, nx: 0, nz: 0, quiet: true, roof: true });
        const ev = this.events; this.loop = null; this.reset(f.x, g, f.z, f.vz >= 0 ? 0 : Math.PI); this.events = ev; ev.push({ t: 'loopfail' });
      }
      return;
    }
    const s0 = lp.s, th = lp.th;
    const thr = this.thr, brk = this.brk; const sgn = Math.sign(s0) || 1;
    let a = -GV * Math.sin(th) * R / Lp * (this.spec.loopGrip ? 0.15 : 1) - (0.5 * RHO * this.CdA * s0 * Math.abs(s0)) / this.m - 0.12 * sgn;
    if (thr > 0 && s0 > -0.5) a += Math.min((this.Ppeak || 60000) * 0.6 * thr / (this.m * Math.max(Math.abs(s0), 5)), GV * 0.55);
    if (brk > 0) a -= sgn * brk * GV * 0.9;
    lp.s = s0 + a * dt; lp.th = th + lp.s / Lp * dt;
    const N = lp.s * lp.s / R + GV * Math.cos(lp.th); // pressing into the track (outward)
    const P = this.loopPoint(L, lp.th, lp.pos); const ct = Math.cos(lp.th), st = Math.sin(lp.th);
    // orientation: nose along tangent, roof toward loop centre  (rotation about +x by -th)
    const hp = -lp.th / 2; lp.q[0] = Math.sin(hp); lp.q[1] = 0; lp.q[2] = 0; lp.q[3] = Math.cos(hp);
    this.x = P.x; this.z = P.z; this.y = P.y + this.wr * ct; this.vLong = lp.s; this.speed = Math.abs(lp.s); this.vLat = 0; this.vx = 0; this.vz = lp.s * ct; this.vy = lp.s * st;
    this.axLong = a; this.ayLat = 0; this.skid = 0; this.airborne = false;
    const target = this.idle + (this.redline - this.idle) * (0.35 + 0.5 * thr); this.rpm = lerp(this.rpm, this.pedal ? clamp(this.speed * 3, 40, 130) : Math.min(target, this.redline), clamp(dt * 4, 0, 1));
    for (const w of this.wheels) { w.rot += lp.s / this.wr * dt; w.susp = 0; w.grounded = true; w.skid = 0; }
    if (N < 0 && !this.spec.loopGrip && lp.th > Math.PI * 0.45 && lp.th < Math.PI * 1.55) { // not fast enough: drops off
      const vy0 = lp.s * st, hh = Math.max(0.5, P.y - L.y0), tg = (vy0 + Math.sqrt(vy0 * vy0 + 2 * GV * hh)) / GV; let dp = ((Math.PI - lp.th) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); if (dp < 0.6) dp += Math.PI * 2;
      lp.fall = { x: P.x, y: P.y, z: P.z, vx: 0, vy: vy0, vz: lp.s * ct, pitch: lp.th, spin: dp / Math.max(0.4, tg) }; this.events.push({ t: 'loop', on: false });
      return;
    }
    if (lp.th >= Math.PI * 2) { const v = lp.s; this.loop = null; this.x = L.cx + L.Wsh / 2; this.z = L.cz + 0.05; this.y = L.y0 + this.wr; this.yaw = 0; this.vx = 0; this.vz = v; this.vy = 0; this.events.push({ t: 'loop', on: false, done: true }); return; }
    if (lp.th <= 0 && lp.s < 0) { const v = lp.s; this.loop = null; this.x = L.cx - L.Wsh / 2; this.z = L.cz - 0.05; this.y = L.y0 + this.wr; this.yaw = 0; this.vx = 0; this.vz = v; this.vy = 0; this.events.push({ t: 'loop', on: false }); }
  }

  gearbox(dt) {
    const sp = this.spec; if (this.ev || this.pedal) { this.gear = this.gear < 0 ? -1 : 1; return; }
    this.shiftCool = Math.max(0, this.shiftCool - dt);
    if (this.shiftT > 0) { this.shiftT -= dt; return; }
    if (this.gear > 0 && this.shiftCool <= 0) {
      const ng = sp.gears.length;
      if (this.rpm > this.redline * 0.965 && this.gear < ng && this.thr > 0.2) { this.gear++; this.shiftT = this.shiftDur; this.shiftCool = 0.6; this.events.push({ t: 'shift', up: true }); }
      else if (this.gear > 1) {
        const lower = this.wheelRpm(this.gear - 1);
        const down = this.thr > 0.6 ? 0.62 : 0.38;
        if (this.rpm < this.redline * down && lower < this.redline * 0.88) { this.gear--; this.shiftT = this.shiftDur * 0.75; this.shiftCool = 0.5; this.events.push({ t: 'shift', up: false }); }
      }
    }
  }
  ratio(g = this.gear) { const sp = this.spec; if (g < 0) return (this.ev ? 1 : 3.3) * sp.final; return sp.gears[Math.min(g, sp.gears.length) - 1] * sp.final; }
  wheelRpm(g) { return Math.abs(this.vLong) / this.wr * this.ratio(g) * 30 / Math.PI; }

  step(h, map, props) {
    const sp = this.spec, m = this.m; const W = this.wheels;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const Fx = sy, Fz = cy, Lx = cy, Lz = -sy; // forward, left
    const vLong = this.vx * Fx + this.vz * Fz, vLat = this.vx * Lx + this.vz * Lz; this.vLong = vLong; this.vLat = vLat;
    const speed = Math.hypot(this.vx, this.vz); this.speed = speed;
    // steering
    // full lock at speed asks only for what the tyres can give (a hard, clean turn instead of a spin), like a driving game
    let ms = this.maxSteer / (1 + speed * 0.05); const twoW = sp.kind === 'bike' || sp.kind === 'bicycle';
    if (speed > 2) ms = Math.min(ms, Math.atan(this.wb * (twoW ? 1.05 : 1.05) * GT * (sp.grip || 1) / (speed * speed)) + (twoW ? 0.04 : 0.05));
    this.steerAngle = -this.steer * ms;
    // engine
    const wheelRpm = this.wheelRpm(this.gear);
    let target = wheelRpm; const launch = this.redline * (this.ev ? 0 : 0.42);
    if (!this.ev && this.gear !== 0 && (this.gear === 1 || this.gear === -1) && wheelRpm < launch) target = Math.max(wheelRpm, lerp(this.idle, launch, this.thr));
    if (this.shiftT > 0) target = lerp(this.rpm, Math.max(this.idle, wheelRpm), 0.3);
    target = Math.max(this.idle, target) + this.spinAmt * this.redline * 0.35;
    this.rpm = lerp(this.rpm, Math.min(target, this.redline * 1.01), clamp(h * 18, 0, 1));
    let thr = this.thr; if (this.limiter > 0) { this.limiter -= h; thr = 0; } else if (!this.ev && this.rpm >= this.redline) { this.limiter = 0.07; this.events.push({ t: 'limiter' }); }
    if (this.shiftT > 0) thr = 0;
    // reverse gear is slow, like a real car (no 100 km/h reversing); two-wheelers only shuffle back
    const revMax = twoW ? 6 : (sp.kind === 'truck' || m > 4500) ? 16 : sp.kind === 'kart' ? 15 : 30; if (this.gear < 0 && -vLong * 3.6 > revMax) thr = 0;
    // wheelie control: hard throttle lifts the front a little, never a stunt-wheelie by itself
    const wl = sp.kind === 'bicycle' ? 0.035 : 0.1; if (twoW && this.gear >= 0 && this.pitch > wl) thr *= clamp(1 - (this.pitch - wl) * 10, 0.2, 1);
    let Teng = this.torqueAt(Math.max(this.rpm, 600), thr);
    if (this.ev && thr === 0) Teng = -this.Tmax * 0.14 * clamp(speed / 10, 0, 1); // regen
    const dmg = this.car.damage; Teng *= thr > 0 ? (1 - clamp(dmg.front * 0.35 + dmg.total * 0.2, 0, 0.6)) : 1;
    if ((sp.governor && this.kmh > sp.governor) || (this.cap && this.kmh > this.cap) || (this.stuckT > 0 && this.kmh > 32)) thr = 0; // cap: tutorial speed limit
    this.load = thr;
    let Fdrive = Teng * this.ratio() * 0.88 / this.wr * (this.gear < 0 ? -1 : 1);
    if (this.pedal) { Fdrive = thr * Math.min(this.pedal.P / Math.max(speed, 1), this.pedal.F); this.rpm = thr > 0 ? clamp(speed / (2 * Math.PI * this.wr) * 60 / 2.9, 40, 130) : 0; }
    if (thr === 0 && Math.abs(vLong) < 1.5 && !this.ev && !this.pedal) Fdrive = 0;
    if (thr === 0 && Math.sign(Fdrive) === Math.sign(vLong)) Fdrive = 0; // engine braking always opposes
    if (thr === 0) Fdrive = -Math.sign(vLong) * Math.abs(Fdrive);
    this.boost = lerp(this.boost, thr * clamp(this.rpm / this.redline * 1.4, 0, 1), h * 3);
    const drive = sp.drive; const share = drive === 'RWD' ? [0, 0.5] : drive === 'FWD' ? [0.5, 0] : [0.2, 0.3];
    // aero
    const drag = 0.5 * RHO * this.CdA * speed * speed; const down = 0.5 * RHO * (sp.down || 0.15) * speed * speed;
    // ---------- suspension
    let sumF = 0, tP = 0, tR = 0; const hg = []; let grounded = 0;
    for (const w of W) {
      const px = this.x + Lx * w.x + Fx * w.z, pz = this.z + Lz * w.x + Fz * w.z;
      const surf = map.surface(px, pz); w.surf = surf; let g = map.height(px, pz);
      if (surf.rough) g += Math.sin(px * 3.1 + pz * 1.7) * Math.cos(pz * 2.3 - px * 0.7) * surf.rough;
      hg.push(g); w.gy = g; w.wx = px; w.wz = pz;
      const attach = this.y + w.z * this.pitch + w.x * this.roll; const s = attach - (g + this.wr);
      let F = 0;
      // damper with a blow-off limit (a curb hit at speed is a near-infinite shaft speed), spring up to the bump stop;
      // anything deeper is taken out below as a dead (zero-bounce) stop instead of a spring that throws the car into the air
      const sg = this.sag, tv = this.travel, lim = -tv * 0.85; const ds = w.sPrev === null ? 0 : clamp((s - w.sPrev) / h, -2.5, 2.5);
      if (s < sg + tv) { F = this.k * (sg - Math.max(s, lim)) - this.cDamp * ds; F = Math.max(0, F); }
      w.pen = s < lim ? lim - s : 0;
      w.sPrev = s; w.susp = s; w.Fz = F; w.grounded = F > 0 || w.pen > 0; if (w.grounded) grounded++;
      sumF += F; tP += F * w.z; tR += F * w.x;
    }
    this.airborne = grounded === 0;
    // ---------- tires
    let fxW = 0, fzW = 0, tq = 0, fLongTot = 0, fLatTot = 0; let skid = 0, spinA = 0;
    const brakeTot = m * GT * (sp.airbrake ? 0.72 : 1.3) * this.brk;
    for (let i = 0; i < 4; i++) {
      const w = W[i]; if (!w.grounded) { w.slip = 0; w.spin = 0; continue; }
      const surf = w.surf; const mu = sp.grip * surf.grip * (w.front ? 1.0 : 0.985);
      const d = sp.rearSteer ? (w.front ? w.ref.misalign : -this.steerAngle) : w.front ? this.steerAngle + w.ref.misalign : 0; const sd = Math.sin(this.yaw + d), cd = Math.cos(this.yaw + d);
      const wfx = sd, wfz = cd, wlx = cd, wlz = -sd;
      const rx = Lx * w.x + Fx * w.z, rz = Lz * w.x + Fz * w.z;
      const cvx = this.vx + this.yawRate * rz, cvz = this.vz - this.yawRate * rx;
      const vl = cvx * wfx + cvz * wfz, vt = cvx * wlx + cvz * wlz;
      const alpha = Math.atan2(vt, Math.max(Math.abs(vl), 3.2));
      const fmax = mu * w.Fz * (GT / GV); const fmaxL = fmax * (sp.drive === 'RWD' ? 1.32 : 1.15);
      let fy = -fmax * Math.sin(1.45 * Math.atan(9.5 * alpha));
      // longitudinal
      let fx = Fdrive * (w.front ? share[0] : share[1]);
      let spin = 0;
      if (Math.abs(fx) > fmaxL && thr > 0) { spin = clamp((Math.abs(fx) - fmaxL) / Math.abs(fx), 0, 1); if (this.assist) { fx = Math.sign(fx) * fmaxL * 0.98; spin *= 0.15; } else fx = Math.sign(fx) * fmaxL * 0.88; }
      let fb = brakeTot * (w.front ? 0.31 : 0.19);
      if (this.hb && !w.front) fb += m * GT * 0.5;
      if (fb > 0) { if (Math.abs(vl) > 0.4) fx -= Math.sign(vl) * Math.min(fb, fmax * (this.hb && !w.front ? 0.75 : 0.97)); else fx -= clamp(vl * m * 6, -fb, fb); }
      fx -= Math.sign(vl) * w.Fz * surf.roll * clamp(Math.abs(vl) / 1.5, 0, 1);
      if (this.hb && !w.front) fy *= 0.38;
      if (spin > 0) fy *= 1 - spin * 0.65;
      const ex = fx / fmaxL, ey = fy / fmax; const tot = Math.hypot(ex, ey); if (tot > 1.02) { fx /= tot; fy /= tot; }
      w.spin = spin; w.slip = Math.abs(alpha); spinA = Math.max(spinA, spin);
      const sk = clamp((Math.abs(alpha) - 0.11) * 4, 0, 1) * clamp(Math.abs(vl) / 6 + Math.abs(vt) / 3, 0, 1) + spin * clamp(1 - Math.abs(vl) / 30, 0.3, 1) + (this.hb && !w.front && Math.abs(vl) > 2 ? 0.8 : 0) + (this.brk > 0.9 && Math.abs(vl) > 25 && !this.assist ? 0.5 : 0);
      w.skid = clamp(sk, 0, 1); skid = Math.max(skid, w.skid);
      const wfxF = fx * wfx + fy * wlx, wfzF = fx * wfz + fy * wlz;
      fxW += wfxF; fzW += wfzF; tq += rz * wfxF - rx * wfzF;
      fLongTot += wfxF * Fx + wfzF * Fz; fLatTot += wfxF * Lx + wfzF * Lz;
      w.rot += (spin > 0 ? vl / this.wr * (1 + spin * 4) + Math.sign(Fdrive) * spin * 30 : vl / this.wr) * h;
    }
    this.skid = skid; this.spinAmt = lerp(this.spinAmt, spinA, h * 10);
    // roll stability: a tall vehicle cannot corner harder than its tipping limit (track / 2·CG height) -
    // instead of lifting and hopping it slides wide, like a truck with roll-stability control
    if (grounded && sp.kind !== 'bike' && sp.kind !== 'bicycle') { const ssf = (this.d.track || 1.6) / (2 * Math.max(0.2, sp.hcg || 0.5)); const cap = m * GT * ssf * 1.02; const aL = Math.abs(fLatTot);
      if (aL > cap) { const k = cap / aL, ex = fLatTot * (1 - k); fxW -= ex * Lx; fzW -= ex * Lz; tq *= k; fLatTot *= k; } }
    // slope + aero + rolling
    if (grounded) {
      const dF = ((hg[0] + hg[1]) - (hg[2] + hg[3])) / 2 / this.wb, dL = ((hg[0] + hg[2]) - (hg[1] + hg[3])) / 2 / (this.d.track || 1.6);
      const k = grounded / 4; const sF = -m * GV * dF * k, sL = -m * GV * dL * k;
      if (this.brk > 0.1 && speed < 1) { /* held by brakes */ } else { fxW += sF * Fx + sL * Lx; fzW += sF * Fz + sL * Lz; }
    }
    if (speed > 0.01) { fxW -= this.vx / speed * drag; fzW -= this.vz / speed * drag; }
    // ESC
    if ((this.assist || twoW) && speed > (twoW ? 2 : 6) && grounded) {
      // aim for the turn the driver asked for, but never more than the tyres can hold (no spins at full lock)
      const rMax = (twoW ? 0.95 : 1.05) * GT * (sp.grip || 1) / Math.max(4, Math.abs(vLong)); const want = clamp(vLong * Math.tan(this.steerAngle) / this.wb, -rMax, rMax); const err = this.yawRate - want;
      const db = twoW ? 0.04 : 0.08; if (Math.abs(err) > db) tq -= (err - Math.sign(err) * db) * this.Iyaw * (twoW ? 14 : 6);
      // two wheels: a motorbike leans into a turn instead of sliding sideways
      if (twoW && Math.abs(vLat) > 0.12 * Math.abs(vLong) + 0.2) { const cut = vLat * Math.min(1, h * 6); this.vx -= Lx * cut; this.vz -= Lz * cut; }
    }
    // vertical
    if (GV < 5) { if (grounded && this.airT > 0.15 && this.vyLand < -1.2) this.vy = Math.max(this.vy, -this.vyLand * 0.7); /* low gravity: land and boing back up, again and again */ if (!grounded) { this.airT = (this.airT || 0) + h; this.vyLand = this.vy; } else this.airT = 0; }
    const ay = (sumF - m * GV - down) / m; this.vy += ay * h; this.y += this.vy * h;
    tP += fLongTot * this.hcg; tR += fLatTot * this.hcg;
    this.pitchRate += (tP / this.Ip) * h; this.pitchRate *= 1 - h * 1.5; this.pitch += this.pitchRate * h;
    this.rollRate += (tR / this.Ir - this.roll * 40) * h; this.rollRate *= 1 - h * 2; this.roll += this.rollRate * h;
    // body lean limits act as soft stops: no bounce-back energy (it used to launch tall trucks in hard turns)
    // dead stop: lift the body out of the ground by exactly the overlap and drop the speed going into it (no rebound)
    if (W[0].pen || W[1].pen || W[2].pen || W[3].pen) {
      const cF = Math.max(W[0].pen, W[1].pen), cB = Math.max(W[2].pen, W[3].pen), zF = W[0].z, zB = W[2].z; const dp = (cF - cB) / ((zF - zB) || 1), dy = cF - zF * dp;
      let cl = 0, cr = 0; for (const w of W) { const rest = w.pen - (dy + w.z * dp); if (rest > 0) { if (w.x > 0) cl = Math.max(cl, rest); else cr = Math.max(cr, rest); } }
      const xl = W[0].x, xr = W[1].x; const dr = (cl - cr) / ((xl - xr) || 1), dy2 = cl - xl * dr;
      this.y += dy + Math.max(0, dy2); this.pitch += dp; this.roll += dr;
      if (this.vy < 0) this.vy = 0; if (dp * this.pitchRate < 0) this.pitchRate = 0; if (dr * this.rollRate < 0) this.rollRate = 0;
    }
    // limits are measured from the slope under the wheels (on a steep hill the body tilts with the ground)
    const gp = grounded ? clamp(((hg[0] + hg[1]) - (hg[2] + hg[3])) / 2 / this.wb, -0.75, 0.75) : 0, gr = grounded ? clamp(((hg[0] + hg[2]) - (hg[1] + hg[3])) / 2 / (this.d.track || 1.6), -0.6, 0.6) : 0;
    const pLo = grounded ? gp - 0.35 : -1, pHi = grounded ? gp + 0.35 : 1, rLo = grounded ? gr - 0.3 : -0.8, rHi = grounded ? gr + 0.3 : 0.8;
    if (this.pitch > pHi || this.pitch < pLo) { const lim = this.pitch > pHi ? pHi : pLo; const dir = Math.sign(this.pitch - lim); this.pitch = lim; if (this.pitchRate * dir > 0) this.pitchRate = 0; }
    if (this.roll > rHi || this.roll < rLo) { const lim = this.roll > rHi ? rHi : rLo; const dir = Math.sign(this.roll - lim); this.roll = lim; if (this.rollRate * dir > 0) this.rollRate = 0; }
    // planar integrate
    this.vx += fxW / m * h; this.vz += fzW / m * h; this.yawRate += tq / this.Iyaw * h;
    if (this.airborne) this.yawRate *= 1 - h * 0.5;
    if (speed < 0.4 && this.thr < 0.05 && grounded) { this.vx *= 0.9; this.vz *= 0.9; this.yawRate *= 0.85; }
    if (sp.tracked && grounded) { this.yawRate = lerp(this.yawRate, -this.steer * 0.5, clamp(h * 4, 0, 1)); const vl = this.vx * Fx + this.vz * Fz; this.vx = lerp(this.vx, Fx * vl, clamp(h * 6, 0, 1)); this.vz = lerp(this.vz, Fz * vl, clamp(h * 6, 0, 1)); }
    this.axLong = lerp(this.axLong, fLongTot / m, h * 8); this.ayLat = lerp(this.ayLat, fLatTot / m, h * 8);
    this.x += this.vx * h; this.z += this.vz * h; this.yaw += this.yawRate * h;
    // hard floor safety
    const gmin = Math.min(...hg); if (this.y < gmin + 0.05) { this.y = gmin + 0.05; if (this.vy < 0) this.vy = 0; }
    this.collide(map, props, h);
  }

  collide(map, props, h) {
    if (this.ghost) return; // 유령차: drives through walls, trees, buildings, props and other cars
    const hw = this.d.W / 2 * 0.97, hl = this.d.L / 2 * 0.985; const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const Fx = sy, Fz = cy, Lx = cy, Lz = -sy;
    const pts = this._pts || (this._pts = Array.from({ length: 12 }, () => [0, 0]));
    const loc = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 0.5], [-1, 0.5], [1, -0.5], [-1, -0.5]];
    for (let i = 0; i < 12; i++) { const a = loc[i][0] * hw, b = loc[i][1] * hl * (loc[i][0] && loc[i][1] ? 0.96 : 1); pts[i][0] = this.x + Lx * a + Fx * b; pts[i][1] = this.z + Lz * a + Fz * b; }
    const bottom = this.y - this.wr;
    for (const c of this._cand) {
      if (c.h !== undefined && bottom > c.h) continue;
      if (c.feat) { const f = c.feat; if (this.x > f.x0 - 0.25 && this.x < f.x1 + 0.25 && this.z > f.z0 - 0.25 && this.z < f.z1 + 0.25) continue; if (c.out && this.vx * c.out[0] + this.vz * c.out[1] > 0.5) continue; } /* ramp edges are one-way: they stop cars driving in from outside, never a car on the ramp or rolling off it */
      let best = null;
      if (c.t === 'c') best = this.circ(c.x, c.z, c.r, hw, hl, Lx, Lz, Fx, Fz);
      else if (c.t === 'b') best = this.box(c, hw, hl, Lx, Lz, Fx, Fz);
      else {
        const dx = c.bx - c.ax, dz = c.bz - c.az; const L2 = dx * dx + dz * dz || 1;
        for (const p of pts) { let t = ((p[0] - c.ax) * dx + (p[1] - c.az) * dz) / L2; t = clamp(t, 0, 1); const qx = c.ax + dx * t, qz = c.az + dz * t; const ex = p[0] - qx, ez = p[1] - qz; const d = Math.hypot(ex, ez); if (d < c.r && d > 1e-6) { const dep = c.r - d; if (!best || dep > best.dep) best = { nx: ex / d, nz: ez / d, dep, px: p[0], pz: p[1] }; } }
        if (!best) best = this.circ(c.ax, c.az, c.r, hw, hl, Lx, Lz, Fx, Fz) || this.circ(c.bx, c.bz, c.r, hw, hl, Lx, Lz, Fx, Fz);
      }
      if (best) this.resolve(best, c.e ?? 0.2, c.kind || 'wall', Lx, Lz, Fx, Fz, c);
    }
    if (map.dyn) for (const c of map.dyn) {
      const dx = c.x - this.x, dz = c.z - this.z; const rr = this.d.L + c.hz * 2 + 1; if (dx * dx + dz * dz > rr * rr) continue;
      if (c.h !== undefined && (bottom > c.h || this.y + 1.2 < c.y0)) continue;
      c.c = Math.cos(c.a); c.s = Math.sin(c.a); const best = this.box(c, hw, hl, Lx, Lz, Fx, Fz); if (best) this.resolve(best, 0.25, 'car', Lx, Lz, Fx, Fz, c);
    }
    // dynamic props
    if (props) for (const p of props) {
      const dx = p.x - this.x, dz = p.z - this.z; if (dx * dx + dz * dz > 40) continue;
      const hit = this.circ(p.x, p.z, p.r, hw, hl, Lx, Lz, Fx, Fz); if (!hit) continue;
      const rx = hit.px - this.x, rz = hit.pz - this.z; const vpx = this.vx + this.yawRate * rz, vpz = this.vz - this.yawRate * rx;
      const vn = vpx * hit.nx + vpz * hit.nz; if (vn >= 0) continue;
      const k = p.mass / (p.mass + this.m); this.vx -= vn * hit.nx * k * 1.2; this.vz -= vn * hit.nz * k * 1.2; /* vn < 0: this takes speed away (the old sign added speed: the 'suddenly fast' bug) */
      p.vx = vpx * 1.15 - hit.nx * 2; p.vz = vpz * 1.15 - hit.nz * 2; p.vy = 2 + Math.abs(vn) * 0.25; p.av = (Math.random() - 0.5) * 12; p.ax2 = Math.random() * Math.PI * 2; p.live = true;
      p.x -= hit.nx * hit.dep; p.z -= hit.nz * hit.dep;
      this.events.push({ t: 'prop', v: -vn, kind: p.kind });
    }
  }
  circ(cx, cz, r, hw, hl, Lx, Lz, Fx, Fz) {
    const dx = cx - this.x, dz = cz - this.z; const lx = dx * Lx + dz * Lz, lz = dx * Fx + dz * Fz;
    const qx = clamp(lx, -hw, hw), qz = clamp(lz, -hl, hl); const ex = lx - qx, ez = lz - qz; const d = Math.hypot(ex, ez);
    if (d > 1e-6) { if (d >= r) return null; const nlx = -ex / d, nlz = -ez / d; return { nx: nlx * Lx + nlz * Fx, nz: nlx * Lz + nlz * Fz, dep: r - d, px: this.x + qx * Lx + qz * Fx, pz: this.z + qx * Lz + qz * Fz }; }
    const px = hw - Math.abs(lx), pz = hl - Math.abs(lz);
    if (px < pz) { const s = lx > 0 ? -1 : 1; return { nx: s * Lx, nz: s * Lz, dep: px + r, px: cx, pz: cz }; }
    const s = lz > 0 ? -1 : 1; return { nx: s * Fx, nz: s * Fz, dep: pz + r, px: cx, pz: cz };
  }
  box(c, hw, hl, Lx, Lz, Fx, Fz) {
    const Ux = c.c, Uz = c.s, Vx = -c.s, Vz = c.c; const dx = this.x - c.x, dz = this.z - c.z;
    const axes = [[Lx, Lz], [Fx, Fz], [Ux, Uz], [Vx, Vz]]; let min = 1e9, nx = 0, nz = 0;
    for (const [ax, az] of axes) {
      const rA = hw * Math.abs(Lx * ax + Lz * az) + hl * Math.abs(Fx * ax + Fz * az); const rB = c.hx * Math.abs(Ux * ax + Uz * az) + c.hz * Math.abs(Vx * ax + Vz * az);
      const dist = dx * ax + dz * az; const o = rA + rB - Math.abs(dist); if (o <= 0) return null;
      if (o < min) { min = o; nx = dist < 0 ? -ax : ax; nz = dist < 0 ? -az : az; }
    }
    // contact point: car corners inside box, else box corners inside car
    let sx = 0, sz = 0, cnt = 0;
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = this.x + Lx * a * hw + Fx * b * hl, pz = this.z + Lz * a * hw + Fz * b * hl; const qx = px - c.x, qz = pz - c.z; if (Math.abs(qx * Ux + qz * Uz) <= c.hx && Math.abs(qx * Vx + qz * Vz) <= c.hz) { sx += px; sz += pz; cnt++; } }
    if (!cnt) for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = c.x + Ux * a * c.hx + Vx * b * c.hz, pz = c.z + Uz * a * c.hx + Vz * b * c.hz; const qx = px - this.x, qz = pz - this.z; if (Math.abs(qx * Lx + qz * Lz) <= hw && Math.abs(qx * Fx + qz * Fz) <= hl) { sx += px; sz += pz; cnt++; } }
    if (!cnt) { sx = this.x - nx * hw; sz = this.z - nz * hw; cnt = 1; }
    return { nx, nz, dep: min, px: sx / cnt, pz: sz / cnt };
  }
  resolve(ct, e, kind, Lx, Lz, Fx, Fz, col) {
    const { nx, nz } = ct; const share = col && col.m ? col.m / (col.m + this.m) : 1; this.x += nx * ct.dep * share; this.z += nz * ct.dep * share;
    const rx = ct.px - this.x, rz = ct.pz - this.z; const vpx = this.vx + this.yawRate * rz - (col && col.vx || 0), vpz = this.vz - this.yawRate * rx - (col && col.vz || 0);
    const vn = vpx * nx + vpz * nz; if (vn >= 0) return;
    const m = this.m, I = this.Iyaw; const rn = rz * nx - rx * nz;
    const j = -(1 + e) * vn / (1 / m + (col && col.m ? 1 / col.m : 0) + rn * rn / I);
    this.vx += j * nx / m; this.vz += j * nz / m; this.yawRate += j * rn / I;
    const tx = -nz, tz = nx; const vt = vpx * tx + vpz * tz; const rt = rz * tx - rx * tz;
    const jt = clamp(-vt / (1 / m + rt * rt / I), -0.35 * j, 0.35 * j); this.vx += jt * tx / m; this.vz += jt * tz / m; this.yawRate += jt * rt / I;
    const imp = -vn; if (Math.abs(vt) > 3) this.scrape = Math.min(1, this.scrape + 0.2);
    this.yawRate = clamp(this.yawRate, -6, 6);
    if (imp > 1.2) {
      const up = Math.min(0.9, imp * 0.02); if (this.vy < up) this.vy = Math.min(up, this.vy + up);
      const lx = rx * Lx + rz * Lz, lz = rx * Fx + rz * Fz; const dlx = -(nx * Lx + nz * Lz), dlz = -(nx * Fx + nz * Fz);
      this.events.push({ t: 'impact', v: imp, kind, x: ct.px, z: ct.pz, lx, lz, dlx, dlz, nx, nz, tang: Math.abs(vt), col });
    }
  }
}

// ------------------------------------------------------------------ dynamic props (cones/barrels)
export function updateProps(props, map, dt) {
  for (const p of props) {
    if (!p.live) continue;
    p.vy -= G * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.ax2 += p.av * dt;
    const g = map.height(p.x, p.z);
    if (p.y < g) { p.y = g; if (p.vy < -1) p.vy *= -0.3; else p.vy = 0; p.vx *= 0.82; p.vz *= 0.82; p.av *= 0.8; }
    p.tip = Math.min(Math.PI / 2, (p.tip || 0) + dt * 6);
    if (Math.hypot(p.vx, p.vz) < 0.2 && p.y <= g + 0.01) { p.live = false; p.vx = p.vz = 0; }
    p.mesh.position.set(p.x, p.y, p.z); p.mesh.rotation.set(p.tip, p.ax2, 0, 'YXZ');
  }
}

// ------------------------------------------------------------------ helicopter (arcade-realistic flight model)
const HDEF = { building: 40, car: 1.7, concrete: 1.3, metal: 1.2, tree: 10, pole: 8, rock: 2.5, wall: 1.3 };
export class Heli {
  constructor(spec, model) { this.spec = spec; this.car = model; this.m = spec.mass; this.events = []; this.wheels = [{ rot: 0, surf: null }, { rot: 0 }, { rot: 0 }, { rot: 0 }]; this.reset(0, 0, 0, 0); }
  reset(x, g, z, yaw) { Object.assign(this, { x, y: g, z, yaw, vx: 0, vy: 0, vz: 0, yawRate: 0, pitch: 0, roll: 0, rotor: 0, onGround: true, joyX: 0, joyY: 0, speed: 0, kmh: 0, alt: 0, vLong: 0, vLat: 0, rpm: 0, thr: 0, brk: 0, gear: 1, skid: 0, boost: 0, scrape: 0, steer: 0, steerAngle: 0, axLong: 0, ayLat: 0, airborne: false, wr: 0 }); this.events = []; }
  ground(map, x, z) { let g = map.height(x, z); for (const c of map.colliders.query(x, z, 1, this._q || (this._q = []))) { const h = c.h ?? HDEF[c.kind] ?? 2; if (c.t === 'b') { const dx = x - c.x, dz = z - c.z; const u = dx * c.c + dz * c.s, v = -dx * c.s + dz * c.c; if (Math.abs(u) < c.hx && Math.abs(v) < c.hz) g = Math.max(g, h); } } return g; }
  update(dt, inp, map) {
    this.events.length = 0; const k = 1 - Math.exp(-dt * 3);
    this.joyX = lerp(this.joyX, inp.joyX || 0, 1 - Math.exp(-dt * 6)); this.joyY = lerp(this.joyY, inp.joyY || 0, 1 - Math.exp(-dt * 6));
    this.rotor = Math.min(1, this.rotor + dt * 0.32); const R = this.rotor;
    const g = this.ground(map, this.x, this.z); this.alt = this.y - g;
    const hk = this.spec.heliK || {}; const vyT = inp.up ? (hk.climb || 6.5) : inp.down ? -(hk.sink || 5) : 0; const ge = 1 + 0.12 * Math.exp(-this.alt / 3);
    const pT = this.joyY * (hk.tilt || 0.3) * R, rT = this.joyX * (hk.tilt || 0.3) * 1.07 * R; this.pitch = lerp(this.pitch, this.onGround ? 0 : pT, k); this.roll = lerp(this.roll, this.onGround ? 0 : rT, k);
    const tilt = Math.max(0.5, Math.cos(this.pitch) * Math.cos(this.roll));
    let lift = (G + (vyT - this.vy) * 2.2) / tilt * ge; lift = clamp(lift, 0, G * 2.4) * smoothR(R);
    if (this.onGround && !inp.up) lift = Math.min(lift, G * 0.9);
    this.thr = clamp(lift / (G * 2.4), 0, 1);
    this.yawRate = lerp(this.yawRate, -this.joyX * (hk.yaw || 0.95) * R * (this.onGround ? 0.4 : 1), 1 - Math.exp(-dt * 2.5)); this.yaw += this.yawRate * dt;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const fwdA = lift * Math.sin(this.pitch) * 1.4, sideA = lift * Math.sin(this.roll) * 0.4;
    let ax = sy * fwdA - cy * sideA, az = cy * fwdA + sy * sideA;
    const sp = Math.hypot(this.vx, this.vz); const drag = 0.0007 * sp + 0.03; ax -= this.vx * drag; az -= this.vz * drag;
    let ay = lift * tilt / ge * ge - G - this.vy * 0.15;
    this.vx += ax * dt; this.vz += az * dt; this.vy += ay * dt;
    if (this.onGround) { this.vx *= Math.exp(-dt * 4); this.vz *= Math.exp(-dt * 4); }
    // move in short steps so a fast helicopter or a tiny drone can't skip through a wall in one frame
    const rc = (this.spec.heliK && this.spec.heliK.coll) || 1.5; const nst = Math.min(16, Math.max(1, Math.ceil(Math.hypot(this.vx, this.vz) * dt / (rc * 0.45))));
    for (let st = 0; st < nst; st++) {
      const px = this.x, pz = this.z; this.x += this.vx * dt / nst; this.z += this.vz * dt / nst; this.y += this.vy * dt / nst;
      this.obstacles(map, rc, px, pz, sy, cy); // walls before roofs: flying into a wall must not lift you onto its roof
      const g2 = this.ground(map, this.x, this.z);
      if (this.y <= g2) { if (this.vy < -5) this.events.push({ t: 'impact', v: -this.vy, kind: 'metal', x: this.x, z: this.z, lx: 0, lz: 0, dlx: 0, dlz: 0, ly: 0.1, dly: 1, nx: 0, nz: 0 }); this.y = g2; this.vy = Math.max(0, this.vy); this.onGround = true; } else if (this.y > g2 + 0.05) this.onGround = false;
    }
    this.speed = Math.hypot(this.vx, this.vz); this.kmh = this.speed * 3.6; this.vLong = this.vx * sy + this.vz * cy; this.rpm = this.rotor * 100; this.airborne = !this.onGround;
  }
  obstacles(map, r, px, pz, sy, cy) {
    for (const c of map.colliders.query(this.x, this.z, 3, this._q2 || (this._q2 = []))) {
      const h = c.h ?? HDEF[c.kind] ?? 2; if (this.y > h - 0.3) continue; if (c.feat) { const f = c.feat; if (this.x > f.x0 - 0.25 && this.x < f.x1 + 0.25 && this.z > f.z0 - 0.25 && this.z < f.z1 + 0.25) continue; if (c.out && (this.vx || 0) * c.out[0] + (this.vz || 0) * c.out[1] > 0.5) continue; } let nx = 0, nz = 0, dep = 0;
      if (c.t === 'c') { const dx = this.x - c.x, dz = this.z - c.z; const d = Math.hypot(dx, dz); if (d < r + c.r && d > 1e-4) { nx = dx / d; nz = dz / d; dep = r + c.r - d; } }
      else if (c.t === 'b') { const dx = this.x - c.x, dz = this.z - c.z; const u = dx * c.c + dz * c.s, v = -dx * c.s + dz * c.c; const qu = clamp(u, -c.hx, c.hx), qv = clamp(v, -c.hz, c.hz); const eu = u - qu, ev = v - qv; const d = Math.hypot(eu, ev); if (d < r && d > 1e-4) { const nu = eu / d, nv = ev / d; nx = nu * c.c - nv * c.s; nz = nu * c.s + nv * c.c; dep = r - d; }
        else if (d <= 1e-4) { // centre already inside the walls: leave by the side it came in from
          const pdx = px - c.x, pdz = pz - c.z; const pu = pdx * c.c + pdz * c.s, pv = -pdx * c.s + pdz * c.c; const alongU = (Math.abs(pu) - c.hx) > (Math.abs(pv) - c.hz);
          const su = Math.sign(alongU ? pu : pv) || 1; const nu = alongU ? su : 0, nv = alongU ? 0 : su; nx = nu * c.c - nv * c.s; nz = nu * c.s + nv * c.c; dep = (alongU ? c.hx - Math.abs(u) : c.hz - Math.abs(v)) + r; } }
      else { const dx = c.bx - c.ax, dz = c.bz - c.az; const L2 = dx * dx + dz * dz || 1; const t = clamp(((this.x - c.ax) * dx + (this.z - c.az) * dz) / L2, 0, 1); const ex = this.x - (c.ax + dx * t), ez = this.z - (c.az + dz * t); const d = Math.hypot(ex, ez); if (d < r + c.r && d > 1e-4) { nx = ex / d; nz = ez / d; dep = r + c.r - d; } }
      if (dep > 0) { this.x += nx * dep; this.z += nz * dep; const vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= vn * nx * 1.3; this.vz -= vn * nz * 1.3; if (-vn > 2) { const lx = -nx * cy + nz * sy, lz = -nx * sy - nz * cy; this.events.push({ t: 'impact', v: -vn, kind: c.kind || 'wall', x: this.x - nx * r, z: this.z - nz * r, lx: lx * 1.0, lz: lz * 2.0, dlx: nx * cy - nz * sy, dlz: nx * sy + nz * cy, nx, nz }); } } }
    }
  }
}
function smoothR(r) { return clamp((r - 0.55) / 0.4, 0, 1); }

// ------------------------------------------------------------------ light airplane (quaternion flight model)
// body axes: +x left wing, +y up, +z nose
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => { const [x, y, z, w] = q; const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
const qconj = (q) => [-q[0], -q[1], -q[2], q[3]];
const qnorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
// arcade turn: [fastest turn (rad/s), most g it may pull] per plane
const PLANE_TURN = { airshow: [0.85, 16], plane: [0.6, 6], jumbo: [0.26, 2.6] };
const qaxis = (ax, ay, az, ang) => { const s = Math.sin(ang / 2); return [ax * s, ay * s, az * s, Math.cos(ang / 2)]; };
export class Plane {
  constructor(spec, model) { this.spec = spec; this.car = model; this.m = spec.mass; this.events = []; this.wheels = [{ rot: 0, surf: null }, { rot: 0 }, { rot: 0 }, { rot: 0 }]; this.wr = 0; this.reset(0, 0, 0, 0); }
  reset(x, g, z, yaw) {
    Object.assign(this, { x, y: g, z, vx: 0, vy: 0, vz: 0, q: qaxis(0, 1, 0, yaw), w: [0, 0, 0], throttle: 0, thr: 0, brk: 0, onGround: true, crashed: 0, autoLand: null, prop: 0, alt: 0, speed: 0, kmh: 0, vLong: 0, vLat: 0, rpm: 0, gear: 1, skid: 0, boost: 0, scrape: 0, steer: 0, steerAngle: 0, axLong: 0, ayLat: 0, airborne: false, joyX: 0, joyY: 0, aoa: 0, stall: false, yawRate: 0, vs: 0, wreck: false, wreckSea: false, ceil: 0 });
    this.events = []; this.euler();
  }
  euler() { // yaw/pitch/roll for UI & camera
    const f = qrot(this.q, [0, 0, 1]); this.yaw = Math.atan2(f[0], f[2]); this.pitch = -Math.asin(clamp(f[1], -1, 1)); this.roll = this.rollAngle();
  }
  rollAngle() { const u = qrot(this.q, [0, 1, 0]), f = qrot(this.q, [0, 0, 1]); const yaw = Math.atan2(f[0], f[2]); const l = [Math.cos(yaw), 0, -Math.sin(yaw)]; return Math.atan2(-(u[0] * l[0] + u[2] * l[2]), u[1]); }
  ground(map, x, z) { let g = map.height(x, z); for (const c of map.colliders.query(x, z, 1, this._q || (this._q = []))) { if (c.t !== 'b' || c.h === undefined) continue; const dx = x - c.x, dz = z - c.z; const u = dx * c.c + dz * c.s, v = -dx * c.s + dz * c.c; if (Math.abs(u) < c.hx && Math.abs(v) < c.hz) g = Math.max(g, c.h); } return g; }
  update(dt, inp, map) {
    this.events.length = 0; const n = Math.max(1, Math.round(dt / (1 / 120))); const h = dt / n;
    if (this.autoLand && !this.wreck) { this.autoStep(dt, map); return; } // 착륙 모드: the autopilot flies the approach and the landing
    this.joyX = lerp(this.joyX, inp.joyX || 0, 1 - Math.exp(-dt * 7)); this.joyY = lerp(this.joyY, inp.joyY || 0, 1 - Math.exp(-dt * 7));
    if (inp.up) this.throttle = Math.min(1, this.throttle + dt * 0.7); if (inp.down) this.throttle = Math.max(0, this.throttle - dt * 0.9);
    this.thr = this.throttle; this.brk = inp.down && this.onGround && this.throttle < 0.05 ? 1 : 0;
    if (this.crashed > 0) { this.crashed -= dt; this.throttle = 0; }
    if (this.wreck) { // crashed for good: stuck in the ground / sea until "다시하기"
      this.throttle = this.thr = 0; this.vx = this.vy = this.vz = 0; this.w = [0, 0, 0]; this.speed = this.kmh = this.vLong = 0; this.rpm = 0; this.boost = 0; this.euler(); this.alt = 0; this.airborne = false; this.onGround = true; return;
    }
    for (let i = 0; i < n; i++) { this.step(h, map); if (this.wreck) break; }
    this.prop += (0.25 + this.throttle * 0.75) * dt * 140 * (this.crashed > 0 ? 0 : 1);
    this.rpm = 900 + this.throttle * 1800 + Math.min(this.speed, 60) * 6; this.boost = this.throttle; this.euler();
    this.alt = this.y - this.ground(map, this.x, this.z); this.airborne = !this.onGround; this.ceil = clamp((this.alt - 1700) / 500, 0, 1.5);
  }
  // ---- 착륙 모드 (auto landing): pick the runway end that is easiest to reach, fly out to a point on its extended centre line,
  // turn in, follow a 4° glide path down, flare, touch down on the centre line and brake to a stop. Without a runway it lands straight ahead.
  startAutoLand(map) {
    if (this.onGround || this.wreck) return false; const sp = this.spec; const vapp = clamp((sp.vmax || 95) * 0.36, 26, 78); const yaw = this.yaw, s0 = Math.max(Math.hypot(this.vx, this.vz), vapp);
    let rw = null, best = 1e18;
    for (const R of map.runways || []) for (const d of [1, -1]) { const tdz = (d > 0 ? R.z0 : R.z1) + d * 180; const fz = tdz - d * 1700; const dx = R.x - this.x, dz = fz - this.z; const dist = Math.hypot(dx, dz);
      const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(0, d) - yaw), Math.cos(Math.atan2(0, d) - yaw))); const score = dist + turn * 600; if (score < best) { best = score; rw = { x: R.x, dir: d, td: tdz, end: d > 0 ? R.z1 : R.z0 }; } }
    if (!rw) { const g = map.height(this.x, this.z); rw = { free: true, x: this.x + Math.sin(yaw) * 1000, z: this.z + Math.cos(yaw) * 1000, yaw, g }; } // no runway on this map: land straight ahead
    this.autoLand = { rw, s: s0, h: yaw, vy: this.vy, ph: rw.free ? 'final' : 'toF', vapp, bank: 0 }; this.w = [0, 0, 0]; return true;
  }
  stopAutoLand() { if (!this.autoLand) return; const A = this.autoLand; this.autoLand = null; this.vx = Math.sin(A.h) * A.s; this.vz = Math.cos(A.h) * A.s; this.vy = A.vy; this.w = [0, 0, 0]; }
  autoStep(dt, map) {
    const A = this.autoLand, R = A.rw; const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let tx, tz, gy, wantAlt, wantS = A.vapp * 1.1;
    let hd = null;
    if (R.free) { gy = map.height(this.x, this.z); hd = R.yaw; wantAlt = this.y - 8; wantS = A.ph === 'roll' ? 0 : A.vapp; }
    else {
      const along = (this.z - R.td) * R.dir, cross = this.x - R.x; gy = map.height(R.x, R.td); const rwH = R.dir > 0 ? 0 : Math.PI, herr = Math.abs(wrap(A.h - rwH)), lat = cross * R.dir;
      if (A.ph === 'toF') { tx = R.x; tz = R.td - R.dir * 3000; wantAlt = gy + clamp(this.y - gy, 150, 300); if (Math.hypot(this.x - tx, this.z - tz) < 300 || (along < -1200 && Math.abs(cross) < 150 && herr < 0.5)) A.ph = 'final'; }
      if (A.ph === 'final') { // follow the centre line; only go down the glide path once lined up, otherwise hold height or go round again
        hd = rwH - clamp(lat * 0.0025, -0.8, 0.8); const aligned = Math.abs(cross) < 25 && herr < 0.2; const glide = gy + Math.max(0, -along) * 0.07;
        wantAlt = aligned ? glide : Math.max(glide, gy + 120); wantS = along < -800 ? A.vapp * 1.1 : A.vapp;
        if (!aligned && this.y - gy > 15 && along > -500) A.ph = 'toF'; if (along > 1500 && this.y - gy > 15) A.ph = 'toF'; }
      if (A.ph === 'roll') { hd = rwH - clamp(lat * 0.01, -0.15, 0.15); wantAlt = gy; wantS = 0; }
    }
    // heading toward the target point; bank no steeper than about 35°
    if (hd === null) hd = Math.atan2(tx - this.x, tz - this.z); const err = wrap(hd - A.h); const maxRate = A.ph === 'roll' ? 0.25 : 9.81 * Math.tan(0.78) / Math.max(A.s, 20);
    const rate = clamp(err * 0.8, -maxRate, maxRate); A.h = wrap(A.h + rate * dt); A.bank += (clamp(Math.atan(rate * A.s / 9.81), -0.78, 0.78) - A.bank) * Math.min(1, dt * 2);
    // speed and height
    const onG = A.ph === 'roll'; if (onG) wantS = 0; const acc = onG ? -3.6 : 2.0;
    A.s += clamp(wantS - A.s, onG ? acc * dt : -1.6 * dt, onG ? 0 : 1.2 * dt); A.s = Math.max(0, A.s);
    const ground = map.height(this.x, this.z); const hAbove = this.y - ground;
    if (!onG) { let vyW = clamp((wantAlt - this.y) * 0.5, -12, 6); if (hAbove < 8) vyW = Math.max(vyW, -1.4 - hAbove * 0.25); A.vy += (vyW - A.vy) * Math.min(1, dt * 1.8); }
    else A.vy = 0;
    this.x += Math.sin(A.h) * A.s * dt; this.z += Math.cos(A.h) * A.s * dt; this.y += A.vy * dt;
    if (this.y < ground) { this.y = ground; A.vy = 0; if (!onG) { A.ph = 'roll'; this.events.push({ t: 'land', v: 2 }); } }
    // attitude: nose along the flight path, a little nose-up in the flare, banked in turns
    const pitchUp = onG ? 0 : Math.atan2(A.vy, Math.max(A.s, 1)) + (hAbove < 14 ? 0.06 : 0.02); this.q = qmul(qmul(qaxis(0, 1, 0, A.h), qaxis(1, 0, 0, -pitchUp)), qaxis(0, 0, 1, A.bank));
    this.vx = Math.sin(A.h) * A.s; this.vz = Math.cos(A.h) * A.s; this.vy = A.vy; this.speed = Math.hypot(this.vx, this.vy, this.vz); this.kmh = this.speed * 3.6; this.vLong = A.s; this.vLat = 0;
    this.onGround = onG; this.airborne = !onG; this.throttle = onG ? 0 : clamp(0.35 + (wantS - A.s) * 0.08, 0.15, 0.8); this.thr = this.throttle; this.brk = onG ? 1 : 0;
    this.prop += (0.25 + this.throttle * 0.75) * dt * 140; this.rpm = 900 + this.throttle * 1800 + Math.min(this.speed, 60) * 6; this.boost = this.throttle; this.euler();
    this.alt = this.y - this.ground(map, this.x, this.z); this.ceil = 0; for (const w of this.wheels) w.rot = (w.rot || 0) + (onG ? A.s / 0.6 * dt : 0);
    if (onG && A.s < 0.5) { this.autoLand = null; this.vx = this.vy = this.vz = 0; this.speed = this.kmh = this.vLong = 0; this.throttle = this.thr = 0; this.onGround = true; this.events.push({ t: 'autoland' }); }
  }
  step(h, map) {
    const sp = this.spec, m = this.m, S = sp.wing || 16.2; const v = [this.vx, this.vy, this.vz]; const V = Math.hypot(v[0], v[1], v[2]);
    const vb = qrot(qconj(this.q), v); const alpha = V > 1 ? Math.atan2(-vb[1], Math.max(0.5, vb[2])) : 0, beta = V > 1 ? Math.atan2(vb[0], Math.max(0.5, vb[2])) : 0; this.aoa = alpha;
    const a0 = 0.27; let CL; if (Math.abs(alpha) < a0) CL = 0.32 + 5.0 * alpha; else { const s = Math.sign(alpha); CL = (0.32 + 5.0 * a0 * s) - s * (Math.abs(alpha) - a0) * 3.2; if (s > 0) CL = Math.max(CL, 0.45); else CL = Math.min(CL, -0.5); }
    this.stall = Math.abs(alpha) > a0 && V > 8 && !this.onGround;
    const qd = 0.5 * RHO * V * V; const f = qrot(this.q, [0, 0, 1]), u = qrot(this.q, [0, 1, 0]), lft = qrot(this.q, [1, 0, 0]);
    this.aTrim = V > 8 ? clamp((m * G / Math.max(1, qd * S) - 0.32) / 5, -0.12, 0.2) : 0.05;
    const F = [0, -m * G, 0];
    let uL = u; if (!this.onGround && this.turnK) { const b = this.rollAngle(); const u1 = qrot(qaxis(f[0], f[1], f[2], b), u), u2 = qrot(qaxis(f[0], f[1], f[2], -b), u); uL = u1[1] > u2[1] ? u1 : u2; }
    if (V > 0.5) {
      const vh = [v[0] / V, v[1] / V, v[2] / V]; const ud = uL[0] * vh[0] + uL[1] * vh[1] + uL[2] * vh[2]; const L = [uL[0] - ud * vh[0], uL[1] - ud * vh[1], uL[2] - ud * vh[2]]; const Ll = Math.hypot(L[0], L[1], L[2]) || 1;
      const lift = qd * S * CL, drag = qd * S * (0.031 + 0.045 * CL * CL + (this.stall ? 0.12 : 0)), side = -qd * S * 0.55 * beta;
      for (let k = 0; k < 3; k++) F[k] += L[k] / Ll * lift - vh[k] * drag + lft[k] * side;
    }
    const T = this.throttle * (sp.thrust || 3300) * (1 - clamp(V / (sp.vmax || 95), 0, 1) * 0.55) * (this.crashed > 0 ? 0 : 1) * (1 - 0.7 * Math.min(1, this.ceil)); for (let k = 0; k < 3; k++) F[k] += f[k] * T;
    // body rates: x = pitch down, y = yaw left, z = roll right
    const auth = clamp(V / (sp.vauth || 28), 0.12, 1) * (sp.agility || 1); const bank = this.rollAngle();
    const TK = PLANE_TURN[sp.id] || [0.5, 5]; const wMax = Math.min(TK[0], TK[1] * G / Math.max(20, V)) * clamp(V / (sp.vauth || 28), 0, 1); this.turnK = wMax;
    const tgtBank = this.joyX * Math.min(0.85, Math.atan(TK[0] * Math.max(20, V) / G));
    const nu = Math.asin(clamp(f[1], -1, 1)), gam = V > 2 ? Math.asin(clamp(this.vy / V, -1, 1)) : 0; const vS = this._vs || (this._vs = Math.sqrt(2 * m * G / (RHO * S * 1.67))); let tw0;
    if (this.onGround) { const vr = vS * 1.15; const want = V > vr && (this.throttle > 0.3 || this.joyY > 0.2) ? 0.15 : this.joyY > 0.2 && V > vr * 0.85 ? 0.1 : 0; tw0 = clamp((nu - want) * 2.5, -0.7, 0.7) * Math.max(auth, 0.5); }
    else {
      const gmax = sp.id === 'jumbo' ? 0.24 : sp.id === 'airshow' ? 0.62 : 0.4; let gT = this.joyY * gmax;
      if (V < vS * 1.35) gT = Math.min(gT, -0.06 + (V / vS - 1.15) * 0.9); // too slow: nose down a little to keep flying
      if (this.ceil > 0) gT = Math.min(gT, -0.02 * this.ceil); // above the ceiling the air is too thin to climb
      if ((this.alt || 0) < 45 && this.joyY > -0.15 && V > vS * 1.3) gT = Math.max(gT, 0.11); // just after take-off: keep climbing to a safe height unless you push down
      const thT = gT + this.aTrim + clamp((gT - gam) * 0.9, -0.25, 0.25); tw0 = clamp((nu - thT) * 2.4, -0.9, 0.9) * Math.max(auth, 0.35) + (this.stall ? 0.4 : 0);
    }
    const tw = [tw0, (this.onGround ? 0 : beta * 3.0 * auth), clamp((tgtBank - bank) * 2.6, -1.6, 1.6) * Math.max(auth, 0.6)];
    for (let k = 0; k < 3; k++) this.w[k] = lerp(this.w[k], tw[k], 1 - Math.exp(-h * 5));
    if (this.onGround) { this.w[2] = 0; this.w[1] = -this.joyX * clamp(V / 6, 0, 1) * 0.55; }
    this.q = qnorm(qmul(this.q, qaxis(1, 0, 0, this.w[0] * h))); this.q = qnorm(qmul(this.q, qaxis(0, 1, 0, this.w[1] * h))); this.q = qnorm(qmul(this.q, qaxis(0, 0, 1, this.w[2] * h)));
    this.vx += F[0] / m * h; this.vy += F[1] / m * h; this.vz += F[2] / m * h;
    if (!this.onGround && this.turnK && Math.abs(this.joyX) > 0.02 && !this.stall) { const dp = -this.joyX * this.turnK * h; const c = Math.cos(dp), sn = Math.sin(dp);
      const vx = this.vx * c + this.vz * sn, vz = -this.vx * sn + this.vz * c; this.vx = vx; this.vz = vz; this.q = qnorm(qmul(qaxis(0, 1, 0, dp), this.q)); }
    this.axLong = (F[0] * f[0] + F[1] * f[1] + F[2] * f[2]) / m;
    if (this.onGround) { // wheels: no sideways slide, rolling friction, brakes, nose can't dig in
      const fh = Math.hypot(f[0], f[2]) || 1; const fx = f[0] / fh, fz = f[2] / fh; let vl = this.vx * fx + this.vz * fz;
      const dec = (0.025 * G + this.brk * 5.5 + (map.surface(this.x, this.z).roll || 0) * 4) * h; vl = Math.sign(vl) * Math.max(0, Math.abs(vl) - dec); this.vx = fx * vl; this.vz = fz * vl;
      for (const wh of this.wheels) wh.rot += vl / (sp.wheelR || 0.3) * h;
      const p = -Math.asin(clamp(f[1], -1, 1)); if (p > 0.02) this.q = qnorm(qmul(this.q, qaxis(1, 0, 0, -(p - 0.02)))); if (p < -0.26) this.q = qnorm(qmul(this.q, qaxis(1, 0, 0, -(p + 0.26))));
      const r = this.rollAngle(); if (Math.abs(r) > 0.001) this.q = qnorm(qmul(this.q, qaxis(0, 0, 1, -r * 0.5)));
    }
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    const g2 = this.ground(map, this.x, this.z);
    if (this.y <= g2) {
      const pitch = -Math.asin(clamp(f[1], -1, 1)), roll = this.rollAngle(); const hard = -this.vy > 6.5 || (pitch > 0.3 && V > 12) || (Math.abs(roll) > 0.6 && V > 10);
      if (!this.onGround && (hard || -this.vy > 3)) this.events.push({ t: 'impact', v: hard ? Math.min(28, 8 + V * 0.35 - this.vy) : -this.vy * 1.4, kind: 'metal', x: this.x, z: this.z, lx: 0, lz: hard ? 1.5 : 0, dlx: 0, dlz: hard ? -0.6 : 0, ly: 0.4, dly: 1, nx: 0, nz: 0 });
      if (hard && !this.onGround) { this.dig(g2, f, false); return; }
      this.y = g2; this.vy = Math.max(0, this.vy); this.onGround = true;
    } else if (this.y > g2 + 0.08) this.onGround = false;
    { const wl = waterAt(map, this.x, this.z); if (wl != null && this.y <= wl + 0.35 && g2 < wl - 0.2) { this.events.push({ t: 'impact', v: Math.min(28, 8 + V * 0.3), kind: 'water', x: this.x, z: this.z, lx: 0, lz: 1.5, dlx: 0, dlz: -0.6, ly: 0.4, dly: 1, nx: 0, nz: 0 }); this.dig(wl, f, true); return; } } // planes can't land on water: nose-first into the sea
    for (const c of map.colliders.query(this.x, this.z, 6 * (sp.collK || 1), this._q2 || (this._q2 = []))) {
      const ch = c.h ?? 6; if (this.y > ch - 0.2) continue; const r = (this.onGround ? 3 : 4.5) * (sp.collK || 1); let nx = 0, nz = 0, dep = 0;
      if (c.t === 'c') { const dx = this.x - c.x, dz = this.z - c.z; const d = Math.hypot(dx, dz); if (d < r + c.r && d > 1e-4) { nx = dx / d; nz = dz / d; dep = r + c.r - d; } }
      else if (c.t === 'b') { const dx = this.x - c.x, dz = this.z - c.z; const uu = dx * c.c + dz * c.s, vv = -dx * c.s + dz * c.c; const qu = clamp(uu, -c.hx, c.hx), qv = clamp(vv, -c.hz, c.hz); const eu = uu - qu, ev = vv - qv; const d = Math.hypot(eu, ev); if (d < r && d > 1e-4) { const nu = eu / d, nv = ev / d; nx = nu * c.c - nv * c.s; nz = nu * c.s + nv * c.c; dep = r - d; } }
      else { const dx = c.bx - c.ax, dz = c.bz - c.az; const L2 = dx * dx + dz * dz || 1; const t = clamp(((this.x - c.ax) * dx + (this.z - c.az) * dz) / L2, 0, 1); const ex = this.x - (c.ax + dx * t), ez = this.z - (c.az + dz * t); const d = Math.hypot(ex, ez); if (d < r + c.r && d > 1e-4) { nx = ex / d; nz = ez / d; dep = r + c.r - d; } }
      if (dep > 0) { this.x += nx * dep; this.z += nz * dep; const vn = this.vx * nx + this.vz * nz; if (vn < -16 && !this.onGround) { this.events.push({ t: 'impact', v: 28, kind: c.kind || 'wall', x: this.x - nx * r, z: this.z - nz * r, lx: 0, lz: 1.5, dlx: 0, dlz: -0.6, nx, nz }); this.dig(this.ground(map, this.x, this.z), f, false); return; } if (vn < 0) { this.vx -= vn * nx * 1.4; this.vz -= vn * nz * 1.4; if (-vn > 2) { const fy = Math.atan2(f[0], f[2]); const lx = -nx * Math.cos(fy) + nz * Math.sin(fy), lz = -nx * Math.sin(fy) - nz * Math.cos(fy); this.events.push({ t: 'impact', v: -vn, kind: c.kind || 'wall', x: this.x - nx * r, z: this.z - nz * r, lx: lx * 2, lz: lz * 2, dlx: -lx, dlz: -lz, nx, nz }); } } }
    }
    this.speed = Math.hypot(this.vx, this.vy, this.vz); this.kmh = this.speed * 3.6; this.vLong = this.speed; this.vs = this.vy;
  }
  dig(gy, f, sea) { // crash: nose buried, tilted, and stuck there
    const fh = Math.hypot(f[0], f[2]) || 1; const yaw = Math.atan2(f[0] / fh, f[2] / fh); const roll = clamp(this.rollAngle(), -0.6, 0.6) * 0.7;
    this.q = qnorm(qmul(qmul(qaxis(0, 1, 0, yaw), qaxis(1, 0, 0, sea ? 0.62 : 0.42)), qaxis(0, 0, 1, roll)));
    this.y = gy - (sea ? 1.6 : 0.9) * (this.spec.collK || 1); this.vx = this.vy = this.vz = 0; this.w = [0, 0, 0]; this.throttle = 0; this.wreck = true; this.wreckSea = sea; this.onGround = true; this.crashed = 0;
    this.events.push({ t: 'planewreck', sea, x: this.x, y: gy, z: this.z }); this.speed = this.kmh = this.vLong = 0; this.euler();
  }
}

// ------------------------------------------------------------------ boats (speedboat / jet ski): planing hull on map.water
const WAVE = (x, z, t) => Math.sin(x * 0.11 + t * 1.3) * 0.5 + Math.sin(z * 0.08 - t * 1.05 + 1.3) * 0.35 + Math.sin((x + z) * 0.21 + t * 2.1) * 0.15;
function waterAt(map, x, z) { return map.water ? map.water(x, z) : null; }
function bedAt(map, x, z) { return map.seabed ? map.seabed(x, z) : map.height(x, z); }
export class Boat {
  constructor(spec, model) { this.spec = spec; this.car = model; this.m = spec.mass; this.d = model.dims; const surf = { type: 'water', grip: 1 }; this.wheels = [0, 1, 2, 3].map(() => ({ rot: 0, susp: 0, surf, grounded: true, skid: 0 })); this.reset(0, 0, 0, 0); }
  reset(x, y, z, yaw) { Object.assign(this, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, yawRate: 0, pitch: 0, roll: 0, heave: 0, plane: 0, t: 0, speed: 0, kmh: 0, vLong: 0, vLat: 0, rpm: this.spec.idle || 800, thr: 0, brk: 0, gear: 1, skid: 0, boost: 0, scrape: 0, steer: 0, steerAngle: 0, axLong: 0, ayLat: 0, airborne: false, wr: 0, alt: 0, beached: 0, jump: 0 }); this.events = []; }
  navigable(map, x, z, draft) { const w = waterAt(map, x, z); if (w === null) return false; return bedAt(map, x, z) < w - draft; }
  update(dt, inp, map) {
    this.events.length = 0; this.scrape = Math.max(0, this.scrape - dt * 4); const sp = this.spec, d = this.d; this.t += dt;
    const want = inp.throttle - inp.brake * 0.55; this.thr += clamp(want - this.thr, -dt * 2.6, dt * 1.6); this.brk = inp.brake && this.vLong > 0.5 ? inp.brake : 0;
    this.gear = this.thr < -0.05 && this.vLong < 0.3 ? -1 : 1;
    this.steer += clamp(inp.steer - this.steer, -dt * 3.4, dt * 3.4); this.steerAngle = -this.steer * 0.45;
    const n = Math.max(1, Math.round(dt / (1 / 60))); const h = dt / n; for (let i = 0; i < n; i++) this.step(h, map);
    const vt = sp.top / 3.6; this.rpm = lerp(this.rpm, (sp.idle || 800) + (sp.redline - (sp.idle || 800)) * clamp(Math.abs(this.thr) * 0.55 + Math.abs(this.vLong) / vt * 0.5, 0, 1.02), clamp(dt * 6, 0, 1));
    this.boost = Math.max(0, this.thr); this.speed = Math.hypot(this.vx, this.vz); this.kmh = this.speed * 3.6;
    this.skid = clamp((Math.abs(this.vLat) - 1.5) / 4, 0, 1) * clamp(this.speed / 8, 0, 1);
    for (const w of this.wheels) w.rot += this.vLong * dt * 2;
  }
  step(h, map) {
    const sp = this.spec, d = this.d, m = this.m; const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const Fx = sy, Fz = cy, Lx = cy, Lz = -sy;
    const vLong = this.vx * Fx + this.vz * Fz, vLat = this.vx * Lx + this.vz * Lz; this.vLong = vLong; this.vLat = vLat;
    const vt = sp.top / 3.6, T = sp.thrust || 9000; const jet = !!sp.jet;
    // planing: hull lifts out of the water above ~7 m/s, which cuts drag
    this.plane = sp.ship ? 0 : lerp(this.plane, clamp((Math.abs(vLong) - 5) / 7, 0, 1), clamp(h * 1.5, 0, 1));
    const cD = T / (vt * vt); const hump = sp.ship ? 0 : Math.exp(-(((Math.abs(vLong) - 6) / 3) ** 2)) * 0.35 * T;
    let fL = this.thr * T * (this.thr < 0 ? 0.6 : 1) - Math.sign(vLong) * (cD * vLong * vLong + hump * (1 - this.plane) + m * (sp.ship ? 0.004 : 0.03) * Math.abs(vLong));
    if (this.jump > 0) fL = this.thr * T * 0.2 - Math.sign(vLong) * cD * vLong * vLong * 0.3;
    const keel = (jet ? 3.2 : 4.5) * (1 - this.plane * (jet ? 0.55 : 0.35)) * (this.jump > 0 ? 0.05 : 1); const fT = -vLat * m * keel;
    this.vx += (Fx * fL + Lx * fT) / m * h; this.vz += (Fz * fL + Lz * fT) / m * h;
    // steering: outboard / jet nozzle needs flow (speed) or thrust
    const auth = clamp(Math.abs(vLong) / 6, 0, 1) * (jet ? 1.25 : 0.95) + Math.abs(this.thr) * (jet ? 0.6 : 0.35);
    const yawT = this.steerAngle * auth * (vLong < -0.3 ? -1 : 1) * (this.jump > 0 ? 0.2 : 1); this.yawRate = lerp(this.yawRate, yawT * (jet ? 2.4 : 1.9) * (sp.turn || 1), clamp(h * (sp.ship ? 0.6 : 2.2), 0, 1));
    this.axLong = lerp(this.axLong, fL / m, h * 6); this.ayLat = lerp(this.ayLat, vLong * this.yawRate, h * 6);
    const x0 = this.x, z0 = this.z; this.x += this.vx * h; this.z += this.vz * h; this.yaw += this.yawRate * h;
    // waterline, waves and air time
    const wl = waterAt(map, this.x, this.z); const fl = sp.float || [0.3, 0.45]; const wk = sp.waveK ?? 1; const wv = WAVE(this.x, this.z, this.t) * (map.calm ? 0.05 : 0.22) * wk;
    const rest = (wl ?? bedAt(map, this.x, this.z)) + lerp(fl[0], fl[1], this.plane) + wv;
    if (this.jump > 0) { this.vy -= G * h; this.y += this.vy * h; if (this.y <= rest) { if (this.vy < -4) this.events.push({ t: 'splash', v: -this.vy }); this.y = rest; this.vy = 0; this.jump = 0; } }
    else { const slope = (WAVE(this.x + Fx * 2, this.z + Fz * 2, this.t) - WAVE(this.x, this.z, this.t)) * (map.calm ? 0.05 : 0.22) / 2; this.vy = (rest - this.y) / h * 0.15; this.y = lerp(this.y, rest, clamp(h * 8, 0, 1));
      if (jet && vLong > 12 && slope < -0.03 && this.y > rest - 0.02 && Math.random() < h * 2.5) { this.jump = 1; this.vy = vLong * 0.07; } }
    // attitude: bow rise on the plane, squat under power, bank into the turn
    const pT = (Math.exp(-(((Math.abs(vLong) - 6.5) / 3.2) ** 2)) * (jet ? 0.08 : 0.13) + this.plane * 0.035) * Math.sign(vLong || 1) + this.thr * 0.025 - (this.jump > 0 ? this.vy * 0.01 : 0);
    const wp = (WAVE(this.x + Fx * 1.6, this.z + Fz * 1.6, this.t) - WAVE(this.x - Fx * 1.6, this.z - Fz * 1.6, this.t)) * (map.calm ? 0.02 : 0.06);
    const wr = (WAVE(this.x + Lx, this.z + Lz, this.t) - WAVE(this.x - Lx, this.z - Lz, this.t)) * (map.calm ? 0.02 : 0.05);
    this.pitch = lerp(this.pitch, (pT + wp) * (sp.ship ? 0.08 * wk + 0.02 : 1), clamp(h * 3, 0, 1)); this.roll = lerp(this.roll, (clamp(-this.ayLat * (jet ? 0.02 : 0.012), -0.28, 0.28) + wr) * (sp.ship ? 0.25 * wk + 0.1 : 1), clamp(h * 3, 0, 1));
    // shore, shallows and anything sticking out of the water
    const draft = sp.draft || 0.6; const pts = [[0, d.L * 0.48], [0, -d.L * 0.45], [d.W * 0.45, d.L * 0.2], [-d.W * 0.45, d.L * 0.2], [d.W * 0.45, -d.L * 0.3], [-d.W * 0.45, -d.L * 0.3]];
    for (const [lx, lz] of pts) {
      const px = this.x + Lx * lx + Fx * lz, pz = this.z + Lz * lx + Fz * lz; if (this.navigable(map, px, pz, draft)) continue;
      const nx0 = this.x - px, nz0 = this.z - pz; const nl = Math.hypot(nx0, nz0) || 1; const nx = nx0 / nl, nz = nz0 / nl;
      if (!this.navigable(map, x0 + Lx * lx + Fx * lz, z0 + Lz * lx + Fz * lz, draft) && this.vx * nx + this.vz * nz > 0.05) continue; // already aground there: let it back off
      this.x = x0; this.z = z0; const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) { this.vx -= vn * nx * 1.35; this.vz -= vn * nz * 1.35; this.vx *= 0.7; this.vz *= 0.7; this.scrape = 1;
        if (-vn > 1.5) { const dlx = -(nx * Lx + nz * Lz), dlz = -(nx * Fx + nz * Fz); this.events.push({ t: 'impact', v: -vn, kind: 'rock', x: px, z: pz, lx, lz, dlx, dlz, ly: 0.2, dly: 0, nx, nz }); } }
      break;
    }
    this.collide(map);
  }
  collide(map) {
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const r = this.d.W * 0.5; const wl = waterAt(map, this.x, this.z) ?? -1e9;
    for (const c of map.colliders.query(this.x, this.z, this.d.L / 2 + this.d.W + 2, this._q || (this._q = []))) {
      if (c.h !== undefined && c.h < wl + 0.3) continue; let nx = 0, nz = 0, dep = 0; const ex = c.y0 !== undefined && c.y0 > this.y + 1.5; if (ex) continue;
      const np = Math.max(3, Math.ceil(this.d.L / Math.max(2, this.d.W)) + 1); for (let ip = 0; ip < np; ip++) { const lz = (ip / (np - 1) - 0.5) * this.d.L * 0.8;
        const px = this.x + sy * lz, pz = this.z + cy * lz;
        if (c.t === 'c') { const dx = px - c.x, dz = pz - c.z; const dd = Math.hypot(dx, dz); if (dd < r + c.r && dd > 1e-4 && r + c.r - dd > dep) { nx = dx / dd; nz = dz / dd; dep = r + c.r - dd; } }
        else if (c.t === 'b') { const dx = px - c.x, dz = pz - c.z; const u = dx * c.c + dz * c.s, v = -dx * c.s + dz * c.c; const qu = clamp(u, -c.hx, c.hx), qv = clamp(v, -c.hz, c.hz); const eu = u - qu, ev = v - qv; const dd = Math.hypot(eu, ev); if (dd < r && r - dd > dep) { if (dd > 1e-4) { const wx = eu * c.c - ev * c.s, wz = eu * c.s + ev * c.c; nx = wx / dd; nz = wz / dd; dep = r - dd; } else { const pu = c.hx - Math.abs(u), pv = c.hz - Math.abs(v); if (pu < pv) { nx = Math.sign(u) * c.c; nz = Math.sign(u) * c.s; dep = pu + r; } else { nx = -Math.sign(v) * c.s; nz = Math.sign(v) * c.c; dep = pv + r; } } } }
        else if (c.t === 's') { const dx = c.bx - c.ax, dz = c.bz - c.az; const L2 = dx * dx + dz * dz || 1; const t = clamp(((px - c.ax) * dx + (pz - c.az) * dz) / L2, 0, 1); const ex2 = px - (c.ax + dx * t), ez = pz - (c.az + dz * t); const dd = Math.hypot(ex2, ez); if (dd < r + c.r && dd > 1e-4 && r + c.r - dd > dep) { nx = ex2 / dd; nz = ez / dd; dep = r + c.r - dd; } }
      }
      if (dep > 0) { this.x += nx * dep; this.z += nz * dep; const vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= vn * nx * 1.3; this.vz -= vn * nz * 1.3; this.scrape = 1; if (-vn > 1.5) { const dx = -nx, dz = -nz; const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy; this.events.push({ t: 'impact', v: -vn, kind: c.kind || 'metal', x: this.x - nx * r, z: this.z - nz * r, lx: lx * r, lz: lz * this.d.L * 0.45, dlx: lx, dlz: lz, ly: 0.3, dly: 0, nx, nz, col: c }); } } }
    }
  }
}

// ------------------------------------------------------------------ submarine: neutral buoyancy, thrusters, seabed & shore collisions
export class Sub {
  constructor(spec, model) { this.spec = spec; this.car = model; this.m = spec.mass; this.d = model.dims; this.wheels = [0, 1, 2, 3].map(() => ({ rot: 0, susp: 0, surf: null, grounded: false })); this.reset(0, 0, 0, 0); }
  reset(x, y, z, yaw) { Object.assign(this, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, yawRate: 0, pitch: 0, roll: 0, t: 0, speed: 0, kmh: 0, vLong: 0, vLat: 0, rpm: 0, thr: 0, rotor: 0, brk: 0, gear: 1, skid: 0, boost: 0, scrape: 0, steer: 0, steerAngle: 0, axLong: 0, ayLat: 0, airborne: false, wr: 0, alt: 0, depth: 0, joyX: 0, joyY: 0, onGround: false, surfaced: true }); this.events = []; }
  ground(map, x, z) { const w = waterAt(map, x, z); return w === null ? map.height(x, z) : w - (this.spec.surfaceY ?? 2.0); }
  update(dt, inp, map) {
    this.events.length = 0; this.scrape = Math.max(0, this.scrape - dt * 4); this.t += dt; const sp = this.spec, d = this.d;
    this.joyX = lerp(this.joyX, inp.joyX || 0, 1 - Math.exp(-dt * 5)); this.joyY = lerp(this.joyY, inp.joyY || 0, 1 - Math.exp(-dt * 5));
    const vt = sp.top / 3.6; const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); const Fx = sy, Fz = cy, Lx = cy, Lz = -sy;
    let vLong = this.vx * Fx + this.vz * Fz, vLat = this.vx * Lx + this.vz * Lz;
    const want = this.joyY * vt * (this.joyY < 0 ? 0.5 : 1); const acc = clamp((want - vLong) * 0.55, -1.6, 1.2); vLong += acc * dt; vLat *= Math.exp(-dt * 2.5);
    this.thr = lerp(this.thr, clamp(this.joyY + Math.abs(this.joyX) * 0.3, -1, 1), 1 - Math.exp(-dt * 3)); this.rotor = Math.abs(this.thr);
    this.yawRate = lerp(this.yawRate, -this.joyX * (0.42 + clamp(Math.abs(vLong) / vt, 0, 1) * 0.15), 1 - Math.exp(-dt * 1.6)); this.yaw += this.yawRate * dt;
    const sy2 = Math.sin(this.yaw), cy2 = Math.cos(this.yaw); this.vx = sy2 * vLong + cy2 * vLat; this.vz = cy2 * vLong - sy2 * vLat;
    const vyT = inp.up ? 2.6 : inp.down ? -2.6 : 0; this.vy = lerp(this.vy, vyT, 1 - Math.exp(-dt * 1.1));
    const x0 = this.x, z0 = this.z; this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    // surface & seabed
    const wl = waterAt(map, this.x, this.z); const top = (wl ?? map.height(this.x, this.z) + 2) - (sp.surfaceY ?? 2.0); const bed = bedAt(map, this.x, this.z);
    this.surfaced = this.y >= top - 0.05; if (this.y > top) { this.y = lerp(this.y, top + WAVE(this.x, this.z, this.t) * 0.15, 1 - Math.exp(-dt * 6)); if (this.vy > 0) this.vy *= Math.exp(-dt * 6); }
    this.onGround = false; if (this.y < bed + 0.02) { if (this.vy < -1.6) this.events.push({ t: 'impact', v: -this.vy * 2.2, kind: 'rock', x: this.x, z: this.z, lx: 0, lz: 0, dlx: 0, dlz: 0, ly: 0.1, dly: 1, nx: 0, nz: 0 }); this.y = bed + 0.02; if (this.vy < 0) this.vy = 0; this.onGround = true; this.vx *= Math.exp(-dt * 2); this.vz *= Math.exp(-dt * 2); }
    // walls: terrain rising above the hull, land, quays
    const pts = [[0, d.L * 0.5, 1.2], [0, -d.L * 0.5, 1.2], [d.W * 0.5, 0, 1.0], [-d.W * 0.5, 0, 1.0], [0, d.L * 0.4, 0.3]];
    for (const [lx, lz, ly] of pts) {
      const px = this.x + Lx * lx + Fx * lz, pz = this.z + Lz * lx + Fz * lz; const w2 = waterAt(map, px, pz); const b2 = bedAt(map, px, pz);
      if (w2 !== null && b2 < this.y + ly) continue;
      const nx0 = this.x - px, nz0 = this.z - pz; const nl = Math.hypot(nx0, nz0) || 1; const nx = nx0 / nl, nz = nz0 / nl; this.x = x0; this.z = z0;
      const vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= vn * nx * 1.3; this.vz -= vn * nz * 1.3; this.scrape = 1; if (-vn > 1.2) { const dlx = -(nx * Lx + nz * Lz), dlz = -(nx * Fx + nz * Fz); this.events.push({ t: 'impact', v: -vn * 2.2, kind: 'rock', x: px, z: pz, lx, lz, dlx, dlz, ly: 1.2, dly: 0, nx, nz }); } }
      if (ly < 1 && this.vy < 0.5) this.y = Math.max(this.y, Math.min(top, b2 + 0.05));
      break;
    }
    Boat.prototype.collide.call(this, map);
    this.speed = Math.hypot(this.vx, this.vz); this.kmh = this.speed * 3.6; this.vLong = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw); this.vLat = this.vx * Math.cos(this.yaw) - this.vz * Math.sin(this.yaw);
    this.axLong = lerp(this.axLong, acc, dt * 4); this.ayLat = lerp(this.ayLat, this.vLong * this.yawRate, dt * 4);
    this.pitch = lerp(this.pitch, clamp(this.vy * 0.07 - acc * 0.03, -0.25, 0.25) + (this.surfaced ? Math.sin(this.t * 1.1) * 0.015 : 0), 1 - Math.exp(-dt * 2)); this.roll = lerp(this.roll, clamp(-this.ayLat * 0.06, -0.18, 0.18) + (this.surfaced ? Math.sin(this.t * 0.9 + 1) * 0.02 : 0), 1 - Math.exp(-dt * 2));
    this.depth = Math.max(0, (wl ?? this.y) - (this.y + (sp.surfaceY ?? 2.0))); this.alt = this.depth; this.rpm = Math.abs(this.thr) * 100; this.boost = Math.abs(this.thr);
  }
}
