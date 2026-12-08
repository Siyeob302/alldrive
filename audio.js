import { clamp, lerp } from './util.js';

// Engine sound: a periodic wave holding one full 4-stroke cycle (all cylinder firings, with the
// engine's own irregularities) runs at rpm/120 Hz, then passes through fixed "exhaust" formants.
const WAVES = new Map();
function engineWave(ctx, cfg) {
  const key = JSON.stringify(cfg); if (WAVES.has(key)) return WAVES.get(key); const w = engineWave0(ctx, cfg); WAVES.set(key, w); return w;
}
function engineWave0(ctx, cfg) {
  const N = 1024, H = 170; const buf = new Float32Array(N); const cyl = cfg.cyl;
  // crossplane V8: uneven bank pattern -> burble
  const ampPat = cfg.type === 'v8' ? [1, .72, .93, .68, 1, .8, .88, .7] : cfg.type === 'i4' ? [1, .9, .97, .88] : cfg.type === 'v6' ? [1, .86, .95, .84, .98, .9] : Array.from({ length: cyl }, (_, i) => 0.92 + 0.08 * ((i * 7) % 3) / 2);
  const offPat = cfg.type === 'v8' ? [0, .04, -.02, .05, 0, .03, -.03, .04] : Array.from({ length: cyl }, () => 0);
  const rough = cfg.rough || 0.2;
  for (let k = 0; k < cyl; k++) {
    const ph = (k + offPat[k % offPat.length] * rough * 2) / cyl; const amp = lerp(1, ampPat[k % ampPat.length], rough * 1.4);
    const width = 0.55 / cyl;
    for (let i = 0; i < N; i++) { let t = i / N - ph; if (t < 0) t += 1; if (t > width * 3) continue; const x = t / width; const v = x < 1 ? Math.sin(Math.PI * x) * (1 - x * 0.3) : -0.35 * Math.exp(-(x - 1) * 2.2) * Math.sin(Math.PI * (x - 1) * 1.5); buf[i] += v * amp; }
  }
  const real = new Float32Array(H), imag = new Float32Array(H);
  for (let h = 1; h < H; h++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const a = 2 * Math.PI * h * i / N; re += buf[i] * Math.cos(a); im += buf[i] * Math.sin(a); } const roll = 1 / (1 + Math.pow(h / (cyl * 9), 2)); real[h] = re / N * roll; imag[h] = im / N * roll; }
  return ctx.createPeriodicWave(real, imag);
}
function shaperCurve(k) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; }

export class AudioFX {
  constructor() { this.ctx = null; this.vol = 0.8; this.eng = null; this.fp = false; this.muted = false; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.uwF = c.createBiquadFilter(); this.uwF.type = 'lowpass'; this.uwF.frequency.value = 22000; this.uwF.Q.value = 0.7;
    this.master.connect(this.uwF).connect(comp).connect(c.destination);
    this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 18000; this.cabin.connect(this.master);
    this.engBus = c.createGain(); this.engBus.connect(this.cabin);
    this.fx = c.createGain(); this.fx.connect(this.master);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = nb;
    // continuous layers: tires, road, wind, gravel, scrape
    const noise = () => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.start(0, Math.random() * 1.5); return s; };
    const chain = (src, nodes, out) => { let n = src; for (const x of nodes) { n.connect(x); n = x; } n.connect(out); return n; };
    const bp = (f, q) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; return b; };
    const lp = (f, q = 0.7) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; return b; };
    const g0 = () => { const g = c.createGain(); g.gain.value = 0; return g; };
    this.sqGain = g0(); const sq1 = bp(1150, 9), sq2 = bp(2300, 7); const sqn = noise(); sqn.connect(sq1); sqn.connect(sq2); const sqm = c.createGain(); sq1.connect(sqm); sq2.connect(sqm); sqm.connect(this.sqGain).connect(this.fx);
    const lfo = c.createOscillator(); lfo.frequency.value = 11; const lfoG = c.createGain(); lfoG.gain.value = 140; lfo.connect(lfoG); lfoG.connect(sq1.frequency); lfoG.connect(sq2.frequency); lfo.start(); this.sq1 = sq1;
    this.roadGain = g0(); chain(noise(), [lp(380, 0.9)], this.roadGain); this.roadGain.connect(this.cabin);
    this.windGain = g0(); chain(noise(), [bp(700, 0.6)], this.windGain); this.windGain.connect(this.fx);
    this.gravGain = g0(); const gb = bp(2600, 1.2); chain(noise(), [gb], this.gravGain); this.gravGain.connect(this.fx);
    const gl = c.createOscillator(); gl.type = 'square'; gl.frequency.value = 23; const glg = c.createGain(); glg.gain.value = 0.5; gl.connect(glg).connect(this.gravGain.gain); gl.start();
    this.scrGain = g0(); chain(noise(), [bp(3200, 2.5)], this.scrGain); this.scrGain.connect(this.fx);
    this.waterGain = g0(); chain(noise(), [lp(900, 1.5)], this.waterGain); this.waterGain.connect(this.fx);
    // horn
    this.hornGain = g0(); const hl = lp(2400); hl.connect(this.hornGain).connect(this.fx);
    for (const f of [415, 520]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.5; o.connect(g).connect(hl); o.start(); }
    this.lastThr = 0; this.popT = 0;
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.05); }
  setMuted(m) { this.muted = m; this.setVolume(this.vol); }
  setCar(spec) {
    if (!this.ctx) return; const c = this.ctx; this.stopEngine(); const cfg = spec.sound; this.cfg = cfg; this.spec = spec;
    const out = c.createGain(); out.gain.value = 0; out.connect(this.engBus); const e = { out, nodes: [] }; this.eng = e;
    const keep = (n) => { e.nodes.push(n); return n; };
    if (cfg.type === 'bicycle') {
      e.bike = true; const pw = (() => { const re = new Float32Array(64), im = new Float32Array(64); for (let i = 1; i < 64; i++) re[i] = 1; return c.createPeriodicWave(re, im); })();
      e.tick = keep(c.createOscillator()); e.tick.setPeriodicWave(pw); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; e.tickG = c.createGain(); e.tickG.gain.value = 0; e.tick.connect(hp).connect(e.tickG).connect(out);
      const ns = keep(c.createBufferSource()); ns.buffer = this.noiseBuf; ns.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.5; e.whir = c.createGain(); e.whir.gain.value = 0; ns.connect(bp).connect(e.whir).connect(out);
      for (const n of [e.tick, ns]) n.start(); out.gain.setTargetAtTime(0.9, c.currentTime, 0.2); return;
    }
    if (cfg.type === 'heli') {
      e.heli = true; const pulse = (() => { const re = new Float32Array(40), im = new Float32Array(40); for (let i = 1; i < 40; i++) re[i] = Math.exp(-i * 0.12); return c.createPeriodicWave(re, im); })();
      const ns = keep(c.createBufferSource()); ns.buffer = this.noiseBuf; ns.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.8; e.thump = c.createGain(); e.thump.gain.value = 0;
      e.am = keep(c.createOscillator()); e.am.setPeriodicWave(pulse); const amg = c.createGain(); amg.gain.value = 0.9; e.am.connect(amg).connect(e.thump.gain); ns.connect(lp).connect(e.thump).connect(out);
      e.sub = keep(c.createOscillator()); e.sub.setPeriodicWave(pulse); const sl = c.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = 140; e.subG = c.createGain(); e.subG.gain.value = 0; e.sub.connect(sl).connect(e.subG).connect(out);
      e.tur = keep(c.createOscillator()); e.tur.type = 'sine'; e.turG = c.createGain(); e.turG.gain.value = 0; e.tur.connect(e.turG).connect(out);
      const n2 = keep(c.createBufferSource()); n2.buffer = this.noiseBuf; n2.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.8; e.hiss = c.createGain(); e.hiss.gain.value = 0; n2.connect(bp).connect(e.hiss).connect(out);
      e.tail = keep(c.createOscillator()); e.tail.type = 'sawtooth'; const tl = c.createBiquadFilter(); tl.type = 'lowpass'; tl.frequency.value = 600; e.tailG = c.createGain(); e.tailG.gain.value = 0; e.tail.connect(tl).connect(e.tailG).connect(out);
      for (const n of [ns, e.am, e.sub, e.tur, n2, e.tail]) n.start(0); out.gain.setTargetAtTime(0.95, c.currentTime, 0.3); return;
    }
    if (cfg.type === 'ev') {
      e.ev = true;
      e.o1 = keep(c.createOscillator()); e.o1.type = 'sine'; e.o2 = keep(c.createOscillator()); e.o2.type = 'triangle'; e.o3 = keep(c.createOscillator()); e.o3.type = 'sine';
      e.g1 = c.createGain(); e.g2 = c.createGain(); e.g3 = c.createGain(); e.g1.gain.value = e.g2.gain.value = e.g3.gain.value = 0;
      e.o1.connect(e.g1).connect(out); e.o2.connect(e.g2).connect(out); e.o3.connect(e.g3).connect(out);
      const hum = keep(c.createOscillator()); hum.type = 'sawtooth'; hum.frequency.value = 55; const hl = c.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 240; e.hum = c.createGain(); e.hum.gain.value = 0.05; hum.connect(hl).connect(e.hum).connect(out);
      for (const o of [e.o1, e.o2, e.o3, hum]) o.start();
      out.gain.setTargetAtTime(0.9, c.currentTime, 0.3);
      return;
    }
    const wave = engineWave(c, cfg);
    e.osc = keep(c.createOscillator()); e.osc.setPeriodicWave(wave);
    e.pre = c.createGain(); e.pre.gain.value = 1;
    e.shape = c.createWaveShaper(); e.shape.curve = shaperCurve(1.6 + (cfg.rough || 0) * 2); e.shape.oversample = '2x';
    e.lp = c.createBiquadFilter(); e.lp.type = 'lowpass'; e.lp.Q.value = 0.9;
    const f = cfg.formant || 1;
    const pk1 = c.createBiquadFilter(); pk1.type = 'peaking'; pk1.frequency.value = 120 * f; pk1.Q.value = 1.1; pk1.gain.value = 7;
    const pk2 = c.createBiquadFilter(); pk2.type = 'peaking'; pk2.frequency.value = 620 * f; pk2.Q.value = 1.4; pk2.gain.value = 5;
    const pk3 = c.createBiquadFilter(); pk3.type = 'peaking'; pk3.frequency.value = 1900 * f; pk3.Q.value = 2; pk3.gain.value = cfg.type === 'v12' ? 8 : 3;
    e.main = c.createGain(); e.main.gain.value = 0.5;
    e.osc.connect(e.pre).connect(e.shape).connect(e.lp).connect(pk1).connect(pk2).connect(pk3).connect(e.main).connect(out);
    // chuff noise, amplitude-modulated by the firing wave
    const ns = keep(c.createBufferSource()); ns.buffer = this.noiseBuf; ns.loop = true; e.nbp = c.createBiquadFilter(); e.nbp.type = 'bandpass'; e.nbp.Q.value = 0.8;
    e.ng = c.createGain(); e.ng.gain.value = 0; e.am = keep(c.createOscillator()); e.am.setPeriodicWave(wave); const amg = c.createGain(); amg.gain.value = 0.6; e.am.connect(amg).connect(e.ng.gain);
    e.ngOut = c.createGain(); e.ngOut.gain.value = 0.0; ns.connect(e.nbp).connect(e.ng).connect(e.ngOut).connect(out);
    // sub
    e.sub = keep(c.createOscillator()); e.sub.type = 'sine'; e.subG = c.createGain(); e.subG.gain.value = 0; e.sub.connect(e.subG).connect(out);
    // turbo / supercharger whine
    e.tw = keep(c.createOscillator()); e.tw.type = 'sine'; e.twG = c.createGain(); e.twG.gain.value = 0; e.tw.connect(e.twG).connect(out);
    e.sc = keep(c.createOscillator()); e.sc.type = 'sawtooth'; const scb = c.createBiquadFilter(); scb.type = 'bandpass'; scb.Q.value = 3; e.scb = scb; e.scG = c.createGain(); e.scG.gain.value = 0; e.sc.connect(scb).connect(e.scG).connect(out);
    for (const n of [e.osc, ns, e.am, e.sub, e.tw, e.sc]) n.start();
    out.gain.setTargetAtTime(0.85, c.currentTime + 0.35, 0.1);
    this.starter(spec);
  }
  stopEngine() { if (!this.eng) return; const e = this.eng; const t = this.ctx.currentTime; e.out.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => { for (const n of e.nodes) try { n.stop(); } catch (_) { } e.out.disconnect(); }, 400); this.eng = null; }
  starter() {
    const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(14, t); o.frequency.linearRampToValueAtTime(19, t + 0.45);
    const am = c.createOscillator(); am.frequency.value = 9; const amg = c.createGain(); amg.gain.value = 0.5; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.05); g.gain.setValueAtTime(0.25, t + 0.38); g.gain.linearRampToValueAtTime(0, t + 0.5);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; am.connect(amg).connect(g.gain); o.connect(lp).connect(g).connect(this.fx); o.start(t); am.start(t); o.stop(t + 0.55); am.stop(t + 0.55);
    this.flare = 0.6;
  }
  update(s, dt) {
    if (!this.ctx || this.ctx.state !== 'running') return; const c = this.ctx, t = c.currentTime, k = 0.035; const e = this.eng; const sp = s.speed;
    this.cabin.frequency.setTargetAtTime(s.fp ? 2600 : 18000, t, 0.1);
    if (e && e.bike) {
      const ws = sp / (2 * Math.PI * 0.34); const coast = s.thr < 0.05 && sp > 0.8; e.tick.frequency.setTargetAtTime(Math.max(1, ws * 24), t, 0.05); e.tickG.gain.setTargetAtTime(coast ? 0.05 : 0, t, 0.05); e.whir.gain.setTargetAtTime(s.thr > 0.05 ? clamp(s.rpm / 120, 0, 1) * 0.05 : 0, t, 0.08);
    } else if (e && e.heli) {
      const r = clamp(s.rpm / 100, 0, 1); const bpf = 4 * 6.6 * r; e.am.frequency.setTargetAtTime(Math.max(0.5, bpf), t, 0.05); e.sub.frequency.setTargetAtTime(Math.max(0.5, bpf), t, 0.05);
      e.thump.gain.setTargetAtTime(r * (0.25 + s.thr * 0.6), t, 0.08); e.subG.gain.setTargetAtTime(r * (0.3 + s.thr * 0.5), t, 0.08); e.tur.frequency.setTargetAtTime(800 + r * 4600, t, 0.2); e.turG.gain.setTargetAtTime(r * 0.03, t, 0.2); e.hiss.gain.setTargetAtTime(r * 0.07, t, 0.1); e.tail.frequency.setTargetAtTime(30 + r * 85, t, 0.1); e.tailG.gain.setTargetAtTime(r * 0.03, t, 0.1);
    } else if (e && e.ev) {
      const m = s.rpm / 60; const load = clamp(Math.abs(s.thr) + 0.15, 0, 1);
      e.o1.frequency.setTargetAtTime(Math.max(30, m * 4), t, k); e.o2.frequency.setTargetAtTime(Math.max(60, m * 8.5), t, k); e.o3.frequency.setTargetAtTime(6000 + m * 2, t, k);
      e.g1.gain.setTargetAtTime(0.16 * load * clamp(sp / 5, 0.1, 1), t, k); e.g2.gain.setTargetAtTime(0.05 * load * clamp(sp / 8, 0, 1), t, k); e.g3.gain.setTargetAtTime(0.012 * load * clamp(sp / 10, 0, 1), t, k);
      e.hum.gain.setTargetAtTime(sp < 8 ? 0.05 : 0.015, t, 0.2);
    } else if (e) {
      const cfg = this.cfg; const rl = this.spec.redline; let rpm = s.rpm; if (this.flare > 0) { this.flare -= dt; rpm = Math.max(rpm, (this.spec.idle || 800) * (1 + Math.sin((0.6 - this.flare) / 0.6 * Math.PI) * 1.6)); }
      const thr = s.thr; const r = clamp(rpm / rl, 0, 1.05); const fCycle = rpm / 120; const fFire = rpm / 60 * cfg.cyl / 2;
      e.osc.frequency.setTargetAtTime(fCycle, t, 0.012); e.am.frequency.setTargetAtTime(fCycle, t, 0.012); e.sub.frequency.setTargetAtTime(fFire, t, 0.012);
      e.lp.frequency.setTargetAtTime(500 + r * 2600 * (cfg.formant || 1) + thr * 2400, t, k);
      e.pre.gain.setTargetAtTime(0.8 + thr * 1.6, t, k);
      e.main.gain.setTargetAtTime(0.32 + thr * 0.38 + r * 0.12, t, k);
      const dz = cfg.type === 'diesel'; e.nbp.frequency.setTargetAtTime(dz ? 2600 + r * 1500 : 700 + r * 2200, t, k); e.ngOut.gain.setTargetAtTime((dz ? 0.16 + thr * 0.12 : 0.05 + thr * 0.14) * (0.5 + cfg.rough), t, k);
      e.subG.gain.setTargetAtTime((0.08 + thr * 0.1) * (cfg.type === 'v8' ? 1.3 : 0.6) * (1 - r * 0.5), t, k);
      const tb = cfg.turbo || 0; e.tw.frequency.setTargetAtTime(2200 + s.boost * 5200, t, 0.08); e.twG.gain.setTargetAtTime(tb * Math.pow(s.boost, 2) * 0.035, t, 0.08);
      if (cfg.sc) { e.sc.frequency.setTargetAtTime(rpm / 60 * 3.2, t, k); e.scb.frequency.setTargetAtTime(rpm / 60 * 3.2, t, k); e.scG.gain.setTargetAtTime(cfg.sc * (0.02 + thr * 0.06) * r, t, k); }
      // throttle lift: blow-off + pops
      if (this.lastThr > 0.6 && thr < 0.2) { if (tb && s.boost > 0.45) this.blowoff(tb); if (cfg.pops && r > 0.55) this.popT = 0.7 * cfg.pops; }
      if (this.popT > 0) { this.popT -= dt; if (Math.random() < dt * 22 * cfg.pops) this.pop(); }
      this.lastThr = thr;
    }
    // tires & environment
    const skid = clamp(s.skid, 0, 1) * clamp(sp / 4, 0, 1); const onAsph = s.surf === 'asphalt' || s.surf === 'curb' || s.surf === 'snowroad';
    this.sqGain.gain.setTargetAtTime(onAsph ? skid * 0.32 : skid * 0.05, t, 0.04); this.sq1.frequency.setTargetAtTime(900 + skid * 500, t, 0.1);
    this.roadGain.gain.setTargetAtTime(clamp(sp / 45, 0, 1) * (onAsph ? 0.32 : 0.5), t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.pow(clamp(sp / 70, 0, 1.3), 2) * (s.fp ? 0.08 : 0.22), t, 0.1);
    const off = (s.surf === 'gravel' || s.surf === 'dirt' || s.surf === 'sand' || s.surf === 'grass' || s.surf === 'snow') ? 1 : 0;
    this.gravGain.gain.setTargetAtTime(off * clamp(sp / 18, 0, 1) * (s.surf === 'grass' || s.surf === 'snow' ? 0.08 : 0.2), t, 0.08);
    this.scrGain.gain.setTargetAtTime(s.scrape * clamp(sp / 10, 0, 1) * 0.35, t, 0.05);
    this.waterGain.gain.setTargetAtTime(s.surf === 'water' ? clamp(sp / 8, 0.1, 1) * 0.5 : 0, t, 0.1);
    this.hornGain.gain.setTargetAtTime(s.horn ? 0.12 : 0, t, 0.015);
    if (s.siren && !this.sir) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 950; const lfo = c.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.32; const lg = c.createGain(); lg.gain.value = 380; lfo.connect(lg).connect(o.frequency); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.09, t, 0.05); o.connect(lp).connect(g).connect(this.fx); o.start(); lfo.start(); this.sir = { o, lfo, g }; }
    if (!s.siren && this.sir) { const x = this.sir; x.g.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => { try { x.o.stop(); x.lfo.stop(); } catch (_) { } }, 300); this.sir = null; }
  }
  burst(dur, f0, f1, type, gain, q = 1, when = 0) {
    const c = this.ctx, t = c.currentTime + when; const s = c.createBufferSource(); s.buffer = this.noiseBuf; const b = c.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b).connect(g).connect(this.fx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  blowoff(tb) { this.burst(0.45, 3800, 700, 'bandpass', 0.22 * tb, 1.5); }
  pop() { this.burst(0.05 + Math.random() * 0.06, 1400, 300, 'lowpass', 0.35 + Math.random() * 0.4, 1); const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.06); const g = c.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.08); }
  shift(up) { if (!this.ctx) return; this.burst(0.06, 500, 150, 'lowpass', 0.18, 2); if (up && this.cfg && this.cfg.turbo) this.burst(0.25, 3000, 1200, 'bandpass', 0.06 * this.cfg.turbo, 2); }
  crash(v, kind) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const vol = clamp(v / 22, 0.12, 1.2);
    const o = c.createOscillator(); o.frequency.setValueAtTime(75, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.3); const g = c.createGain(); g.gain.setValueAtTime(vol * 0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.4);
    this.burst(0.25 + vol * 0.2, 3200, 400, 'lowpass', vol * 0.7, 0.8);
    if (kind !== 'tree' && kind !== 'rock') {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; const env = c.createGain(); env.gain.setValueAtTime(1, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.03); s.connect(env);
      const fr = kind === 'pole' ? [520, 1310, 2470, 3900] : [330, 870, 1560, 2650, 4100];
      for (const f of fr) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * (0.85 + Math.random() * 0.3); b.Q.value = 28; const gg = c.createGain(); gg.gain.setValueAtTime(vol * 2.2, t); gg.gain.exponentialRampToValueAtTime(0.0008, t + 0.5 + Math.random() * 0.7); env.connect(b).connect(gg).connect(this.fx); }
      s.start(t); s.stop(t + 0.05);
    } else this.burst(0.18, 500, 120, 'lowpass', vol * 0.6, 3);
    if (v > 13) for (let i = 0; i < 14; i++) this.burst(0.03 + Math.random() * 0.06, 6000 + Math.random() * 4000, 3000, 'highpass', 0.12 * vol, 1, 0.02 + Math.random() * 0.5);
  }
  thud(v) { if (!this.ctx) return; this.burst(0.12, 900, 120, 'lowpass', clamp(v / 15, 0.05, 0.4), 2); }
}

AudioFX.prototype.bell = function () { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (const [f, g0, d] of [[2950, 0.16, 0.9], [4380, 0.07, 0.5], [6120, 0.03, 0.3]]) for (const dt of [0, 0.16]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(g0, t + dt + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + d); o.connect(g).connect(this.fx); o.start(t + dt); o.stop(t + dt + d + 0.05); } };
AudioFX.prototype.airbrake = function () { if (!this.ctx) return; this.burst(0.7, 6000, 2500, 'highpass', 0.18, 0.7); };
AudioFX.prototype.setUnder = function (on) { if (!this.ctx || !this.uwF) return; this.uwF.frequency.setTargetAtTime(on ? 650 : 22000, this.ctx.currentTime, 0.08); };
AudioFX.prototype.ping = function () { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (const [d, g0] of [[0, 0.22], [0.9, 0.08], [1.8, 0.03]]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1480, t + d); o.frequency.exponentialRampToValueAtTime(1320, t + d + 0.9); const g = c.createGain(); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(g0, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + d + 1.1); o.connect(g).connect(this.fx); o.start(t + d); o.stop(t + d + 1.2); } };
