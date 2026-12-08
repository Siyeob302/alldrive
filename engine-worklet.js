// ALL DRIVE engine sound (AudioWorklet).
// Every cylinder fires its own exhaust pulse at the right crank angle, a little different each time,
// and the pulses travel through header and tailpipe resonances (delay-line pipes). Because the pipe
// lengths stay fixed while the firing rate follows the rpm, the tone behaves like a real exhaust
// instead of a looped wave that only changes pitch.
const SR = sampleRate;
const CGAS = 480; // speed of sound in hot exhaust gas, m/s

class Pipe { // feedback comb = closed/open tube with frequency-dependent losses
  constructor(max) { this.b = new Float32Array(max); this.n = max; this.i = 0; this.l = 0; }
  run(x, D, g, damp) {
    let j = this.i - D; if (j < 0) j += this.n;
    this.l += damp * (this.b[j] - this.l);
    const y = x + g * this.l;
    this.b[this.i] = y; if (++this.i >= this.n) this.i = 0;
    return y;
  }
}
class BP { // Chamberlin state-variable band-pass
  constructor() { this.lo = 0; this.bp = 0; this.f = 0.1; this.q = 0.5; }
  set(f, q) { this.f = 2 * Math.sin(Math.PI * Math.min(f, SR / 7) / SR); this.q = 1 / q; }
  run(x) { const hi = x - this.lo - this.q * this.bp; this.bp += this.f * hi; this.lo += this.f * this.bp; return this.bp; }
}
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;

class EngineProc extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 30000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }
  constructor(opt) {
    super();
    this.setup((opt && opt.processorOptions) || {});
    this.port.onmessage = (e) => { if (e.data && e.data.stop) this.dead = true; };
  }
  setup(c) {
    const cyl = this.cyl = Math.max(1, Math.min(16, c.cyl | 0 || 4)); const type = c.type || 'i4';
    const rough = this.rough = c.rough ?? 0.25; const f = c.formant || 1;
    this.diesel = type === 'diesel'; this.bike = !!c.bike; this.redline = c.redline || 7000; this.idle = c.idle || 800;
    // which exhaust bank each firing goes to, and small timing offsets (unequal headers)
    let bank = new Array(cyl).fill(0), off = new Array(cyl).fill(0), w = [1, 0];
    if (type === 'v8' && cyl === 8) {
      if (rough >= 0.25) { bank = [0, 1, 1, 0, 1, 0, 0, 1]; w = [0.64, 0.36]; } // cross-plane: uneven per bank -> burble
      else { bank = [0, 1, 0, 1, 0, 1, 0, 1]; w = [0.53, 0.47]; } // flat-plane: even -> scream
    } else if (type === 'v6' || type === 'v12') { bank = bank.map((_, i) => i & 1); w = type === 'v6' ? [0.56, 0.44] : [0.5, 0.5]; }
    else if (type === 'flat4') { bank = [0, 1, 0, 1]; const u = Math.min(1, rough / 0.3); off = [0, 0.04 * u, 0, 0.055 * u]; w = [0.56, 0.44]; }
    this.bank = bank; this.w = w;
    this.fire = Array.from({ length: cyl }, (_, k) => (k + off[k]) / cyl);
    this.fix = Array.from({ length: cyl }, (_, k) => 1 - rough * 0.12 * (((k * 37) % 7) / 6));
    // pipes (round-trip delays)
    const Lh = this.bike ? 0.45 : this.diesel ? 1.0 : 0.7;
    const Lm = (this.bike ? 1.1 : this.diesel ? 3.4 : 2.6) / Math.pow(f, 0.6);
    this.Dh = Math.max(8, Math.round(2 * Lh / CGAS * SR));
    this.Dm = [Math.max(16, Math.round(2 * Lm / CGAS * SR)), Math.max(16, Math.round(2 * Lm * 1.07 / CGAS * SR))];
    const max = Math.max(this.Dh, this.Dm[1]) + 4;
    this.head = [new Pipe(max), new Pipe(max)]; this.tail = [new Pipe(max), new Pipe(max)];
    this.gH = -0.3; this.gM = this.diesel ? -0.38 : -0.48; this.dampH = 0.45; this.dampM = this.diesel ? 0.22 : 0.3;
    // per-cylinder pulse voices
    const z = () => new Float32Array(cyl);
    this.age = z(); this.A = z(); this.T = z(); this.Tn = z(); this.kph = z(); this.on = new Uint8Array(cyl);
    this.norm = (c.gainCal || 1) * (cyl === 1 ? 1.3 : cyl < 4 ? 1.1 : 1);
    this.ph = 0; this.next = 0; this.rpm = c.idle || 800; this.load = 0; this.ka = 1 - Math.exp(-1 / (0.008 * SR)); this.kl = 1 - Math.exp(-1 / (0.015 * SR));
    this.dc = 0; this.dcx = 0; this.prev = 0; this.nz = 0;
    this.intake = new BP(); this.intakeEnv = 0; this.mechEnv = 0; this.mechPrev = 0;
    this.fIn = 260 * Math.sqrt(f);
  }
  trigger(k) {
    const rpm = Math.max(this.rpm, 100), r = Math.min(1.05, rpm / this.redline), load = this.load;
    const idleish = 1 - Math.min(1, Math.max(0, (rpm - this.idle) / (this.idle * 1.5)));
    let amp = (0.34 + 0.66 * Math.pow(load, 0.8)) * (0.6 + 0.4 * r);
    const overrun = load < 0.05 && r > 0.3; if (overrun) amp = 0.2 + 0.06 * r;
    const sigma = (0.04 + this.rough * 0.08) * (1 + idleish * 0.9) * (overrun ? 1.6 : 1);
    let A = amp * this.fix[k] * (1 + sigma * gauss()) * this.norm;
    if (idleish > 0.3 && load < 0.2 && Math.random() < this.rough * 0.14) A *= 0.4; // lumpy idle
    this.A[k] = A; this.age[k] = 0; this.on[k] = 1; this.kph[k] = 0;
    this.T[k] = Math.min(0.014 * SR, Math.max(0.0006 * SR, SR * 10 / rpm));
    this.Tn[k] = this.T[k] * (overrun ? 2.4 : 1.4);
    this.turb = (0.05 + 0.13 * load) * (0.6 + 0.7 * r) * (overrun ? 1.7 : 1) * (this.diesel ? 1.3 : 1);
    this.intakeEnv = Math.max(this.intakeEnv, load * (0.15 + r * r) * 0.9 * this.norm);
    this.mechEnv = 0.018 * (0.3 + r) * (this.diesel ? 2.2 : 1);
  }
  process(inputs, outputs, params) {
    if (this.dead) return false;
    const o0 = outputs[0] && outputs[0][0]; if (!o0) return true;
    const rpmT = params.rpm[0], loadT = params.load[0], n = o0.length, cyl = this.cyl;
    const Dh = this.Dh, Dm = this.Dm, w = this.w, bank = this.bank;
    for (let i = 0; i < n; i++) {
      this.rpm += (rpmT - this.rpm) * this.ka; this.load += (loadT - this.load) * this.kl;
      if (this.rpm > 30) {
        this.ph += this.rpm / 120 / SR;
        while (this.next < cyl && this.ph >= this.fire[this.next]) this.trigger(this.next++);
        if (this.ph >= 1) { this.ph -= 1; this.next = 0; while (this.next < cyl && this.ph >= this.fire[this.next]) this.trigger(this.next++); }
      }
      let b0 = 0, b1 = 0;
      for (let k = 0; k < cyl; k++) {
        if (!this.on[k]) continue;
        const a = this.age[k]++, T = this.T[k], x = a / T; let p = 0;
        if (x < 0.15) { const u = 1 - x / 0.15; p = 1 - u * u; }
        else if (x < 1.6) p = Math.exp(-(x - 0.15) * 3.2);
        else if (x < 2.2) p = -0.12 * Math.sin(Math.PI * (x - 1.6) / 0.6); // rarefaction after the blowdown
        let v = p;
        if (this.diesel) { this.kph[k] += 6.283 * 1850 / SR; v += 0.55 * Math.exp(-a / (0.0016 * SR)) * Math.sin(this.kph[k]); }
        v *= this.A[k];
        if (bank[k]) b1 += v; else b0 += v;
        if (x > 2.2 && a > 5 * this.Tn[k]) { this.on[k] = 0; this.kph[k] = 0; }
      }
      let s = w[0] * this.tail[0].run(this.head[0].run(b0, Dh, this.gH, this.dampH), Dm[0], this.gM, this.dampM);
      if (w[1]) s += w[1] * this.tail[1].run(this.head[1].run(b1, Dh, this.gH, this.dampH), Dm[1], this.gM, this.dampM);
      // DC blocker, then tailpipe radiation (pressure ~ change of flow)
      this.dc = s - this.dcx + 0.995 * this.dc; this.dcx = s;
      const rad = this.dc - 0.35 * this.prev; this.prev = this.dc;
      o0[i] = Math.tanh(rad * 1.3) * 0.8;
    }
    return true;
  }
}
registerProcessor('alldrive-engine', EngineProc);
