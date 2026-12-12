import * as THREE from 'three';
import { TEX, clamp, lerp } from './util.js?v=56';
import { shared, rod, canvasScreen, flattenByMaterial, HOOK } from './cars.js?v=56';
import { buildRider, H } from './vehicles2.js?v=56';
const { loft, box, tube, V, emissive, tireGeo, discGeo, finish } = H;
const std = (o) => new THREE.MeshStandardMaterial(o);
const physPaint = (spec, opt, o = {}) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.paint || spec.paints[0]), metalness: spec.metal ?? 0.3, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.08, ...o });
const glassM = () => new THREE.MeshPhysicalMaterial({ color: 0x1b2836, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
function interStub(eye, extra = {}) { if (extra.steer && extra.steer.userData.drv && !extra.driver) extra.driver = extra.steer.userData.drv; return Object.assign({ group: new THREE.Group(), steer: new THREE.Group(), cluster: canvasScreen(512, 200), screen: canvasScreen(64, 64), eye, mirrorMat: new THREE.MeshBasicMaterial(), mirrorMesh: new THREE.Object3D(), mirrorPos: V(0, 0, 0), accent: std({ emissive: 0xffb020 }), noMirror: true, hideInFP: [] }, extra); }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
let TRACK = null; function trackTex() { if (TRACK) return TRACK; TRACK = canvasTex(64, 256, (x, w, h) => { x.fillStyle = '#1c1d1f'; x.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const g = x.createLinearGradient(0, i * 16, 0, i * 16 + 16); g.addColorStop(0, '#45484d'); g.addColorStop(0.5, '#2a2c30'); g.addColorStop(1, '#111214'); x.fillStyle = g; x.fillRect(0, i * 16 + 2, w, 12); x.fillStyle = '#5c6067'; x.fillRect(w * 0.42, i * 16 + 4, w * 0.16, 8); } }); return TRACK; }
const LIGHT = (col = 0xfff4e0, i = 1.2) => emissive(col, i);

// ------------------------------------------------------------------ specs
const diesel = { type: 'diesel', cyl: 6, rough: 0.7, formant: 0.45, turbo: 0.55, pops: 0, sc: 0 };
export const EXTRA3 = [
  { id: 'excavator', v4: true, cat: '공사', kind: 'truck', tracked: true, badge: 'X', name: '파워 굴착기', cls: '굴착기 (포크레인)', engine: '6.7L 디젤', hp: 160, torque: 900, mass: 21000, drive: '궤도', top: 11, z100: 99,
    desc: '무한궤도로 어디든 가요. 경적 버튼을 누르면 땅을 파요', gears: [1], final: 34, redline: 2100, idle: 800, grip: 1.25, cgz: 0, hcg: 1.1, curve: 'turbo', maxSteer: 0.2, susp: { sag: 0.05, travel: 0.08 },
    sound: { ...diesel, rough: 0.85 }, action: ['굴착 시작', '굴착 멈춤'], paints: ['#f2b400', '#ff7a00', '#e8e8e8', '#2f6fd1'], metal: 0.3,
    shape: { L: 4.6, W: 2.9, wr: 0.45, ww: 0.6, zf: 1.6, zr: -1.6, track: 2.3, clear: 0.45, H: 3.1 }, style: { hlY: 2.4, tlY: 1.6 }, inter: { accent: 0xffb020 } },
  { id: 'mixer', v4: true, cat: '공사', kind: 'truck', badge: 'M', name: '레미콘 믹서', cls: '콘크리트 믹서 트럭', engine: '12.7L 직렬6 디젤', hp: 420, torque: 2100, mass: 22000, drive: 'RWD', top: 95, z100: 40,
    desc: '천천히 돌아가는 드럼에 콘크리트를 싣고 달리는 트럭', gears: [9.5, 6.8, 4.9, 3.6, 2.6, 1.9, 1.4, 1.0], final: 4.3, redline: 2300, idle: 600, grip: 0.92, cgz: -0.4, hcg: 1.7, curve: 'turbo', governor: 95, maxSteer: 0.55, susp: { sag: 0.12, travel: 0.17 },
    sound: diesel, airbrake: true, paints: ['#e8e8e8', '#2f6fd1', '#d23a2a', '#f2b400', '#2e7d32'], metal: 0.35,
    shape: { L: 8.8, W: 2.5, wr: 0.55, ww: 0.32, zf: 2.9, zr: -2.6, track: 2.05, clear: 0.35, H: 3.8 }, style: { hlY: 1.15, tlY: 1.1 }, inter: { accent: 0xffb020 } },
  { id: 'semi', v4: true, cat: '운반', kind: 'truck', cam: [23, 7.6], badge: 'T', name: '하이웨이 트레일러', cls: '컨테이너 트레일러 트럭', engine: '15L 직렬6 디젤', hp: 540, torque: 2600, mass: 24000, drive: 'RWD', top: 110, z100: 38,
    desc: '40피트 컨테이너를 끄는 대형 트레일러. 꺾이며 따라오는 트레일러', gears: [12, 9, 6.6, 4.9, 3.6, 2.7, 2.0, 1.5, 1.15, 0.86], final: 3.4, redline: 2200, idle: 600, grip: 0.95, cgz: -0.2, hcg: 1.4, curve: 'turbo', governor: 110, maxSteer: 0.6, susp: { sag: 0.12, travel: 0.16 },
    sound: { ...diesel, formant: 0.4 }, airbrake: true, paints: ['#c8102e', '#1b3a6b', '#e8e8e8', '#121314', '#2e7d32', '#e07a2f'], metal: 0.45,
    shape: { L: 7.2, W: 2.5, wr: 0.53, ww: 0.32, zf: 2.6, zr: -1.9, track: 2.05, clear: 0.33, H: 3.9 }, style: { hlY: 1.1, tlY: 1.0 }, inter: { accent: 0x40c8ff } },
  { id: 'forklift', v4: true, cat: '운반', kind: 'truck', rearSteer: true, badge: 'F', name: '리프트 마스터', cls: '지게차', engine: '전기 모터 24kW', hp: 32, torque: 200, mass: 4200, governor: 20, drive: 'FWD', top: 20, z100: 99, ev: true,
    desc: '뒷바퀴로 꺾는 지게차. 경적 버튼을 누르면 포크가 올라가요', gears: [1], final: 14, redline: 4500, idle: 0, grip: 1.0, cgz: -0.3, hcg: 0.7, curve: 'na', maxSteer: 0.85, susp: { sag: 0.03, travel: 0.04 },
    sound: { type: 'ev' }, action: ['포크 올리는 중', '포크 내리는 중'], paints: ['#f2b400', '#d23a2a', '#2f6fd1', '#2e7d32'], metal: 0.3,
    shape: { L: 3.4, W: 1.2, wr: 0.32, ww: 0.24, zf: 0.75, zr: -0.75, track: 0.98, clear: 0.12, H: 2.2 }, style: { hlY: 2.05, tlY: 0.9 }, inter: { accent: 0xffb020 } },
  { id: 'firetruck', v4: true, cat: '공공', kind: 'truck', badge: 'F', name: '119 소방차', cls: '사다리 소방차', engine: '11L 직렬6 디젤', hp: 480, torque: 2200, mass: 19000, drive: 'RWD', top: 110, z100: 34,
    desc: '사다리와 경광등을 단 소방차. 경적 버튼으로 사이렌', gears: [9.5, 6.8, 4.9, 3.6, 2.6, 1.9, 1.4, 1.0], final: 4.0, redline: 2300, idle: 600, grip: 0.95, cgz: -0.3, hcg: 1.5, curve: 'turbo', governor: 110, maxSteer: 0.6, susp: { sag: 0.12, travel: 0.16 },
    sound: diesel, siren: true, airbrake: true, paints: ['#c8102e', '#e8581c'], metal: 0.4,
    shape: { L: 9.2, W: 2.5, wr: 0.55, ww: 0.32, zf: 3.1, zr: -2.4, track: 2.05, clear: 0.35, H: 3.6 }, style: { hlY: 1.0, tlY: 1.0 }, inter: { accent: 0xff3030 } },
  { id: 'garbage', v4: true, cat: '공공', kind: 'truck', badge: 'G', name: '클린 시티', cls: '쓰레기 수거차', engine: '7.7L 직렬6 디젤', hp: 300, torque: 1100, mass: 15000, drive: 'RWD', top: 90, z100: 30,
    desc: '뒤쪽 투입구로 쓰레기를 꾹꾹 눌러 담는 청소차', gears: [6.5, 4.2, 2.8, 1.9, 1.35, 1.0], final: 4.5, redline: 2400, idle: 600, grip: 0.92, cgz: -0.3, hcg: 1.45, curve: 'turbo', governor: 90, maxSteer: 0.6, susp: { sag: 0.12, travel: 0.16 },
    sound: diesel, airbrake: true, paints: ['#2e8b3a', '#f2f2f2', '#1f6fd1', '#f2b400'], metal: 0.3,
    shape: { L: 8.0, W: 2.5, wr: 0.52, ww: 0.32, zf: 2.6, zr: -2.2, track: 2.05, clear: 0.33, H: 3.5 }, style: { hlY: 1.1, tlY: 1.0 }, inter: { accent: 0x40ff80 } },
  { id: 'tractor', v4: true, cat: '특수', kind: 'truck', badge: 'T', name: '그린 팜 트랙터', cls: '농업용 트랙터', engine: '4.5L 직렬4 디젤', hp: 125, torque: 520, mass: 4800, drive: 'AWD', top: 40, z100: 99, governor: 40,
    desc: '커다란 뒷바퀴로 밭도 언덕도 거뜬한 트랙터', gears: [7, 5, 3.5, 2.5], final: 7.5, redline: 2400, idle: 800, grip: 1.15, cgz: -0.2, hcg: 1.0, curve: 'turbo', maxSteer: 0.6, susp: { sag: 0.06, travel: 0.1 },
    sound: { type: 'diesel', cyl: 4, rough: 0.8, formant: 0.55, turbo: 0.2, pops: 0, sc: 0 }, paints: ['#2e8b3a', '#c8102e', '#1f5fb0', '#f2b400'], metal: 0.2,
    shape: { L: 4.3, W: 2.25, wr: 0.85, ww: 0.5, zf: 1.35, zr: -0.95, track: 1.75, clear: 0.45, H: 2.95 }, style: { hlY: 1.6, tlY: 1.4 }, inter: { accent: 0xffb020 } },
  { id: 'atv', v4: true, cat: '특수', kind: 'kart', badge: 'Q', name: '머드 쿼드', cls: 'ATV 사륜 바이크', engine: '450cc 단기통', hp: 45, torque: 42, mass: 300, drive: 'AWD', top: 100, z100: 6.5,
    desc: '울퉁불퉁 흙길도 신나게 달리는 네 바퀴 오토바이', gears: [2.6, 1.8, 1.4, 1.15, 0.95], final: 10.5, redline: 9000, idle: 1500, grip: 1.15, cgz: 0, hcg: 0.55, curve: 'na', maxSteer: 0.55, susp: { sag: 0.06, travel: 0.12 },
    sound: { type: 'i4', cyl: 1, rough: 0.5, formant: 2.0, turbo: 0, pops: 0.4, sc: 0, bike: true }, paints: ['#ff6a00', '#2e8b3a', '#1f5fb0', '#d40d1f', '#f5d90a', '#e8e8e8'], metal: 0.2,
    shape: { L: 2.1, W: 1.2, wr: 0.3, ww: 0.24, zf: 0.62, zr: -0.6, track: 1.0, clear: 0.28, H: 1.25 }, style: { hlY: 0.8, tlY: 0.75 }, inter: { accent: 0xff6a00 } },
  { id: 'speedboat', v4: true, cat: '바다', kind: 'boat', badge: 'B', name: '오션 러너', cls: '스피드 보트', engine: '트윈 300마력 선외기', hp: 600, torque: 0, mass: 2400, drive: '프로펠러', top: 95, z100: '—',
    desc: '물 위를 미끄러지는 스피드 보트. 바다·강·호수가 있는 맵에서 출발', gears: [1], final: 1, redline: 6000, idle: 800, grip: 1, cgz: 0, hcg: 0.6, curve: 'na', thrust: 16000,
    sound: { type: 'v8', cyl: 8, rough: 0.3, formant: 0.8, turbo: 0, pops: 0.1, sc: 0 }, paints: ['#f4f4f4', '#1b3a6b', '#c8102e', '#121314', '#f2b400'], metal: 0.2,
    shape: { L: 7.4, W: 2.5, wr: 0.78, ww: 0.1, zf: 2, zr: -2, track: 2, clear: 0, H: 2.1 }, float: [0.32, 0.5], draft: 0.7, style: { hlY: 1.4, tlY: 1.2 }, inter: { accent: 0x40c8ff } },
  { id: 'jetski', v4: true, cat: '바다', kind: 'boat', badge: 'J', name: '웨이브 제트', cls: '수상 오토바이', engine: '1.8L 3기통 슈퍼차저', hp: 300, torque: 0, mass: 480, drive: '워터젯', top: 105, z100: '—',
    desc: '파도를 타고 튀어 오르는 수상 오토바이. 물이 있는 맵에서 출발', gears: [1], final: 1, redline: 8000, idle: 1500, grip: 1, cgz: 0, hcg: 0.5, curve: 'na', thrust: 5200, jet: true,
    sound: { type: 'i4', cyl: 3, rough: 0.35, formant: 1.4, turbo: 0, pops: 0.2, sc: 0.4 }, paints: ['#18c964', '#1f8fff', '#ff6a00', '#d40d1f', '#f5d90a'], metal: 0.2,
    shape: { L: 3.3, W: 1.2, wr: 0.45, ww: 0.1, zf: 1, zr: -1, track: 1, clear: 0, H: 1.3 }, float: [0.18, 0.3], draft: 0.45, style: { hlY: 0.9, tlY: 0.8 }, inter: { accent: 0x18c964 } },
  { id: 'submarine', v4: true, cat: '바다', kind: 'sub', badge: 'U', name: '딥 블루', cls: '탐사 잠수정', engine: '전기 추진기 4기', hp: 80, torque: 0, mass: 9000, drive: '스러스터', top: 28, z100: '—',
    desc: '앞이 둥근 유리창으로 된 탐사 잠수정. 상승·하강으로 물속을 다녀요', gears: [1], final: 1, redline: 100, idle: 0, grip: 1, cgz: 0, hcg: 1, curve: 'na', ev: true,
    sound: { type: 'ev' }, surfaceY: 1.6, paints: ['#f2b400', '#ff6a00', '#e8e8e8', '#2b2d31'], metal: 0.3,
    shape: { L: 6.2, W: 2.6, wr: 0, ww: 0.1, zf: 1.5, zr: -1.5, track: 2, clear: 0, H: 2.8 }, style: { hlY: 1.3, tlY: 1.3 }, inter: { accent: 0x40c8ff } },
];
export function buildExtra4(spec, opt = {}) {
  return ({ excavator: buildExcavator, mixer: buildMixer, semi: buildSemi, forklift: buildForklift, firetruck: buildFire, speedboat: buildSpeedboat, jetski: buildJetski, submarine: buildSub, garbage: buildGarbage, tractor: buildTractor, atv: buildATV })[spec.id](spec, opt);
}

// ------------------------------------------------------------------ shared truck parts
function truckWheels(body, list, R, rimCol = 0xd8d8d8) {
  const M = shared(); const rimM = std({ color: rimCol, metalness: 0.85, roughness: 0.3 }); const chrome = M.chrome; const out = [];
  for (const [z, front, x0] of list) for (const s of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(s * (x0 ?? (front ? 1.02 : 0.88)), R, z); body.add(piv); const spin = new THREE.Group(); piv.add(spin);
    for (const off of front ? [0] : [-0.17, 0.17]) { const tg = tireGeo(R, 0.3, 0.3); const t = new THREE.Mesh(tg.g, M.tire); t.position.x = off; t.castShadow = true; spin.add(t); const rim = new THREE.Mesh(discGeo(tg.rimR * 0.98, 10), rimM); rim.position.x = off + s * 0.15; rim.rotation.y = Math.PI / 2; spin.add(rim); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.22, R * 0.29, 0.12, 16), chrome); hub.rotation.z = Math.PI / 2; hub.position.x = s * 0.2; spin.add(hub); out.push({ piv, spin, front, R });
  }
  return out;
}
function spinWheels(wheels, v) { for (const w of wheels) { const pw = v.wheels[w.front ? 0 : 2] || { rot: 0 }; w.piv.position.y = w.R - clamp(pw.susp || 0, -0.1, 0.2); w.piv.rotation.y = w.front ? v.steerAngle : 0; w.spin.rotation.x = pw.rot; } }
// conventional truck cab (hood in front). z0..z1 = cab, hood to zH. Returns lights, steering wheel, cluster
function truckCab(body, paint, o) {
  const M = shared(); const chrome = M.chrome, black = std({ color: 0x121314, roughness: 0.6 }), steel = std({ color: 0x3a3d42, metalness: 0.6, roughness: 0.5 }); const glass = glassM();
  const { z0, z1, zH, w = 1.25, top = 3.5, deform, lampGroups, flat = false } = o; const hw = w;
  for (const s of [1, -1]) { const r = box(0.16, 0.3, o.frameL || 8, steel); r.position.set(s * 0.45, 1.05, o.frameZ ?? -0.4); body.add(r); }
  let hm = null; if (!flat) { const hood = loft([[z1 - 0.1, hw - 0.1, 1.05, top - 0.95, 2.4], [z1 + 0.6, hw - 0.12, 1.0, top - 1.0, 2.4], [zH - 0.5, hw - 0.18, 0.95, top - 1.15, 2.4], [zH - 0.1, hw - 0.26, 0.95, top - 1.35, 2.4], [zH, hw - 0.32, 0.98, top - 1.5, 2.2]]); hm = new THREE.Mesh(hood.patch(0, 1, 0, 1, 30, 36), paint); hm.castShadow = true; body.add(hm); deform.push(hm); }
  const cab = loft([[z0, hw - 0.03, 1.2, top - 0.08, 3.2], [z0 + 0.15, hw, 1.1, top, 3.2], [z1 - 0.48, hw, 1.1, top - 0.02, 3.2], [z1 - 0.08, hw - 0.03, 1.1, top - 0.3, 3.2], [z1, hw - 0.07, 1.15, flat ? top - 0.4 : top - 0.9, 3.2]]);
  // shell with real side-window openings (glass patches), dark lining inside
  // a: 0 bottom, 0.25 left side, 0.5 roof, 0.75 right side; t: 0 rear .. 1 front (the loft pinches shut at both ends)
  const tW = clamp((z1 - (flat ? 0.14 : 0.46) - z0) / (z1 - z0), 0.5, 0.95); // where the roof ends and the windscreen begins
  const SH = [[0, 1, 0, 0.26], [0, 1, 0.74, 1], [0, tW, 0.355, 0.645], [tW, 0.97, 0.355, 0.372], [tW, 0.97, 0.628, 0.645], [0, 0.3, 0.26, 0.355], [0, 0.3, 0.645, 0.74], [0.95, 0.97, 0.26, 0.355], [0.95, 0.97, 0.645, 0.74]]; let cm = null;
  for (const [t0, t1, a0, a1] of SH) { const m = new THREE.Mesh(cab.patch(t0, t1, a0, a1, Math.max(4, Math.round((t1 - t0) * 30)), Math.max(3, Math.round((a1 - a0) * 40))), paint); m.castShadow = true; body.add(m); deform.push(m); if (!cm) cm = m; }
  for (const [a0, a1] of [[0.26, 0.355], [0.645, 0.74]]) body.add(new THREE.Mesh(cab.patch(0.3, 0.95, a0, a1, 12, 6), glass));
  body.add(new THREE.Mesh(cab.patch(tW, 0.97, 0.372, 0.628, 8, 12), glass)); // the windscreen follows the cab's front (no opaque roof in front of the driver)
  const lining = std({ color: 0x3a3d42, roughness: 0.85, side: THREE.BackSide }); for (const [t0, t1, a0, a1] of SH) { const lm = new THREE.Mesh(cab.patch(t0, t1, a0, a1, 10, 10), lining); lm.scale.set(0.99, 0.997, 0.997); body.add(lm); }
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(hw * 1.76, flat ? 1.15 : 0.85), glass); ws.position.set(0, top - (flat ? 0.95 : 0.5), z1 - (flat ? 0.02 : 0.1)); ws.rotation.x = flat ? -0.06 : -0.32; body.add(ws);
  const front = flat ? z1 + 0.02 : zH + 0.02; const gy = flat ? 1.5 : 1.62;
  const head = LIGHT(); const { bump } = H.truckFront(body, { front, gy, gw: flat ? 1.5 : 1.6, gh: flat ? 0.62 : 1.0, hy: flat ? 1.12 : 1.25, hx: flat ? 0.88 : 0.98, by: 0.95, bw: 2.5, lampGroups, deform, head, steel });
  // sun visor, air horns, roof marker lights are below; quarter steps with treads
  const vis = box(hw * 1.9, 0.06, 0.32, paint); vis.position.set(0, top + 0.02, z1 + 0.06); vis.rotation.x = 0.18; body.add(vis);
  for (const s of [1, -1]) { const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.55, 14, 1, true), chrome); horn.rotation.x = Math.PI / 2; horn.position.set(s * 0.35, top + 0.12, z1 - 0.6); body.add(horn); }
  const amber = emissive(0xffa020, 0.6); for (let i = -2; i <= 2; i++) { const m = box(0.12, 0.06, 0.08, amber); m.position.set(i * 0.3, top + 0.06, z1 - 0.15); body.add(m); }
  for (const s of [1, -1]) { body.add(rod(V(s * hw, top - 0.5, z1 - 0.2), V(s * (hw + 0.3), top - 0.4, z1 - 0.3), 0.02, black)); const mr = box(0.06, 0.55, 0.22, black); mr.position.set(s * (hw + 0.35), top - 0.55, z1 - 0.35); body.add(mr); const st = box(0.4, 0.04, 0.4, chrome); st.position.set(s * (hw - 0.15), 0.62, z0 + 0.5); body.add(st); }
  // interior
  const dash = box(hw * 1.84, 0.5, 0.5, std({ color: 0x24262a, roughness: 0.7 })); dash.position.set(0, top - 1.25, z1 - 0.33); body.add(dash);
  const cl = canvasScreen(512, 200); const clm = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.22), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); clm.position.set(0.55, top - 0.93, z1 - 0.6); clm.rotation.set(0.55, Math.PI, 0); body.add(clm);
  const swg = new THREE.Group(); swg.position.set(0.55, top - 0.9, z1 - 0.82); swg.rotation.x = -0.9; body.add(swg); const col = rod(V(0.55, top - 0.9, z1 - 0.82), V(0.55, top - 1.25, z1 - 0.5), 0.04, black); body.add(col); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 10, 40), black)); for (const a of [0, 2.1, 4.2]) { const sp = box(0.03, 0.22, 0.02, black); sp.position.set(Math.sin(a) * 0.11, Math.cos(a) * 0.11, 0); sp.rotation.z = -a; swg.add(sp); }
  for (const s of [1, -1]) { const seat = box(0.55, 0.5, 0.5, std({ map: TEX.leather('#2b2b2d', '#555'), roughness: 0.7 })); seat.position.set(s * 0.55, top - 1.75, z1 - 1.25); body.add(seat); const bk = box(0.55, 0.75, 0.12, seat.material); bk.position.set(s * 0.55, top - 1.2, z1 - 1.48); body.add(bk); }
  { const ig = { group: body }; const hipY = top - 1.42; const dv = HOOK.seat(ig, { hip: V(0.55, hipY, z1 - 1.3), head: V(0.55, top - 0.62, z1 - 1.2), sw0: swg, R: 0.235, hz: 0.02, suit: o.suit ?? 0x3d5a80, suit2: 0x23272e, feet: [V(0.67, Math.max(1.28, hipY - 0.76), z1 - 0.85), V(0.45, Math.max(1.28, hipY - 0.76), z1 - 0.83)] }, { id: 'truck' + top }); swg.userData.drv = dv; }
  return { head, cl, swg, eye: V(0.55, top - 0.5, z1 - 1.25), hood: hm, cab: cm, bump, chrome, black, steel, glass };
}
function rearLights(body, z, lampGroups, y = 1.05) { const tail = emissive(0xff1a1a, 0.3), rev = emissive(0xffffff, 0); for (const s of [1, -1]) { const t = box(0.3, 0.14, 0.05, tail); t.position.set(s * 1.0, y, z); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: V(s * 1.0, y, z) }); const r = box(0.12, 0.1, 0.05, rev); r.position.set(s * 0.7, y, z); body.add(r); } return { tail, rev }; }
function truckAnim(root, v) { root.position.set(v.x, v.y - v.wr, v.z); root.rotation.set(-v.pitch, v.yaw, v.roll, 'YXZ'); }

// ------------------------------------------------------------------ EXCAVATOR
function buildExcavator(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.4, roughness: 0.4 }); const deform = [], lampGroups = [];
  const steel = std({ color: 0x2b2d31, metalness: 0.6, roughness: 0.5 }), black = std({ color: 0x121314, roughness: 0.7 }), chrome = shared().chrome; const glass = glassM();
  const tm = std({ map: trackTex(), roughness: 0.85, metalness: 0.3 }); const tracks = [];
  for (const s of [1, -1]) { const tr = new THREE.Group(); tr.position.set(s * 1.12, 0, 0); body.add(tr); const len = 4.4, rr = 0.42; const shape = new THREE.Shape(); shape.moveTo(-len / 2, 0); shape.lineTo(len / 2, 0); shape.absarc(len / 2, rr, rr, -Math.PI / 2, Math.PI / 2, false); shape.lineTo(-len / 2, rr * 2); shape.absarc(-len / 2, rr, rr, Math.PI / 2, Math.PI * 1.5, false);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.62, bevelEnabled: false, curveSegments: 18 }); g.rotateY(Math.PI / 2); g.translate(-0.31, 0, 0); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + 0.31, p.getZ(i) * 0.6 + p.getY(i) * 0.6);
    const m = new THREE.Mesh(g, tm.clone()); m.material.map = trackTex().clone(); m.material.map.needsUpdate = true; m.castShadow = true; tr.add(m); tracks.push(m);
    const fr = box(0.4, 0.5, len - 0.4, steel); fr.position.set(-s * 0.05, rr, 0); tr.add(fr); for (const z of [-1.4, -0.7, 0, 0.7, 1.4]) { const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 12), steel); roller.rotation.z = Math.PI / 2; roller.position.set(0, 0.16, z); tr.add(roller); } }
  const carbody = box(1.6, 0.4, 2.2, steel); carbody.position.set(0, 0.75, 0); body.add(carbody);
  const house = new THREE.Group(); house.position.set(0, 1.0, 0); body.add(house); const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.15, 24), steel); ring.position.y = 0.05; house.add(ring);
  const deck = box(2.7, 0.9, 3.6, paint); deck.position.set(0, 0.6, -0.35); house.add(deck); deform.push(deck); const cw = loft([[-2.4, 1.2, 0.2, 1.15, 3], [-2.25, 1.35, 0.15, 1.25, 3], [-1.9, 1.35, 0.15, 1.25, 3]]); const cwm = new THREE.Mesh(cw.patch(0, 1, 0, 1, 10, 24), std({ color: 0x2b2d31, roughness: 0.6 })); house.add(cwm);
  const eng = box(1.5, 0.55, 1.6, paint); eng.position.set(-0.55, 1.32, -1.15); house.add(eng); deform.push(eng); for (let i = 0; i < 6; i++) { const gr = box(1.2, 0.03, 0.05, black); gr.position.set(-0.55, 1.6, -1.6 + i * 0.16); house.add(gr); }
  const stk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 10), chrome); stk.position.set(-0.9, 1.85, -1.3); house.add(stk);
  // cab: frame posts, roof, tinted glass on three sides, operator inside
  const cabG = new THREE.Group(); cabG.position.set(0.82, 1.05, 0.65); house.add(cabG); const cw2 = 0.98, ch = 1.62, cd = 1.5;
  const roof = rbox(cw2 + 0.06, 0.08, cd + 0.08, 0.03, paint); roof.position.set(0, ch, 0); cabG.add(roof); deform.push(roof);
  const rear = box(cw2, ch, 0.06, paint); rear.position.set(0, ch / 2, -cd / 2); cabG.add(rear); const floorC = box(cw2, 0.06, cd, steel); floorC.position.set(0, 0.03, 0); cabG.add(floorC);
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const p = box(0.06, ch, 0.06, black); p.position.set(x * (cw2 / 2 - 0.03), ch / 2, z * (cd / 2 - 0.03)); cabG.add(p); }
  const lowF = box(cw2, 0.35, 0.05, paint); lowF.position.set(0, 0.2, cd / 2 - 0.02); cabG.add(lowF);
  for (const [w, h, x, y, z, ry] of [[cw2 - 0.08, ch - 0.45, 0, ch / 2 + 0.17, cd / 2 - 0.02, 0], [cd - 0.08, ch - 0.12, cw2 / 2 - 0.02, ch / 2 + 0.02, 0, Math.PI / 2], [cd - 0.08, ch - 0.12, -cw2 / 2 + 0.02, ch / 2 + 0.02, 0, -Math.PI / 2]]) { const gp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); gp.position.set(x, y, z); gp.rotation.y = ry; cabG.add(gp); }
  const seat = rbox(0.48, 0.14, 0.46, 0.05, std({ map: TEX.leather('#2b2b2d', '#555'), roughness: 0.7 })); seat.position.set(0, 0.55, -0.2); cabG.add(seat); const sb = rbox(0.48, 0.62, 0.12, 0.05, seat.material); sb.position.set(0, 0.92, -0.45); cabG.add(sb);
  const lever = []; for (const sx of [-1, 1]) { const con = rbox(0.16, 0.3, 0.5, 0.03, black); con.position.set(sx * 0.33, 0.6, -0.05); cabG.add(con); const l = new THREE.Group(); l.position.set(sx * 0.33, 0.75, 0.08); cabG.add(l); const st = rod(V(0, 0, 0), V(0, 0.18, 0.04), 0.012, black); l.add(st); const kn = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), black); kn.position.set(0, 0.19, 0.045); l.add(kn); lever.push(l); }
  const op = buildRider({ suit: 0x2f4f7a, suit2: 0x2b2b2d, helmet: 0xf2c200, kind: 'cyclist' }); cabG.add(op.group); op.pose({ hip: V(0, 0.68, -0.22), neck: V(0, 1.22, -0.28), hands: [V(0.33, 0.95, 0.13), V(-0.33, 0.95, 0.13)], feet: [V(0.14, 0.1, 0.35), V(-0.14, 0.1, 0.35)], kneeOut: 0.2 });
  const head = LIGHT(); for (const x of [-0.3, 0.3]) { const hl = box(0.16, 0.1, 0.06, head); hl.position.set(x, ch - 0.05, cd / 2 + 0.05); cabG.add(hl); } lampGroups.push({ g: roof, mats: [head], kind: 'head', c: V(0.8, 2.6, 1.4) });
  const boomLamp = box(0.2, 0.14, 0.08, head);
  // boom / arm / bucket (pivots)
  const boomP = new THREE.Group(); boomP.position.set(0.05, 1.15, 1.05); house.add(boomP); const boomL = 3.9;
  const boomG = new THREE.Shape(); boomG.moveTo(0, -0.25); boomG.lineTo(boomL * 0.55, -0.32); boomG.lineTo(boomL, -0.18); boomG.lineTo(boomL, 0.18); boomG.lineTo(boomL * 0.55, 0.36); boomG.lineTo(0, 0.25); boomG.closePath(); const bgeo = new THREE.ExtrudeGeometry(boomG, { depth: 0.4, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); bgeo.translate(0, 0, -0.2); bgeo.rotateY(-Math.PI / 2); const bm = new THREE.Mesh(bgeo, paint); bm.castShadow = true; boomP.add(bm); deform.push(bm);
  boomLamp.position.set(0, 0.42, boomL * 0.5); boomP.add(boomLamp);
  const armP = new THREE.Group(); armP.position.set(0, 0, boomL); boomP.add(armP); const armL = 2.5; const ag = new THREE.Shape(); ag.moveTo(-0.15, -0.2); ag.lineTo(armL, -0.12); ag.lineTo(armL, 0.12); ag.lineTo(0.3, 0.28); ag.lineTo(-0.35, 0.25); ag.closePath(); const agg = new THREE.ExtrudeGeometry(ag, { depth: 0.32, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }); agg.translate(0, 0, -0.16); agg.rotateY(-Math.PI / 2); const am = new THREE.Mesh(agg, paint); am.castShadow = true; armP.add(am);
  const bkP = new THREE.Group(); bkP.position.set(0, 0, armL); armP.add(bkP); const bkt = new THREE.Group(); bkP.add(bkt);
  const bs = new THREE.Shape(); bs.moveTo(0, 0.1); bs.quadraticCurveTo(0.75, 0.15, 0.9, -0.55); bs.lineTo(0.62, -0.72); bs.quadraticCurveTo(0.3, -0.25, -0.05, -0.15); bs.closePath(); const bg = new THREE.ExtrudeGeometry(bs, { depth: 1.0, bevelEnabled: false }); bg.translate(0, 0, -0.5); bg.rotateY(-Math.PI / 2); const bmesh = new THREE.Mesh(bg, steel); bmesh.castShadow = true; bkt.add(bmesh);
  const scoop = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x6e4d2e, roughness: 1, flatShading: true })); scoop.scale.set(0.48, 0.32, 0.44); scoop.visible = false; body.add(scoop); const mouth = new THREE.Object3D(); mouth.position.set(0, -0.35, 0.45); bkt.add(mouth); // the scoop of dirt rides on top of the bucket (placed each frame)
  for (let i = 0; i < 5; i++) { const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), chrome); tooth.position.set(-0.4 + i * 0.2, -0.72, 0.66); tooth.rotation.x = Math.PI * 0.62; bkt.add(tooth); }
  const cylMk = () => { const g = { barrel: rod(V(0, 0, 0), V(0, 1, 0), 0.1, paint), rod: rod(V(0, 0, 0), V(0, 1, 0), 0.05, chrome) }; house.add(g.barrel, g.rod); return g; };
  const cyl1 = cylMk(), cyl2 = cylMk(), cyl3 = cylMk();
  const { tail } = rearLights(house, -2.42, lampGroups, 0.9);
  flattenByMaterial(house, new Set([boomP, deck, eng, cabG]), new Set([black, steel]));
  let digT = 0, swing = 0; const tmpA = V(0, 0, 0); const M = new THREE.Matrix4(), M2 = new THREE.Matrix4();
  const setRod = (r, a, b) => { tmpA.subVectors(b, a); const L = tmpA.length(); r.position.copy(a).addScaledVector(tmpA, 0.5); r.quaternion.setFromUnitVectors(V(0, 1, 0), tmpA.normalize()); r.scale.set(1, L, 1); };
  const setCyl = (c, a, b, f = 0.55) => { const m = a.clone().lerp(b, f); setRod(c.barrel, a, m.clone().lerp(b, 0.08)); setRod(c.rod, m, b); };
  const sm = (x) => x * x * (3 - 2 * x); const KF = [[0, 0.7, 1.3, 0.3, 0], [1, 0.08, 1.35, 0.45, 0], [2, 0.18, 2.15, 1.75, 0], [3, 0.8, 2.1, 1.75, 0], [4, 0.85, 2.0, 1.7, 1.25], [4.8, 0.85, 1.55, 0.05, 1.25], [6.2, 0.7, 1.3, 0.3, 0]];
  const pose = (t) => { for (let k = 0; k < KF.length - 1; k++) { const a = KF[k], b = KF[k + 1]; if (t <= b[0]) { const u = sm((t - a[0]) / (b[0] - a[0])); return [1, 2, 3, 4].map(q => lerp(a[q], b[q], u)); } } return KF[0].slice(1); };
  const cur = [0.62, 1.9, 1.5, 0]; let digging = false;
  const extra = { pourRig: { mode: 'bucket', tip: mouth, load: scoop, phase: () => (digging ? digT : null) },
    inter: interStub(V(0.82, 3.42, 0.45), { accent: std({ emissive: 0xffb020 }), hideInFP: [op.head, op.parts.torso] }),
    animate(v, dt, fp) {
      truckAnim(root, v); const sideV = v.yawRate || 0; for (const [i, m] of tracks.entries()) { const side = i ? -1 : 1; m.material.map.offset.y = (m.userData.o = (m.userData.o || 0) - (v.vLong || 0) * dt * 0.35 + side * sideV * dt * 0.5); }
      const dig = this && this.dumpUp; if (dig) digT = (digT + dt) % 6.2; else digT = 0; digging = !!dig; const tgt = dig ? pose(digT) : [0.62, 1.9, 1.5, 0]; const k = 1 - Math.exp(-dt * (dig ? 12 : 2.5)); for (let q = 0; q < 4; q++) cur[q] = lerp(cur[q], tgt[q], k);
      boomP.rotation.x = -cur[0]; armP.rotation.x = cur[1]; bkP.rotation.x = cur[2]; house.rotation.y = cur[3];
      boomP.updateMatrix(); armP.updateMatrix(); bkP.updateMatrix(); M.multiplyMatrices(boomP.matrix, armP.matrix); M2.multiplyMatrices(M, bkP.matrix);
      setCyl(cyl1, V(0.05, 0.75, 1.55), V(0, -0.25, boomL * 0.42).applyMatrix4(boomP.matrix));
      setCyl(cyl2, V(0, 0.38, boomL * 0.48).applyMatrix4(boomP.matrix), V(0, 0.28, -0.32).applyMatrix4(M));
      setCyl(cyl3, V(0, 0.22, 0.25).applyMatrix4(M), V(0, 0.15, -0.05).applyMatrix4(M2), 0.6);
      for (const [i, l] of lever.entries()) l.rotation.x = dig ? Math.sin(digT * 3 + i) * 0.35 : 0;
      op.head.visible = op.parts.torso.visible = !fp;
    },
  };
  void tail; return finish(spec, { root, body, paint, deform, lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, glass, extra });
}

// ------------------------------------------------------------------ CONCRETE MIXER
function buildMixer(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt); const deform = [], lampGroups = [];
  const c = truckCab(body, paint, { z0: 2.0, z1: 3.3, zH: 4.4, deform, lampGroups, frameL: 8.4, frameZ: -0.3, top: 3.45, flat: true });
  const drumTex = canvasTex(512, 256, (x, w, h) => { x.fillStyle = '#f3f3f0'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8581c'; for (let i = -4; i < 12; i++) { x.save(); x.translate(i * 64, 0); x.transform(1, 0, 0.5, 1, 0, 0); x.fillRect(0, 0, 26, h); x.restore(); } });
  const prof = []; for (const [y, r] of [[-2.4, 0.25], [-2.2, 0.85], [-1.4, 1.18], [-0.2, 1.22], [1.2, 1.0], [2.2, 0.55], [2.45, 0.42]]) prof.push(new THREE.Vector2(r, y));
  const dg = new THREE.LatheGeometry(prof, 40); dg.rotateX(Math.PI / 2); const drumP = new THREE.Group(); drumP.position.set(0, 2.45, -1.15); drumP.rotation.x = 0.2; body.add(drumP); const drum = new THREE.Mesh(dg, std({ map: drumTex, roughness: 0.35, metalness: 0.4 })); drum.castShadow = true; drumP.add(drum); deform.push(drum);
  const steel = c.steel; for (const z of [-3.6, 1.4]) { const st = box(1.8, 1.2, 0.25, steel); st.position.set(0, 1.75, z); body.add(st); }
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.25, 0.7, 16, 1, true), std({ color: 0x5a5d62, metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide })); hopper.position.set(0, 3.55, -3.85); body.add(hopper);
  const chute = box(0.5, 0.08, 1.4, std({ color: 0x5a5d62, metalness: 0.6 })); chute.position.set(0, 2.6, -4.4); chute.rotation.x = 0.4; body.add(chute); const chuteTip = new THREE.Object3D(); chuteTip.position.set(0, 2.25, -5.05); body.add(chuteTip);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 18), c.chrome); tank.rotation.x = Math.PI / 2; tank.position.set(0, 3.4, 1.0); body.add(tank);
  for (const s of [1, -1]) { const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 20), c.chrome); tk.rotation.x = Math.PI / 2; tk.position.set(s * 1.0, 0.95, 0.9); body.add(tk); }
  const lad = []; for (let y = 1.2; y < 3.4; y += 0.3) { const r = box(0.45, 0.04, 0.04, c.chrome); r.position.set(-0.9, y, -4.2); body.add(r); lad.push(r); }
  const { tail, rev } = rearLights(body, -4.4, lampGroups);
  const wheels = truckWheels(body, [[2.9, true], [-1.9, false], [-2.9, false]], 0.55);
  flattenByMaterial(body, new Set([drumP, c.swg, c.cab, c.bump, ...wheels.map(w => w.piv)]), new Set([c.chrome, c.black, steel]));
  let rot = 0, drumW = 0.9; const extra = { dumpUp: false, pourRig: { mode: 'chute', tip: chuteTip }, inter: interStub(c.eye, { steer: c.swg, cluster: c.cl }), animate(v, dt) { truckAnim(root, v); spinWheels(wheels, v); c.swg.rotation.z = (v.steer || 0) * 2.6; drumW += ((this && this.dumpUp ? -2.4 : 0.9) - drumW) * Math.min(1, dt * 1.5); rot += dt * drumW; drum.rotation.z = rot; } };
  return finish(spec, { root, body, paint, deform, glass: c.glass, lampGroups, lamps: { head: [c.head], tail: [tail], rev: [rev] }, extra });
}

// ------------------------------------------------------------------ SEMI TRUCK + CONTAINER TRAILER
function buildSemi(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { metalness: 0.55, roughness: 0.25 }); const deform = [], lampGroups = [];
  const c = truckCab(body, paint, { z0: 0.1, z1: 1.9, zH: 3.4, deform, lampGroups, frameL: 7.0, frameZ: -0.6, top: 3.55 });
  const sleeper = loft([[-0.9, 1.22, 1.2, 3.85, 3], [-0.75, 1.25, 1.1, 3.95, 3], [0.15, 1.25, 1.1, 3.95, 3]]); const sm = new THREE.Mesh(sleeper.patch(0, 1, 0, 1, 12, 30), paint); sm.castShadow = true; body.add(sm); deform.push(sm);
  const fair = loft([[1.0, 1.15, 3.5, 3.55, 2], [1.4, 1.12, 3.5, 4.0, 2], [1.85, 0.9, 3.5, 3.6, 2]]); body.add(new THREE.Mesh(fair.patch(0, 1, 0.3, 0.7, 10, 16), paint));
  for (const s of [1, -1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 16), c.chrome); st.position.set(s * 1.15, 2.8, -0.95); body.add(st); const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.3, 24), c.chrome); tk.rotation.x = Math.PI / 2; tk.position.set(s * 1.0, 0.95, -0.35); body.add(tk); }
  const fifth = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 24), c.black); fifth.position.set(0, 1.27, -2.3); body.add(fifth);
  const { tail, rev } = rearLights(body, -3.1, lampGroups, 0.9);
  const wheels = truckWheels(body, [[2.6, true], [-1.6, false], [-2.75, false]], 0.53);
  // trailer: pivots at the fifth wheel
  const trailer = new THREE.Group(); trailer.position.set(0, 0, -2.3); body.add(trailer); const TL = 12.4;
  const chassis = box(1.0, 0.25, TL, c.steel); chassis.position.set(0, 1.2, -TL / 2 + 0.9); trailer.add(chassis);
  const ctex = canvasTex(1024, 256, (x, w, h) => { x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h); for (let i = 0; i < 128; i++) { const g = x.createLinearGradient(i * 8, 0, i * 8 + 8, 0); g.addColorStop(0, '#9a9a9a'); g.addColorStop(0.5, '#f4f4f4'); g.addColorStop(1, '#a8a8a8'); x.fillStyle = g; x.fillRect(i * 8, 8, 8, h - 16); } x.fillStyle = '#7d7d7d'; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8); x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '900 64px sans-serif'; x.fillText('ALL DRIVE LOGISTICS', 60, 150); });
  const cont = new THREE.Mesh(new THREE.BoxGeometry(2.44, 2.6, TL - 0.2), [std({ map: ctex, color: 0x2f6fb4, roughness: 0.55, metalness: 0.35 }), std({ map: ctex, color: 0x2f6fb4, roughness: 0.55, metalness: 0.35 }), (() => { const t = ctex.clone(); t.needsUpdate = true; t.rotation = Math.PI / 2; t.repeat.set(1, 0.6); return std({ map: t, color: 0x2f6fb4, roughness: 0.6, metalness: 0.3 }); })(), std({ color: 0x2f6fb4 }), std({ color: 0x2a5e9c }), std({ color: 0x2a5e9c })]); cont.position.set(0, 2.62, -TL / 2 + 0.9); cont.castShadow = true; trailer.add(cont);
  const twheels = []; for (const z of [-TL + 2.2, -TL + 3.5, -TL + 4.8]) for (const s of [1, -1]) { const piv = new THREE.Group(); piv.position.set(s * 0.88, 0.53, z); trailer.add(piv); const spin = new THREE.Group(); piv.add(spin); for (const off of [-0.17, 0.17]) { const tg = tireGeo(0.53, 0.3, 0.3); const t = new THREE.Mesh(tg.g, shared().tire); t.position.x = off; t.castShadow = true; spin.add(t); } twheels.push(spin); }
  const tt = rearLights(trailer, -TL + 0.85, lampGroups, 1.05); const lgs = [];
  for (let i = 0; i < 8; i++) { const ref = box(0.12, 0.08, 0.04, emissive(0xffa020, 0.5)); ref.position.set(1.23, 1.3, -1 - i * 1.4); trailer.add(ref); lgs.push(ref); }
  flattenByMaterial(body, new Set([trailer, c.swg, c.cab, c.hood, c.bump, sm, ...wheels.map(w => w.piv)]), new Set([c.chrome, c.black, c.steel]));
  let phi = 0;
  const extra = { inter: interStub(c.eye, { steer: c.swg, cluster: c.cl }), animate(v, dt) {
    truckAnim(root, v); spinWheels(wheels, v); c.swg.rotation.z = (v.steer || 0) * 2.6;
    const lt = TL - 4.0; phi += (-(v.vLong || 0) / lt * Math.sin(phi) - (v.yawRate || 0)) * dt; phi = clamp(phi, -1.3, 1.3); trailer.rotation.y = phi; for (const s of twheels) s.rotation.x = v.wheels[2] ? v.wheels[2].rot : 0;
  } };
  tt.tail.userData = {}; return finish(spec, { root, body, paint, deform, glass: c.glass, lampGroups, lamps: { head: [c.head], tail: [tail, tt.tail], rev: [rev, tt.rev] }, extra });
}

// ------------------------------------------------------------------ FORKLIFT
function buildForklift(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.5, roughness: 0.38 }); const deform = [], lampGroups = [];
  const black = std({ color: 0x141516, roughness: 0.55 }), steel = std({ color: 0x3a3d42, metalness: 0.7, roughness: 0.45 }), chrome = M.chrome;
  const chassis = loft([[-1.25, 0.55, 0.25, 1.05, 2.6], [-1.0, 0.6, 0.22, 1.15, 2.8], [0.2, 0.6, 0.22, 1.0, 2.8], [0.75, 0.58, 0.25, 0.95, 2.6]]); const cm = new THREE.Mesh(chassis.patch(0, 1, 0, 1, 24, 30), paint); cm.castShadow = true; body.add(cm); deform.push(cm);
  const cw = loft([[-1.45, 0.5, 0.25, 1.15, 2.4], [-1.3, 0.6, 0.22, 1.25, 2.8], [-0.95, 0.6, 0.22, 1.25, 2.8]]); const cwm = new THREE.Mesh(cw.patch(0, 1, 0, 1, 12, 24), std({ color: 0x2b2d31, roughness: 0.6 })); body.add(cwm); deform.push(cwm);
  for (const [x, z] of [[0.52, 0.55], [-0.52, 0.55], [0.52, -0.95], [-0.52, -0.95]]) body.add(rod(V(x, 1.0, z), V(x, 2.1, z * 0.85), 0.04, black));
  for (let i = 0; i < 7; i++) { const b = box(1.1, 0.04, 0.05, black); b.position.set(0, 2.12, -0.75 + i * 0.2); body.add(b); } for (const s of [1, -1]) { const b = box(0.06, 0.06, 1.4, black); b.position.set(s * 0.52, 2.12, -0.1); body.add(b); }
  const seat = box(0.48, 0.15, 0.45, std({ map: TEX.leather('#1c1c1e', '#555'), roughness: 0.7 })); seat.position.set(0, 1.15, -0.45); body.add(seat); const bk = box(0.48, 0.5, 0.1, seat.material); bk.position.set(0, 1.45, -0.7); body.add(bk);
  const swg = new THREE.Group(); swg.position.set(0, 1.45, 0.3); swg.rotation.x = -0.6; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 8, 32), black)); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), black); knob.position.set(0.12, 0, 0.04); swg.add(knob);
  // mast + carriage + forks + pallet
  for (const s of [1, -1]) { const ch = box(0.1, 2.3, 0.14, steel); ch.position.set(s * 0.38, 1.25, 1.0); body.add(ch); }
  const car = new THREE.Group(); car.position.set(0, 0.15, 1.12); body.add(car); const plate = box(0.9, 0.5, 0.06, steel); plate.position.set(0, 0.35, 0); car.add(plate);
  const inner = new THREE.Group(); body.add(inner); for (const s of [1, -1]) { const ch = box(0.08, 2.1, 0.1, steel); ch.position.set(s * 0.3, 1.15, 1.05); inner.add(ch); }
  for (const s of [1, -1]) { const f = box(0.12, 0.05, 1.1, black); f.position.set(s * 0.28, 0.08, 0.58); car.add(f); const fv = box(0.12, 0.5, 0.05, black); fv.position.set(s * 0.28, 0.3, 0.04); car.add(fv); }
  const wood = std({ map: TEX.leather('#a07a4e', '#6a4a2e'), roughness: 0.85 }); const pal = new THREE.Group(); pal.position.set(0, 0.14, 0.62); car.add(pal); for (const z of [-0.5, 0, 0.5]) { const s = box(1.1, 0.1, 0.12, wood); s.position.set(0, 0, z); pal.add(s); } for (const x of [-0.45, 0, 0.45]) { const t = box(0.12, 0.03, 1.15, wood); t.position.set(x, 0.065, 0); pal.add(t); }
  const crate = std({ map: TEX.leather('#c49a6a', '#8a6a4a'), roughness: 0.9 }); for (const [x, y, z] of [[-0.27, 0.32, -0.27], [0.27, 0.32, -0.27], [-0.27, 0.32, 0.27], [0.27, 0.32, 0.27], [0, 0.82, 0]]) { const b = box(0.5, 0.48, 0.5, crate); b.position.set(x, y, z); b.castShadow = true; pal.add(b); }
  const head = LIGHT(); for (const s of [1, -1]) { const hl = box(0.14, 0.1, 0.06, head); hl.position.set(s * 0.5, 2.0, 0.62); body.add(hl); } lampGroups.push({ g: cm, mats: [head], kind: 'head', c: V(0, 2.0, 0.62) });
  const beacon = emissive(0xffa020, 1); const bc = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 12), beacon); bc.position.set(0, 2.2, -0.7); body.add(bc);
  const { tail, rev } = rearLights(body, -1.47, lampGroups, 0.75);
  const wheels = []; for (const [x, z, R, w, front] of [[0.58, 0.75, 0.32, 0.24, true], [-0.58, 0.75, 0.32, 0.24, true], [0.5, -0.75, 0.24, 0.18, false], [-0.5, -0.75, 0.24, 0.18, false]]) { const piv = new THREE.Group(); piv.position.set(x, R, z); body.add(piv); const spin = new THREE.Group(); piv.add(spin); spin.add(new THREE.Mesh(tireGeo(R, w, 0.2).g, M.tire)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.5, R * 0.5, w * 0.9, 16), paint); hub.rotation.z = Math.PI / 2; spin.add(hub); wheels.push({ piv, spin, front, R }); }
  flattenByMaterial(body, new Set([car, inner, swg, cm, cwm, ...wheels.map(w => w.piv)]), new Set([black, steel, chrome]));
  let lift = 0, bt = 0; const extra = { inter: interStub(V(0, 1.85, -0.35), { steer: swg }), animate(v, dt) {
    truckAnim(root, v); for (const w of wheels) { const pw = v.wheels[w.front ? 0 : 2] || { rot: 0 }; w.piv.rotation.y = w.front ? 0 : -v.steerAngle; w.spin.rotation.x = pw.rot * (0.32 / w.R); }
    swg.rotation.z = (v.steer || 0) * 3; lift = lerp(lift, this && this.dumpUp ? 1.9 : 0, 1 - Math.exp(-dt * 1.2)); car.position.y = 0.15 + lift; inner.position.y = lift * 0.5; bt += dt; beacon.emissiveIntensity = (bt % 0.8) < 0.4 ? 3 : 0.3;
  } };
  return finish(spec, { root, body, paint, deform, glass: glassM(), lampGroups, lamps: { head: [head], tail: [tail], rev: [rev] }, extra });
}

// ------------------------------------------------------------------ FIRE TRUCK
function buildFire(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { metalness: 0.45, roughness: 0.25 }); const deform = [], lampGroups = [];
  const c = truckCab(body, paint, { z0: 1.7, z1: 4.0, zH: 4.6, deform, lampGroups, frameL: 9, frameZ: -0.4, top: 3.3, flat: true });
  const doorTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#c9ccd0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? '#aeb2b8' : '#dfe2e6'; x.fillRect(0, i * 10.7, w, 6); } x.fillStyle = '#8a8f96'; x.fillRect(w * 0.42, h * 0.86, w * 0.16, h * 0.04); });
  const comp = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.9, 5.6), [std({ map: doorTex, roughness: 0.4, metalness: 0.5 }), std({ map: doorTex, roughness: 0.4, metalness: 0.5 }), paint, paint, paint, paint]); comp.position.set(0, 2.05, -1.25); comp.castShadow = true; body.add(comp);
  const band = canvasTex(1024, 128, (x, w, h) => { x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, w, h); x.fillStyle = '#c8102e'; x.font = '900 86px sans-serif'; x.textBaseline = 'middle'; x.fillText('119 소방  FIRE RESCUE', 30, h / 2 + 4); x.fillStyle = '#f5c400'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10); });
  for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.3), std({ map: band, roughness: 0.4 })); b.position.set(s * 1.256, 1.45, 2.85); b.rotation.y = s * Math.PI / 2; body.add(b); }
  const lad = new THREE.Group(); lad.position.set(0, 3.1, -3.5); body.add(lad); const turn = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.3, 24), c.steel); lad.add(turn);
  const ladP = new THREE.Group(); ladP.position.y = 0.3; lad.add(ladP); const lm = std({ color: 0xd8dade, metalness: 0.85, roughness: 0.3 });
  const fly = new THREE.Group(); ladP.add(fly); /* the fly section slides out of the base ladder */
  for (const s of [1, -1]) { const rail = box(0.08, 0.15, 8.5, lm); rail.position.set(s * 0.45, 0.2, 4.0); ladP.add(rail); const rail2 = box(0.06, 0.12, 8.0, lm); rail2.position.set(s * 0.35, 0.45, 4.1); fly.add(rail2); }
  for (let z = 0.2; z < 8.2; z += 0.35) { const rg = box(0.9, 0.04, 0.04, lm); rg.position.set(0, 0.2, z); ladP.add(rg); const r2 = box(0.7, 0.035, 0.035, lm); r2.position.set(0, 0.45, z + 0.1); fly.add(r2); }
  const tipM = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.06), std({ color: 0xc8102e, roughness: 0.5 })); tipM.position.set(0, 0.62, 8.1); fly.add(tipM); let up = 0;
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 24), std({ color: 0xc8102e, roughness: 0.6 })); reel.rotation.z = Math.PI / 2; reel.position.set(0, 3.2, 0.6); body.add(reel);
  // light bar (red/white) for the siren
  const r = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1a1a, emissiveIntensity: 0.2, roughness: 0.2, transparent: true, opacity: 0.92 }), b = new THREE.MeshStandardMaterial({ color: 0x5a5a5a, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.2, transparent: true, opacity: 0.92 });
  for (const [m, sx] of [[r, 1], [b, -1]]) { const lens = box(0.9, 0.14, 0.3, m); lens.position.set(sx * 0.5, 3.4, 3.7); body.add(lens); }
  const { tail, rev } = rearLights(body, -4.1, lampGroups);
  const wheels = truckWheels(body, [[3.1, true], [-2.4, false]], 0.55);
  flattenByMaterial(body, new Set([lad, c.swg, c.cab, c.bump, comp, ...wheels.map(w => w.piv)]), new Set([c.chrome, c.black, c.steel]));
  const extra = { inter: interStub(c.eye, { steer: c.swg, cluster: c.cl, accent: std({ emissive: 0xff3030 }) }), ladderUp: false, animate(v, dt = 0.016) { truckAnim(root, v); spinWheels(wheels, v); c.swg.rotation.z = (v.steer || 0) * 2.6;
    const want = this && this.ladderUp ? 1 : 0; up += Math.sign(want - up) * Math.min(Math.abs(want - up), dt * 0.42); const e = up * up * (3 - 2 * up); /* raise to ~62 degrees, then slide the fly section out */
    ladP.rotation.x = -1.08 * Math.min(1, e * 1.6); fly.position.z = 6.2 * Math.max(0, (e - 0.45) / 0.55); } };
  return finish(spec, { root, body, paint, deform, glass: c.glass, lampGroups, lamps: { head: [c.head], tail: [tail], rev: [rev] }, special: { lightbar: { r, b } }, extra });
}

// ------------------------------------------------------------------ boats
// planing hull from a plan function: t 0 (transom) .. 1 (bow tip) -> half width, keel, chine and sheer heights
function boatPlan(o) {
  const { L, B } = o; return (t) => { const b = Math.pow(Math.max(0, (t - o.bow) / (1 - o.bow)), 1.7); return { z: -L / 2 + L * t, b, hw: B / 2 * (1 - b * 0.985) * (t < 0.02 ? 0.985 : 1), keel: -o.keel * (1 - 0.12 * t) + b * b * o.keel * 0.9, chine: o.chine + b * 0.32, sheer: o.sheerS + (o.sheerB - o.sheerS) * Math.pow(t, 1.6) }; };
}
function secPt(P, u) { const a = Math.abs(u), sg = Math.sign(u) || 1; if (a <= 0.7) { const k = a / 0.7; return [sg * k * P.hw * 0.9, P.keel + (P.chine - P.keel) * Math.pow(k, 1.15)]; } const k = (a - 0.7) / 0.3; return [sg * P.hw * (0.9 + 0.1 * k), P.chine + (P.sheer - P.chine) * k]; }
function hullParts(plan, NZ = 40, NU = 20) {
  const grid = (u0, u1, nu) => { const pos = [], idx = []; for (let i = 0; i <= NZ; i++) { const P = plan(i / NZ); for (let j = 0; j <= nu; j++) { const [x, y] = secPt(P, u0 + (u1 - u0) * j / nu); pos.push(x, y, P.z); } } for (let i = 0; i < NZ; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const bottom = grid(-0.7, 0.7, 14), sideL = grid(0.7, 1, 6), sideR = grid(-1, -0.7, 6);
  // transom
  const P0 = plan(0); const sh = new THREE.Shape(); for (let j = 0; j <= NU; j++) { const [x, y] = secPt(P0, -1 + 2 * j / NU); j ? sh.lineTo(x, y) : sh.moveTo(x, y); } sh.closePath(); const transom = new THREE.ShapeGeometry(sh); transom.translate(0, 0, P0.z);
  // gunwale cap + boot stripe band along both topsides
  const strip = (fn) => { const pos = [], idx = []; for (let i = 0; i <= NZ; i++) { const P = plan(i / NZ); for (const s of [1, -1]) { const [a, b] = fn(P, s); pos.push(...a, ...b); } } for (let i = 0; i < NZ; i++) for (let s = 0; s < 2; s++) { const a = i * 4 + s * 2, b = a + 1, c = a + 4, d = c + 1; idx.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const cap = strip((P, s) => [[s * P.hw, P.sheer + 0.012, P.z], [s * Math.max(0, P.hw - 0.14), P.sheer + 0.012, P.z]]);
  const band = strip((P, s) => { const y0 = P.chine + (P.sheer - P.chine) * 0.55, y1 = P.chine + (P.sheer - P.chine) * 0.72; const x = (y) => s * (P.hw * (0.9 + 0.1 * (y - P.chine) / Math.max(1e-3, P.sheer - P.chine)) + 0.006); return [[x(y1), y1, P.z], [x(y0), y0, P.z]]; });
  return { bottom, sideL, sideR, transom, cap, band };
}
function deckSurf(plan, t0, t1, yfn, wk = 1, nz = 24, nu = 10) { const pos = [], idx = []; for (let i = 0; i <= nz; i++) { const P = plan(t0 + (t1 - t0) * i / nz); for (let j = 0; j <= nu; j++) { const u = -1 + 2 * j / nu; pos.push(u * P.hw * wk, yfn(P, u), P.z); } } for (let i = 0; i < nz; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
function boatAnim(root, v) { root.position.set(v.x, v.y, v.z); root.rotation.set(-(v.pitch || 0), v.yaw, v.roll || 0, 'YXZ'); }
function rbox(w, h, d, r, mat) { const g = new THREE.BoxGeometry(w, h, d, 6, 4, 6); const p = g.attributes.position; const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r; const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); const cx = clamp(v.x, -hx, hx), cy = clamp(v.y, -hy, hy), cz = clamp(v.z, -hz, hz); const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz; const l = Math.hypot(dx, dy, dz) || 1; p.setXYZ(i, cx + dx / l * r, cy + dy / l * r, cz + dz / l * r); } g.computeVertexNormals(); return new THREE.Mesh(g, mat); }
function outboard(paintCol) {
  const g = new THREE.Group(); const black = std({ color: paintCol ?? 0x15171a, roughness: 0.35, metalness: 0.3 }), grey = std({ color: 0x2b2e33, roughness: 0.5, metalness: 0.5 }), chrome = shared().chrome;
  const cowl = rbox(0.46, 0.62, 0.62, 0.14, black); cowl.position.set(0, 0.55, -0.12); g.add(cowl); const lid = rbox(0.4, 0.08, 0.5, 0.04, grey); lid.position.set(0, 0.88, -0.12); g.add(lid);
  const mid = rbox(0.3, 0.5, 0.42, 0.08, black); mid.position.set(0, 0.05, -0.05); g.add(mid); const leg = rbox(0.13, 0.85, 0.3, 0.05, grey); leg.position.set(0, -0.6, -0.02); g.add(leg);
  const plate = box(0.42, 0.03, 0.42, grey); plate.position.set(0, -0.6, 0.02); g.add(plate); const gear = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.32, 6, 12), grey); gear.rotation.x = Math.PI / 2; gear.position.set(0, -1.02, 0); g.add(gear);
  const skeg = box(0.03, 0.22, 0.2, grey); skeg.position.set(0, -1.18, 0.02); g.add(skeg);
  const prop = new THREE.Group(); prop.position.set(0, -1.02, -0.26); g.add(prop); for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10, 0, Math.PI * 0.6), chrome); bl.material = chrome; bl.rotation.set(0.35, 0, i * 2.094); prop.add(bl); } const hub = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 10), chrome); hub.rotation.x = -Math.PI / 2; hub.position.z = -0.04; prop.add(hub);
  const bracket = box(0.3, 0.3, 0.12, grey); bracket.position.set(0, 0.2, 0.17); g.add(bracket);
  return { g, prop };
}
function boatStand(plan, y0) { const g = new THREE.Group(); const m = std({ color: 0x23262b, roughness: 0.6, metalness: 0.4 }), pad = std({ color: 0x3d4148, roughness: 0.9 }); for (const t of [0.22, 0.6]) { const P = plan(t); const h = y0 + P.keel; const post = box(0.16, Math.max(0.05, h), 0.16, m); post.position.set(0, h / 2, P.z); g.add(post); for (const s of [1, -1]) { const [x, y] = secPt(P, s * 0.55); const arm = rod(V(0, 0.08, P.z), V(x, y0 + y, P.z), 0.04, m); g.add(arm); const pd = box(0.22, 0.05, 0.4, pad); pd.position.set(x, y0 + y - 0.02, P.z); g.add(pd); } const base = box(Math.max(1, P.hw * 2.1), 0.1, 0.3, m); base.position.set(0, 0.05, P.z); g.add(base); } return g; }
function buildSpeedboat(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { roughness: 0.14, metalness: 0.2, clearcoat: 1, side: THREE.DoubleSide }); const deform = [], lampGroups = [];
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf7f7f4, roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide }), bottomM = std({ color: 0x1e2329, roughness: 0.45, side: THREE.DoubleSide }), chrome = shared().chrome, black = std({ color: 0x141516, roughness: 0.5 }); const glass = glassM();
  const plan = boatPlan({ L: 7.4, B: 2.5, bow: 0.5, keel: 0.62, chine: -0.16, sheerS: 0.5, sheerB: 0.92 }); const hp = hullParts(plan);
  const hb = new THREE.Mesh(hp.bottom, bottomM); hb.castShadow = true; body.add(hb); deform.push(hb);
  for (const gg of [hp.sideL, hp.sideR]) { const m = new THREE.Mesh(gg, paint); m.castShadow = true; body.add(m); deform.push(m); }
  const tr = new THREE.Mesh(hp.transom, paint); body.add(tr); body.add(new THREE.Mesh(hp.cap, white)); body.add(new THREE.Mesh(hp.band, std({ color: 0xd8dde3, metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide })));
  const teak = std({ map: TEX.leather('#b0835a', '#7a5534'), roughness: 0.8 }); const floor = new THREE.Mesh(deckSurf(plan, 0.012, 0.66, () => -0.02, 0.86), teak); floor.receiveShadow = true; body.add(floor);
  const fore = new THREE.Mesh(deckSurf(plan, 0.6, 0.995, (P, u) => P.sheer + 0.015 + 0.09 * (1 - u * u) * (1 - P.b), 0.99), white); fore.castShadow = true; body.add(fore); deform.push(fore);
  const P6 = plan(0.6); const bulk = new THREE.Mesh(new THREE.PlaneGeometry(P6.hw * 1.9, P6.sheer + 0.04), white); bulk.position.set(0, (P6.sheer - 0.02) / 2, P6.z); body.add(bulk);
  // windshield + console + seats
  const ws = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.12, 0.5, 32, 1, true, -1.2, 2.4), glass); ws.scale.set(1, 1, 0.5); ws.position.set(0, P6.sheer + 0.27, P6.z - 0.75); ws.rotation.x = -0.12; body.add(ws);
  const wsF = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.018, 6, 40, 2.4), chrome); wsF.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 1.2 - Math.PI); wsF.scale.set(1, 0.5, 1); wsF.position.set(0, P6.sheer + 0.52, P6.z - 0.78); body.add(wsF);
  const cons = rbox(0.78, 0.86, 0.7, 0.1, white); cons.position.set(0.48, 0.41, P6.z - 0.62); body.add(cons); const dash = rbox(0.7, 0.06, 0.42, 0.03, black); dash.position.set(0.48, 0.86, P6.z - 0.6); dash.rotation.x = -0.35; body.add(dash);
  const cl = canvasScreen(512, 200); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.14), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); scr.position.set(0.48, 0.9, P6.z - 0.58); scr.rotation.set(0.95, Math.PI, 0); scr.position.y += 0.02; body.add(scr);
  const swg = new THREE.Group(); swg.position.set(0.48, 0.92, P6.z - 0.98); swg.rotation.x = -1.05; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 32), chrome)); for (const a of [0, 2.1, 4.2]) { const sp = box(0.02, 0.17, 0.015, chrome); sp.position.set(Math.sin(a) * 0.085, Math.cos(a) * 0.085, 0); sp.rotation.z = -a; swg.add(sp); }
  const thrL = rod(V(0.78, 0.85, P6.z - 0.7), V(0.82, 1.0, P6.z - 0.78), 0.02, chrome); body.add(thrL);
  const cush = std({ map: TEX.leather('#f3efe4', '#b9b09a'), roughness: 0.6 }), cush2 = std({ color: 0x1b3a6b, roughness: 0.6 });
  for (const x of [0.48, -0.48]) { const base = rbox(0.62, 0.4, 0.56, 0.08, white); base.position.set(x, 0.2, P6.z - 1.55); body.add(base); const c = rbox(0.6, 0.14, 0.54, 0.06, cush); c.position.set(x, 0.47, P6.z - 1.55); body.add(c); const bk = rbox(0.6, 0.55, 0.14, 0.06, cush); bk.position.set(x, 0.78, P6.z - 1.85); bk.rotation.x = -0.12; body.add(bk); const pip = rbox(0.62, 0.06, 0.56, 0.03, cush2); pip.position.set(x, 0.4, P6.z - 1.55); body.add(pip); }
  const P1 = plan(0.06); const bench = rbox(P1.hw * 1.7, 0.42, 0.62, 0.1, white); bench.position.set(0, 0.21, P1.z + 0.42); body.add(bench); const bc = rbox(P1.hw * 1.66, 0.14, 0.6, 0.06, cush); bc.position.set(0, 0.48, P1.z + 0.42); body.add(bc); const bb = rbox(P1.hw * 1.66, 0.42, 0.14, 0.06, cush); bb.position.set(0, 0.74, P1.z + 0.12); body.add(bb);
  const lounge = rbox(0.62, 0.42, 1.2, 0.1, white); lounge.position.set(-0.48, 0.21, P6.z - 0.55); body.add(lounge); const lc = rbox(0.6, 0.12, 1.18, 0.05, cush); lc.position.set(-0.48, 0.47, P6.z - 0.55); body.add(lc);
  // bow rail, cleats, ski pylon, nav lights
  for (const s of [1, -1]) { const pts = []; for (const t of [0.66, 0.78, 0.88, 0.96, 0.995]) { const P = plan(t); pts.push([s * Math.max(0.03, P.hw - 0.08), P.sheer + 0.38, P.z]); } body.add(tube(pts, 0.016, chrome, 30)); for (const t of [0.7, 0.84, 0.95]) { const P = plan(t); body.add(rod(V(s * Math.max(0.03, P.hw - 0.08), P.sheer, P.z), V(s * Math.max(0.03, P.hw - 0.08), P.sheer + 0.38, P.z), 0.012, chrome)); } }
  for (const t of [0.04, 0.55]) { const P = plan(t); for (const s of [1, -1]) { const cl2 = box(0.05, 0.04, 0.2, chrome); cl2.position.set(s * (P.hw - 0.07), P.sheer + 0.04, P.z); body.add(cl2); } }
  const pyl = rod(V(0, 0.0, plan(0.2).z), V(0, 1.45, plan(0.2).z - 0.1), 0.035, chrome); body.add(pyl); const pb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), chrome); pb.position.set(0, 1.48, plan(0.2).z - 0.1); body.add(pb);
  const head = LIGHT(0xffffff, 0.8); const PB = plan(0.97); const nav = box(0.12, 0.06, 0.08, head); nav.position.set(0, PB.sheer + 0.12, PB.z); body.add(nav); lampGroups.push({ g: nav, mats: [head], kind: 'head', c: V(0, PB.sheer, PB.z) });
  const navR = emissive(0xff2020, 0.8), navG = emissive(0x20ff40, 0.8); const P8 = plan(0.82); for (const [m, s] of [[navR, 1], [navG, -1]]) { const l = box(0.06, 0.05, 0.12, m); l.position.set(s * (P8.hw + 0.01), P8.sheer - 0.06, P8.z); body.add(l); }
  const tail = emissive(0xffffff, 0.6); const tl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), tail); tl.position.set(0, 1.56, plan(0.2).z - 0.1); body.add(tl);
  const motors = []; for (const s of [0.42, -0.42]) { const o = outboard(); o.g.position.set(s, P1.sheer - 0.42, plan(0).z - 0.2); body.add(o.g); motors.push({ m: o.g, prop: o.prop }); }
  const stand = boatStand(plan, spec.shape.wr); stand.position.y = -spec.shape.wr; body.add(stand);
  const driver = buildRider({ suit: 0x2b3a55, suit2: 0x1a1a1a, helmet: 0xffffff, kind: 'cyclist' }); body.add(driver.group);
  flattenByMaterial(body, new Set([driver.group, swg, hb, tr, fore, stand, ...motors.map(m => m.m)]), new Set([chrome, black, white, cush, cush2]));
  let pa = 0; const ez = P6.z - 1.55;
  const extra = { stand, inter: interStub(V(0.48, 1.42, ez + 0.05), { steer: swg, cluster: cl, hideInFP: [driver.head, driver.parts.torso], accent: std({ emissive: 0x40c8ff }) }), animate(v, dt, fp) {
    boatAnim(root, v); swg.rotation.z = (v.steer || 0) * 2.4; pa += dt * (4 + Math.abs(v.thr || 0) * 70); for (const { m, prop } of motors) { m.rotation.y = (v.steerAngle || 0) * 0.9; prop.rotation.z = pa; }
    driver.pose({ hip: V(0.48, 0.6, ez), neck: V(0.48, 1.2, ez + 0.08), hands: [V(0.62, 0.95, P6.z - 0.96), V(0.34, 0.95, P6.z - 0.96)], feet: [V(0.58, 0.02, P6.z - 1.05), V(0.38, 0.02, P6.z - 1.05)], kneeOut: 0.12 });
    driver.head.visible = driver.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) driver.parts[k].visible = !fp;
  } };
  return finish(spec, { root, body, paint, deform, glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, extra });
}
function buildJetski(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { roughness: 0.18, clearcoat: 1, side: THREE.DoubleSide }); const deform = [], lampGroups = [];
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, roughness: 0.25, clearcoat: 1, side: THREE.DoubleSide }), black = std({ color: 0x141516, roughness: 0.5 }), chrome = shared().chrome, dark = std({ color: 0x23262b, roughness: 0.5, side: THREE.DoubleSide });
  const plan = boatPlan({ L: 3.3, B: 1.18, bow: 0.45, keel: 0.36, chine: -0.1, sheerS: 0.22, sheerB: 0.42 }); const hp = hullParts(plan, 30, 16);
  const hb = new THREE.Mesh(hp.bottom, white); hb.castShadow = true; body.add(hb); deform.push(hb); for (const gg of [hp.sideL, hp.sideR]) { const m = new THREE.Mesh(gg, white); body.add(m); } body.add(new THREE.Mesh(hp.transom, white)); body.add(new THREE.Mesh(hp.band, paint));
  const deckF = new THREE.Mesh(deckSurf(plan, 0.0, 0.995, (P, u) => P.sheer + 0.01 + 0.03 * (1 - u * u), 0.995, 30, 10), dark); body.add(deckF);
  const top = loft([[-1.45, 0.42, 0.22, 0.36, 2.4], [-1.1, 0.5, 0.22, 0.46, 2.6], [0.1, 0.5, 0.25, 0.58, 2.6], [0.8, 0.4, 0.3, 0.74, 2.6], [1.35, 0.2, 0.36, 0.5, 2.4], [1.6, 0.03, 0.4, 0.42, 2.2]]); const tm = new THREE.Mesh(top.patch(0, 1, 0.24, 0.76, 30, 24), paint); tm.castShadow = true; body.add(tm); deform.push(tm);
  const tray = loft([[-1.2, 0.55, 0.22, 0.26, 2], [-1.6, 0.55, 0.22, 0.26, 2]]); void tray;
  const seat = loft([[-1.12, 0.2, 0.46, 0.66, 2.6], [-0.9, 0.24, 0.46, 0.72, 2.6], [0.25, 0.24, 0.56, 0.8, 2.6], [0.5, 0.18, 0.6, 0.82, 2.6]]); body.add(new THREE.Mesh(seat.patch(0, 1, 0, 1, 20, 20), std({ map: TEX.leather('#1c1c1e', '#555'), roughness: 0.6 })));
  for (const s of [1, -1]) { const fr = box(0.3, 0.03, 1.2, dark); fr.position.set(s * 0.42, 0.25, -0.35); body.add(fr); }
  const steerG = new THREE.Group(); steerG.position.set(0, 0.92, 0.72); body.add(steerG); const bar = rod(V(-0.36, 0.1, 0), V(0.36, 0.1, 0), 0.02, chrome); steerG.add(bar); const pod = rbox(0.3, 0.14, 0.24, 0.05, paint); pod.position.y = 0.02; steerG.add(pod); const grips = []; for (const s of [1, -1]) { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.13, 10), black); g.rotation.z = Math.PI / 2; g.position.set(s * 0.39, 0.1, 0); steerG.add(g); const mk = new THREE.Object3D(); mk.position.set(s * 0.37, 0.1, 0); steerG.add(mk); grips.push(mk); }
  const cl = canvasScreen(512, 200); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.08), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); scr.position.set(0, 0.1, -0.06); scr.rotation.set(0.9, Math.PI, 0); steerG.add(scr);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.22, 14), std({ color: 0x2b2d31, metalness: 0.6 })); nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0, -0.08, -1.7); body.add(nozzle);
  const head = LIGHT(0xffffff, 0.5); const hl = box(0.26, 0.06, 0.04, head); hl.position.set(0, 0.68, 1.12); hl.rotation.x = -0.6; body.add(hl); lampGroups.push({ g: hl, mats: [head], kind: 'head', c: V(0, 0.68, 1.12) });
  const tail = emissive(0xff1a1a, 0.3); const tl = box(0.2, 0.04, 0.03, tail); tl.position.set(0, 0.36, -1.47); body.add(tl);
  const stand = boatStand(plan, spec.shape.wr); stand.position.y = -spec.shape.wr; body.add(stand);
  const rider = buildRider({ suit: 0x111111, suit2: 0x2b3a55, helmet: opt.paint || spec.paints[0], kind: 'moto' }); body.add(rider.group);
  const st = { lean: 0 }; const extra = { stand, inter: interStub(V(0, 1.6, -0.25), { steer: steerG, cluster: cl, hideInFP: [rider.head, rider.parts.torso], accent: std({ emissive: 0x18c964 }) }), rider, animate(v, dt, fp) {
    st.lean = lerp(st.lean, clamp(-(v.steer || 0) * 0.45 * clamp((v.speed || 0) / 6, 0, 1), -0.5, 0.5), 1 - Math.exp(-dt * 5)); root.position.set(v.x, v.y, v.z); root.rotation.set(-(v.pitch || 0), v.yaw, (v.roll || 0) + st.lean, 'YXZ'); steerG.rotation.y = -(v.steer || 0) * 0.5;
    root.updateMatrixWorld(true); const hands = grips.map(g => body.worldToLocal(g.getWorldPosition(V(0, 0, 0)))); rider.pose({ hip: V(0, 0.88, -0.38), neck: V(-st.lean * 0.1, 1.45, -0.05), hands, feet: [V(0.34, 0.26, -0.15), V(-0.34, 0.26, -0.15)], kneeOut: 0.5, headPitch: 0.05 });
    rider.head.visible = rider.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) rider.parts[k].visible = !fp;
  } };
  return finish(spec, { root, body, paint, deform, lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, extra });
}
function buildSub(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { roughness: 0.35, clearcoat: 0.5 }); const deform = [], lampGroups = [];
  const black = std({ color: 0x1a1b1e, roughness: 0.6, metalness: 0.4 }), steel = std({ color: 0x8a8f96, metalness: 0.85, roughness: 0.3 }), chrome = shared().chrome;
  const hull = loft([[-3.1, 0.15, 1.25, 1.55, 2], [-2.7, 0.75, 0.75, 2.05, 2.2], [-1.6, 1.25, 0.45, 2.45, 2.4], [0.4, 1.3, 0.4, 2.5, 2.4], [1.4, 1.2, 0.48, 2.4, 2.2], [1.9, 1.0, 0.62, 2.25, 2.1]]); const hm = new THREE.Mesh(hull.patch(0, 1, 0, 1, 40, 40), paint); hm.castShadow = true; body.add(hm); deform.push(hm);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 32, 22, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, transmission: 0 })); dome.rotation.x = Math.PI / 2; dome.scale.set(1, 1, 0.9); dome.position.set(0, 1.45, 1.9); dome.renderOrder = 3; body.add(dome);
  const ringD = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 10, 40), black); ringD.position.set(0, 1.45, 1.9); body.add(ringD);
  const sail = loft([[-0.9, 0.3, 2.3, 3.0, 2.6], [-0.6, 0.38, 2.3, 3.15, 2.6], [0.1, 0.36, 2.3, 3.1, 2.6], [0.35, 0.22, 2.3, 2.9, 2.4]]); const sm = new THREE.Mesh(sail.patch(0, 1, 0, 1, 16, 24), paint); body.add(sm); deform.push(sm); const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.1, 20), steel); hatch.position.set(-0.3, 3.18, 0); body.add(hatch);
  for (const s of [1, -1]) { const skid = box(0.12, 0.12, 4.4, black); skid.position.set(s * 0.95, 0.06, -0.2); body.add(skid); for (const z of [-1.6, 1.0]) body.add(rod(V(s * 0.95, 0.1, z), V(s * 0.75, 0.6, z), 0.06, black)); }
  const thr = []; for (const [x, y, z] of [[1.68, 1.35, -1.0], [-1.68, 1.35, -1.0]]) { const g = new THREE.Group(); g.position.set(x, y, z); body.add(g); const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.32, 24, 1, true), std({ color: 0x1a1b1e, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide })); duct.rotation.x = Math.PI / 2; g.add(duct); const lip = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 24), black); lip.position.z = 0.16; g.add(lip); const pyl = box(0.5, 0.1, 0.3, black); pyl.position.set(-Math.sign(x) * 0.42, 0, 0); g.add(pyl); const mot = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.25, 4, 10), steel); mot.rotation.x = Math.PI / 2; mot.position.z = 0.12; g.add(mot); const p = new THREE.Group(); g.add(p); for (let i = 0; i < 4; i++) { const bl = box(0.06, 0.24, 0.02, steel); bl.position.y = 0.12; const q = new THREE.Group(); q.rotation.z = i * Math.PI / 2; q.add(bl); p.add(q); } thr.push(p); }
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.4, 24, 1, true), std({ color: 0x1a1b1e, side: THREE.DoubleSide })); shroud.rotation.x = Math.PI / 2; shroud.position.set(0, 1.4, -3.2); body.add(shroud); const mainP = new THREE.Group(); mainP.position.set(0, 1.4, -3.2); body.add(mainP); for (let i = 0; i < 5; i++) { const bl = box(0.08, 0.36, 0.02, chrome); bl.position.y = 0.18; bl.rotation.y = 0.4; const q = new THREE.Group(); q.rotation.z = i * Math.PI * 2 / 5; q.add(bl); mainP.add(q); }
  for (const s of [1, -1]) { const fin = box(0.06, 0.9, 0.7, paint); fin.position.set(0, 1.4 + s * 0.75, -2.85); body.add(fin); const hf = box(0.9, 0.06, 0.7, paint); hf.position.set(s * 0.75, 1.4, -2.85); body.add(hf); }
  const head = LIGHT(0xe8f6ff, 1.6); const lamps = []; for (const s of [1, -1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.2, 18), head); l.rotation.x = Math.PI / 2; l.position.set(s * 1.05, 0.65, 2.0); body.add(l); lamps.push(l); } lampGroups.push({ g: lamps[0], mats: [head], kind: 'head', c: V(1.05, 0.65, 2.0) });
  const strobe = emissive(0xff3030, 1); const sb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), strobe); sb.position.set(-0.3, 3.3, -0.6); body.add(sb);
  // cabin inside the dome
  const panel = box(1.2, 0.3, 0.4, std({ color: 0x23262b })); panel.position.set(0, 1.0, 1.65); body.add(panel); const cl = canvasScreen(512, 200); const clm = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.23), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); clm.position.set(0, 1.18, 1.86); clm.rotation.x = -0.6; body.add(clm);
  const seat = box(0.6, 0.15, 0.55, std({ map: TEX.leather('#2b2b2d', '#555'), roughness: 0.7 })); seat.position.set(0, 0.75, 0.9); body.add(seat);
  const pilot = buildRider({ suit: 0xe8581c, suit2: 0x2b3a55, helmet: 0xf2f2f2, kind: 'cyclist' }); body.add(pilot.group);
  flattenByMaterial(body, new Set([pilot.group, hm, sm, mainP, ...thr.map(t => t.parent)]), new Set([black, steel, chrome]));
  let pa = 0, ft = 0; const extra = { inter: interStub(V(0, 1.55, 1.15), { cluster: cl, hideInFP: [pilot.head, pilot.parts.torso], accent: std({ emissive: 0x40c8ff }) }), animate(v, dt, fp) {
    root.position.set(v.x, v.y, v.z); root.rotation.set(-(v.pitch || 0), v.yaw, v.roll || 0, 'YXZ'); pa += dt * (2 + Math.abs(v.thr || 0) * 30); mainP.rotation.z = pa; for (const t of thr) t.rotation.z = -pa * 1.3; ft += dt; strobe.emissiveIntensity = (ft % 1.5) < 0.08 ? 6 : 0.3;
    pilot.pose({ hip: V(0, 0.95, 0.95), neck: V(0, 1.55, 0.95), hands: [V(0.25, 1.15, 1.45), V(-0.25, 1.15, 1.45)], feet: [V(0.15, 0.55, 1.6), V(-0.15, 0.55, 1.6)], kneeOut: 0.2 });
    pilot.head.visible = pilot.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) pilot.parts[k].visible = !fp;
  } };
  return finish(spec, { root, body, paint, deform, lampGroups, lamps: { head: [head], tail: [strobe], rev: [] }, extra });
}

// ------------------------------------------------------------------ GARBAGE TRUCK
function buildGarbage(spec, opt) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt); const deform = [], lampGroups = [];
  const c = truckCab(body, paint, { z0: 2.0, z1: 3.3, zH: 4.4, deform, lampGroups, frameL: 7.8, frameZ: -0.4, top: 3.45, flat: true });
  const white = std({ color: 0xf2f2f2, roughness: 0.35, metalness: 0.1 }); const steel = c.steel; const dark = std({ color: 0x1c1d20, roughness: 0.6 });
  // rounded body box with ribs and a stripe
  const bodyL = loft([[-3.0, 1.18, 1.2, 3.35, 4], [-2.9, 1.22, 1.15, 3.45, 5], [1.5, 1.22, 1.15, 3.45, 5], [1.75, 1.18, 1.2, 3.35, 4]]); const bm = new THREE.Mesh(bodyL.patch(0, 1, 0, 1, 24, 40), paint); bm.castShadow = true; body.add(bm); deform.push(bm);
  const stripeT = canvasTex(1024, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b5e20'; x.font = '900 64px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('깨끗한 우리 동네  ·  CLEAN CITY', w / 2, h / 2 + 4); });
  for (const s of [1, -1]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.5), std({ map: stripeT, roughness: 0.4 })); st.position.set(s * 1.235, 2.3, -0.65); st.rotation.y = s * Math.PI / 2; body.add(st); for (let i = 0; i < 6; i++) { const rb = box(0.04, 2.1, 0.08, steel); rb.position.set(s * 1.24, 2.3, -2.6 + i * 0.85); body.add(rb); } }
  // rear hopper + tailgate (angled), loading lip, steps and grab bars
  const hop = loft([[-4.05, 1.1, 0.75, 2.9, 3.5], [-3.8, 1.18, 0.7, 3.25, 4], [-3.05, 1.2, 0.8, 3.4, 4.5]]); const hm = new THREE.Mesh(hop.patch(0, 1, 0, 1, 12, 30), white); hm.castShadow = true; body.add(hm); deform.push(hm);
  const lip = box(2.3, 0.12, 0.5, steel); lip.position.set(0, 0.95, -4.05); body.add(lip); const mouth = box(1.9, 0.55, 0.05, dark); mouth.position.set(0, 1.35, -4.12); mouth.rotation.x = -0.25; body.add(mouth);
  for (const s of [1, -1]) { const stp = box(0.5, 0.04, 0.3, std({ color: 0x9a9da2, metalness: 0.9, roughness: 0.35, map: TEX.brushed() })); stp.position.set(s * 0.75, 0.62, -4.2); body.add(stp); body.add(rod(V(s * 1.05, 1.0, -4.15), V(s * 1.05, 2.4, -4.0), 0.025, c.chrome)); const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.3, 12), steel); cyl.position.set(s * 1.2, 2.3, -3.5); cyl.rotation.x = 0.6; body.add(cyl); }
  const amber = emissive(0xffa020, 0.6); const bc = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 16), amber); bc.position.set(0, 3.55, -3.6); body.add(bc);
  const { tail, rev } = rearLights(body, -4.15, lampGroups, 1.2);
  const wheels = truckWheels(body, [[2.6, true], [-1.7, false], [-2.7, false]], 0.52);
  flattenByMaterial(body, new Set([c.swg, c.cab, c.bump, ...wheels.map(w => w.piv)]), new Set([c.chrome, c.black, steel]));
  const extra = { inter: interStub(c.eye, { steer: c.swg, cluster: c.cl }), animate(v, dt) { truckAnim(root, v); spinWheels(wheels, v); c.swg.rotation.z = (v.steer || 0) * 2.6; amber.emissiveIntensity = (performance.now() / 1000) % 0.8 < 0.4 ? 2.2 : 0.3; } };
  return finish(spec, { root, body, paint, deform, glass: c.glass, lampGroups, lamps: { head: [c.head], tail: [tail], rev: [rev] }, extra });
}
// ------------------------------------------------------------------ TRACTOR
function lugTire(R, w, n = 22) { // tractor tyre with chevron lugs
  const t = tireGeo(R, w, 0.35, 40); const parts = [t.g]; for (let i = 0; i < n; i++) for (const side of [-1, 1]) { const b = new THREE.BoxGeometry(w * 0.48, 0.07, 0.11); b.rotateY(side * 0.45); b.translate(side * w * 0.22, R + 0.02, side * 0.04); b.rotateX((i + (side > 0 ? 0.5 : 0)) / n * Math.PI * 2); parts.push(b); }
  return { g: H.merge(parts.map(g => g.index ? g.toNonIndexed() : g).map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); return g; })), rimR: t.rimR };
}
function buildTractor(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.7, roughness: 0.3 }); const deform = [], lampGroups = [];
  const dark = std({ color: 0x1b1c1f, roughness: 0.6, metalness: 0.3 }), steel = std({ color: 0x3a3d42, metalness: 0.6, roughness: 0.45 }), chrome = M.chrome, rimM = std({ color: 0xf2c200, metalness: 0.25, roughness: 0.35 }), glass = glassM();
  const Rr = spec.shape.wr, Rf = 0.5, zr = spec.shape.zr, zf = spec.shape.zf;
  const frame = box(0.66, 0.45, 2.7, dark); frame.position.set(0, 0.95, 0.75); body.add(frame);
  const hood = loft([[-0.15, 0.42, 1.05, 1.78, 3.2], [0.3, 0.44, 1.0, 1.82, 3.2], [1.6, 0.42, 1.0, 1.75, 3.2], [2.05, 0.38, 1.02, 1.62, 3.0], [2.18, 0.34, 1.05, 1.5, 2.6]]); const hm = new THREE.Mesh(hood.patch(0, 1, 0, 1, 28, 36), paint); hm.castShadow = true; body.add(hm); deform.push(hm);
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const v = box(0.02, 0.32, 0.06, dark); v.position.set(s * 0.43, 1.38, 0.75 + i * 0.12); body.add(v); }
  // grille with headlights
  const gs = H.rrShape(0.6, 0.5, 0.06); const gf = new THREE.Mesh(new THREE.ExtrudeGeometry(gs, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 }), dark); gf.position.set(0, 1.3, 2.18); body.add(gf);
  for (let i = 0; i < 6; i++) { const b = box(0.5, 0.025, 0.03, chrome); b.position.set(0, 1.12 + i * 0.07, 2.23); body.add(b); }
  const head = LIGHT(0xfff4e0, 1.0); for (const s of [1, -1]) { const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 18), head); hl.rotation.x = Math.PI / 2; hl.position.set(s * 0.22, 1.58, 2.15); body.add(hl); lampGroups.push({ g: hl, mats: [head], kind: 'head', c: V(s * 0.22, 1.58, 2.15) }); }
  // front weights, axle, exhaust, pre-cleaner
  const wm = std({ color: 0x2a2c30, roughness: 0.5, metalness: 0.4 }); for (let i = 0; i < 6; i++) { const w = box(0.17, 0.34, 0.3, wm); w.position.set(-0.45 + i * 0.18, 0.72, 2.42); body.add(w); }
  const axle = box(1.45, 0.16, 0.2, steel); axle.position.set(0, Rf, zf); body.add(axle);
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.25, 14), std({ color: 0x222326, metalness: 0.7, roughness: 0.4 })); ex.position.set(0.26, 2.35, 1.5); body.add(ex); const exg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.5, 14, 1, true), chrome); exg.position.set(0.26, 2.2, 1.5); body.add(exg);
  const pc = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 14), dark); pc.position.set(-0.26, 1.95, 1.5); body.add(pc);
  // platform, rear fenders (with tail lights), cab with posts, roof and glass
  const deck = box(1.6, 0.1, 1.55, dark); deck.position.set(0, 1.27, -0.55); body.add(deck);
  const fg = new THREE.CylinderGeometry(Rr + 0.12, Rr + 0.12, 0.64, 30, 1, true, 0.25, 2.6); fg.rotateZ(Math.PI / 2); const fMat = paint.clone(); fMat.side = THREE.DoubleSide;
  const tail = emissive(0xff1a1a, 0.3), rev = emissive(0xffffff, 0);
  for (const s of [1, -1]) { const f = new THREE.Mesh(fg, fMat); f.position.set(s * 0.97, Rr, zr); f.castShadow = true; body.add(f); deform.push(f); const t = box(0.12, 0.1, 0.05, tail); t.position.set(s * 0.97, Rr + 0.55, zr - 0.7); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: V(s * 0.97, Rr + 0.55, zr - 0.7) }); }
  const posts = [[0.68, 0.2], [-0.68, 0.2], [0.68, -1.3], [-0.68, -1.3]]; for (const [x, z] of posts) body.add(rod(V(x, 1.3, z), V(x * 0.97, 2.9, z), 0.04, dark));
  const roof = rbox(1.6, 0.12, 1.8, 0.05, paint); roof.position.set(0, 2.96, -0.55); roof.castShadow = true; body.add(roof);
  for (const [w, h, x, y, z, ry] of [[1.3, 1.45, 0, 2.15, 0.2, 0], [1.3, 1.45, 0, 2.15, -1.3, 0], [1.45, 1.45, 0.68, 2.15, -0.55, Math.PI / 2], [1.45, 1.45, -0.68, 2.15, -0.55, Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); p.position.set(x, y, z); p.rotation.y = ry; body.add(p); }
  const work = LIGHT(0xfff8e8, 0.6); for (const s of [1, -1]) { const wl = box(0.16, 0.1, 0.06, work); wl.position.set(s * 0.55, 2.86, 0.32); body.add(wl); }
  const amber = emissive(0xffa020, 0.6); const bc = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.14, 16), amber); bc.position.set(0.55, 3.08, -1.2); body.add(bc);
  // seat, steering wheel, dash, driver
  const seatM = std({ color: 0x1a1a1b, roughness: 0.7 }); const seat = rbox(0.5, 0.12, 0.48, 0.04, seatM); seat.position.set(0, 1.62, -0.82); body.add(seat); const sb = rbox(0.5, 0.55, 0.1, 0.04, seatM); sb.position.set(0, 1.92, -1.08); sb.rotation.x = -0.15; body.add(sb);
  const dash = box(0.7, 0.4, 0.25, dark); dash.position.set(0, 1.55, 0.05); body.add(dash);
  const swg = new THREE.Group(); swg.position.set(0, 2.02, -0.2); swg.rotation.x = -0.95; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 30), dark)); body.add(rod(V(0, 1.7, 0.05), V(0, 2.0, -0.18), 0.03, dark));
  const cl = canvasScreen(512, 200);
  const driver = buildRider({ suit: 0x3a5f8a, suit2: 0x2b2b2d, helmet: 0xf2c200, kind: 'cyclist' }); body.add(driver.group);
  driver.pose({ hip: V(0, 1.75, -0.8), neck: V(0, 2.3, -0.76), hands: [V(0.16, 2.0, -0.24), V(-0.16, 2.0, -0.24)], feet: [V(0.18, 1.36, -0.05), V(-0.18, 1.36, -0.05)], kneeOut: 0.15 });
  // three-point hitch
  for (const s of [1, -1]) body.add(rod(V(s * 0.3, 0.78, -1.2), V(s * 0.36, 0.58, -1.8), 0.035, steel)); body.add(rod(V(0, 1.25, -1.2), V(0, 1.05, -1.8), 0.035, steel)); const bar = box(0.9, 0.06, 0.06, steel); bar.position.set(0, 0.58, -1.82); body.add(bar);
  for (const s of [1, -1]) { body.add(rod(V(s * 0.68, 2.6, 0.2), V(s * 0.98, 2.65, 0.3), 0.015, dark)); const mr = box(0.04, 0.26, 0.16, dark); mr.position.set(s * 1.0, 2.62, 0.3); body.add(mr); }
  // wheels: big lugged rears, small ribbed fronts
  const wheels = [];
  for (const [R, w, z, front, x] of [[Rr, 0.52, zr, false, 0.97], [Rf, 0.28, zf, true, 0.82]]) for (const s of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(s * x, R, z); body.add(piv); const spin = new THREE.Group(); piv.add(spin);
    const tg = front ? tireGeo(R, w, 0.5, 36) : lugTire(R, w); const t = new THREE.Mesh(tg.g, M.tire); t.castShadow = true; spin.add(t);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(tg.rimR * 0.98, tg.rimR * 0.98, w * 0.7, 24), rimM); disc.rotation.z = Math.PI / 2; spin.add(disc);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.18, R * 0.22, w * 0.8, 16), steel); hub.rotation.z = Math.PI / 2; hub.position.x = s * 0.05; spin.add(hub);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const n = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 6), chrome); n.rotation.z = Math.PI / 2; n.position.set(s * w * 0.42, Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3); spin.add(n); }
    wheels.push({ piv, spin, front, R });
  }
  flattenByMaterial(body, new Set([swg, driver.group, hm, ...wheels.map(w => w.piv)]), new Set([chrome, dark, steel]));
  const extra = { inter: interStub(V(0, 2.45, -0.62), { steer: swg, cluster: cl, hideInFP: [driver.head, driver.parts.torso] }), animate(v, dt, fp) {
    truckAnim(root, v); const pr = v.wheels[2] || { rot: 0, susp: 0 }, pf = v.wheels[0] || { rot: 0, susp: 0 };
    for (const w of wheels) { const pw = w.front ? pf : pr; w.piv.position.y = w.R - clamp(pw.susp || 0, -0.08, 0.15); w.piv.rotation.y = w.front ? v.steerAngle : 0; w.spin.rotation.x = (pr.rot || 0) * (w.front ? Rr / Rf : 1); }
    swg.rotation.z = (v.steer || 0) * 2.6; amber.emissiveIntensity = (performance.now() / 1000) % 0.9 < 0.3 ? 2.2 : 0.3;
    driver.head.visible = driver.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) driver.parts[k].visible = !fp;
  } };
  return finish(spec, { root, body, paint, deform, glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [rev] }, extra });
}
// ------------------------------------------------------------------ ATV (quad bike)
function buildATV(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const paint = physPaint(spec, opt, { clearcoat: 0.8, roughness: 0.3 }); const deform = [], lampGroups = [];
  const black = std({ color: 0x141516, roughness: 0.55 }), steel = std({ color: 0x2a2c30, metalness: 0.6, roughness: 0.4 }), chrome = M.chrome;
  const R = spec.shape.wr, zf = spec.shape.zf, zr = spec.shape.zr, tw = spec.shape.track / 2;
  // frame tubes
  for (const s of [1, -1]) { body.add(rod(V(s * 0.18, 0.32, -0.75), V(s * 0.18, 0.32, 0.8), 0.025, steel)); body.add(rod(V(s * 0.18, 0.32, 0.8), V(s * 0.16, 0.72, 0.62), 0.022, steel)); }
  // plastics: front and rear fenders/body, tank, seat
  const fr = loft([[0.05, 0.32, 0.5, 0.76, 2.4], [0.25, 0.58, 0.5, 0.8, 3], [0.7, 0.6, 0.48, 0.74, 3], [0.98, 0.42, 0.45, 0.66, 2.6], [1.06, 0.3, 0.48, 0.6, 2.2]]); const fm = new THREE.Mesh(fr.patch(0, 1, 0, 1, 20, 28), paint); fm.castShadow = true; body.add(fm); deform.push(fm);
  const rr = loft([[-1.02, 0.36, 0.5, 0.7, 2.2], [-0.95, 0.58, 0.48, 0.78, 3], [-0.45, 0.6, 0.5, 0.8, 3], [-0.15, 0.34, 0.52, 0.76, 2.4]]); const rm = new THREE.Mesh(rr.patch(0, 1, 0, 1, 18, 28), paint); rm.castShadow = true; body.add(rm); deform.push(rm);
  const tank = rbox(0.4, 0.22, 0.42, 0.08, paint); tank.position.set(0, 0.86, 0.22); body.add(tank);
  const seat = rbox(0.34, 0.14, 0.78, 0.06, std({ color: 0x1a1a1b, roughness: 0.65 })); seat.position.set(0, 0.88, -0.36); body.add(seat);
  // racks
  for (const [z0, z1, y] of [[0.42, 0.92, 0.84], [-0.95, -0.5, 0.86]]) { for (const s of [1, -1]) body.add(rod(V(s * 0.42, y, z0), V(s * 0.42, y, z1), 0.016, black)); for (let i = 0; i < 4; i++) { const z = z0 + (z1 - z0) * i / 3; body.add(rod(V(-0.42, y, z), V(0.42, y, z), 0.014, black)); } }
  // headlights, handlebar, exhaust
  const head = LIGHT(0xffffff, 0.9); for (const s of [1, -1]) { const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), head); hl.rotation.x = Math.PI / 2 - 0.15; hl.position.set(s * 0.2, 0.68, 1.05); body.add(hl); lampGroups.push({ g: hl, mats: [head], kind: 'head', c: V(s * 0.2, 0.68, 1.05) }); }
  const steerG = new THREE.Group(); steerG.position.set(0, 1.0, 0.42); body.add(steerG); steerG.add(rod(V(-0.4, 0.02, 0), V(0.4, 0.02, 0), 0.016, chrome)); const pod = rbox(0.16, 0.08, 0.1, 0.02, black); pod.position.set(0, 0.04, 0.02); steerG.add(pod);
  const grips = []; for (const s of [1, -1]) { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), black); g.rotation.z = Math.PI / 2; g.position.set(s * 0.4, 0.02, 0); steerG.add(g); const mk = new THREE.Object3D(); mk.position.set(s * 0.38, 0.02, 0); steerG.add(mk); grips.push(mk); }
  body.add(rod(V(0, 0.72, 0.55), V(0, 1.0, 0.42), 0.022, steel));
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.38, 14), chrome); ex.rotation.x = Math.PI / 2; ex.position.set(-0.26, 0.62, -0.95); body.add(ex);
  const tail = emissive(0xff1a1a, 0.3); const tl = box(0.14, 0.05, 0.03, tail); tl.position.set(0, 0.66, -1.02); body.add(tl);
  // knobby tyres
  const wheels = []; const rimM = std({ color: 0x2a2c30, metalness: 0.7, roughness: 0.35 });
  for (const [z, front] of [[zf, true], [zr, false]]) for (const s of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(s * tw, R, z); body.add(piv); const spin = new THREE.Group(); piv.add(spin);
    const tg = lugTire(R, 0.24, 16); const t = new THREE.Mesh(tg.g, M.tire); t.castShadow = true; spin.add(t);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(tg.rimR, tg.rimR, 0.17, 20), rimM); rim.rotation.z = Math.PI / 2; spin.add(rim); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), chrome); hub.rotation.z = Math.PI / 2; spin.add(hub);
    wheels.push({ piv, spin, front, R });
  }
  const rider = buildRider({ suit: 0x22262b, suit2: new THREE.Color(opt.paint || spec.paints[0]).getHex(), helmet: opt.paint || spec.paints[0], kind: 'moto' }); body.add(rider.group);
  const cl = canvasScreen(512, 200);
  const extra = { inter: interStub(V(0, 1.62, -0.25), { steer: steerG, cluster: cl, hideInFP: [rider.head, rider.parts.torso] }), rider, animate(v, dt, fp) {
    truckAnim(root, v); spinWheels(wheels, v); steerG.rotation.y = (v.steerAngle || 0) * 0.9;
    root.updateMatrixWorld(true); const hands = grips.map(g => body.worldToLocal(g.getWorldPosition(V(0, 0, 0))));
    rider.pose({ hip: V(0, 1.02, -0.36), neck: V(0, 1.55, -0.12), hands, feet: [V(0.3, 0.42, -0.1), V(-0.3, 0.42, -0.1)], kneeOut: 0.55, headPitch: 0.05 });
    rider.head.visible = rider.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) rider.parts[k].visible = !fp;
  } };
  return finish(spec, { root, body, paint, deform, lampGroups, lamps: { head: [head], tail: [tail], rev: [] }, extra });
}

export { std, physPaint, glassM, interStub, canvasTex, LIGHT, truckWheels, spinWheels, truckCab, rearLights, truckAnim, rbox, boatAnim, boatStand };
