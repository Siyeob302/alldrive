import { clamp, lerp } from './util.js?v=63';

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
    const lp = (f, q = 0.7) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; return b; };
    const g0 = () => { const g = c.createGain(); g.gain.value = 0; return g; };
    // friends' engines (3D: louder when close, quieter far away)
    this.remBus = c.createGain(); this.remBus.gain.value = 1; this.remBus.connect(this.cabin);
    // horn
    this.hornGain = g0(); const hl = lp(2400); hl.connect(this.hornGain).connect(this.fx);
    for (const f of [415, 520]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.5; o.connect(g).connect(hl); o.start(); }
    this.lastThr = 0; this.popT = 0;
    // realistic engine: AudioWorklet (falls back to the periodic-wave engine if it cannot load)
    this.wk = false;
    try {
      if (c.audioWorklet) c.audioWorklet.addModule(new URL('./engine-worklet.js?v=63', import.meta.url).href).then(() => {
        this.wk = true; const e = this.eng; if (e && e.osc && this.spec) this.setCar(this.spec, true);
      }).catch(() => { this.wk = false; });
    } catch (_) { this.wk = false; }
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.05); }
  setMuted(m) { this.muted = m; this.setVolume(this.vol); }
  setCar(spec, quiet) {
    if (!this.ctx) return; const c = this.ctx; this.stopEngine(); const cfg = spec.sound; this.cfg = cfg; this.spec = spec;
    const out = c.createGain(); out.gain.value = 0; out.connect(this.engBus); const e = { out, nodes: [] }; this.eng = e;
    const keep = (n) => { e.nodes.push(n); return n; };
    if (cfg.type === 'bicycle') {
      e.bike = true; const pw = (() => { const re = new Float32Array(64), im = new Float32Array(64); for (let i = 1; i < 64; i++) re[i] = 1; return c.createPeriodicWave(re, im); })();
      e.tick = keep(c.createOscillator()); e.tick.setPeriodicWave(pw); const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; e.tickG = c.createGain(); e.tickG.gain.value = 0; e.tick.connect(hp).connect(e.tickG).connect(out); // freewheel ticks only (no chain hiss)
      const ns = keep(c.createBufferSource()); ns.buffer = this.noiseBuf; ns.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.5; e.whir = c.createGain(); e.whir.gain.value = 0; ns.connect(bp).connect(e.whir);
      for (const n of [e.tick, ns]) n.start(); out.gain.setTargetAtTime(0.9, c.currentTime, 0.2); return;
    }
    if (cfg.type === 'heli') {
      e.heli = true; const pulse = (() => { const re = new Float32Array(40), im = new Float32Array(40); for (let i = 1; i < 40; i++) re[i] = Math.exp(-i * 0.12); return c.createPeriodicWave(re, im); })();
      const ns = keep(c.createBufferSource()); ns.buffer = this.noiseBuf; ns.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.8; e.thump = c.createGain(); e.thump.gain.value = 0;
      e.am = keep(c.createOscillator()); e.am.setPeriodicWave(pulse); const amg = c.createGain(); amg.gain.value = 0.9; e.am.connect(amg).connect(e.thump.gain); ns.connect(lp).connect(e.thump); // rotor noise not used; the tonal blade pulse below carries the sound
      e.sub = keep(c.createOscillator()); e.sub.setPeriodicWave(pulse); const sl = c.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = 140; e.subG = c.createGain(); e.subG.gain.value = 0; e.sub.connect(sl).connect(e.subG).connect(out);
      e.tur = keep(c.createOscillator()); e.tur.type = 'sine'; e.turG = c.createGain(); e.turG.gain.value = 0; e.tur.connect(e.turG).connect(out);
      const n2 = keep(c.createBufferSource()); n2.buffer = this.noiseBuf; n2.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.8; e.hiss = c.createGain(); e.hiss.gain.value = 0; n2.connect(bp).connect(e.hiss);
      e.tail = keep(c.createOscillator()); e.tail.type = 'sawtooth'; const tl = c.createBiquadFilter(); tl.type = 'lowpass'; tl.frequency.value = 600; e.tailG = c.createGain(); e.tailG.gain.value = 0; e.tail.connect(tl).connect(e.tailG).connect(out);
      for (const n of [ns, e.am, e.sub, e.tur, n2, e.tail]) n.start(0); out.gain.setTargetAtTime(0.95, c.currentTime, 0.3); return;
    }
    if (cfg.type === 'none') { e.none = true; return; } // paddled / unpowered
    if (cfg.type === 'rocket') { // rocket roar: deep rumble + broadband roar + crackle, all following thrust (muffled in vacuum)
      e.rocket = true; e.big = cfg.big ? 1 : 0; e.ign = 0; const src = (rate = 1) => { const n = keep(c.createBufferSource()); n.buffer = this.noiseBuf; n.loop = true; n.playbackRate.value = rate; return n; };
      const n1 = src(0.55), lp1 = c.createBiquadFilter(); lp1.type = 'lowpass'; lp1.frequency.value = 400; lp1.Q.value = 0.5; e.rlp = lp1; e.roar = c.createGain(); e.roar.gain.value = 0; n1.connect(lp1).connect(e.roar).connect(out);
      const n2 = src(0.8), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.5; e.hiss = c.createGain(); e.hiss.gain.value = 0; n2.connect(bp).connect(e.hiss).connect(out);
      e.sub = keep(c.createOscillator()); e.sub.type = 'sawtooth'; e.sub.frequency.value = e.big ? 31 : 44; const sl = c.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = 110; e.subG = c.createGain(); e.subG.gain.value = 0; e.sub.connect(sl).connect(e.subG).connect(out);
      const n3 = src(1.3), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400; e.crk = c.createGain(); e.crk.gain.value = 0; n3.connect(hp).connect(e.crk).connect(out);
      for (const n of [n1, n2, e.sub, n3]) n.start(0); out.gain.setTargetAtTime(1, c.currentTime, 0.2); return;
    }
    if (cfg.type === 'turbine' || cfg.type === 'drone') { // jet turbine (fan + core whine + low roar) or drone props (detuned buzz): tonal only, no noise
      e.tone = cfg.type; e.spool = 0; const osc = (type) => { const o = keep(c.createOscillator()); o.type = type; const g = c.createGain(); g.gain.value = 0; o.connect(g); o.start(); return { o, g }; };
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cfg.type === 'drone' ? 2600 : 5200; lp.connect(out); e.tlp = lp;
      e.t = cfg.type === 'drone' ? [osc('sawtooth'), osc('sawtooth'), osc('sine'), osc('triangle')] : [osc('sine'), osc('triangle'), osc('sine'), osc('sawtooth')];
      const rl = c.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = cfg.type === 'drone' ? 900 : 160; e.t[3].g.connect(rl).connect(out); for (let i = 0; i < 3; i++) e.t[i].g.connect(lp);
      out.gain.setTargetAtTime(cfg.type === 'drone' ? 0.6 : 0.9, c.currentTime, 0.3); return;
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
    if (this.wk) {
      let node = null;
      try { node = new AudioWorkletNode(c, 'alldrive-engine', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { ...cfg, redline: spec.redline, idle: spec.idle } }); } catch (_) { node = null; }
      if (node) {
        e.wk = node; e.rpmP = node.parameters.get('rpm'); e.loadP = node.parameters.get('load'); e.rpmP.value = spec.idle || 800;
        const f = cfg.formant || 1;
        e.lp = c.createBiquadFilter(); e.lp.type = 'lowpass'; e.lp.Q.value = 0.6; e.lp.frequency.value = 1500;
        const lo = c.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 160 * f; lo.gain.value = cfg.type === 'diesel' ? 3 : 5;
        const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 650 * f; pk.Q.value = 1.2; pk.gain.value = 3;
        const pk3 = c.createBiquadFilter(); pk3.type = 'peaking'; pk3.frequency.value = 2000 * f; pk3.Q.value = 1.8; pk3.gain.value = cfg.type === 'v12' ? 6 : 2;
        e.main = c.createGain(); e.main.gain.value = 2.3;
        node.connect(e.lp, 0); e.lp.connect(lo).connect(pk).connect(pk3).connect(e.main).connect(out);
        e.inG = c.createGain(); e.inG.gain.value = 0;
        e.tw = keep(c.createOscillator()); e.tw.type = 'sine'; e.twG = c.createGain(); e.twG.gain.value = 0; e.tw.connect(e.twG).connect(out);
        e.sc = keep(c.createOscillator()); e.sc.type = 'sawtooth'; const scb = c.createBiquadFilter(); scb.type = 'bandpass'; scb.Q.value = 3; e.scb = scb; e.scG = c.createGain(); e.scG.gain.value = 0; e.sc.connect(scb).connect(e.scG).connect(out);
        for (const n of [e.tw, e.sc]) n.start();
        if (quiet) out.gain.setTargetAtTime(0.85, c.currentTime, 0.05); else { out.gain.setTargetAtTime(0.85, c.currentTime + 0.35, 0.1); this.starter(spec); }
        return;
      }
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
    e.ngOut = c.createGain(); e.ngOut.gain.value = 0.0; ns.connect(e.nbp).connect(e.ng).connect(e.ngOut); // chuff noise not connected
    // sub
    e.sub = keep(c.createOscillator()); e.sub.type = 'sine'; e.subG = c.createGain(); e.subG.gain.value = 0; e.sub.connect(e.subG).connect(out);
    // turbo / supercharger whine
    e.tw = keep(c.createOscillator()); e.tw.type = 'sine'; e.twG = c.createGain(); e.twG.gain.value = 0; e.tw.connect(e.twG).connect(out);
    e.sc = keep(c.createOscillator()); e.sc.type = 'sawtooth'; const scb = c.createBiquadFilter(); scb.type = 'bandpass'; scb.Q.value = 3; e.scb = scb; e.scG = c.createGain(); e.scG.gain.value = 0; e.sc.connect(scb).connect(e.scG).connect(out);
    for (const n of [e.osc, ns, e.am, e.sub, e.tw, e.sc]) n.start();
    out.gain.setTargetAtTime(0.85, c.currentTime + 0.35, 0.1);
    if (!quiet) this.starter(spec);
  }
  stopEngine() { if (!this.eng) return; const e = this.eng; const t = this.ctx.currentTime; e.out.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => { for (const n of e.nodes) try { n.stop(); } catch (_) { } if (e.wk) { try { e.wk.port.postMessage({ stop: true }); e.wk.disconnect(); } catch (_) { } } e.out.disconnect(); }, 400); this.eng = null; }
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
      e.thump.gain.setTargetAtTime(r * (0.25 + s.thr * 0.6), t, 0.08); e.subG.gain.setTargetAtTime(r * (0.55 + s.thr * 0.6), t, 0.08); e.tur.frequency.setTargetAtTime(800 + r * 4600, t, 0.2); e.turG.gain.setTargetAtTime(r * 0.03, t, 0.2); e.hiss.gain.setTargetAtTime(r * 0.07, t, 0.1); e.tail.frequency.setTargetAtTime(30 + r * 85, t, 0.1); e.tailG.gain.setTargetAtTime(r * 0.03, t, 0.1);
    } else if (e && e.rocket) {
      const th = clamp(s.thr || 0, 0, 1); e.ign += (th - e.ign) * clamp(dt * 5, 0, 1); const g = e.ign, vac = s.vac ? 0.28 : 1;
      e.roar.gain.setTargetAtTime(g * (0.95 + e.big * 0.35) * vac, t, 0.06); e.rlp.frequency.setTargetAtTime(s.vac ? 170 : 240 + g * 520, t, 0.1);
      e.hiss.gain.setTargetAtTime(g * 0.11 * vac * vac, t, 0.06); e.subG.gain.setTargetAtTime(g * (0.32 + e.big * 0.18) * vac, t, 0.08);
      e.crk.gain.setTargetAtTime(Math.random() < 0.35 ? g * 0.05 * vac * vac : 0.0, t, 0.008);
    } else if (e && e.none) { /* silent */
    } else if (e && e.tone) {
      const T = e.t; e.spool += (clamp(Math.abs(s.thr), 0, 1) - e.spool) * clamp(dt * (e.tone === 'drone' ? 6 : 0.55), 0, 1); const N = e.tone === 'drone' ? clamp(s.rpm / 100, 0, 1) : 0.22 + 0.78 * e.spool;
      if (e.tone === 'drone') { const f = (170 + 230 * e.spool) * N; T[0].o.frequency.setTargetAtTime(Math.max(1, f), t, 0.03); T[1].o.frequency.setTargetAtTime(Math.max(1, f * 1.034), t, 0.03); T[2].o.frequency.setTargetAtTime(Math.max(1, f * 2.01), t, 0.03); T[3].o.frequency.setTargetAtTime(Math.max(1, f * 0.5), t, 0.03);
        const g = 0.07 * N; T[0].g.gain.setTargetAtTime(g, t, 0.05); T[1].g.gain.setTargetAtTime(g * 0.8, t, 0.05); T[2].g.gain.setTargetAtTime(g * 0.4, t, 0.05); T[3].g.gain.setTargetAtTime(g * 0.6, t, 0.05); }
      else { const fan = 210 + 980 * N; T[0].o.frequency.setTargetAtTime(fan, t, 0.05); T[1].o.frequency.setTargetAtTime(fan * 2, t, 0.05); T[2].o.frequency.setTargetAtTime(2600 + 3400 * N, t, 0.05); T[3].o.frequency.setTargetAtTime(38 + 34 * N, t, 0.05);
        T[0].g.gain.setTargetAtTime(0.11 * N, t, 0.08); T[1].g.gain.setTargetAtTime(0.035 * N, t, 0.08); T[2].g.gain.setTargetAtTime(0.012 * N * N, t, 0.08); T[3].g.gain.setTargetAtTime(0.16 * (0.25 + 0.75 * N), t, 0.08); }
    } else if (e && e.ev) {
      const m = s.rpm / 60; const load = clamp(Math.abs(s.thr) + 0.15, 0, 1);
      e.o1.frequency.setTargetAtTime(Math.max(30, m * 4), t, k); e.o2.frequency.setTargetAtTime(Math.max(60, m * 8.5), t, k); e.o3.frequency.setTargetAtTime(6000 + m * 2, t, k);
      e.g1.gain.setTargetAtTime(0.16 * load * clamp(sp / 5, 0.1, 1), t, k); e.g2.gain.setTargetAtTime(0.05 * load * clamp(sp / 8, 0, 1), t, k); e.g3.gain.setTargetAtTime(0.012 * load * clamp(sp / 10, 0, 1), t, k);
      e.hum.gain.setTargetAtTime(sp < 8 ? 0.05 : 0.015, t, 0.2);
    } else if (e && e.wk) {
      const cfg = this.cfg; const rl = this.spec.redline; let rpm = s.rpm; if (this.flare > 0) { this.flare -= dt; rpm = Math.max(rpm, (this.spec.idle || 800) * (1 + Math.sin((0.6 - this.flare) / 0.6 * Math.PI) * 1.6)); }
      const thr = s.thr, load = clamp(s.load ?? thr, 0, 1); const r = clamp(rpm / rl, 0, 1.05); const f = cfg.formant || 1;
      e.rpmP.setTargetAtTime(Math.max(0, rpm), t, 0.01); e.loadP.setTargetAtTime(load, t, 0.02);
      e.lp.frequency.setTargetAtTime((800 + r * 2400 + load * 1600) * Math.sqrt(f), t, k);
      const tb = cfg.turbo || 0; e.tw.frequency.setTargetAtTime(2200 + s.boost * 5200, t, 0.08); e.twG.gain.setTargetAtTime(tb * Math.pow(s.boost, 2) * 0.03, t, 0.08);
      if (cfg.sc) { e.sc.frequency.setTargetAtTime(rpm / 60 * 3.2, t, k); e.scb.frequency.setTargetAtTime(rpm / 60 * 3.2, t, k); e.scG.gain.setTargetAtTime(cfg.sc * (0.02 + thr * 0.05) * r, t, k); }
      if (this.lastThr > 0.6 && thr < 0.2) { if (tb && s.boost > 0.45) this.blowoff(tb); if (cfg.pops && r > 0.55) this.popT = 0.7 * cfg.pops; }
      if (this.popT > 0) { this.popT -= dt; if (Math.random() < dt * 22 * cfg.pops) this.pop(); }
      this.lastThr = thr;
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
    // (no tyre / road / wind / gravel / water noise: engine sound only)
    this.hornGain.gain.setTargetAtTime(s.horn ? 0.12 : 0, t, 0.015);
    const sk = s.sirenKind || 'wail'; if (this.sir && (!s.siren || this.sir.kind !== sk)) { const x = this.sir; x.g.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => { for (const n of x.nodes) try { n.stop(); } catch (_) { } }, 300); this.sir = null; }
    if (s.siren && !this.sir && sk === 'fire') this.sir = this.fireSiren();
    if (this.sir && this.sir.kind === 'fire') this.fireSirenTick(this.sir, dt || 0.016);
    if (s.siren && !this.sir) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 950; const lfo = c.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.32; const lg = c.createGain(); lg.gain.value = 380; lfo.connect(lg).connect(o.frequency); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.09, t, 0.05); o.connect(lp).connect(g).connect(this.fx); o.start(); lfo.start(); this.sir = { kind: 'wail', g, nodes: [o, lfo] }; }
  }
  burst() { } // noise bursts removed: no hiss / whoosh sounds
  fireSiren() { // fire engine: a deep mechanical siren that winds up and down, with the rotor's growl, and a two-note air horn now and then
    const c = this.ctx, t = c.currentTime; const o1 = c.createOscillator(); o1.type = 'square'; const o2 = c.createOscillator(); o2.type = 'sawtooth'; const o2g = c.createGain(); o2g.gain.value = 0.55;
    const am = c.createOscillator(); am.type = 'sine'; am.frequency.value = 30; const amg = c.createGain(); amg.gain.value = 0.32; const vca = c.createGain(); vca.gain.value = 0.68; am.connect(amg).connect(vca.gain);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; lp.Q.value = 0.8; const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.085, t, 0.08);
    o1.connect(vca); o2.connect(o2g).connect(vca); vca.connect(lp).connect(g).connect(this.fx);
    const h1 = c.createOscillator(), h2 = c.createOscillator(); h1.type = h2.type = 'sawtooth'; h1.frequency.value = 233; h2.frequency.value = 311; const hg = c.createGain(); hg.gain.value = 0; const hl = c.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 1400; h1.connect(hg); h2.connect(hg); hg.connect(hl).connect(g);
    for (const n of [o1, o2, am, h1, h2]) n.start(); return { kind: 'fire', g, hg, o1, o2, am, nodes: [o1, o2, am, h1, h2], ph: 0, hornT: 1.2 };
  }
  fireSirenTick(x, dt) { const t = this.ctx.currentTime; x.ph = (x.ph + dt / 4.2) % 1; const p = x.ph; const u = p < 0.62 ? 1 - Math.pow(1 - p / 0.62, 2.2) : 1 - Math.pow((p - 0.62) / 0.38, 0.7);
    const f = 300 + 820 * u; x.o1.frequency.setTargetAtTime(f, t, 0.04); x.o2.frequency.setTargetAtTime(f * 0.5, t, 0.04); x.am.frequency.setTargetAtTime(18 + f / 32, t, 0.05);
    x.hornT -= dt; if (x.hornT <= 0) { x.hornT = 8.4; const hg = x.hg.gain; hg.cancelScheduledValues(t); hg.setValueAtTime(0, t); for (let k = 0; k < 2; k++) { const a = t + k * 0.55; hg.setTargetAtTime(0.5, a, 0.02); hg.setTargetAtTime(0, a + 0.36, 0.04); } } }
  blowoff(tb) { this.burst(0.45, 3800, 700, 'bandpass', 0.22 * tb, 1.5); }
  pop() { const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.06); const g = c.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.08); }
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
  // an explosion: a deep thump, a roar of low noise falling away, crackle; farther away = quieter and duller
  // a jump pad firing: a springy rising 'boing' with a soft thump under it
  zoom() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; /* booster: a quick rising zap, two voices a fifth apart */
    for (const [f0, f1, ty, gv] of [[220, 1320, 'sawtooth', 0.22], [330, 1980, 'square', 0.1]]) { const o = c.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.32);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(4200, t + 0.3); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gv, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(lp).connect(g).connect(this.fx); o.start(t); o.stop(t + 0.55); } }
  chime(dest) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const out = dest || this.fx; /* cabin "ding-dong": two soft bell tones, high then low */
    for (const [f, at] of [[880, 0], [698.5, 0.42]]) for (const [m, gv] of [[1, 0.2], [2.76, 0.05], [5.4, 0.02]]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * m; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(gv, t + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, t + at + 1.6 / m);
      o.connect(g).connect(out); o.start(t + at); o.stop(t + at + 1.7); } }
  boing() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.22); o.frequency.exponentialRampToValueAtTime(520, t + 0.45);
    const v = c.createOscillator(); v.type = 'sine'; v.frequency.value = 13; const vg = c.createGain(); vg.gain.value = 40; v.connect(vg).connect(o.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.55); o.connect(g).connect(this.fx); o.start(t); v.start(t); o.stop(t + 0.6); v.stop(t + 0.6);
    const th = c.createOscillator(); th.type = 'sine'; th.frequency.setValueAtTime(90, t); th.frequency.exponentialRampToValueAtTime(40, t + 0.2); const tg = c.createGain(); tg.gain.setValueAtTime(0.7, t); tg.gain.exponentialRampToValueAtTime(0.001, t + 0.25); th.connect(tg).connect(this.fx); th.start(t); th.stop(t + 0.3); }
  boom(size = 1, dist = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + Math.min(0.6, dist / 340); const near = clamp(1.25 - dist / 260, 0.12, 1.25) * Math.min(1.6, size);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(68 / Math.sqrt(size), t); o.frequency.exponentialRampToValueAtTime(26, t + 0.9); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(near * 1.1, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.1 + size * 0.3); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 1.6 + size * 0.3);
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7; lp.frequency.setValueAtTime(Math.max(500, 4200 - dist * 12), t); lp.frequency.exponentialRampToValueAtTime(90, t + 1.4 + size * 0.4); const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(near * 1.4, t + 0.01); ng.gain.exponentialRampToValueAtTime(0.0008, t + 1.6 + size * 0.5); n.connect(lp).connect(ng).connect(this.fx); n.start(t); n.stop(t + 2.2 + size * 0.5);
    for (let i = 0; i < 6; i++) { const tt = t + 0.05 + Math.random() * 0.5; const s2 = c.createBufferSource(); s2.buffer = this.noiseBuf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600 + Math.random() * 1800; bp.Q.value = 3; const gg = c.createGain(); gg.gain.setValueAtTime(near * 0.25, tt); gg.gain.exponentialRampToValueAtTime(0.0008, tt + 0.08); s2.connect(bp).connect(gg).connect(this.fx); s2.start(tt, Math.random()); s2.stop(tt + 0.1); } // crackle
  }
  // a tank gun: a sharp crack on top of the boom
  cannon() { if (!this.ctx) return; this.boom(1.1, 0); const c = this.ctx, t = c.currentTime; const s2 = c.createBufferSource(); s2.buffer = this.noiseBuf; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; const g = c.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); s2.connect(hp).connect(g).connect(this.fx); s2.start(t); s2.stop(t + 0.14); }
  // the missile motor while it flies: a low growl, not a hiss
  missile(on) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    if (on && !this.mis) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58; const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 87; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.15); o.connect(lp); o2.connect(lp); lp.connect(g).connect(this.fx); o.start(t); o2.start(t); this.mis = { o, o2, g }; }
    else if (!on && this.mis) { const m = this.mis; this.mis = null; m.g.gain.setTargetAtTime(0.0001, t, 0.05); setTimeout(() => { try { m.o.stop(); m.o2.stop(); } catch (_) { } }, 400); } }
  thud(v) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.12); const g = c.createGain(); g.gain.setValueAtTime(clamp(v / 15, 0.05, 0.4), t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.14); o.connect(g).connect(this.fx); o.start(t); o.stop(t + 0.16); }
}

// friends' engines: one small engine per remote car, placed in 3D so it fades with distance
// recorded voices (js/voice.js), loaded the first time a rocket or the jumbo needs them, then decoded once
AudioFX.prototype.voiceLoad = function () {
  if (this._vp || !this.ctx) return this._vp || null; const c = this.ctx;
  const dec = (b64) => { try { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return c.decodeAudioData(u.buffer).catch(() => null); } catch (_) { return Promise.resolve(null); } };
  this._vp = import('./voice.js?v=63').then(({ VOICE }) => { const out = { count: VOICE.count.map(dec), ko: {}, en: {}, warn: dec(VOICE.warn) }; for (const L of ['ko', 'en']) for (const k in VOICE[L]) out[L][k] = dec(VOICE[L][k]); return out; }).catch(() => null);
  return this._vp;
};
AudioFX.prototype.voicePlay = function (pick, delay = 0, gain = 1.3) { const p = this.voiceLoad(); if (!p) return;
  p.then(v => { const bp = v && pick(v); if (bp) bp.then(buf => { if (!buf || !this.ctx) return; const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; const g = c.createGain(); g.gain.value = gain; s.connect(g).connect(this.fx); s.start(c.currentTime + delay); this._vplayed = (this._vplayed || 0) + 1; }); }); };
AudioFX.prototype.pilot = function (i) { this.voicePlay(v => v.count[i], 0, 1.5); }; // 0..3 = "Three", "Two", "One", "Go!"
// the jumbo's cabin speakers: thin and bright like a PA horn, a short echo off the cabin walls, a slight edge, hiss and a click when the mic opens
AudioFX.prototype.paChain = function () { const c = this.ctx;
  if (!this._paIR) { const n = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * 0.3; const tap = (i % Math.floor(c.sampleRate * (0.021 + ch * 0.006)) === 0) ? 0.5 * (1 - t) : 0; d[i] = (lp + tap) * Math.pow(1 - t, 3) * (i < 60 ? i / 60 : 1); } let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; const k = 1 / Math.sqrt(e || 1); for (let i = 0; i < n; i++) d[i] *= k; } this._paIR = b; } // unit energy, used as is
  if (!this._paCurve) { const k = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; k[i] = Math.tanh(x * 1.2) / Math.tanh(1.2); } this._paCurve = k; }
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 260; hp.Q.value = 0.9; const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 2000; pk.gain.value = 3; pk.Q.value = 0.8;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4500; lp.Q.value = 1.1; const sh = c.createWaveShaper(); sh.curve = this._paCurve; sh.oversample = '2x';
  const dry = c.createGain(); dry.gain.value = 0.88; const cv = c.createConvolver(); cv.normalize = false; cv.buffer = this._paIR; const wet = c.createGain(); wet.gain.value = 0.25; const out = c.createGain(); out.gain.value = 1.0;
  hp.connect(pk).connect(lp).connect(sh); sh.connect(dry).connect(out); sh.connect(cv).connect(wet).connect(out); out.connect(this.fx); return { input: hp, out }; };
AudioFX.prototype.paMic = function (at, dur) { const c = this.ctx, t0 = c.currentTime + at;
  if (!this._paNoise) { const n = c.sampleRate, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this._paNoise = b; }
  const s = c.createBufferSource(); s.buffer = this._paNoise; s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7; const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.014, t0 + 0.04); g.gain.setValueAtTime(0.014, t0 + dur); g.gain.linearRampToValueAtTime(0.0001, t0 + dur + 0.06); s.connect(bp).connect(g).connect(this.fx); s.start(t0); s.stop(t0 + dur + 0.1);
  for (const tt of [t0, t0 + dur + 0.04]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(170, tt); o.frequency.exponentialRampToValueAtTime(55, tt + 0.035); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
    const gg = c.createGain(); gg.gain.setValueAtTime(0.09, tt); gg.gain.exponentialRampToValueAtTime(0.0004, tt + 0.045); o.connect(f).connect(gg).connect(this.fx); o.start(tt); o.stop(tt + 0.06); } };
AudioFX.prototype.cabinCall = function (key, extra = []) { if (!this.ctx) return; const ch = this.paChain(); this.chime(ch.input); const p = this.voiceLoad(); if (!p) return; const t0 = this.ctx.currentTime;
  // ding-dong, then the Korean lines one after another, a short pause, then the same in English (e.g. "곧 이륙합니다 · 이 비행기는 제주로…" / "We are about to take off · This flight is bound for Jeju")
  p.then(v => v ? Promise.all([...[key, ...extra].map(k => v.ko[k]), ...[key, ...extra].map(k => v.en[k])]) : []).then(bufs => { if (!this.ctx || !bufs.length) return; const c = this.ctx; const n = bufs.length / 2;
    let at = Math.max(0.15, t0 + 1.3 - c.currentTime); const start = at;
    bufs.forEach((buf, i) => { if (!buf) return; const s = c.createBufferSource(); s.buffer = buf; const g = c.createGain(); g.gain.value = 0.7; s.connect(g).connect(ch.input); s.start(c.currentTime + at); at += buf.duration + (i === n - 1 ? 0.7 : 0.25); this._vplayed = (this._vplayed || 0) + 1; });
    this.paMic(start - 0.12, at - start); }); };
AudioFX.prototype.alarmVoice = function () { this.voicePlay(v => v.warn, 0, 1.5); }; // "비상입니다! 비상입니다!"
AudioFX.prototype.remoteVoice = function (spec) {
  if (!this.ctx || !spec || !spec.sound) return null; const c = this.ctx, cfg = spec.sound; if (cfg.type === 'bicycle') return null;
  const pan = c.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = 8; pan.rolloffFactor = 1.0; pan.maxDistance = 1000;
  const g = c.createGain(); g.gain.value = 0; g.connect(pan).connect(this.remBus); const v = { pan, g, cfg, spec, nodes: [], on: false };
  if (cfg.type === 'none') return null;
  if (cfg.type === 'turbine' || cfg.type === 'drone' || cfg.type === 'rocket') { const dr = cfg.type === 'drone'; /* a friend's rocket: the deep turbine roar (it has no cylinders to build a wave from) */ const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = dr ? 'sawtooth' : 'sine'; o2.type = dr ? 'sawtooth' : 'sawtooth'; const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = dr ? 1800 : 180; const a = c.createGain(), b = c.createGain(); a.gain.value = dr ? 0.05 : 0.1; b.gain.value = dr ? 0.04 : 0.14; o1.connect(a).connect(g); o2.connect(l).connect(b).connect(g); o1.start(); o2.start(); v.nodes.push(o1, o2); v.tone = [o1, o2, cfg.type]; return v; }
  if (cfg.type === 'ev') { const o1 = c.createOscillator(), o2 = c.createOscillator(); o2.type = 'triangle'; const a = c.createGain(), b = c.createGain(); a.gain.value = 0.16; b.gain.value = 0.05; o1.connect(a).connect(g); o2.connect(b).connect(g); o1.start(); o2.start(); v.nodes.push(o1, o2); v.ev = [o1, o2]; }
  else if (cfg.type === 'heli') { const re = new Float32Array(40), im = new Float32Array(40); for (let i = 1; i < 40; i++) re[i] = Math.exp(-i * 0.12); const o = c.createOscillator(); o.setPeriodicWave(c.createPeriodicWave(re, im)); const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 220; const a = c.createGain(); a.gain.value = 0.7; o.connect(l).connect(a).connect(g); o.start(); v.nodes.push(o); v.heli = o; }
  else {
    let node = null; if (this.wk) try { node = new AudioWorkletNode(c, 'alldrive-engine', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { ...cfg, redline: spec.redline, idle: spec.idle } }); } catch (_) { node = null; }
    const f = cfg.formant || 1; const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1800 * Math.sqrt(f); l.Q.value = 0.6; const lo = c.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 160 * f; lo.gain.value = 5; const a = c.createGain(); a.gain.value = node ? 3.0 : 0.7; l.connect(lo).connect(a).connect(g); v.lp = l;
    if (node) { node.connect(l, 0); v.wk = node; v.rpmP = node.parameters.get('rpm'); v.loadP = node.parameters.get('load'); v.rpmP.value = spec.idle || 800; }
    else { const o = c.createOscillator(); o.setPeriodicWave(engineWave(c, cfg)); o.connect(l); o.start(); v.nodes.push(o); v.osc = o; }
  }
  return v;
};
AudioFX.prototype.remoteUpdate = function (v, x, y, z, rpm, thr, on) {
  if (!v || !this.ctx) return; const t = this.ctx.currentTime, P = v.pan;
  if (P.positionX) { P.positionX.setTargetAtTime(x, t, 0.04); P.positionY.setTargetAtTime(y, t, 0.04); P.positionZ.setTargetAtTime(z, t, 0.04); } else P.setPosition(x, y, z);
  v.g.gain.setTargetAtTime(on ? 1 : 0, t, on ? 0.15 : 0.08); v.on = on; if (!on) return;
  const sp = v.spec, rl = sp.redline || 7000, r = clamp(rpm / rl, 0, 1.05), load = clamp(thr, 0, 1);
  if (v.wk) { v.rpmP.setTargetAtTime(Math.max(0, rpm), t, 0.03); v.loadP.setTargetAtTime(load, t, 0.05); v.lp.frequency.setTargetAtTime((800 + r * 2400 + load * 1600) * Math.sqrt(v.cfg.formant || 1), t, 0.05); }
  else if (v.osc) { v.osc.frequency.setTargetAtTime(Math.max(1, rpm / 120), t, 0.03); v.lp.frequency.setTargetAtTime(500 + r * 2600, t, 0.05); }
  else if (v.ev) { const m = rpm / 60; v.ev[0].frequency.setTargetAtTime(Math.max(30, m * 4), t, 0.05); v.ev[1].frequency.setTargetAtTime(Math.max(60, m * 8.5), t, 0.05); }
  else if (v.tone) { const dr = v.tone[2] === 'drone'; const N = dr ? 1 : 0.25 + 0.75 * clamp(thr, 0, 1); v.tone[0].frequency.setTargetAtTime(dr ? 170 + 230 * clamp(thr, 0, 1) : 210 + 980 * N, t, 0.05); v.tone[1].frequency.setTargetAtTime(dr ? (170 + 230 * clamp(thr, 0, 1)) * 1.03 : 38 + 34 * N, t, 0.05); }
  else if (v.heli) v.heli.frequency.setTargetAtTime(Math.max(0.5, 4 * 6.6 * clamp(rpm / 100, 0, 1)), t, 0.05);
};
AudioFX.prototype.remoteDrop = function (v) {
  if (!v || !this.ctx) return; const t = this.ctx.currentTime; v.g.gain.setTargetAtTime(0, t, 0.05);
  setTimeout(() => { for (const n of v.nodes) try { n.stop(); } catch (_) { } if (v.wk) try { v.wk.port.postMessage({ stop: true }); v.wk.disconnect(); } catch (_) { } try { v.pan.disconnect(); } catch (_) { } }, 300);
};
AudioFX.prototype.setListener = function (p, f, u) {
  if (!this.ctx) return; const L = this.ctx.listener, t = this.ctx.currentTime;
  if (L.positionX) { L.positionX.setTargetAtTime(p.x, t, 0.02); L.positionY.setTargetAtTime(p.y, t, 0.02); L.positionZ.setTargetAtTime(p.z, t, 0.02); L.forwardX.setTargetAtTime(f.x, t, 0.02); L.forwardY.setTargetAtTime(f.y, t, 0.02); L.forwardZ.setTargetAtTime(f.z, t, 0.02); L.upX.setTargetAtTime(u.x, t, 0.02); L.upY.setTargetAtTime(u.y, t, 0.02); L.upZ.setTargetAtTime(u.z, t, 0.02); }
  else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
};
AudioFX.prototype.bell = function () { // bicycle bell: "딸랑딸랑" - two rings, each a quick double strike of a small steel dome
  if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime; if (this._bellT && t0 - this._bellT < 0.5) return; this._bellT = t0;
  const out = c.createGain(); out.gain.value = 0.9; out.connect(this.fx);
  const parts = [[2240, 0.15, 1.1], [3560, 0.075, 0.7], [5310, 0.04, 0.45], [7150, 0.018, 0.25]];
  for (const [st, k] of [[0, 1], [0.055, 0.55], [0.3, 0.95], [0.355, 0.5]]) { const t = t0 + st;
    for (const [f, g0, d] of parts) for (const det of [-3.5, 3.5]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f + det * (f / 2240); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(g0 * k * 0.5, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05); }
    const n = c.createBufferSource(); n.buffer = this.noiseBuf || (this.noiseBuf = (() => { const b = c.createBuffer(1, c.sampleRate, c.sampleRate); const a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; return b; })()); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4800; bp.Q.value = 2; const ng = c.createGain(); ng.gain.setValueAtTime(0.12 * k, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.012); n.connect(bp).connect(ng).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.03); }
  setTimeout(() => { try { out.disconnect(); } catch (_) { } }, 1800);
};
AudioFX.prototype.tick = function (on) { // indicator relay: tick ... tock
  if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = on ? 1650 : 1250; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = on ? 420 : 330; const g2 = c.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.07, t + 0.002); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  o.connect(g).connect(this.cabin); o2.connect(g2).connect(this.cabin); o.start(t); o.stop(t + 0.05); o2.start(t); o2.stop(t + 0.06);
};
AudioFX.prototype.clack = function (k = 1) { // board pop / landing: a wooden clack with a little thump
  if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (const [f, g0, d] of [[1050, 0.16, 0.05], [2300, 0.08, 0.03], [180, 0.22, 0.09]]) { const o = c.createOscillator(); o.type = f > 500 ? 'triangle' : 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + d); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0 * k, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.fx); o.start(t); o.stop(t + d + 0.02); }
};
AudioFX.prototype.shutter = function () { // camera click
  if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (const [d, f] of [[0, 2600], [0.07, 1900]]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(f, t + d); o.frequency.exponentialRampToValueAtTime(f * 0.4, t + d + 0.02); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.06, t + d + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.03); o.connect(g).connect(this.fx); o.start(t + d); o.stop(t + d + 0.05); }
};
AudioFX.prototype.pour = function (on, k = 1) { // dirt or concrete sliding out: a low tumbling rumble (no hiss)
  if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
  if (!this._pour) { const n = c.createBufferSource(); n.buffer = this.noiseBuf || (this.noiseBuf = (() => { const b = c.createBuffer(1, c.sampleRate, c.sampleRate); const a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; return b; })()); n.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.7; const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 420; const am = c.createGain(); am.gain.value = 0.6; const lfo = c.createOscillator(); lfo.frequency.value = 7; const lg = c.createGain(); lg.gain.value = 0.35; lfo.connect(lg).connect(am.gain); const g = c.createGain(); g.gain.value = 0; n.connect(lp).connect(lp2).connect(am).connect(g).connect(this.fx); n.start(); lfo.start(); this._pour = { g, n, lfo }; }
  this._pour.g.gain.setTargetAtTime(on ? 0.55 * k : 0, t, on ? 0.15 : 0.35);
};
AudioFX.prototype.jingle = function (on) { // ice-cream van tune (an original little melody, music-box timbre), loops while on
  if (!this.ctx) return; const c = this.ctx; clearTimeout(this._jT); if (this._jG) { const g = this._jG; g.gain.setTargetAtTime(0, c.currentTime, 0.08); setTimeout(() => { try { g.disconnect(); } catch (_) { } }, 600); this._jG = null; } if (!on) return;
  const g = c.createGain(); g.gain.value = 0.55; g.connect(this.fx); this._jG = g;
  const N = { C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880, B4: 493.9, C6: 1046.5, G4: 392 }; const q = 0.22;
  const mel = [['E5', 1], ['G5', 1], ['C6', 1], ['G5', 1], ['A5', 1], ['G5', 1], ['E5', 2], ['F5', 1], ['A5', 1], ['G5', 1], ['F5', 1], ['E5', 1], ['D5', 1], ['C5', 2], ['E5', 1], ['G5', 1], ['C6', 1], ['A5', 1], ['G5', 1], ['E5', 1], ['F5', 1], ['D5', 1], ['C5', 1], ['E5', 1], ['D5', 1], ['B4', 1], ['C5', 3], [null, 1]];
  const play = () => { if (this._jG !== g) return; let t = c.currentTime + 0.05;
    for (const [n, len] of mel) { if (n) for (const [mul, a, d] of [[1, 0.16, 0.9], [2, 0.05, 0.4], [3.01, 0.025, 0.25]]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = N[n] * mul; const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(a, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + d * Math.max(1, len * 0.7)); o.connect(e).connect(g); o.start(t); o.stop(t + d * Math.max(1, len * 0.7) + 0.05); } t += q * len; }
    this._jT = setTimeout(play, (t - c.currentTime) * 1000 - 40); };
  play();
};
AudioFX.prototype.airbrake = function () { if (!this.ctx) return; this.burst(0.7, 6000, 2500, 'highpass', 0.18, 0.7); };
AudioFX.prototype.setUnder = function (on) { if (!this.ctx || !this.uwF) return; this.uwF.frequency.setTargetAtTime(on ? 650 : 22000, this.ctx.currentTime, 0.08); };
AudioFX.prototype.ping = function () { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (const [d, g0] of [[0, 0.22], [0.9, 0.08], [1.8, 0.03]]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1480, t + d); o.frequency.exponentialRampToValueAtTime(1320, t + d + 0.9); const g = c.createGain(); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(g0, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + d + 1.1); o.connect(g).connect(this.fx); o.start(t + d); o.stop(t + d + 1.2); } };

// ---- stadium crowd: babble of many voices, applause and cheers, rendered once offline (off the main thread) and looped
const VOWELS = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840], [440, 1020], [660, 1720], [390, 1990]];
function crowdRender(sec, sr, build) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC) return Promise.resolve(null);
  let oc; try { oc = new OAC(2, Math.floor(sr * sec), sr); } catch (_) { return Promise.resolve(null); }
  build(oc); return new Promise((res) => { const p = oc.startRendering(); if (p && p.then) p.then(res, () => res(null)); else oc.oncomplete = (e) => res(e.renderedBuffer); });
}
function crowdVoices(oc, opt) { // opt: { n, sec, f0: [lo, hi], gain, rnd, shout }
  const { n, sec, rnd } = opt; const sr = oc.sampleRate; const noise = oc.createBuffer(1, sr * 2, sr); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  const bus = oc.createGain(); bus.gain.value = opt.gain;
  // a short diffuse reverb so the voices sound far away in a big bowl
  const irL = Math.floor(sr * 1.4); const ir = oc.createBuffer(2, irL, sr); for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < irL; i++) a[i] = (rnd() * 2 - 1) * Math.pow(1 - i / irL, 3) * (i < sr * 0.012 ? 0.2 : 1); }
  const conv = oc.createConvolver(); conv.buffer = ir; const wet = oc.createGain(); wet.gain.value = opt.wet ?? 0.55; const dry = oc.createGain(); dry.gain.value = 0.5; const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = opt.lp || 2600;
  bus.connect(lp); lp.connect(dry).connect(oc.destination); lp.connect(conv).connect(wet).connect(oc.destination);
  for (let v = 0; v < n; v++) {
    const f0 = opt.f0[0] + rnd() * (opt.f0[1] - opt.f0[0]); const osc = oc.createOscillator(); osc.type = 'sawtooth'; const og = oc.createGain(); og.gain.value = 0.55;
    const ns = oc.createBufferSource(); ns.buffer = noise; ns.loop = true; const ng = oc.createGain(); ng.gain.value = opt.shout ? 0.5 : 0.35;
    const f1 = oc.createBiquadFilter(), f2 = oc.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 9;
    const env = oc.createGain(); env.gain.value = 0; const pan = oc.createStereoPanner ? oc.createStereoPanner() : null; if (pan) pan.pan.value = rnd() * 1.8 - 0.9;
    osc.connect(og); ns.connect(ng); og.connect(f1); ng.connect(f1); og.connect(f2); ng.connect(f2); const mix = oc.createGain(); mix.gain.value = 1; f1.connect(mix); f2.connect(mix); mix.connect(env); (pan ? env.connect(pan) : env).connect(bus);
    let t = rnd() * 0.6; const lvl = 0.35 + rnd() * 0.65;
    while (t < sec) {
      if (opt.shout) { // one long "woo/yeah": rises, holds, falls
        const len = 0.8 + rnd() * 1.6, vw = VOWELS[[0, 2, 4, 6][(rnd() * 4) | 0]]; f1.frequency.setValueAtTime(vw[0], t); f2.frequency.setValueAtTime(vw[1], t);
        osc.frequency.setValueAtTime(f0 * 0.8, t); osc.frequency.linearRampToValueAtTime(f0 * (1.25 + rnd() * 0.3), t + len * 0.4); osc.frequency.linearRampToValueAtTime(f0 * 0.9, t + len);
        env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(lvl, t + 0.12); env.gain.setValueAtTime(lvl * 0.85, t + len * 0.7); env.gain.linearRampToValueAtTime(0, t + len); t += len + 0.1 + rnd() * 0.5; continue;
      }
      const talk = 0.8 + rnd() * 2.4; const t1 = Math.min(sec, t + talk);
      while (t < t1) { const syl = 0.11 + rnd() * 0.2; const vw = VOWELS[(rnd() * VOWELS.length) | 0];
        f1.frequency.setTargetAtTime(vw[0], t, 0.025); f2.frequency.setTargetAtTime(vw[1], t, 0.025); osc.frequency.setTargetAtTime(f0 * (0.85 + rnd() * 0.35), t, 0.05);
        env.gain.setTargetAtTime(lvl * (0.5 + rnd() * 0.5), t, 0.02); env.gain.setTargetAtTime(lvl * 0.12, t + syl * 0.65, 0.03); t += syl; }
      env.gain.setTargetAtTime(0, t, 0.05); t += 0.25 + rnd() * 1.2;
    }
    osc.start(0); ns.start(0, rnd() * 1.9);
  }
}
function claps(sec, sr, rnd, n) { // dense applause built from short filtered noise bursts
  const N = Math.floor(sec * sr); const L = new Float32Array(N), R = new Float32Array(N); const tl = Math.floor(sr * 0.03); const T = [];
  for (let k = 0; k < 12; k++) { const a = new Float32Array(tl); const fc = 900 + rnd() * 1700, q = 2 + rnd() * 3; const w = 2 * Math.PI * fc / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al; const b0 = al / a0, b2 = -al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const tau = sr * (0.004 + rnd() * 0.006);
    for (let i = 0; i < tl; i++) { const x = (rnd() * 2 - 1) * Math.exp(-i / tau) * Math.min(1, i / (sr * 0.0006)); const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; a[i] = y * 0.7 + x * 0.3; } T.push(a); }
  for (let c = 0; c < n; c++) { const per = 0.2 + rnd() * 0.13, tpl = T[(rnd() * T.length) | 0], g = 0.25 + rnd() * 0.75, p = rnd(), gl = g * Math.sqrt(1 - p), gr = g * Math.sqrt(p); let t = rnd() * per;
    while (t < sec) { const i0 = Math.floor(t * sr); for (let i = 0; i < tl; i++) { const j = (i0 + i) % N; L[j] += tpl[i] * gl; R[j] += tpl[i] * gr; } t += per * (0.9 + rnd() * 0.2); } }
  let mx = 0, e = 0; for (let i = 0; i < N; i++) { mx = Math.max(mx, Math.abs(L[i]), Math.abs(R[i])); e += L[i] * L[i] + R[i] * R[i]; } const k = Math.min(0.9 / (mx || 1), 0.14 / Math.max(1e-6, Math.sqrt(e / (2 * N)))); for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; } return [L, R];
}
function norm(buf, rms, peak) { if (!buf) return; let e = 0, mx = 0, n = 0; for (let ch = 0; ch < buf.numberOfChannels; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < a.length; i++) { const v = a[i]; e += v * v; if (v > mx) mx = v; else if (-v > mx) mx = -v; } n += a.length; }
  const k = Math.min(rms / Math.max(1e-6, Math.sqrt(e / n)), peak / Math.max(1e-6, mx)); for (let ch = 0; ch < buf.numberOfChannels; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < a.length; i++) a[i] *= k; } }
AudioFX.prototype.crowdPrep = function () {
  if (!this.ctx || this._crowdP) return this._crowdP; let seed = 1234567; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const sr = 24000, c = this.ctx;
  const loopify = (buf, sec) => { if (!buf) return null; const n = Math.floor(sec * sr), x = Math.floor(0.6 * sr); const out = c.createBuffer(2, n, sr); for (let ch = 0; ch < 2; ch++) { const a = buf.getChannelData(ch), o = out.getChannelData(ch); for (let i = 0; i < n; i++) o[i] = a[i]; for (let i = 0; i < x; i++) { const k = i / x; o[i] = a[i] * k + a[n + i] * (1 - k); } } return out; };
  const [cL, cR] = claps(6, sr, rnd, 140); // done now, while the loading screen is up
  this._crowdP = Promise.all([
    crowdRender(9.6, sr, (oc) => crowdVoices(oc, { n: 18, sec: 9.6, f0: [95, 230], gain: 0.22, rnd })).then(b => loopify(b, 9)),
    crowdRender(4.5, sr, (oc) => { crowdVoices(oc, { n: 26, sec: 3.2, f0: [170, 330], gain: 0.2, rnd, shout: true, lp: 3200, wet: 0.7 }); }),
  ]).then(([murmur, cheer]) => { norm(murmur, 0.09, 0.8); norm(cheer, 0.2, 0.92); const ap = c.createBuffer(2, cL.length, sr); ap.getChannelData(0).set(cL); ap.getChannelData(1).set(cR); this.crowdBuf = { murmur, cheer, ap }; return this.crowdBuf; }).catch(() => null);
  return this._crowdP;
};
AudioFX.prototype.crowdOn = function (on) {
  if (!this.ctx) return; const c = this.ctx, t = c.currentTime; this._crowdWant = !!on;
  if (!on) { const cr = this.crowd; if (!cr) return; this.crowd = null; cr.bus.gain.setTargetAtTime(0, t, 0.25); setTimeout(() => { for (const s of cr.src) try { s.stop(); } catch (_) { } try { cr.bus.disconnect(); } catch (_) { } }, 1500); return; }
  if (this.crowd) return; this.crowdPrep().then((B) => {
    if (!B || !this._crowdWant || this.crowd) return; const t0 = c.currentTime; const bus = c.createGain(); bus.gain.value = 0; bus.connect(this.cabin);
    const loop = (buf, g0) => { if (!buf) return null; const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const g = c.createGain(); g.gain.value = g0; s.connect(g).connect(bus); s.start(t0 + 0.05, Math.random() * buf.duration * 0.9); return { s, g }; };
    const mu = loop(B.murmur, 0.9), ap = loop(B.ap, 0); this.crowd = { bus, mu, ap, src: [mu && mu.s, ap && ap.s].filter(Boolean), lvl: 1 }; bus.gain.setTargetAtTime(0.55 * (this._crowdLvl ?? 1), t0, 0.6);
  });
};
AudioFX.prototype.crowdLevel = function (k) { this._crowdLvl = k; const cr = this.crowd; if (!cr || Math.abs(cr.lvl - k) < 0.02) return; cr.lvl = k; cr.bus.gain.setTargetAtTime(0.55 * k, this.ctx.currentTime, 0.4); };
AudioFX.prototype.clap = function (a = 0.6, dur = 3) { const cr = this.crowd; if (!cr || !cr.ap) return; const g = cr.ap.g.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(a, t, 0.25); g.setTargetAtTime(0, t + dur, 0.9); };
AudioFX.prototype.cheer = function (a = 1) {
  const cr = this.crowd, B = this.crowdBuf; if (!cr || !B) return; const c = this.ctx, t = c.currentTime;
  if (B.cheer && (!this._cheerT || t - this._cheerT > 1.2)) { this._cheerT = t; const s = c.createBufferSource(); s.buffer = B.cheer; s.playbackRate.value = 0.94 + Math.random() * 0.12; const g = c.createGain(); g.gain.value = 1.1 * a; s.connect(g).connect(cr.bus); s.start(t); }
  if (cr.mu) { const g = cr.mu.g.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.9 + 0.7 * a, t, 0.15); g.setTargetAtTime(0.9, t + 2.5, 1.2); }
  this.clap(0.5 + 0.5 * a, 2.5 + a * 2);
};
AudioFX.prototype.warnTone = function () { // cockpit master warning: hi-lo-hi-lo
  if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime; const g = c.createGain(); g.gain.value = 0.16; g.connect(this.fx);
  [[1180, 0], [880, 0.16], [1180, 0.32], [880, 0.48]].forEach(([f, d]) => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const e = c.createGain(); const t = t0 + d; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(1, t + 0.01); e.gain.setValueAtTime(1, t + 0.12); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); o.connect(lp).connect(e).connect(g); o.start(t); o.stop(t + 0.17); });
  setTimeout(() => { try { g.disconnect(); } catch (_) { } }, 1200);
};

AudioFX.prototype.chime = function () { // landing success: a bright rising arpeggio
  if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime; const g = c.createGain(); g.gain.value = 0.2; g.connect(this.fx);
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const e = c.createGain(); const t = t0 + i * 0.1; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.9, t + 0.015); e.gain.exponentialRampToValueAtTime(0.001, t + 0.9); o.connect(e).connect(g); o.start(t); o.stop(t + 0.95); });
  setTimeout(() => { try { g.disconnect(); } catch (_) { } }, 1800);
};
AudioFX.prototype.whoosh = function () { // passing between worlds: a soft rising swish
  if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime; const n = c.createBufferSource(); n.buffer = this.noiseBuf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(300, t0); bp.frequency.exponentialRampToValueAtTime(2600, t0 + 0.6);
  const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.35, t0 + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.9); n.connect(bp).connect(g).connect(this.fx); n.start(t0); n.stop(t0 + 1);
};
AudioFX.prototype.step = function (surf, run) { // footsteps: soft thud + surface texture (grass swish, gravel crunch, snow squeak, hard clicks)
  if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime; const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = c.createBiquadFilter(); const soft = surf === 'grass' || surf === 'sand' || surf === 'snow' || surf === 'dirt'; f.type = surf === 'gravel' || surf === 'dirtroad' ? 'bandpass' : soft ? 'lowpass' : 'highpass'; f.frequency.value = surf === 'gravel' ? 2400 : surf === 'snow' ? 1500 : soft ? 900 : 1400; f.Q.value = 0.8;
  const g = c.createGain(); const v = (run ? 0.2 : 0.11) * (soft ? 0.8 : 1); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t0 + (surf === 'gravel' || surf === 'snow' ? 0.14 : 0.08));
  n.connect(f).connect(g).connect(this.fx); n.start(t0, Math.random() * 1.5); n.stop(t0 + 0.2);
  const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(110, t0); o.frequency.exponentialRampToValueAtTime(55, t0 + 0.06); og.gain.setValueAtTime(run ? 0.18 : 0.1, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07); o.connect(og).connect(this.fx); o.start(t0); o.stop(t0 + 0.08);
};
AudioFX.prototype.swish = function (k = 1) { // a jump / a swimming stroke
  if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime; const n = c.createBufferSource(); n.buffer = this.noiseBuf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.setValueAtTime(500, t0); bp.frequency.exponentialRampToValueAtTime(1600, t0 + 0.2);
  const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.12 * k, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3); n.connect(bp).connect(g).connect(this.fx); n.start(t0); n.stop(t0 + 0.32);
};
