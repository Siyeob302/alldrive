import * as THREE from 'three';

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(typeof r === 'number' ? r : 0, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); return this; };
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Perlin {
  constructor(seed = 1) {
    const r = rng(seed); const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512); for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
  }
  g(h, x, y) { switch (h & 7) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x; case 5: return -x; case 6: return y; default: return -y; } }
  noise(x, y) {
    const fx = Math.floor(x), fy = Math.floor(y); const X = fx & 255, Y = fy & 255; x -= fx; y -= fy;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10); const p = this.p;
    const aa = p[p[X] + Y], ab = p[p[X] + Y + 1], ba = p[p[X + 1] + Y], bb = p[p[X + 1] + Y + 1];
    return lerp(lerp(this.g(aa, x, y), this.g(ba, x - 1, y), u), lerp(this.g(ab, x, y - 1), this.g(bb, x - 1, y - 1), u), v);
  }
  fbm(x, y, o = 5) { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * this.noise(x * f, y * f); n += a; a *= 0.5; f *= 2; } return s / n; }
  ridge(x, y, o = 5) { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(this.noise(x * f, y * f)); v *= v; s += a * v; n += a; a *= 0.5; f *= 2; } return s / n; }
}

// Tileable value noise, returns Float32Array in [0,1]
export function tnoise(size, period, seed, oct = 4, pers = 0.5) {
  const out = new Float32Array(size * size); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const P = period << o; const r = rng(seed * 31 + o * 977 + 7); const lat = new Float32Array(P * P);
    for (let i = 0; i < P * P; i++) lat[i] = r();
    const sc = P / size;
    for (let y = 0; y < size; y++) {
      const fy = y * sc, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = (y0 % P) * P, r1 = ((y0 + 1) % P) * P;
      for (let x = 0; x < size; x++) {
        const fx = x * sc, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c0 = x0 % P, c1 = (x0 + 1) % P;
        const a = lat[r0 + c0], b = lat[r0 + c1], c = lat[r1 + c0], d = lat[r1 + c1];
        const top = a + (b - a) * sx, bot = c + (d - c) * sx;
        out[y * size + x] += amp * (top + (bot - top) * sy);
      }
    }
    tot += amp; amp *= pers;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

export function cv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
let ANISO = 4; export function setAniso(a) { ANISO = a; }
export function tex(c, { rep = [1, 1], srgb = true, wrap = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.repeat.set(rep[0], rep[1]); t.anisotropy = ANISO; t.needsUpdate = true; return t;
}
export function pix(size, fn, h = size) {
  const c = cv(size, h); const ctx = c.getContext('2d'); const img = ctx.createImageData(size, h); const d = img.data; const o = [0, 0, 0, 255];
  for (let y = 0; y < h; y++) for (let x = 0; x < size; x++) { o[3] = 255; fn(x, y, y * size + x, o); const i = (y * size + x) * 4; d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = o[3]; }
  ctx.putImageData(img, 0, 0); return c;
}
export function normalFromHeight(h, w, strength = 2, hh = w) {
  return pix(w, (x, y, i, o) => {
    const l = h[y * w + ((x - 1 + w) % w)], r = h[y * w + ((x + 1) % w)], u = h[((y - 1 + hh) % hh) * w + x], dn = h[((y + 1) % hh) * w + x];
    const nx = (l - r) * strength, ny = (dn - u) * strength; const il = 1 / Math.hypot(nx, ny, 1);
    o[0] = (nx * il * 0.5 + 0.5) * 255; o[1] = (ny * il * 0.5 + 0.5) * 255; o[2] = (il * 0.5 + 0.5) * 255;
  }, hh);
}

// ---------- texture library (lazy, cached) ----------
const cache = {};
function memo(k, f) { return cache[k] || (cache[k] = f()); }

function groundSet(key, size, fnColor, fnHeight, nStr, rep) {
  return memo(key, () => {
    const hgt = new Float32Array(size * size);
    const col = pix(size, (x, y, i, o) => { hgt[i] = fnColor(x, y, i, o); });
    const nrm = normalFromHeight(hgt, size, nStr);
    return { map: tex(col, { rep }), normalMap: tex(nrm, { rep, srgb: false }) };
  });
}

export const TEX = {
  asphalt() {
    return groundSet('asphalt', 512, (() => { const n1 = tnoise(512, 64, 3, 4, 0.6), n2 = tnoise(512, 4, 9, 3, 0.5), r = rng(11);
      return (x, y, i, o) => { const sp = r(); let v = 58 + (n1[i] - 0.5) * 46 + (n2[i] - 0.5) * 30; let hh = n1[i];
        if (sp > 0.93) { v += 26 * r(); hh += 0.3; } else if (sp < 0.05) { v -= 18; hh -= 0.25; }
        o[0] = v * 1.02; o[1] = v; o[2] = v * 0.97; return hh; }; })(), null, 2.2, [1, 1]);
  },
  grass() {
    return groundSet('grass', 512, (() => { const n1 = tnoise(512, 128, 5, 3, 0.6), n2 = tnoise(512, 6, 6, 4, 0.55), n3 = tnoise(512, 16, 8, 2, 0.5), r = rng(3);
      return (x, y, i, o) => { const b = r(); const m = n2[i]; const g = 0.75 + n1[i] * 0.5 + b * 0.12;
        o[0] = (52 + m * 40 + n3[i] * 20) * g; o[1] = (88 + m * 46) * g; o[2] = (34 + m * 14) * g; return n1[i] * 0.8 + b * 0.3; }; })(), null, 3, [1, 1]);
  },
  forest() {
    return groundSet('forest', 512, (() => { const n1 = tnoise(512, 128, 15, 3, 0.6), n2 = tnoise(512, 6, 16, 4, 0.55), r = rng(13);
      return (x, y, i, o) => { const b = r(); const m = smooth(0.35, 0.65, n2[i]); const g = 0.8 + n1[i] * 0.4 + b * 0.1;
        o[0] = lerp(78, 58, m) * g; o[1] = lerp(64, 86, m) * g; o[2] = lerp(40, 34, m) * g; return n1[i] + b * 0.25; }; })(), null, 3, [1, 1]);
  },
  sand() {
    return groundSet('sand', 512, (() => { const n1 = tnoise(512, 8, 21, 4, 0.5), n2 = tnoise(512, 64, 22, 3, 0.5), r = rng(23);
      return (x, y, i, o) => { const rip = Math.sin((y + n1[i] * 60) * 0.25) * 0.5 + 0.5; const b = r();
        const v = 0.85 + n1[i] * 0.2 + rip * 0.06 + b * 0.05; o[0] = 222 * v; o[1] = 184 * v; o[2] = 132 * v; return rip * 0.5 + n2[i] * 0.4 + b * 0.15; }; })(), null, 2.5, [1, 1]);
  },
  snow() {
    return groundSet('snow', 512, (() => { const n1 = tnoise(512, 8, 31, 5, 0.55), r = rng(33);
      return (x, y, i, o) => { const b = r(); const v = 0.9 + n1[i] * 0.1; const sp = b > 0.995 ? 20 : 0;
        o[0] = 226 * v + sp; o[1] = 234 * v + sp; o[2] = 246 * v + sp; return n1[i] + b * 0.05; }; })(), null, 2.5, [1, 1]);
  },
  rock() {
    return groundSet('rock', 512, (() => { const n1 = tnoise(512, 8, 41, 5, 0.6), n2 = tnoise(512, 32, 42, 3, 0.5);
      return (x, y, i, o) => { const strata = Math.sin(y * 0.06 + n1[i] * 8) * 0.5 + 0.5; const v = 0.6 + n1[i] * 0.5 + strata * 0.12;
        o[0] = 128 * v; o[1] = 120 * v; o[2] = 112 * v; return n1[i] + n2[i] * 0.4; }; })(), null, 4, [1, 1]);
  },
  redrock() {
    return groundSet('redrock', 512, (() => { const n1 = tnoise(512, 8, 51, 5, 0.6);
      return (x, y, i, o) => { const strata = Math.sin(y * 0.09 + n1[i] * 5) * 0.5 + 0.5; const v = 0.65 + n1[i] * 0.45 + strata * 0.2;
        o[0] = 186 * v; o[1] = 104 * v; o[2] = 66 * v; return n1[i] + strata * 0.4; }; })(), null, 4, [1, 1]);
  },
  gravel() {
    return groundSet('gravel', 256, (() => { const n1 = tnoise(256, 64, 61, 2, 0.5), r = rng(63);
      return (x, y, i, o) => { const b = r(); const v = 0.6 + n1[i] * 0.5 + b * 0.25; o[0] = 160 * v; o[1] = 150 * v; o[2] = 132 * v; return n1[i] + b * 0.6; }; })(), null, 4, [1, 1]);
  },
  concrete() {
    return groundSet('concrete', 512, (() => { const n1 = tnoise(512, 16, 71, 5, 0.55), r = rng(73);
      return (x, y, i, o) => { const b = r(); let v = 0.72 + n1[i] * 0.22 + b * 0.05; if (x % 128 < 2 || y % 128 < 2) v *= 0.7;
        o[0] = 182 * v; o[1] = 180 * v; o[2] = 174 * v; return n1[i] * 0.4 + b * 0.1 - ((x % 128 < 2 || y % 128 < 2) ? 0.4 : 0); }; })(), null, 2, [1, 1]);
  },
  sidewalk() {
    return groundSet('sidewalk', 512, (() => { const n1 = tnoise(512, 32, 81, 4, 0.5), r = rng(83);
      return (x, y, i, o) => { const b = r(); const tx = x % 64, ty = y % 64; const seam = tx < 3 || ty < 3; const alt = ((x >> 6) + (y >> 6)) & 1;
        let v = (alt ? 0.78 : 0.72) + n1[i] * 0.16 + b * 0.04; if (seam) v *= 0.62;
        o[0] = 170 * v; o[1] = 166 * v; o[2] = 162 * v; return seam ? 0 : 0.6 + n1[i] * 0.2; }; })(), null, 3, [1, 1]);
  },
  // road with markings: kind = city | track | highway | mountain | snow
  road(kind) {
    if (kind === 'dirt') return TEX.dirtRoad();
    return memo('road_' + kind, () => {
      const W = 1024, H = 2048; const c = cv(W, H); const ctx = c.getContext('2d');
      const a = TEX.asphalt().map.image; for (let y = 0; y < H; y += 512) for (let x = 0; x < W; x += 512) ctx.drawImage(a, x, y);
      const cfg = { city: { w: 22 }, track: { w: 18 }, highway: { w: 18 }, mountain: { w: 15 }, snow: { w: 15 }, runway: { w: 45 }, taxi: { w: 23 } }[kind];
      const ppm = W / cfg.w; const r = rng(99);
      const line = (xm, wm, col, dash, gap, off = 0) => {
        ctx.fillStyle = col; const x = W / 2 + xm * ppm - (wm * ppm) / 2;
        if (!dash) { ctx.fillRect(x, 0, wm * ppm, H); }
        else { const per = (dash + gap); const pxPer = H / Math.round((H / ppm * 1) / per); for (let y = off * pxPer; y < H; y += pxPer) ctx.fillRect(x, y, wm * ppm, pxPer * dash / per); }
      };
      ctx.globalAlpha = 0.92;
      const Y = '#e8b10e', Wt = '#eeeeea';
      if (kind === 'city') {
        // darker lane wear tracks
        ctx.globalAlpha = 0.12; ctx.fillStyle = '#000'; for (const lx of [-8.9, -5.35, -1.8, 1.8, 5.35, 8.9]) { ctx.fillRect(W / 2 + (lx - 1) * ppm, 0, 0.55 * ppm, H); ctx.fillRect(W / 2 + (lx + 0.45) * ppm, 0, 0.55 * ppm, H); }
        ctx.globalAlpha = 0.92;
        line(-10.6, 0.15, Wt); line(10.6, 0.15, Wt); line(-0.14, 0.13, Y); line(0.14, 0.13, Y);
        line(-3.6, 0.13, Wt, 6, 6); line(3.6, 0.13, Wt, 6, 6); line(-7.1, 0.13, Wt, 6, 6); line(7.1, 0.13, Wt, 6, 6);
      } else if (kind === 'track') {
        ctx.globalAlpha = 0.18; ctx.fillStyle = '#000'; ctx.fillRect(W / 2 - 3.5 * ppm, 0, 7 * ppm, H); ctx.globalAlpha = 0.95;
        line(-(cfg.w / 2 - 0.45), 0.3, Wt); line(cfg.w / 2 - 0.45, 0.3, Wt);
      } else if (kind === 'runway') {
        line(-21.5, 0.9, Wt); line(21.5, 0.9, Wt); line(0, 0.9, Wt, 30, 20);
      } else if (kind === 'taxi') {
        line(0, 0.3, Y); line(-10.5, 0.25, Y); line(10.5, 0.25, Y); line(-10.9, 0.25, Y); line(10.9, 0.25, Y);
      } else {
        line(-cfg.w / 2 + 0.45, 0.15, Wt); line(cfg.w / 2 - 0.45, 0.15, Wt); line(-0.12, 0.12, Y); line(0.12, 0.12, Y);
        /* two lanes each way */ const lq = cfg.w / 4 - 0.05; line(-lq, 0.13, Wt, 5, 7); line(lq, 0.13, Wt, 5, 7);
      }
      // lived-in asphalt: wheel paths, dirty edges, repair patches, sealed cracks
      if (kind !== 'track' && kind !== 'runway' && kind !== 'taxi') {
        const hw = cfg.w / 2, X = (m) => W / 2 + m * ppm; const L = H / ppm;
        if (kind !== 'city') { ctx.globalAlpha = 0.1; ctx.fillStyle = '#000'; for (const lc of [-cfg.w * 3 / 8, -cfg.w / 8, cfg.w / 8, cfg.w * 3 / 8]) for (const w2 of [-0.85, 0.85]) ctx.fillRect(X(lc + w2 - 0.3), 0, 0.6 * ppm, H); }
        ctx.globalAlpha = 1; for (const sd of [-1, 1]) { const g = ctx.createLinearGradient(X(sd * hw), 0, X(sd * (hw - 1.1)), 0); g.addColorStop(0, 'rgba(34,30,24,0.42)'); g.addColorStop(1, 'rgba(34,30,24,0)'); ctx.fillStyle = g; ctx.fillRect(Math.min(X(sd * hw), X(sd * (hw - 1.1))), 0, 1.1 * ppm, H); }
        for (let k = 0; k < 3; k++) { const pw = (1.4 + r() * 2.2) * ppm, ph = (1.6 + r() * 4) * ppm; const px = X((r() - 0.5) * (cfg.w - 3)) - pw / 2, py = (0.08 + r() * 0.8) * H; const dark = r() < 0.65;
          ctx.fillStyle = dark ? 'rgba(18,18,20,0.15)' : 'rgba(150,148,142,0.08)'; ctx.fillRect(px, py, pw, ph); ctx.strokeStyle = 'rgba(8,8,8,0.3)'; ctx.lineWidth = 1.6; ctx.strokeRect(px, py, pw, ph); }
        const crack = (x0, y0, ang, len, wdt) => { ctx.beginPath(); ctx.moveTo(x0, y0); let x = x0, y = y0, a = ang; for (let t = 0; t < len; t += 5) { a += (r() - 0.5) * 0.7; x += Math.sin(a) * 5; y += Math.cos(a) * 5; ctx.lineTo(x, y); } ctx.lineWidth = wdt; ctx.stroke(); return [x, y, a]; };
        ctx.strokeStyle = 'rgba(10,10,10,0.55)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let k = 0; k < 16; k++) { const y0 = 60 + r() * (H - 380); const x0 = X((r() - 0.5) * (cfg.w - 1.5)); const e = crack(x0, y0, (r() - 0.5) * 0.5, 60 + r() * 240, 1.2 + r() * 1.4); if (r() < 0.5) crack(e[0], e[1], e[2] + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), 20 + r() * 60, 1); }
        for (let k = 0; k < 3; k++) { const y0 = 80 + r() * (H - 160); crack(X(-hw + 0.3 + r() * hw * 0.6), y0, Math.PI / 2 + (r() - 0.5) * 0.3, (0.3 + r() * 0.5) * cfg.w * ppm, 1.6); }
        ctx.strokeStyle = 'rgba(4,4,6,0.42)'; for (let k = 0; k < 3; k++) { const y0 = 60 + r() * (H - 300); crack(X((r() - 0.5) * (cfg.w - 2)), y0, (r() - 0.5) * 2.4, 40 + r() * 140, 3.2); }
        void L;
      }
      // wear: speckle the paint
      ctx.globalAlpha = 1; const img = ctx.getImageData(0, 0, W, H); const d = img.data; const n = tnoise(256, 16, 101, 3, 0.5);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i] > 120) { const k = n[((y >> 1) & 255) * 256 + ((x >> 1) & 255)]; const f = 0.78 + 0.22 * (r() > 0.15 ? 1 : 0.4) * (0.6 + k * 0.6); d[i] *= f; d[i + 1] *= f; d[i + 2] *= f; } }
      if (kind === 'snow') {
        const sn = tnoise(256, 8, 103, 4, 0.55);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; const u = x / W; const edge = Math.max(smooth(0.18, 0.02, u), smooth(0.82, 0.98, u)); const mid = smooth(0.12, 0, Math.abs(u - 0.5)) * 0.8; const k = sn[((y >> 1) & 255) * 256 + (x & 255)];
          const s = clamp((edge + mid) * (0.6 + k * 0.8) + (k > 0.72 ? 0.25 : 0), 0, 1); d[i] = lerp(d[i], 232, s); d[i + 1] = lerp(d[i + 1], 238, s); d[i + 2] = lerp(d[i + 2], 246, s); }
      }
      ctx.putImageData(img, 0, 0);
      const t = tex(c); t.wrapS = THREE.ClampToEdgeWrapping; return { map: t, normalMap: TEX.asphalt().normalMap, len: H / ppm };
    });
  },
  dirtRoad() {
    return memo('dirtroad', () => {
      const W = 512, H = 1024; const n1 = tnoise(512, 32, 701, 5, 0.55), n2 = tnoise(512, 8, 702, 3, 0.5), r = rng(703); const hgt = new Float32Array(W * H);
      const c = pix(W, (x, y, i, o) => { const k = (y & 511) * 512 + x; const u = x / W; const rut = Math.exp(-(((u - 0.3) / 0.06) ** 2)) + Math.exp(-(((u - 0.7) / 0.06) ** 2)); const edge = smooth(0.12, 0, u) + smooth(0.88, 1, u); const sp = r();
        let v = 0.72 + n1[k] * 0.3 + (sp > 0.97 ? 0.25 : sp < 0.03 ? -0.2 : 0) - rut * 0.12; const g = edge * (0.5 + n2[k] * 0.6);
        o[0] = lerp(150 * v, 92, g); o[1] = lerp(118 * v, 104, g); o[2] = lerp(82 * v, 58, g); hgt[i] = n1[k] * 0.6 + (sp > 0.97 ? 0.5 : 0) - rut * 0.4; }, H);
      const t = tex(c); t.wrapS = THREE.ClampToEdgeWrapping; return { map: t, normalMap: tex(normalFromHeight(hgt, W, 3, H), { srgb: false }), len: 20 };
    });
  },
  curb() {
    return memo('curb', () => { const c = cv(64, 256); const x = c.getContext('2d');
      for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#f2f2f0' : '#c8161d'; x.fillRect(0, i * 64, 64, 64); }
      const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(0.7, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(0,0,0,.3)'); x.fillStyle = g; x.fillRect(0, 0, 64, 256);
      return tex(c); });
  },
  checker() {
    return memo('checker', () => { const c = cv(256, 64); const x = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; x.fillRect(i * 16, j * 16, 16, 16); } return tex(c, { wrap: false }); });
  },
  crosswalk() {
    return memo('crosswalk', () => { const c = cv(512, 64); const x = c.getContext('2d'); x.clearRect(0, 0, 512, 64);
      for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(238,238,232,.9)'; x.fillRect(i * 32 + 4, 0, 18, 64); } return tex(c, { wrap: false }); });
  },
  // building facades: returns {map, emissive}
  facade(style) {
    return memo('fac_' + style, () => {
      const S = 512, c = cv(S), e = cv(S); const x = c.getContext('2d'), ex = e.getContext('2d'); const r = rng(style.length * 77 + 5);
      ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
      const cols = 4, rows = 4, cw = S / cols, rh = S / rows;
      const lit = (wx, wy, ww, wh) => { if (r() < 0.42) { const warm = r() < 0.6; const b = 0.55 + r() * 0.45; ex.fillStyle = warm ? `rgba(255,${190 + r() * 40 | 0},${110 + r() * 50 | 0},${b})` : `rgba(${200 + r() * 40 | 0},${225 + r() * 30 | 0},255,${b})`; ex.fillRect(wx, wy, ww, wh); if (r() < 0.4) { ex.fillStyle = 'rgba(0,0,0,.5)'; ex.fillRect(wx + ww * r() * 0.6, wy, ww * 0.25, wh); } } };
      if (style === 'glass') {
        const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#5a7896'); g.addColorStop(0.5, '#2c4258'); g.addColorStop(1, '#456480'); x.fillStyle = g; x.fillRect(0, 0, S, S);
        for (let i = 0; i < cols * 2; i++) for (let j = 0; j < rows; j++) { x.fillStyle = `rgba(${120 + r() * 60 | 0},${150 + r() * 60 | 0},${180 + r() * 50 | 0},${0.15 + r() * 0.2})`; x.fillRect(i * cw / 2 + 2, j * rh + 6, cw / 2 - 4, rh - 12); lit(i * cw / 2 + 2, j * rh + 6, cw / 2 - 4, rh - 12); }
        x.fillStyle = '#1a232c'; for (let i = 0; i <= cols * 2; i++) x.fillRect(i * cw / 2 - 2, 0, 4, S); for (let j = 0; j <= rows; j++) x.fillRect(0, j * rh - 6, S, 12);
      } else if (style === 'concrete') {
        x.fillStyle = '#b9b4aa'; x.fillRect(0, 0, S, S); const n = tnoise(128, 8, 3, 3); for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.05})`; x.fillRect(r() * S, r() * S, 3, 3); }
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const wx = i * cw + 18, wy = j * rh + 28, ww = cw - 36, wh = rh - 56; x.fillStyle = '#6d6a64'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8); const g = x.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, '#2d3a46'); g.addColorStop(1, '#161c22'); x.fillStyle = g; x.fillRect(wx, wy, ww, wh); x.fillStyle = '#8d8a84'; x.fillRect(wx + ww / 2 - 2, wy, 4, wh); lit(wx, wy, ww, wh); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(wx - 6, wy + wh + 4, ww + 12, 6); }
        void n;
      } else if (style === 'brick') {
        x.fillStyle = '#8a4a36'; x.fillRect(0, 0, S, S); for (let j = 0; j < S / 8; j++) for (let i = 0; i < S / 24 + 1; i++) { const o = (j % 2) * 12; x.fillStyle = `rgb(${120 + r() * 40 | 0},${58 + r() * 20 | 0},${44 + r() * 16 | 0})`; x.fillRect(i * 24 - o + 1, j * 8 + 1, 22, 6); }
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const wx = i * cw + 26, wy = j * rh + 22, ww = cw - 52, wh = rh - 50; x.fillStyle = '#e8e2d6'; x.fillRect(wx - 6, wy - 6, ww + 12, wh + 14); x.fillStyle = '#1d242b'; x.fillRect(wx, wy, ww, wh); x.fillStyle = '#e8e2d6'; x.fillRect(wx + ww / 2 - 3, wy, 6, wh); x.fillRect(wx, wy + wh / 2 - 3, ww, 6); lit(wx, wy, ww, wh); }
      } else if (style === 'modern') {
        x.fillStyle = '#2b2f36'; x.fillRect(0, 0, S, S);
        for (let j = 0; j < rows; j++) { const wy = j * rh + 20, wh = rh - 52; const g = x.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, '#6c8aa6'); g.addColorStop(1, '#22303e'); x.fillStyle = g; x.fillRect(0, wy, S, wh); for (let i = 0; i < 16; i++) { x.fillStyle = '#15181c'; x.fillRect(i * 32, wy, 3, wh); lit(i * 32 + 3, wy, 29, wh); } x.fillStyle = '#d9d6cf'; x.fillRect(0, wy + wh, S, 6); }
      } else { // apartment (Korean style)
        x.fillStyle = '#e9e6df'; x.fillRect(0, 0, S, S);
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const wx = i * cw + 8, wy = j * rh + 14, ww = cw - 16, wh = rh - 40; x.fillStyle = '#3a4650'; x.fillRect(wx, wy, ww, wh); x.fillStyle = 'rgba(160,190,210,.35)'; x.fillRect(wx, wy, ww / 2 - 2, wh); lit(wx, wy, ww, wh); x.fillStyle = '#f4f2ee'; x.fillRect(wx - 4, wy + wh - 4, ww + 8, 26); x.fillStyle = '#cfcac0'; for (let k = 0; k < 10; k++) x.fillRect(wx + k * ww / 10, wy + wh - 30, 3, 26); }
      }
      return { map: tex(c), emissive: tex(e) };
    });
  },
  storefront() {
    return memo('store', () => {
      const W = 1024, H = 256; const c = cv(W, H), e = cv(W, H); const x = c.getContext('2d'), ex = e.getContext('2d'); const r = rng(808);
      ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
      const names = ['카페', '편의점', '치킨', '약국', '분식', 'PC방', '노래방', '빵집', '꽃집', '서점', '안경', '김밥', '은행', '헤어', '커피', '마트'];
      const pal = ['#d7263d', '#1b998b', '#2e86ab', '#f46036', '#7b2cbf', '#e0a100', '#0b6e4f', '#c2185b'];
      for (let i = 0; i < 4; i++) {
        const sx = i * 256; const col = pal[(r() * pal.length) | 0];
        x.fillStyle = '#d8d4cc'; x.fillRect(sx, 0, 256, H);
        x.fillStyle = col; x.fillRect(sx + 8, 10, 240, 62); ex.fillStyle = col; ex.globalAlpha = 0.7; ex.fillRect(sx + 8, 10, 240, 62); ex.globalAlpha = 1;
        x.fillStyle = '#fff'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const nm = names[(r() * names.length) | 0]; x.fillText(nm, sx + 128, 42);
        ex.fillStyle = '#fff'; ex.font = 'bold 40px sans-serif'; ex.textAlign = 'center'; ex.textBaseline = 'middle'; ex.fillText(nm, sx + 128, 42);
        const g = x.createLinearGradient(0, 86, 0, 246); g.addColorStop(0, '#3e4a55'); g.addColorStop(1, '#1a2026'); x.fillStyle = g; x.fillRect(sx + 12, 86, 232, 160);
        for (let k = 0; k < 6; k++) { x.fillStyle = `hsl(${r() * 360},40%,${40 + r() * 20}%)`; x.fillRect(sx + 20 + r() * 200, 160 + r() * 60, 14 + r() * 20, 20 + r() * 20); }
        x.fillStyle = '#9aa0a6'; x.fillRect(sx + 126, 86, 4, 160);
        ex.fillStyle = `rgba(255,${200 + r() * 40 | 0},${140 + r() * 60 | 0},.85)`; ex.fillRect(sx + 12, 86, 232, 160);
        for (let k = 0; k < 6; k++) { ex.fillStyle = 'rgba(0,0,0,.4)'; ex.fillRect(sx + 20 + r() * 200, 160 + r() * 60, 14 + r() * 20, 20 + r() * 20); }
      }
      return { map: tex(c), emissive: tex(e) };
    });
  },
  roofTop() {
    return groundSet('roof', 256, (() => { const n1 = tnoise(256, 16, 91, 3), r = rng(93); return (x, y, i, o) => { const v = 0.5 + n1[i] * 0.3 + r() * 0.08; o[0] = 120 * v; o[1] = 118 * v; o[2] = 115 * v; return n1[i] + r() * 0.3; }; })(), null, 3, [1, 1]);
  },
  crowd() {
    return memo('crowd', () => { const c = cv(512, 256); const x = c.getContext('2d'); const r = rng(5); x.fillStyle = '#2a2e35'; x.fillRect(0, 0, 512, 256);
      for (let j = 0; j < 16; j++) { x.fillStyle = '#3c424c'; x.fillRect(0, j * 16 + 12, 512, 4); for (let i = 0; i < 64; i++) { if (r() < 0.82) { x.fillStyle = `hsl(${r() * 360},${40 + r() * 50}%,${35 + r() * 40}%)`; x.fillRect(i * 8 + 1, j * 16 + 3, 6, 9); x.fillStyle = `hsl(25,${30 + r() * 30}%,${50 + r() * 30}%)`; x.fillRect(i * 8 + 2, j * 16, 4, 4); } } }
      return tex(c); });
  },
  terrace() { // stadium tier top: concrete with rows of plastic seats (people stand in 3D on top)
    return memo('terrace', () => { const c = cv(512, 256); const x = c.getContext('2d'); const r = rng(8); x.fillStyle = '#5b6068'; x.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`; x.fillRect(r() * 512, r() * 256, 2, 2); }
      for (let j = 0; j < 8; j++) { x.fillStyle = '#4a4f57'; x.fillRect(0, j * 32 + 26, 512, 6); for (let i = 0; i < 32; i++) { x.fillStyle = r() < 0.08 ? '#d8dbe0' : '#1f5fb0'; x.fillRect(i * 16 + 2, j * 32 + 6, 12, 14); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(i * 16 + 2, j * 32 + 18, 12, 2); } }
      return tex(c); });
  },
  sprite() {
    return memo('sprite', () => { const c = cv(128); const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return tex(c, { wrap: false }); });
  },
  smoke() {
    return memo('smoke', () => { const n = tnoise(128, 4, 202, 4, 0.6); return tex(pix(128, (x, y, i, o) => { const d = Math.hypot(x - 64, y - 64) / 64; const a = clamp(1 - d, 0, 1); o[0] = o[1] = o[2] = 255; o[3] = 255 * a * a * (0.45 + n[i] * 0.9); }), { wrap: false }); });
  },
  pool() {
    return memo('pool', () => { const c = cv(128); const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,220,170,.9)'); g.addColorStop(0.5, 'rgba(255,200,140,.35)'); g.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return tex(c, { wrap: false }); });
  },
  plate(text = '12가 3456') {
    return memo('plate' + text, () => { const c = cv(256, 56); const x = c.getContext('2d'); x.fillStyle = '#f5f5f2'; x.fillRect(0, 0, 256, 56); x.strokeStyle = '#222'; x.lineWidth = 3; x.strokeRect(3, 3, 250, 50); x.fillStyle = '#111'; x.font = 'bold 38px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 30); return tex(c, { wrap: false }); });
  },
  leather(hex = '#1a1a1a', stitch = '#888') {
    return memo('lea' + hex + stitch, () => { const n = tnoise(256, 32, 301, 4, 0.55); const c = pix(256, (x, y, i, o) => { const col = new THREE.Color(hex); const v = 0.85 + n[i] * 0.3; o[0] = col.r * 255 * v; o[1] = col.g * 255 * v; o[2] = col.b * 255 * v; });
      const x = c.getContext('2d'); x.strokeStyle = stitch; x.lineWidth = 2; x.setLineDash([6, 5]); for (const yy of [64, 192]) { x.beginPath(); x.moveTo(0, yy); x.lineTo(256, yy); x.stroke(); }
      x.setLineDash([]); x.fillStyle = 'rgba(0,0,0,.35)'; for (let yy = 72; yy < 186; yy += 10) for (let xx = 4; xx < 256; xx += 10) x.fillRect(xx + (yy % 20 ? 5 : 0), yy, 2, 2);
      return tex(c); });
  },
  carbon() {
    return memo('carbon', () => tex(pix(64, (x, y, i, o) => { const cx = (x >> 3), cy = (y >> 3); const w = ((cx + cy) & 3) < 2; const f = w ? (x & 7) / 7 : (y & 7) / 7; const v = 20 + 30 * Math.sin(f * Math.PI); o[0] = v; o[1] = v; o[2] = v + 4; }), { rep: [8, 8] }));
  },
  honeycomb() {
    return memo('honey', () => { const c = cv(128); const x = c.getContext('2d'); x.fillStyle = '#050505'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#3a3a3a'; x.lineWidth = 2.5;
      for (let j = -1; j < 8; j++) for (let i = -1; i < 8; i++) { const cx = i * 18 + (j % 2) * 9, cy = j * 16; x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; x.lineTo(cx + 9 * Math.cos(a), cy + 9 * Math.sin(a)); } x.closePath(); x.stroke(); }
      return tex(c, { rep: [6, 2] }); });
  },
  crack() {
    return memo('crack', () => { const c = cv(512); const x = c.getContext('2d'); const r = rng(77); x.clearRect(0, 0, 512, 512); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.4;
      const cx = 256 + (r() - 0.5) * 120, cy = 256 + (r() - 0.5) * 120;
      for (let k = 0; k < 22; k++) { let a = r() * Math.PI * 2, px = cx, py = cy; x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 14; s++) { a += (r() - 0.5) * 0.5; px += Math.cos(a) * 22; py += Math.sin(a) * 22; x.lineTo(px, py); } x.stroke(); }
      for (let ring = 1; ring < 6; ring++) { x.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2; const rr = ring * 26 + r() * 12; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.globalAlpha = 0.5; x.stroke(); x.globalAlpha = 1; }
      return tex(c, { wrap: false }); });
  },
  tread() {
    return memo('tread', () => { const S = 256; const h = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S; let v = 0.5; if (Math.abs(u - 0.33) < 0.04 || Math.abs(u - 0.67) < 0.04) v = 0; else if (u > 0.12 && u < 0.88 && ((y + (u < 0.5 ? 0 : 8)) % 32) < 3) v = 0.1; h[y * S + x] = v; }
      return tex(normalFromHeight(h, S, 6), { srgb: false, rep: [1, 1] }); });
  },
  brushed() {
    return memo('brushed', () => { const r = rng(4); const n = tnoise(256, 128, 44, 2); return tex(pix(256, (x, y, i, o) => { const v = 150 + n[(y * 256 + ((x * 0.05) | 0)) % 65536] * 60 + r() * 20; o[0] = v; o[1] = v; o[2] = v + 6; }), { rep: [2, 2] }); });
  },
  water() {
    return memo('water', () => { const S = 256; const h = tnoise(S, 8, 555, 4, 0.5); return tex(normalFromHeight(h, S, 4), { srgb: false, rep: [40, 40] }); });
  },
};

// smooth circular falloff gradient canvas for UI etc.
export function hsl(h, s, l) { return new THREE.Color().setHSL(h, s, l); }
