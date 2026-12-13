// ALL DRIVE — rockets: a small crewed hopper and a heavy launcher with two side boosters.
// High-detail lathe models with panel seams, legs that deploy for landing, a shader exhaust plume that widens with altitude,
// physics with gimballed thrust, auto-stabilisation, landing / crash, and a chase camera that keeps the whole rocket in view.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, rng } from './util.js?v=63';
import { Plane } from './physics.js?v=63';
import { interStub } from './vehicles4.js?v=63';
import { buildCockpit } from './cockpit.js?v=63';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G0 = 9.81;

// ------------------------------------------------------------------ specs
const base = { vS: true, kind: 'plane', hp: 0, torque: 0, z100: '—', gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 1, curve: 'na', collK: 1, wheelR: 0.3, metal: 0.2, style: { hlY: 1, tlY: 1 }, inter: { accent: 0x40c8ff }, maps: ['spaceport', 'station', 'space', 'moon', 'mars', 'mercury', 'venus', 'jupiter', 'saturn', 'asteroid', 'sun'], drive: '로켓 추진' };
export const ROCKETS = [
  { ...base, id: 'rocketS', rocket: 'S', cat: '우주', tags: ['미니'], badge: 'R', name: '스카이 호퍼', short: '작은 로켓', cls: '작은 유인 로켓', engine: '액체 로켓 엔진 1기', mass: 18000, top: 5400,
    desc: '우주 기지 발사대에서 출발. 가속을 꾹 눌러 15초 넘게 올라가면 우주! 달·화성에 착륙할 수 있어요', twr: 2.35, sound: { type: 'rocket', big: 0 }, paints: ['#c8102e', '#1f5fb0', '#121314', '#f2b400', '#2e8b57'],
    shape: { L: 3.6, W: 3.6, wr: 0.3, ww: 0.2, zf: 1, zr: -1, track: 2, clear: 0.3, H: 17.6 }, cam: [34, 0] },
  { ...base, id: 'rocketSat', rocket: 'S', sat: true, cat: '우주', tags: ['위성'], badge: 'S', name: '위성 로켓', short: '위성 로켓', cls: '인공위성 발사 로켓', engine: '액체 로켓 엔진 1기', mass: 17000, top: 5400,
    desc: '꼭대기에 인공위성을 싣고 날아가요. 하늘이나 우주에서 위성 분리 버튼을 누르면 위성이 떨어져 나가 태양전지판을 펼쳐요', twr: 2.4, sound: { type: 'rocket', big: 0 }, paints: ['#1f5fb0', '#e8e8e8', '#121314', '#c8102e', '#2e8b57'],
    shape: { L: 3.6, W: 3.6, wr: 0.3, ww: 0.2, zf: 1, zr: -1, track: 2, clear: 0.3, H: 16.4 }, cam: [32, 0] },
  { ...base, id: 'rocketL', rocket: 'L', cat: '우주', tags: ['초대형'], badge: 'T', name: '타이탄 헤비', short: '큰 로켓', cls: '거대한 우주 로켓', engine: '로켓 엔진 27기', mass: 140000, top: 5400,
    desc: '양옆에 부스터 2개를 단 거대한 로켓. 우주에 가면 부스터가 분리돼요. 달·화성에 착륙할 수 있어요', twr: 1.95, sound: { type: 'rocket', big: 1 }, paints: ['#121314', '#c8102e', '#1f5fb0', '#f2b400', '#e8e8e8'],
    shape: { L: 13, W: 13, wr: 0.3, ww: 0.2, zf: 1, zr: -1, track: 2, clear: 0.3, H: 66 }, cam: [118, 0] },
];

// ------------------------------------------------------------------ textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c, rep = 1) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; t.repeat.x = rep; return t; }
// rocket skin: white panels with seams and stringers, soot at the bottom, optional roll pattern and vertical lettering
function skinTex(o) {
  const W = 512, H = o.h || 2048; const c = canvas(W, H), g = c.getContext('2d'); const r = rng(o.seed || 3);
  g.fillStyle = o.base || '#f1f1ee'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.015 + r() * 0.025})`; g.fillRect(r() * W, r() * H, 2 + r() * 30, 1 + r() * 6); } // light weathering
  g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 1; for (let x = 0; x < W; x += 16) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); } // stringers
  const seam = o.seam || 128; g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 2; for (let y = seam; y < H; y += seam) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = seam; y < H; y += seam) for (let x = 4; x < W; x += 12) g.fillRect(x, y - 4, 2, 2); // rivet rows
  if (o.roll) for (const [y0, y1] of o.roll) { g.fillStyle = '#16171a'; g.fillRect(0, H * (1 - y1), W / 4, H * (y1 - y0)); g.fillRect(W / 2, H * (1 - y1), W / 4, H * (y1 - y0)); }
  if (o.bands) for (const [y0, y1, col] of o.bands) { g.fillStyle = col; g.fillRect(0, H * (1 - y1), W, H * (y1 - y0)); }
  if (o.text) for (const [u, v, size, txt, col] of o.text) { g.save(); g.translate(W * u, H * (1 - v)); g.rotate(-Math.PI / 2); g.fillStyle = col || '#16233f'; g.font = `900 ${size}px Rajdhani, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 0); g.restore(); }
  if (o.patch) { const [u, v] = o.patch; const x = W * u, y = H * (1 - v); g.fillStyle = '#16233f'; g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); g.strokeStyle = '#f2b400'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 18, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 5 : 12; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
  if (o.windows) for (const [u, v, w, h] of o.windows) { const x = W * u, y = H * (1 - v); g.fillStyle = '#0c1118'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 6); g.fill(); g.strokeStyle = '#8d939b'; g.lineWidth = 3; g.stroke(); g.fillStyle = 'rgba(120,170,220,.35)'; g.fillRect(x - w / 2 + 4, y - h / 2 + 4, w * 0.3, h * 0.25); }
  if (o.soot) { const gr = g.createLinearGradient(0, H, 0, H * (1 - o.soot)); gr.addColorStop(0, 'rgba(40,32,26,.55)'); gr.addColorStop(1, 'rgba(40,32,26,0)'); g.fillStyle = gr; g.fillRect(0, H * (1 - o.soot), W, H * o.soot); }
  return texOf(c);
}
function bellTex() { // regeneratively cooled nozzle: copper tubes at the throat fading to heat-tinted dark steel at the lip
  const c = canvas(256, 256), g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#b8794a'); gr.addColorStop(0.35, '#8a5a3c'); gr.addColorStop(0.7, '#3a3c46'); gr.addColorStop(1, '#22242a'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < 256; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 180); g.stroke(); } g.fillStyle = 'rgba(80,110,190,.18)'; g.fillRect(0, 150, 256, 60); return texOf(c);
}
function gridTex() { const c = canvas(128, 128), g = c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.strokeStyle = '#2a2c30'; g.lineWidth = 7; g.strokeRect(4, 4, 120, 120); g.lineWidth = 3; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, 128); g.moveTo(0, i * 16); g.lineTo(128, i * 16); g.stroke(); } const t = texOf(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ------------------------------------------------------------------ exhaust plume shader
const PLUME_VS = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }';
const PLUME_FS = `uniform float uT, uThr, uDia, uCore, uFade; uniform vec3 uC0, uC1, uC2; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){ float a = 1.0 - vUv.y; // 0 at the nozzle, 1 at the tail
  float rim = abs(dot(normalize(vN), normalize(vV))); rim = pow(rim, uCore > 0.5 ? 1.2 : 2.2);
  float n = n2(vec2(vUv.x * 10.0, a * 7.0 - uT * 11.0)) * 0.6 + n2(vec2(vUv.x * 23.0 + 3.0, a * 17.0 - uT * 23.0)) * 0.4;
  float dia = uDia * pow(max(0.0, cos(a * 34.0)), 10.0) * smoothstep(0.75, 0.05, a);
  vec3 col = mix(uC0, uC1, smoothstep(0.0, 0.35, a)); col = mix(col, uC2, smoothstep(0.3, 1.0, a)); col += dia * vec3(1.0, 0.85, 0.7);
  float fade = smoothstep(1.0, uFade, a) * smoothstep(0.0, 0.04, a + 0.02);
  float al = uThr * fade * rim * (0.55 + 0.6 * n) * (1.0 + dia);
  gl_FragColor = vec4(col * al, al); }`;
function plumeMat(core) {
  return new THREE.ShaderMaterial({ vertexShader: PLUME_VS, fragmentShader: PLUME_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uT: { value: 0 }, uThr: { value: 0 }, uDia: { value: core ? 0.9 : 0.25 }, uCore: { value: core ? 1 : 0 }, uFade: { value: core ? 0.25 : 0.05 },
      uC0: { value: new THREE.Color(core ? 0xffffff : 0xfff1c8) }, uC1: { value: new THREE.Color(core ? 0xffe2a0 : 0xffa040) }, uC2: { value: new THREE.Color(core ? 0xff8a30 : 0xa03a10) } } });
}
function glowTex() { const c = canvas(128, 128), g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,200,120,.65)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return texOf(c); }
let GLOW = null;
// one engine's plume: bright short core + long expanding outer flame + glow sprite at the exit
function makePlume(r, len, parent, pos, mats) {
  const g = new THREE.Group(); g.position.copy(pos); parent.add(g);
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.0, r * 2.6, len, 24, 8, true), mats.outer); outer.position.y = -len / 2; g.add(outer);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.35, len * 0.36, 20, 6, true), mats.core); core.position.y = -len * 0.18; g.add(core);
  if (!GLOW) GLOW = glowTex(); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); sp.scale.setScalar(r * 5); sp.position.y = -r * 0.6; g.add(sp);
  for (const m of [outer, core, sp]) { m.renderOrder = 5; m.frustumCulled = false; }
  return { g, outer, core, sp, len };
}

// ------------------------------------------------------------------ geometry helpers
function lathe(pts, seg = 48) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }
function cyl(r0, r1, y0, y1, seg = 48, open = false) { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg, 1, open); g.translate(0, (y0 + y1) / 2, 0); return g; }
function ni(g) { return g.index ? g.toNonIndexed() : g; }
function fin(root, h0, h1, span, sweep, th) { const s = new THREE.Shape(); s.moveTo(0, h0); s.lineTo(span, h0 + sweep); s.lineTo(span, h0 + sweep + (h1 - h0) * 0.35); s.lineTo(0, h1); s.lineTo(0, h0); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: th * 0.4, bevelThickness: th * 0.4, bevelSegments: 1 }); g.translate(root, 0, -th / 2); return g; }
function ogive(R, L, y0, n = 18) { const rho = (R * R + L * L) / (2 * R); const pts = []; for (let i = 0; i <= n; i++) { const y = (i / n) * L; const r = Math.sqrt(Math.max(0, rho * rho - y * y)) + R - rho; pts.push([Math.max(0.001, r), y0 + y]); } return pts; }
function bellPts(rt, re, L, y0) { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; const r = rt + (re - rt) * Math.pow(t, 0.62); pts.push([r, y0 + L * (1 - t)]); } return pts; } // throat at top, exit at the bottom
function lattice(a, b, r, mat, arr) { const d = new THREE.Vector3().subVectors(b, a); const L = d.length(); const g = new THREE.CylinderGeometry(r, r, L, 6); g.translate(0, L / 2, 0); const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()); g.applyQuaternion(q); g.translate(a.x, a.y, a.z); arr.push(ni(g)); void mat; }

// ------------------------------------------------------------------ model
export function buildRocket(spec, opt = {}) {
  const big = spec.rocket === 'L'; const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.paint || spec.paints[0]), roughness: 0.35, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.55, metalness: 0.35 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9da2a8, roughness: 0.35, metalness: 0.85 });
  const bell = new THREE.MeshStandardMaterial({ map: bellTex(), roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide });
  const heat = new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.9 });
  const grid = new THREE.MeshStandardMaterial({ map: gridTex(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
  const buckets = new Map(); const put = (mat, g) => { if (!buckets.has(mat)) buckets.set(mat, []); buckets.get(mat).push(ni(g)); };
  const pm = { outer: plumeMat(false), core: plumeMat(true) }; const plumes = []; const legs = []; const gfins = []; let boosters = null; let eye, look = -0.08, ckType = null; let sat = null;
  if (!big) { // ---- Sky Hopper: one-engine booster, crew capsule and launch escape tower (17.6 m)
    const R = 0.86;
    const skin = new THREE.MeshStandardMaterial({ map: skinTex({ seed: 5, seam: 160, roll: [[0.04, 0.13], [0.86, 0.93]], soot: 0.12, text: [[0.375, 0.52, 64, 'ALL DRIVE', '#16233f'], [0.875, 0.52, 64, 'ALL DRIVE', '#16233f']], patch: [0.125, 0.72] }), roughness: 0.42, metalness: 0.05 });
    const capT = new THREE.MeshStandardMaterial({ map: skinTex({ seed: 9, h: 512, seam: 96, windows: [[0.5, 0.56, 96, 130], [0.3, 0.55, 56, 80], [0.7, 0.55, 56, 80]], text: [[0.0, 0.45, 34, 'HOPPER-1', '#16233f'], [1.0, 0.45, 34, 'HOPPER-1', '#16233f']] }), roughness: 0.4 });
    put(bell, lathe(bellPts(0.2, 0.56, 1.45, 0.0)));
    put(dark, cyl(0.24, 0.3, 1.45, 1.75, 24)); // turbopump section
    put(dark, cyl(1.02, R, 1.2, 2.1)); // aft skirt (flared)
    put(dark, new THREE.RingGeometry(0.3, 1.02, 48).rotateX(Math.PI / 2).translate(0, 1.2, 0));
    const tank = cyl(R, R, 2.1, 11.2, 64); put(skin, tank);
    put(paint, cyl(R + 0.01, R + 0.01, 10.6, 11.2, 64)); // painted band under the interstage
    put(dark, cyl(R, R, 11.2, 11.8, 64)); // interstage
    put(heat, cyl(R, R * 0.98, 11.8, 12.0, 64)); // heat shield edge
    if (!spec.sat) {
    const cap = new THREE.CylinderGeometry(0.42, R * 0.98, 2.7, 64, 1, true); cap.rotateY(Math.PI); cap.translate(0, 13.35, 0); put(capT, cap); // main window (u = 0.5) faces +z
    put(dark, cyl(0.42, 0.34, 14.7, 15.0, 32)); // docking ring
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const b = new THREE.BoxGeometry(0.12, 0.2, 0.12); b.translate(Math.cos(a) * 0.72, 13.0, Math.sin(a) * 0.72); put(dark, b); } // RCS quads
    // launch escape tower
    const tw = []; const tb = 15.0, tt = 16.5; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const p0 = V(Math.cos(a) * 0.3, tb, Math.sin(a) * 0.3), p1 = V(Math.cos(a) * 0.12, tt, Math.sin(a) * 0.12); lattice(p0, p1, 0.025, steel, tw); const a2 = (i + 1) / 4 * Math.PI * 2 + Math.PI / 4; lattice(p0, V(Math.cos(a2) * 0.21, (tb + tt) / 2, Math.sin(a2) * 0.21), 0.015, steel, tw); }
    for (const g of tw) put(steel, g); put(paint, cyl(0.16, 0.16, 16.5, 17.2, 24)); put(paint, lathe(ogive(0.16, 0.4, 17.2, 8), 24)); put(dark, cyl(0.17, 0.17, 16.45, 16.6, 24));
    } else sat = satelliteRig(body, put, dark, steel, R);
    // four swept fins
    for (let i = 0; i < 4; i++) { const g = fin(R - 0.05, 1.0, 3.8, 1.05, -0.35, 0.07); g.rotateY(-i * Math.PI / 2); put(paint, g); }
    // grid fins at the top of the booster (deploy for the descent)
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const p = new THREE.Group(); p.position.set(Math.cos(a) * R, 10.9, Math.sin(a) * R); p.rotation.y = -a; body.add(p); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.65), grid); f.rotation.y = Math.PI / 2; f.position.set(0.02, 0, 0); p.add(f); gfins.push(p); }
    // landing legs: folded up along the body, swing down and out to stand on
    const legM = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.5, metalness: 0.3 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; const pv = new THREE.Group(); pv.position.set(Math.cos(a) * (R + 0.08), 3.0, Math.sin(a) * (R + 0.08)); pv.rotation.y = -a; body.add(pv); const arm = new THREE.Group(); pv.add(arm);
      const L = 3.5; const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, L, 0.26).translate(0, L / 2, 0), legM); arm.add(leg); const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.1, 12).translate(0, L, 0), steel); arm.add(foot); legs.push({ arm, max: 2.66 }); }
    plumes.push(makePlume(0.5, 14, body, V(0, 0.05, 0), pm));
    eye = spec.sat ? V(0, 11.0, R + 0.45) : V(0, 13.2, 0.46); ckType = spec.sat ? null : 'capsule'; if (spec.sat) look = -1.1; // the satellite rocket has a camera on the side looking down
  } else { // ---- Titan Heavy: core + two side boosters, 27 engines, second stage and payload fairing (66 m)
    const R = 2.4, RB = 1.9, BX = 4.55;
    const skin = new THREE.MeshStandardMaterial({ map: skinTex({ seed: 7, seam: 110, soot: 0.1, text: [[0.375, 0.55, 150, 'ALL DRIVE', '#16233f'], [0.875, 0.55, 150, 'TITAN', '#16233f']], patch: [0.125, 0.86] }), roughness: 0.45 });
    const skinB = new THREE.MeshStandardMaterial({ map: skinTex({ seed: 8, seam: 120, soot: 0.14, text: [[0.375, 0.5, 120, 'ALL DRIVE', '#16233f']] }), roughness: 0.45 });
    const skin2 = new THREE.MeshStandardMaterial({ map: skinTex({ seed: 11, h: 1024, seam: 128, text: [[0.875, 0.5, 90, 'TITAN', '#16233f']] }), roughness: 0.45 });
    const fair = new THREE.MeshStandardMaterial({ map: skinTex({ seed: 13, h: 1024, seam: 256, patch: [0.375, 0.45] }), roughness: 0.4 });
    // core stage
    put(dark, cyl(R + 0.15, R, 2.2, 4.2)); put(dark, new THREE.CircleGeometry(R + 0.15, 48).rotateX(Math.PI / 2).translate(0, 2.2, 0));
    put(skin, cyl(R, R, 4.2, 43, 64)); put(dark, cyl(R, R, 43, 47.5, 64)); // interstage
    put(skin2, cyl(R, R, 47.5, 56, 64)); put(paint, cyl(R + 0.01, R + 0.01, 55.4, 56, 64));
    put(fair, cyl(R + 0.1, R + 0.1, 56, 58.5, 64)); put(fair, lathe(ogive(R + 0.1, 8, 58.5, 22), 64)); put(dark, cyl(R + 0.12, R + 0.12, 55.9, 56.15, 64));
    // core engines: octaweb of 8 + centre
    const eng = (x, z, s, mat) => { const g = lathe(bellPts(0.26 * s, 0.58 * s, 1.9 * s, 0.3), 24); g.translate(x, 0, z); put(mat, g); };
    eng(0, 0, 1, bell); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; eng(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 1, bell); }
    // side boosters
    boosters = new THREE.Group(); body.add(boosters); const bk = new Map(); const putB = (mat, g) => { if (!bk.has(mat)) bk.set(mat, []); bk.get(mat).push(ni(g)); };
    for (const s of [1, -1]) {
      const T = (g) => g.translate(s * BX, 0, 0);
      putB(dark, T(cyl(RB + 0.12, RB, 2.2, 4.0, 48))); putB(dark, T(new THREE.CircleGeometry(RB + 0.12, 40).rotateX(Math.PI / 2).translate(0, 2.2, 0)));
      putB(skinB, T(cyl(RB, RB, 4.0, 43.5, 48))); putB(paint, T(lathe(ogive(RB, 5.4, 43.5, 16), 48))); putB(dark, T(cyl(RB + 0.01, RB + 0.01, 41.6, 42.2, 48)));
      for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI * 2, rr = i === 8 ? 0 : 1.12; const g = lathe(bellPts(0.2, 0.46, 1.6, 0.4), 20); g.translate(s * BX + Math.cos(a) * rr, 0, Math.sin(a) * rr); putB(bell, g); }
      for (const y of [8, 38]) { const st = new THREE.CylinderGeometry(0.16, 0.16, BX - R - RB + 0.4, 10); st.rotateZ(Math.PI / 2); st.translate(s * (R + (BX - R - RB) / 2), y, 0); putB(steel, st); } // attach struts
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const p = new THREE.Group(); p.position.set(s * BX + Math.cos(a) * RB, 41.0, Math.sin(a) * RB); p.rotation.y = -a; boosters.add(p); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), grid); f.rotation.y = Math.PI / 2; p.add(f); }
      plumes.push({ ...makePlume(1.75, 46, boosters, V(s * BX, 0.4, 0), pm), booster: true });
    }
    for (const [m, list] of bk) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = true; boosters.add(mesh); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const p = new THREE.Group(); p.position.set(Math.cos(a) * R, 41.5, Math.sin(a) * R); p.rotation.y = -a; body.add(p); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.4), grid); f.rotation.y = Math.PI / 2; p.add(f); gfins.push(p); }
    const legM = new THREE.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.5, metalness: 0.3 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const pv = new THREE.Group(); pv.position.set(Math.cos(a) * (R + 0.15), 6.5, Math.sin(a) * (R + 0.15)); pv.rotation.y = -a; body.add(pv); const arm = new THREE.Group(); pv.add(arm);
      const L = 8.2; arm.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, L, 0.7).translate(0, L / 2, 0), legM)); arm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.2, 14).translate(0, L, 0), steel)); legs.push({ arm, max: 2.6 }); }
    plumes.push(makePlume(2.4, 60, body, V(0, 0.35, 0), pm));
    eye = V(0, 50.5, R + 0.55); look = -1.25; ckType = null; // a camera on the second stage looking down the rocket
  }
  for (const [m, list] of buckets) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.castShadow = true; mesh.receiveShadow = true; body.add(mesh); }
  const light = new THREE.PointLight(0xffa860, 0, big ? 260 : 90, 1.6); light.position.set(0, -4, 0); root.add(light);
  const ck = ckType ? buildCockpit(ckType, eye) : null; if (ck) root.add(ck.group);
  let ign = 0, legK = 0, finK = 0, t = 0; const tmp = V();
  const extra = { rocket: spec.rocket, plumes, rocketLight: light,
    satGone: false,
    releaseSat(v) { if (!sat || this.satGone) return false; sat.release(root, v); this.satGone = true; return true; },
    repair() { if (sat) { sat.attach(); this.satGone = false; } },
    inter: Object.assign(interStub(eye, { accent: new THREE.MeshStandardMaterial({ emissive: 0x40c8ff }) }), { lookPitch: look }),
    animate(v, dt, fp) {
      root.position.set(v.x, v.y, v.z); const q = v.q || [0, 0, 0, 1]; root.quaternion.set(q[0], q[1], q[2], q[3]); t += dt || 0.016;
      const thr = clamp(v.thr ?? v.throttle ?? 0, 0, 1); ign += ((thr > 0.02 ? thr : 0) - ign) * clamp((dt || 0.016) * 6, 0, 1);
      const vac = v.vac ? 1 : 0, alt = v.alt || 0; const ex = vac ? 3.2 : clamp(1 + alt / 900, 1, 2.6); // the plume balloons as the air thins
      for (const p of plumes) { p.g.visible = ign > 0.01 && !(p.booster && v.stage >= 2); const len = (0.55 + 0.45 * ign) * (vac ? 1.3 : 1); p.outer.scale.set(ex, len, ex); p.outer.position.y = -p.len * len / 2; p.core.scale.set(1, 0.7 + 0.3 * ign, 1);
        p.sp.material.opacity = ign; p.sp.scale.setScalar(p.len * 0.13 * (0.8 + 0.4 * ign) * (1 + Math.random() * 0.12)); }
      pm.outer.uniforms.uT.value = pm.core.uniforms.uT.value = t; pm.outer.uniforms.uThr.value = ign * (vac ? 0.55 : 1) * (0.92 + Math.random() * 0.08); pm.core.uniforms.uThr.value = ign * (0.9 + Math.random() * 0.1);
      pm.outer.uniforms.uDia.value = vac ? 0 : 0.25 * (1 - smooth(200, 1200, alt));
      light.intensity = ign * (big ? 900 : 260) * (0.85 + Math.random() * 0.3); light.visible = ign > 0.02;
      const legT = v.legs ?? 0; legK += (legT - legK) * clamp((dt || 0.016) * 1.4, 0, 1); for (const L of legs) L.arm.rotation.z = -L.max * legK;
      const finT = v.fins ?? 0; finK += (finT - finK) * clamp((dt || 0.016) * 2, 0, 1); for (const f of gfins) f.rotation.z = -finK * 1.45;
      if (boosters) boosters.visible = !(v.stage >= 2);
      if (ck) ck.update(v, fp, dt || 0.016); if (sat) sat.tick(v, dt || 0.016); void tmp;
    } };
  return finishRocket(spec, root, body, paint, extra);
}
// ------------------------------------------------------------------ the satellite on top of the satellite rocket
function goldTex() { const c = canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#c99a2e'; g.fillRect(0, 0, 256, 256); const r = rng(21);
  for (let i = 0; i < 260; i++) { const x = r() * 256, y = r() * 256, w = 10 + r() * 60, h = 6 + r() * 40; const v = r(); g.fillStyle = v < 0.5 ? `rgba(255,226,140,${0.2 + r() * 0.4})` : `rgba(110,70,10,${0.15 + r() * 0.35})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h * 0.3); g.lineTo(x + w * 0.7, y + h); g.lineTo(x - w * 0.2, y + h * 0.7); g.closePath(); g.fill(); } // crinkled foil
  const t = texOf(c); t.repeat.x = 1; return t; }
function panelTex() { const c = canvas(128, 256), g = c.getContext('2d'); g.fillStyle = '#0d1a3a'; g.fillRect(0, 0, 128, 256); for (let y = 0; y < 256; y += 16) for (let x = 0; x < 128; x += 16) { g.fillStyle = `rgb(${18 + (x * 3 + y) % 14},${40 + (x + y * 2) % 18},${96 + (x * 5 + y) % 30})`; g.fillRect(x + 1, y + 1, 14, 14); } g.fillStyle = '#c9ccd2'; g.fillRect(0, 0, 128, 2); g.fillRect(0, 254, 128, 2); g.fillRect(63, 0, 2, 256); const t = texOf(c); t.repeat.x = 1; return t; }
function satelliteRig(body, put, dark, steel, R) {
  put(dark, cyl(R * 0.98, 0.62, 12.0, 12.55, 48)); put(steel, cyl(0.62, 0.62, 12.55, 12.62, 32)); // payload adapter
  const gold = new THREE.MeshStandardMaterial({ map: goldTex(), roughness: 0.32, metalness: 0.85 }), white = new THREE.MeshStandardMaterial({ color: 0xe8e8e6, roughness: 0.5 });
  const pm = new THREE.MeshStandardMaterial({ map: panelTex(), roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide });
  const g = new THREE.Group(); g.position.set(0, 12.62, 0); body.add(g); const home = { p: g.position.clone(), q: g.quaternion.clone() };
  const bus = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.6, 1.3), gold); bus.position.y = 0.8; bus.castShadow = true; g.add(bus);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.06, 1.34), white); top.position.y = 1.62; g.add(top);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 8, 0, Math.PI * 2, 0, 0.75), white); dish.material.side = THREE.DoubleSide; dish.rotation.x = Math.PI; dish.position.y = 2.25; g.add(dish); const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), steel); feed.position.y = 2.05; g.add(feed);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), steel); mast.position.y = 1.9; g.add(mast);
  for (const [x, z] of [[0.55, 0.55], [-0.55, 0.55], [0.55, -0.55], [-0.55, -0.55]]) { const th = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 8), steel); th.position.set(x, 0.05, z); th.rotation.x = Math.PI; g.add(th); } // thrusters
  const sens = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 12), dark); sens.rotation.x = Math.PI / 2; sens.position.set(0.35, 1.2, 0.72); g.add(sens);
  // two solar wings: folded flat against the sides for launch, they swing out and unfold in orbit
  const wings = []; for (const sx of [1, -1]) { const w = new THREE.Group(); w.position.set(sx * 0.66, 0.85, 0); g.add(w); const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.05), steel); yoke.position.x = sx * 0.2; w.add(yoke);
    const leaves = []; for (let i = 0; i < 3; i++) { const p = new THREE.Group(); p.position.x = sx * (0.4 + i * 1.12); w.add(p); const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 1.2), pm); m.position.x = sx * 0.55; p.add(m); leaves.push(p); }
    wings.push({ w, leaves, sx }); }
  let k = 0, free = null; const fold = (u) => { for (const { w, leaves, sx } of wings) { w.rotation.z = sx * (1 - u) * Math.PI / 2; leaves.forEach((p, i) => { p.position.x = sx * lerp(0.4 + i * 0.04, 0.4 + i * 1.12, u); p.visible = i === 0 || u > 0.05; }); w.rotation.x = u * 0.0; } };
  fold(0);
  return {
    release(root, v) { g.updateMatrixWorld(true); const scene = root.parent; if (!scene) return; const p = g.getWorldPosition(V()), q = g.getWorldQuaternion(new THREE.Quaternion()); body.remove(g); scene.add(g); g.position.copy(p); g.quaternion.copy(q);
      const n = V(0, 1, 0).applyQuaternion(root.quaternion); free = { vx: (v.vx || 0) + n.x * 2.2, vy: (v.vy || 0) + n.y * 2.2, vz: (v.vz || 0) + n.z * 2.2, spin: V(0.05, 0.12, 0.03), t: 0, x0: v.x, z0: v.z }; },
    attach() { if (!free) return; g.parent && g.parent.remove(g); body.add(g); g.position.copy(home.p); g.quaternion.copy(home.q); free = null; k = 0; fold(0); },
    tick(v, dt) { if (!free) return; free.t += dt; free.vy -= (v.gNow ?? 0) * dt; g.position.x += free.vx * dt; g.position.y += free.vy * dt; g.position.z += free.vz * dt; g.rotateX(free.spin.x * dt); g.rotateY(free.spin.y * dt); g.rotateZ(free.spin.z * dt);
      if (free.t > 1.2) { k = Math.min(1, k + dt * 0.45); fold(k * k * (3 - 2 * k)); }
      if (Math.hypot(v.x - g.position.x, v.z - g.position.z) > 25000 || free.t > 240 || (!v.inSpace && free.t > 40)) { g.visible = false; } else g.visible = true; } };
}
function finishRocket(spec, root, body, paint, extra) {
  const S = spec.shape;
  return Object.assign({ spec, root, body, paint, glassParts: [], lampGroups: [], lamps: { head: [], tail: [], rev: [] }, deformables: [], special: {}, kind: spec.kind, glass: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.4 }),
    wheels: [[S.zf, true, 1], [S.zf, true, -1], [S.zr, false, 1], [S.zr, false, -1]].map(([z, f, s]) => ({ x: s * S.track / 2, z, front: f, s, misalign: 0, flip: 1 })),
    dims: { L: S.L, W: S.W, wr: S.wr, zf: S.zf, zr: S.zr, track: S.track, H: S.H }, damage: { front: 0, rear: 0, left: 0, right: 0, total: 0 },
    setPaint(hex) { paint.color.set(hex); }, deformAt() { return 0; }, repair() { } }, extra);
}

// ------------------------------------------------------------------ physics
const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tm = new THREE.Matrix4(), tv = V(), tv2 = V(), tv3 = V(), UP = V(0, 1, 0);
export class Rocket extends Plane {
  constructor(spec, model) { super(spec, model); this.isRocket = true; }
  reset(x, g, z, yaw) {
    super.reset(x, g, z, yaw);
    Object.assign(this, { auto: null, autoLand: false, hdg: yaw, landed: true, padStart: true, legs: 0, fins: 0, stage: this.stage || 1, flight: 0, maxAlt: 0, sent: false, vac: false, gimbal: 0, quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw), wv: V(), retro: false, splash: false });
    this.syncQ();
  }
  syncQ() { const q = this.quat; this.q = [q.x, q.y, q.z, q.w]; }
  nose(out) { return out.set(0, 1, 0).applyQuaternion(this.quat); }
  update(dt, inp, map) {
    this.events.length = 0; const sp = this.spec; const space = !!map.space; this.vac = !!map.vacuum; this.inSpace = space; this.gNow = space ? 0 : (map.gravity ?? G0);
    this.joyX = lerp(this.joyX, inp.joyX || 0, 1 - Math.exp(-dt * 6)); this.joyY = lerp(this.joyY, inp.joyY || 0, 1 - Math.exp(-dt * 6));
    if (inp.up) this.throttle = Math.min(1, this.throttle + dt * 0.75); if (inp.down) this.throttle = Math.max(0, this.throttle - dt * 0.9);
    this.retro = space && !!inp.down && this.throttle <= 0.001;
    const touched = Math.abs(inp.joyX || 0) > 0.25 || Math.abs(inp.joyY || 0) > 0.25; // the player taking over cancels the autopilots
    if (this.auto && (touched || !space)) this.auto = null; if (this.alHold && !touched && !inp.up && !inp.down) this.alHold = false; /* controls still held from the flight don't count: only a fresh touch takes over */ if (this.autoLand && (space || (!this.alHold && (touched || inp.up || inp.down)))) this.autoLand = false;
    if (this.wreck) { this.throttle = this.thr = 0; this.vx = this.vy = this.vz = 0; this.speed = this.kmh = this.vLong = 0; this.rpm = 0; this.boost = 0; this.alt = 0; this.airborne = false; this.onGround = true; this.euler(); return; }
    const g = space ? 0 : (map.gravity ?? G0); const gRef = space ? G0 : Math.max(g, 6); // engines stay strong on light worlds, so you can stop in time
    if (this.autoLand && !this.landed) this.landAuto(g, gRef);
    const thrA = this.throttle * (sp.twr || 2) * gRef;
    const n = Math.max(1, Math.round(dt / (1 / 120))); const h = dt / n;
    for (let i = 0; i < n && !this.wreck; i++) this.step(h, map, space, g, thrA);
    this.thr = this.throttle; this.boost = this.throttle; this.rpm = this.throttle * 100; this.speed = Math.hypot(this.vx, this.vy, this.vz); this.kmh = this.speed * 3.6; this.vLong = this.speed; this.vs = this.vy;
    this.onGround = this.landed; this.airborne = !this.landed; this.syncQ(); this.euler();
    if (!this.landed) this.flight += dt;
    if (!space) { this.maxAlt = Math.max(this.maxAlt, this.alt); this.legs = this.landed ? (this.padStart ? 0 : 1) : this.alt < 160 && this.vy < -1.5 && this.flight > 2 ? 1 : this.alt > 40 ? 0 : this.legs; this.fins = !this.landed && this.vy < -4 && this.flight > 2 ? 1 : 0;
      if (map.exitAlt && this.alt > map.exitAlt && this.vy > 5 && !this.sent) { this.sent = true; this.events.push({ t: 'toSpace' }); } }
    else { this.legs = 0; this.fins = 0; this.alt = map.altOf ? map.altOf(this.x, this.y, this.z) : 0;
      if (!this.sent && map.planets) for (const p of map.planets) { if (this.auto && p.id !== this.auto) continue; const dx = this.x - p.c.x, dy = this.y - p.c.y, dz = this.z - p.c.z; const d = Math.hypot(dx, dy, dz); const radial = (this.vx * dx + this.vy * dy + this.vz * dz) / d;
        if (p.sun) { if (d - p.r < p.cap && radial < 0) { const k = radial / d; this.vx -= dx * k * 1.6; this.vy -= dy * k * 1.6; this.vz -= dz * k * 1.6; } continue; } /* no landing on the Sun: it turns you back */
        if (d - p.r < p.cap && radial < 0) { this.sent = true; this.events.push({ t: 'toPlanet', id: p.id }); break; } } }
  }
  step(h, map, space, g, thrA) {
    const nose = this.nose(tv);
    if (this.landed) { // sitting on the pad / ground: lift off once thrust beats weight
      this.vx = this.vy = this.vz = 0; this.alt = 0; if (thrA > g * 1.02 + 0.2 && !space && !this.holdLaunch) { this.landed = false; this.padStart = false; this.flight = 0; this.events.push({ t: 'liftoff' }); } else { this.settle(h); return; }
    }
    if (space && this.auto && this.flyAuto(h, map)) return;
    // attitude
    if (space) { // rate control: stick pitches / yaws the nose, roll is held
      const right = tv2.set(1, 0, 0).applyQuaternion(this.quat), front = tv3.set(0, 0, 1).applyQuaternion(this.quat);
      const wp = -this.joyY * 0.9, wy = this.joyX * 0.9; /* stick right turns the nose right on screen */ this.wv.x += (wp - this.wv.x) * Math.min(1, h * 4); this.wv.y += (wy - this.wv.y) * Math.min(1, h * 4);
      tq.setFromAxisAngle(right, this.wv.x * h); tq2.setFromAxisAngle(front, this.wv.y * h); this.quat.premultiply(tq).premultiply(tq2).normalize(); void nose;
      { const n = tv2.set(0, 1, 0).applyQuaternion(this.quat), u = tv3.set(0, 0, -1).applyQuaternion(this.quat); if (Math.abs(n.y) < 0.96) { // keep the view level: the rocket slowly rolls so 'up' on screen stays up, which makes steering much easier
          const want = V(0, 1, 0).addScaledVector(n, -n.y).normalize(); const a = Math.atan2(n.dot(V().crossVectors(u, want)), u.dot(want)); tq.setFromAxisAngle(n, a * (1 - Math.exp(-h * 1.6))); this.quat.premultiply(tq).normalize(); } }
      if (map.planets && Math.abs(this.joyX) < 0.08 && Math.abs(this.joyY) < 0.08) { // gentle aim assist: a world close to the nose pulls it the last few degrees
        const n0 = this.nose(tv2.clone()); let best = null, bc = -1; for (const p of map.planets) { tv3.set(p.c.x - this.x, p.c.y - this.y, p.c.z - this.z); const d = tv3.length(); if (d < 1) continue; tv3.multiplyScalar(1 / d); const c = n0.dot(tv3); const cone = Math.cos(Math.min(0.35, Math.asin(Math.min(1, (p.r + p.cap) / d)) + 0.19)); if (c > cone && c > bc) { bc = c; best = tv3.clone(); } }
        if (best) { tq.setFromUnitVectors(n0, best); tq2.identity().slerp(tq, 1 - Math.exp(-h * 0.9)); this.quat.premultiply(tq2).normalize(); } }
    } else { // tilt control: the stick leans the rocket toward / away from the camera, released = it stands up straight
      const sh = Math.sin(this.hdg), ch = Math.cos(this.hdg); const F = tv2.set(sh, 0, ch), Rt = tv3.set(-ch, 0, sh); const lim = 0.62;
      const tU = V(0, 1, 0).addScaledVector(F, Math.tan(clamp(this.joyY, -1, 1) * lim)).addScaledVector(Rt, Math.tan(clamp(this.joyX, -1, 1) * lim)).normalize();
      const Z = F.clone().addScaledVector(tU, -F.dot(tU)).normalize(); const X = new THREE.Vector3().crossVectors(tU, Z); tm.makeBasis(X, tU, Z); tq.setFromRotationMatrix(tm);
      this.quat.slerp(tq, 1 - Math.exp(-h * 1.9)).normalize();
      const vh = Math.hypot(this.vx, this.vz); if (vh > 15) { const want = Math.atan2(this.vx, this.vz); let d = want - this.hdg; d = Math.atan2(Math.sin(d), Math.cos(d)); this.hdg += d * Math.min(1, h * 0.45 * vh / (vh + 40)); }
    }
    // forces
    const n2 = this.nose(tv); let ax = n2.x * thrA, ay = n2.y * thrA - g, az = n2.z * thrA;
    if (space) { const s0 = Math.hypot(this.vx, this.vy, this.vz); const boost = 1 + s0 / 40; ax *= boost; ay *= boost; az *= boost; /* deep space: the faster you go the harder it pulls (warp) */ if (this.retro && s0 > 0.5) { const a = Math.min(Math.max(30, s0 * 0.9), s0 / h); ax -= this.vx / s0 * a; ay -= this.vy / s0 * a; az -= this.vz / s0 * a; } }
    else if (!map.vacuum) { const s = Math.hypot(this.vx, this.vy, this.vz); const k = (map.thin ? 1.2e-5 : 6e-5) * Math.exp(-Math.max(0, this.alt) / 2200); ax -= k * s * this.vx; ay -= k * s * this.vy; az -= k * s * this.vz; }
    this.vx += ax * h; this.vy += ay * h; this.vz += az * h;
    if (space) { const s = Math.hypot(this.vx, this.vy, this.vz); let cap = 150000;
      if (s > 1 && this.throttle > 0.05) { const k = 1 - Math.exp(-h * 1.4 * this.throttle); this.vx += (n2.x * s - this.vx) * k; this.vy += (n2.y * s - this.vy) * k; this.vz += (n2.z * s - this.vz) * k; } // flight assist: the path follows the nose
      if (map.planets && s > 220) for (const p of map.planets) { const dx = p.c.x - this.x, dy = p.c.y - this.y, dz = p.c.z - this.z; const d = Math.hypot(dx, dy, dz); if ((this.vx * dx + this.vy * dy + this.vz * dz) / d < s * 0.3) continue; cap = Math.min(cap, 220 + Math.max(0, d - p.r - p.cap) * 0.9); } // slows down by itself when arriving
      if (s > cap) { const k = cap / s; this.vx *= k; this.vy *= k; this.vz *= k; } }
    this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    if (space) return;
    // ground and sea
    const gy = this.ground(map, this.x, this.z); const foot = this.legs > 0.5 ? 0.55 : 0; this.alt = this.y - gy;
    const wl = map.water ? map.water(this.x, this.z) : null; if (wl !== null && this.y <= wl + 0.3 && gy < wl - 0.3) { this.boom(wl, true); return; }
    if (this.y - foot <= gy) { const tilt = Math.acos(clamp(n2.y, -1, 1)); const s = Math.hypot(this.vx, this.vy, this.vz);
      if (s < 7.5 && tilt < 0.4) { this.y = gy + foot; this.vx = this.vy = this.vz = 0; this.landed = true; this.autoLand = false; this.throttle = 0; if (this.flight > 3) this.events.push({ t: 'rocketland', x: this.x, y: gy, z: this.z, v: s }); this.legs = 1; }
      else this.boom(gy, false); }
  }
  landAuto(g, gRef) { // descend fast, then brake and touch down softly on the legs; drift is cancelled
    const tw = this.spec.twr || 2; const aMax = tw * gRef - g; const alt = Math.max(0, this.alt - 3); const vyT = -Math.max(2.2, Math.min(60, Math.sqrt(2 * aMax * 0.55 * alt)));
    this.throttle = clamp(g / (tw * gRef) + (vyT - this.vy) * 0.16, 0, 1); this.joyX = this.joyY = 0; this.vx *= 0.985; this.vz *= 0.985;
  }
  flyAuto(h, map) { // space autopilot: turn toward the chosen world and cruise there quickly
    const p = map.planets && map.planets.find(q => q.id === this.auto); if (!p) { this.auto = null; return false; }
    const dx = p.c.x - this.x, dy = p.c.y - this.y, dz = p.c.z - this.z; const d = Math.hypot(dx, dy, dz); tv2.set(dx / d, dy / d, dz / d);
    const up = tv3.set(0, 1, 0); const Z = up.addScaledVector(tv2, -up.dot(tv2)); if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1); Z.normalize().negate(); const X = V().crossVectors(tv2, Z); tm.makeBasis(X, tv2, Z); tq.setFromRotationMatrix(tm); this.quat.slerp(tq, 1 - Math.exp(-h * 2.2)).normalize();
    const want = clamp((d - p.r - p.cap) * 0.8, 260, 3200); const k = 1 - Math.exp(-h * 1.6); this.vx += (tv2.x * want - this.vx) * k; this.vy += (tv2.y * want - this.vy) * k; this.vz += (tv2.z * want - this.vz) * k;
    this.throttle = 1; this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h; return true;
  }
  settle(h) { const sh = this.hdg; tq.setFromAxisAngle(UP, sh); this.quat.slerp(tq, 1 - Math.exp(-h * 3)).normalize(); }
  boom(gy, sea) { // crashed: it topples over and burns where it hit
    const s = Math.hypot(this.vx, this.vy, this.vz); this.events.push({ t: 'rocketboom', x: this.x, y: gy, z: this.z, v: s, sea });
    const ax = Math.cos(this.hdg), az = -Math.sin(this.hdg); tq.setFromAxisAngle(V(ax, 0, az).normalize(), sea ? 1.1 : 1.45); tq2.setFromAxisAngle(UP, this.hdg); this.quat.copy(tq).multiply(tq2);
    const R = this.spec.rocket === 'L' ? 2.4 : 0.86; this.y = gy + (sea ? -R * 1.2 : R * 0.6); this.vx = this.vy = this.vz = 0; this.wreck = true; this.wreckSea = sea; this.landed = true; this.throttle = 0; this.syncQ();
  }
  ground(map, x, z) { return super.ground(map, x, z); }
}

// ------------------------------------------------------------------ chase camera: the whole rocket stays in frame; near the ground it looks up at it
const cT = V(), cP = V(), cN = V(), cU = V(), cB = V(), camOff = V(0, 5, -30);
export function rocketCamera(cam, car, v, map, look, snap, dt) {
  const H = car.spec.shape.H, big = car.spec.rocket === 'L'; const q = v.quat || car.root.quaternion; const P0 = cB.set(v.x, v.y, v.z).clone(); cN.set(0, 1, 0).applyQuaternion(q); // physics state, not the (maybe stale) model
  const k = snap ? 1 : 1 - Math.exp(-dt * 5);
  if (map.space) {
    cU.set(0, 0, -1).applyQuaternion(q); const back = H * 1.3 + (big ? 30 : 12);
    cT.copy(P0).addScaledVector(cN, H * 0.6 + (big ? 90 : 45)); // look past the nose: where you are heading sits just above the rocket, not under the HUD
    cP.copy(P0).addScaledVector(cN, -back * 0.5).addScaledVector(cU, H * 0.42 + 5);
    if (look.yaw) { cP.sub(cT).applyAxisAngle(cN, look.yaw).add(cT); } if (look.pitch) { cP.addScaledVector(cU, look.pitch * H); }
    camOff.lerp(cP.sub(P0), k); cam.position.copy(P0).add(camOff); cam.up.lerp(cU, snap ? 1 : 1 - Math.exp(-dt * 3)).normalize(); cam.lookAt(cT); // offset is smoothed, not the position: no lag at speed
  } else {
    const hdg = v.hdg ?? v.yaw; const yaw = hdg + (look.yaw || 0); cB.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    const dist = car.spec.cam[0] + Math.min(v.speed * 0.06, big ? 60 : 24); const climb = smooth(30, 400, v.alt || 0);
    cT.copy(P0).addScaledVector(cN, H * lerp(0.42, 0.5, climb));
    const desc = smooth(-2, -14, v.vy || 0) * smooth(25, 140, v.alt || 0); // coming down to land: rise above it and look down at the pad
    cP.copy(cT).addScaledVector(cB, dist * (1 - 0.25 * desc)).addScaledVector(cN, -H * 0.15 * climb); cP.y += lerp(-H * 0.3, H * 0.15, climb) + desc * (H * 1.6 + 12) + (look.pitch || 0) * H * 0.6;
    camOff.lerp(cP.sub(P0), k); cP.copy(P0).add(camOff); const gy = map.height(cP.x, cP.z) + 1.6; if (cP.y < gy) cP.y = gy;
    cam.position.copy(cP); cam.up.lerp(UP, snap ? 1 : 1 - Math.exp(-dt * 3)).normalize(); cam.lookAt(cT);
  }
  const fov = 58 + Math.min(v.speed * 0.012, 12); if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); }
}

// ------------------------------------------------------------------ exhaust smoke, ground clouds and sparks (uses the game's particle systems)
const nz = V(), ex = V();
export function rocketFx(car, v, map, smoke, sparks, dt) {
  if (!v.isRocket || v.wreck) return 0; const thr = v.thr || 0; if (thr < 0.04) return 0; const big = car.spec.rocket === 'L'; const H = car.spec.shape.H;
  ex.set(0, -1, 0).applyQuaternion(car.root.quaternion); nz.set(0, 0.2, 0); car.root.localToWorld(nz);
  if (map.space) return 0; const vac = !!map.vacuum, alt = v.alt || 0; let shake = 0;
  const reach = (big ? 75 : 28) * thr; // how far down the plume still blasts the ground
  if (alt < reach) { const gy = map.height(nz.x, nz.z); const gx = nz.x + ex.x * alt, gz = nz.z + ex.z * alt; const n = Math.min(14, Math.ceil(dt * (big ? 260 : 120) * thr));
    const col = map.dust || [0.88, 0.87, 0.84]; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = (big ? 18 : 9) + Math.random() * (big ? 30 : 14);
      smoke.spawn(gx + Math.cos(a) * 2, Math.max(gy, map.water ? (map.water(gx, gz) ?? gy) : gy) + 1 + Math.random() * 2, gz + Math.sin(a) * 2, Math.cos(a) * s, 1.5 + Math.random() * (vac ? 1 : 4), Math.sin(a) * s, big ? 9 : 4, big ? 7 : 3.5, vac ? 2.2 : 5 + Math.random() * 3, col[0], col[1], col[2], vac ? 0.4 : 0.55, vac ? 0.2 : 0.55, vac ? map.gravity * 0.3 : 0); }
    shake = (1 - alt / reach) * (big ? 0.5 : 0.3) * thr; }
  if (!vac && alt < 30) { // launch clouds: thick white steam rolling out across the pad, from the first press of the gas (countdown) until the rocket is well up
    const gy = map.height(nz.x, nz.z), k = 1 - alt / 30; const n = Math.min(8, Math.ceil(dt * (big ? 100 : 55) * thr * k));
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = (big ? 10 : 6) + Math.random() * (big ? 18 : 10);
      smoke.spawn(nz.x + Math.cos(a) * 3, gy + 1.2 + Math.random() * 3, nz.z + Math.sin(a) * 3, Math.cos(a) * s, 0.8 + Math.random() * 3.2, Math.sin(a) * s, (big ? 11 : 7) + Math.random() * 4, big ? 10 : 6.5, 6 + Math.random() * 4, 0.95, 0.95, 0.94, 0.62, 0.75, -0.18); }
    shake = Math.max(shake, 0.12 * thr * k); }
  if (!vac && alt < (map.exitAlt || 1500) * 0.95) { const n = Math.min(6, Math.ceil(dt * 30 * thr)); const thin = map.thin ? 0.5 : 1; const sv = Math.hypot(v.vx, v.vy, v.vz);
    for (let i = 0; i < n; i++) { const d = (big ? 30 : 12) + Math.random() * (big ? 25 : 10); smoke.spawn(nz.x + ex.x * d + (Math.random() - 0.5) * 2, nz.y + ex.y * d, nz.z + ex.z * d + (Math.random() - 0.5) * 2, v.vx * 0.15 + (Math.random() - 0.5) * 3, v.vy * 0.15, v.vz * 0.15 + (Math.random() - 0.5) * 3, (big ? 7 : 3) + sv * 0.01, big ? 5 : 2.4, 5 + Math.random() * 3, 0.95, 0.94, 0.92, 0.45 * thin, 0.25, 0); } }
  if (Math.random() < thr * 0.9) sparks.spawn(nz.x + (Math.random() - 0.5), nz.y - 1, nz.z + (Math.random() - 0.5), ex.x * 30 + (Math.random() - 0.5) * 8, ex.y * 30, ex.z * 30 + (Math.random() - 0.5) * 8, big ? 1.4 : 0.7, 0, 0.35, 1, 0.75, 0.4, 1, 0.5, 0);
  return shake;
}
