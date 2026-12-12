import * as THREE from 'three';
import { TEX, clamp, lerp } from './util.js?v=56';
import { shared, rod, canvasScreen, flattenByMaterial } from './cars.js?v=56';
import { buildRider, H } from './vehicles2.js?v=56';
import { buildCockpit } from './cockpit.js?v=56';
const { loft, box, slab, tube, V, emissive, tireGeo, spokedRim, discGeo, finish } = H;

// ------------------------------------------------------------------ specs
export const EXTRA2 = [
  {
    id: 'scooter', v3: true, cat: '이륜', kind: 'bike', badge: 'B', name: '벨라 125', cls: '클래식 스쿠터', engine: '125cc 단기통', hp: 12, torque: 11, mass: 200, drive: 'RWD', top: 98, z100: 16,
    desc: '둥근 헤드램프와 크롬 랙, 골목을 누비는 이탈리안 스타일 스쿠터',
    gears: [1], final: 8.6, redline: 9000, idle: 1600, grip: 1.05, cgz: 0, hcg: 0.55, curve: 'na', maxSteer: 0.5,
    sound: { type: 'i4', cyl: 1, rough: 0.35, formant: 1.9, turbo: 0, pops: 0.2, sc: 0, bike: true },
    paints: ['#9fd8c8', '#f2e8d0', '#d42a2a', '#f2c94c', '#2b2d31', '#7fa7d8'], metal: 0.2,
    shape: { L: 1.85, W: 0.72, wr: 0.25, ww: 0.12, zf: 0.62, zr: -0.6, track: 0.45, clear: 0.12, H: 1.2 },
    style: { hlY: 1.0, tlY: 0.8 }, inter: { accent: 0x7cffd0 },
  },
  {
    id: 'kart', v3: true, cat: '스포츠', kind: 'kart', badge: 'K', name: '레이서 K1', cls: '레이싱 카트', engine: '125cc 2행정', hp: 45, torque: 34, mass: 165, drive: 'RWD', top: 125, z100: 5.5,
    desc: '바닥에 붙어 달리는 체감 속도 최고의 카트, 칼 같은 핸들링',
    gears: [1], final: 5.9, redline: 14000, idle: 2200, grip: 1.42, cgz: -0.05, hcg: 0.22, curve: 'na', maxSteer: 0.55, susp: { sag: 0.025, travel: 0.035 },
    sound: { type: 'i4', cyl: 1, rough: 0.55, formant: 2.3, turbo: 0, pops: 0.5, sc: 0, bike: true },
    paints: ['#ff6a00', '#1f8fff', '#d40d1f', '#18c964', '#f5d90a', '#ececec'], metal: 0.1,
    shape: { L: 1.85, W: 1.38, wr: 0.14, ww: 0.2, zf: 0.52, zr: -0.52, track: 1.12, clear: 0.04, H: 1.05 },
    style: { hlY: 0.3, tlY: 0.3 }, inter: { accent: 0xffa040 },
  },
  {
    id: 'dumptruck', v3: true, cat: '공사', kind: 'truck', badge: 'D', name: '타이탄 25T', cls: '덤프트럭', engine: '12.7L 직렬6 디젤', hp: 440, torque: 2200, mass: 14000, drive: 'RWD', top: 100, z100: 26,
    desc: '6×4 덤프트럭. 경적 버튼으로 적재함을 올리고 내려요',
    gears: [9.5, 6.8, 4.9, 3.6, 2.6, 1.9, 1.4, 1.0], final: 4.1, redline: 2300, idle: 600, grip: 0.92, cgz: -0.5, hcg: 1.5, curve: 'turbo', governor: 100, maxSteer: 0.55, susp: { sag: 0.12, travel: 0.17 },
    sound: { type: 'diesel', cyl: 6, rough: 0.7, formant: 0.45, turbo: 0.55, pops: 0, sc: 0 }, airbrake: true, dump: true,
    paints: ['#f2b400', '#d23a2a', '#2f6fd1', '#e8e8e8', '#2e7d32', '#ff7a00'], metal: 0.35,
    shape: { L: 8.6, W: 2.5, wr: 0.55, ww: 0.32, zf: 2.9, zr: -2.6, track: 2.05, clear: 0.35, H: 3.45 },
    style: { hlY: 1.15, tlY: 1.1 }, inter: { accent: 0xffb020 },
  },
  {
    id: 'plane', v3: true, cat: '하늘', kind: 'plane', badge: 'P', name: '스카이호크 172', cls: '경비행기', engine: '180마력 수평대향 4기통', hp: 180, torque: 0, mass: 1100, drive: '프로펠러', top: 230, z100: '—',
    desc: '높은 날개의 4인승 경비행기. 활주로에서 이륙해 하늘을 날아요',
    gears: [1], final: 1, redline: 2700, idle: 900, grip: 1, cgz: 0, hcg: 1, curve: 'na', wing: 16.2, thrust: 3300,
    sound: { type: 'flat4', cyl: 4, rough: 0.25, formant: 1.1, turbo: 0, pops: 0, sc: 0 },
    paints: ['#f4f4f4', '#c8102e', '#1b3a6b', '#e8b400', '#2e7d32', '#232428'], metal: 0.25,
    shape: { L: 8.3, W: 11, wr: 0.2, ww: 0.15, zf: 1.6, zr: -0.4, track: 2.5, clear: 0.2, H: 2.7 },
    style: { hlY: 1.0, tlY: 1.6 }, inter: { accent: 0x40c8ff },
  },
];
export function buildExtra3(spec, opt = {}) {
  if (spec.id === 'scooter') return buildScooter(spec, opt);
  if (spec.id === 'kart') return buildKart(spec, opt);
  if (spec.id === 'dumptruck') return buildDump(spec, opt);
  return buildPlane(spec, opt);
}
const physPaint = (spec, opt, o = {}) => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(opt.paint || spec.paints[0]), metalness: spec.metal, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, ...o });
const std = (o) => new THREE.MeshStandardMaterial(o);
function interStub(eye, extra = {}) { return Object.assign({ group: new THREE.Group(), steer: new THREE.Group(), cluster: canvasScreen(512, 200), screen: canvasScreen(64, 64), eye, mirrorMat: new THREE.MeshBasicMaterial(), mirrorMesh: new THREE.Object3D(), mirrorPos: V(0, 0, 0), accent: std({ emissive: 0x40c8ff }), noMirror: true, hideInFP: [] }, extra); }
function fatTire(R, w, rimR) { const p = []; const r = Math.min(0.03, w * 0.25); p.push(new THREE.Vector2(rimR, -w / 2 + 0.005)); for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI / 2; p.push(new THREE.Vector2(R - r + Math.cos(a) * r, -w / 2 + r + Math.sin(a) * r)); } for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; p.push(new THREE.Vector2(R - r + Math.cos(a) * r, w / 2 - r + Math.sin(a) * r)); } p.push(new THREE.Vector2(rimR, w / 2 - 0.005)); const g = new THREE.LatheGeometry(p, 36); g.rotateZ(Math.PI / 2); return g; }
function wheelSet(R, w, rimMat, tireMat, spokes = 5, kind = 'split') { const g = new THREE.Group(); const tg = tireGeo(R, w); const t = new THREE.Mesh(tg.g, tireMat); t.castShadow = true; g.add(t); g.add(spokedRim(tg.rimR, w * 0.9, rimMat, spokes, kind)); return g; }

// ------------------------------------------------------------------ SCOOTER
function buildScooter(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = physPaint(spec, opt); const cream = new THREE.MeshPhysicalMaterial({ color: 0xf3ead6, roughness: 0.35, clearcoat: 0.8 }); const chrome = M.chrome; const blackG = std({ color: 0x141416, roughness: 0.4, metalness: 0.3 });
  const seatM = std({ map: TEX.leather('#5a3a22', '#2a1a10'), roughness: 0.65 }); const deform = [];
  // rear cowl (bulbous)
  const cowl = loft([[-0.82, 0.03, 0.5, 0.62], [-0.7, 0.16, 0.36, 0.76], [-0.5, 0.23, 0.3, 0.8], [-0.28, 0.24, 0.3, 0.8], [-0.08, 0.2, 0.32, 0.76], [0.06, 0.1, 0.38, 0.66], [0.12, 0.02, 0.42, 0.56]]);
  const cm = new THREE.Mesh(cowl.patch(0, 1, 0.08, 0.92, 48, 36), paint); cm.castShadow = true; body.add(cm); deform.push(cm);
  // floorboard with rubber strips, leg shield
  const fb = box(0.34, 0.06, 0.62, paint); fb.position.set(0, 0.33, 0.24); body.add(fb); deform.push(fb);
  for (let i = 0; i < 5; i++) { const s = box(0.3, 0.012, 0.03, blackG); s.position.set(0, 0.366, 0.0 + i * 0.12); body.add(s); }
  const shield = loft([[0.5, 0.2, 0.32, 1.0, 2.4], [0.58, 0.22, 0.3, 1.02, 2.4], [0.64, 0.17, 0.34, 0.98, 2.4]]); const sh = new THREE.Mesh(shield.patch(0, 1, 0, 1, 20, 36), paint); sh.castShadow = true; body.add(sh); deform.push(sh);
  const horn = box(0.12, 0.08, 0.02, chrome); horn.position.set(0, 0.86, 0.66); body.add(horn);
  // seat + chrome rack + tail light + plate
  const seat = loft([[-0.62, 0.08, 0.77, 0.83], [-0.5, 0.16, 0.77, 0.88], [-0.15, 0.17, 0.77, 0.9], [0.05, 0.13, 0.75, 0.86]]); body.add(new THREE.Mesh(seat.patch(0, 1, 0, 1, 20, 24), seatM));
  for (const s of [1, -1]) body.add(tube([[s * 0.13, 0.8, -0.62], [s * 0.15, 0.82, -0.8], [s * 0.1, 0.8, -0.9]], 0.012, chrome, 10)); body.add(rod(V(0.1, 0.8, -0.9), V(-0.1, 0.8, -0.9), 0.012, chrome));
  const tail = emissive(0xff1a1a, 0.4); const tl = box(0.12, 0.05, 0.03, tail); tl.position.set(0, 0.64, -0.84); body.add(tl);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.09), std({ map: TEX.plate('마포 가 0125'), roughness: 0.4 })); plate.rotation.y = Math.PI; plate.position.set(0, 0.54, -0.86); body.add(plate);
  // engine/swingarm + exhaust under right side
  const eng = box(0.18, 0.18, 0.4, std({ color: 0x5a5d62, metalness: 0.7, roughness: 0.4 })); eng.position.set(-0.06, 0.28, -0.42); body.add(eng);
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.4, 14), chrome); ex.rotation.x = Math.PI / 2; ex.position.set(-0.17, 0.3, -0.58); body.add(ex);
  const rear = new THREE.Group(); rear.position.set(0, 0.25, -0.6); body.add(rear); rear.add(wheelSet(0.25, 0.12, M.chrome, M.tire, 5));
  // front: steering column with headset, round headlamp, fender, fork
  const headPt = V(0, 1.02, 0.6), axle = V(0, 0.25, 0.66); const axis = V(0, 0, 0).subVectors(headPt, axle).normalize();
  const fork = new THREE.Group(); fork.position.copy(headPt); fork.quaternion.setFromUnitVectors(V(0, 1, 0), axis); body.add(fork);
  const steerG = new THREE.Group(); fork.add(steerG); const content = new THREE.Group(); content.quaternion.copy(fork.quaternion).invert(); content.position.copy(headPt).applyQuaternion(content.quaternion).negate(); steerG.add(content);
  content.add(rod(V(0, 1.0, 0.6), V(0, 0.42, 0.65), 0.035, blackG)); content.add(rod(V(0.05, 0.42, 0.65), V(0.05, 0.25, 0.66), 0.025, blackG));
  const fend = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), paint); fend.scale.set(0.5, 0.9, 1); fend.position.set(0, 0.28, 0.66); fend.rotation.x = -0.2; content.add(fend); deform.push(fend);
  const hs = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), paint); hs.scale.set(1.5, 0.75, 1.0); hs.position.set(0, 1.04, 0.6); content.add(hs); deform.push(hs);
  const head = emissive(0xfff6e0, 1.3); const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.075, 28), head); lamp.position.set(0, 1.05, 0.745); content.add(lamp); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.012, 8, 28), chrome); ring.position.copy(lamp.position); content.add(ring);
  const grips = []; for (const s of [1, -1]) { content.add(rod(V(s * 0.1, 1.04, 0.58), V(s * 0.33, 1.03, 0.55), 0.013, chrome)); const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 10), cream); gp.position.set(s * 0.36, 1.03, 0.54); gp.rotation.z = Math.PI / 2; content.add(gp); const mk = new THREE.Object3D(); mk.position.set(s * 0.35, 1.03, 0.54); content.add(mk); grips.push(mk);
    content.add(rod(V(s * 0.24, 1.05, 0.57), V(s * 0.3, 1.24, 0.53), 0.006, chrome)); const mir = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 20), chrome); mir.rotation.x = Math.PI / 2; mir.position.set(s * 0.31, 1.26, 0.53); content.add(mir); }
  const front = new THREE.Group(); front.position.copy(axle); content.add(front); front.add(wheelSet(0.24, 0.11, M.chrome, M.tire, 5));
  const cl = canvasScreen(512, 200); const dash = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); dash.position.set(0, 1.12, 0.52); dash.rotation.set(-0.9, Math.PI, 0, 'YXZ'); content.add(dash);
  const rider = buildRider({ suit: 0x2b3a55, suit2: 0x1a1a1a, helmet: opt.paint || spec.paints[0], kind: 'moto' }); body.add(rider.group);
  flattenByMaterial(body, new Set([rider.group, fork, rear, cm, fb, sh, hs, fend]), new Set([chrome, blackG, M.tire]));
  const st = { lean: 0 };
  const extra = {
    inter: interStub(V(0, 1.5, -0.1), { cluster: cl, hideInFP: [rider.head, rider.parts.torso] }), rider,
    animate(v, dt, fp) {
      const target = clamp(-Math.atan2(v.ayLat, 9.81) * 1.05, -0.7, 0.7) * clamp(v.speed / 3, 0, 1); st.lean = lerp(st.lean, target, 1 - Math.exp(-dt * 7));
      root.position.set(v.x, v.y - v.wr, v.z); root.rotation.set(-v.pitch * 0.4, v.yaw, st.lean, 'YXZ');
      steerG.rotation.y = v.steerAngle * 1.3; front.rotation.x = v.wheels[0].rot; rear.rotation.x = v.wheels[2].rot;
      root.updateMatrixWorld(true); const hands = grips.map(g => body.worldToLocal(g.getWorldPosition(V(0, 0, 0))));
      rider.pose({ hip: V(0, 0.92, -0.3), neck: V(-st.lean * 0.04, 1.47, -0.22), hands, feet: [V(0.11, 0.38, 0.16), V(-0.11, 0.38, 0.16)], kneeOut: 0.15, headPitch: -0.05 });
      rider.head.visible = rider.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) rider.parts[k].visible = !fp;
    },
  };
  return finish(spec, { root, body, paint, deform, lampGroups: [{ g: lamp, mats: [head], kind: 'head', c: V(0, 1.05, 0.74) }, { g: tl, mats: [tail], kind: 'tail', c: V(0, 0.64, -0.84) }], lamps: { head: [head], tail: [tail], rev: [] }, extra });
}

// ------------------------------------------------------------------ GO-KART
function buildKart(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = physPaint(spec, opt, { roughness: 0.25 }); const steel = std({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 }); const blackP = std({ color: 0x151517, roughness: 0.45 }); const carbon = std({ map: TEX.carbon(), roughness: 0.35, metalness: 0.3 });
  const deform = [];
  // tube frame
  for (const s of [1, -1]) { body.add(tube([[s * 0.28, 0.12, -0.7], [s * 0.3, 0.1, -0.2], [s * 0.26, 0.1, 0.35], [s * 0.18, 0.12, 0.72]], 0.016, steel, 24)); body.add(rod(V(s * 0.3, 0.1, -0.5), V(s * 0.62, 0.12, -0.52), 0.014, steel)); body.add(rod(V(s * 0.26, 0.11, 0.45), V(s * 0.56, 0.13, 0.52), 0.014, steel)); }
  body.add(rod(V(0.18, 0.12, 0.72), V(-0.18, 0.12, 0.72), 0.016, steel)); body.add(rod(V(0.28, 0.12, -0.7), V(-0.28, 0.12, -0.7), 0.016, steel));
  const tray = box(0.5, 0.012, 1.15, carbon); tray.position.set(0, 0.095, 0.05); body.add(tray);
  // nose cone + front bumper, side pods, rear bumper
  const nose = loft([[0.5, 0.3, 0.08, 0.2, 2.6], [0.68, 0.34, 0.07, 0.24, 2.6], [0.86, 0.3, 0.07, 0.22, 2.6], [0.96, 0.2, 0.08, 0.17, 2.6]]); const nm = new THREE.Mesh(nose.patch(0, 1, 0, 1, 24, 28), paint); nm.castShadow = true; body.add(nm); deform.push(nm);
  const panel = loft([[0.38, 0.16, 0.12, 0.2], [0.48, 0.17, 0.12, 0.5, 2.6], [0.55, 0.15, 0.14, 0.52, 2.6]]); const pm = new THREE.Mesh(panel.patch(0, 1, 0, 1, 12, 24), paint); body.add(pm); deform.push(pm);
  const numT = canvasScreen(128, 128); numT.ctx.fillStyle = '#ffffff'; numT.ctx.beginPath(); numT.ctx.arc(64, 64, 60, 0, 7); numT.ctx.fill(); numT.ctx.fillStyle = '#111'; numT.ctx.font = '900 84px Rajdhani,sans-serif'; numT.ctx.textAlign = 'center'; numT.ctx.fillText('7', 64, 94); numT.tex.needsUpdate = true;
  const num = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), std({ map: numT.tex, roughness: 0.5 })); num.position.set(0, 0.36, 0.555); num.rotation.x = -0.35; body.add(num);
  for (const s of [1, -1]) { const pod = loft([[-0.42, 0.06, 0.1, 0.18, 2.5], [-0.25, 0.12, 0.08, 0.26, 2.5], [0.1, 0.12, 0.08, 0.26, 2.5], [0.28, 0.07, 0.1, 0.2, 2.5]]); const p = new THREE.Mesh(pod.patch(0, 1, 0, 1, 20, 20), paint); p.position.x = s * 0.5; p.castShadow = true; body.add(p); deform.push(p); }
  const rb = loft([[-0.98, 0.5, 0.1, 0.24, 2.4], [-0.9, 0.62, 0.08, 0.28, 2.4], [-0.8, 0.6, 0.1, 0.26, 2.4]]); const rbm = new THREE.Mesh(rb.patch(0, 1, 0, 1, 12, 30), blackP); body.add(rbm); deform.push(rbm);
  // seat, engine, exhaust, chain, fuel tank
  const seat = loft([[-0.55, 0.15, 0.12, 0.62, 2.2], [-0.38, 0.2, 0.1, 0.5, 2.2], [-0.15, 0.18, 0.12, 0.26, 2.2]]); body.add(new THREE.Mesh(seat.patch(0.05, 0.95, 0, 1, 16, 20), blackP));
  const eng = box(0.16, 0.24, 0.26, std({ color: 0x3a3d42, metalness: 0.7, roughness: 0.4 })); eng.position.set(-0.42, 0.26, -0.45); body.add(eng); const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 16), steel); cyl.position.set(-0.42, 0.44, -0.45); body.add(cyl); for (let i = 0; i < 5; i++) { const f = box(0.17, 0.008, 0.17, steel); f.position.set(-0.42, 0.4 + i * 0.025, -0.45); body.add(f); }
  body.add(tube([[-0.42, 0.42, -0.38], [-0.55, 0.5, -0.2], [-0.62, 0.42, -0.45], [-0.6, 0.35, -0.8]], 0.035, std({ color: 0x8a8f99, metalness: 1, roughness: 0.3 }), 24));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.2, 16), std({ color: 0xf2f2f2, roughness: 0.3, transparent: true, opacity: 0.85 })); tank.position.set(0, 0.24, 0.3); body.add(tank);
  // steering column + wheel
  const col = new THREE.Group(); col.position.set(0, 0.5, 0.18); col.rotation.x = -0.9; body.add(col); body.add(rod(V(0, 0.14, 0.52), V(0, 0.5, 0.18), 0.014, steel));
  const sw = new THREE.Group(); col.add(sw); sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 10, 40), blackP)); for (const a of [0, 2.1, 4.2]) { const sp = box(0.02, 0.14, 0.012, steel); sp.position.set(Math.sin(a) * 0.07, Math.cos(a) * 0.07, 0); sp.rotation.z = -a; sw.add(sp); }
  const gl = [], gr = []; for (const [arr, s] of [[gl, 1], [gr, -1]]) { const mk = new THREE.Object3D(); mk.position.set(s * 0.14, 0.02, 0); sw.add(mk); arr.push(mk); }
  // wheels
  const rimM = std({ color: 0xcfd3d8, metalness: 0.9, roughness: 0.25 }); const wheels = [];
  for (const [x, z, w, front] of [[0.56, 0.52, 0.13, true], [-0.56, 0.52, 0.13, true], [0.58, -0.52, 0.2, false], [-0.58, -0.52, 0.2, false]]) { const piv = new THREE.Group(); piv.position.set(x, 0.14, z); body.add(piv); const spin = new THREE.Group(); piv.add(spin); spin.add(new THREE.Mesh(fatTire(0.14, w, 0.085), M.tire)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, w * 0.92, 18), rimM); hub.rotation.z = Math.PI / 2; spin.add(hub); wheels.push({ piv, spin, front }); }
  body.add(rod(V(0.58, 0.14, -0.52), V(-0.58, 0.14, -0.52), 0.02, steel));
  const driver = buildRider({ suit: opt.paint || spec.paints[0], suit2: 0x111111, helmet: 0xffffff, kind: 'moto' }); body.add(driver.group);
  const head = emissive(0xffffff, 0.2), tail = emissive(0xff1a1a, 0.2);
  flattenByMaterial(body, new Set([driver.group, col, nm, pm, rbm, ...wheels.map(w => w.piv), ...body.children.filter(c => c.isMesh && c.material === paint)]), new Set([steel]));
  const extra = {
    inter: interStub(V(0, 0.98, -0.28), { steer: sw, hideInFP: [driver.head, driver.parts.torso] }), rider: driver,
    animate(v, dt, fp) {
      root.position.set(v.x, v.y - v.wr, v.z); root.rotation.set(-v.pitch, v.yaw, v.roll, 'YXZ');
      for (let i = 0; i < 4; i++) { const w = wheels[i]; w.piv.position.y = 0.14 - clamp(v.wheels[i].susp || 0, -0.03, 0.05); w.piv.rotation.y = w.front ? v.steerAngle : 0; w.spin.rotation.x = v.wheels[i].rot; }
      sw.rotation.z = v.steer * 1.6; root.updateMatrixWorld(true); const hl = body.worldToLocal(gl[0].getWorldPosition(V(0, 0, 0))), hr = body.worldToLocal(gr[0].getWorldPosition(V(0, 0, 0)));
      driver.pose({ hip: V(0, 0.28, -0.32), neck: V(0, 0.82, -0.36), hands: [hl, hr], feet: [V(0.1, 0.18, 0.6), V(-0.1, 0.18, 0.6)], kneeOut: 0.35, headPitch: 0.05 });
      driver.head.visible = driver.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) driver.parts[k].visible = !fp;
    },
  };
  return finish(spec, { root, body, paint, deform, lampGroups: [], lamps: { head: [head], tail: [tail], rev: [] }, extra });
}

// ------------------------------------------------------------------ DUMP TRUCK (6x4)
function buildDump(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = physPaint(spec, opt, { roughness: 0.35, clearcoat: 0.6 }); const steel = std({ color: 0x3a3d42, metalness: 0.6, roughness: 0.5 }); const chrome = M.chrome; const black = std({ color: 0x121314, roughness: 0.6 });
  const bedM = std({ color: 0x6e7176, metalness: 0.55, roughness: 0.55, map: TEX.brushed() }); const glass = new THREE.MeshPhysicalMaterial({ color: 0x1b2836, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  const deform = []; const lampGroups = [];
  // frame
  for (const s of [1, -1]) { const r = box(0.16, 0.3, 8.0, steel); r.position.set(s * 0.45, 1.05, -0.4); body.add(r); }
  // hood + cab
  const hood = loft([[2.25, 1.12, 1.05, 2.55, 2.4], [2.9, 1.1, 1.0, 2.5, 2.4], [3.6, 1.06, 0.95, 2.35, 2.4], [4.05, 0.98, 0.95, 2.15, 2.4], [4.18, 0.92, 0.98, 2.0, 2.2]]);
  const hm = new THREE.Mesh(hood.patch(0, 1, 0, 1, 30, 36), paint); hm.castShadow = true; body.add(hm); deform.push(hm);
  const cab = loft([[0.85, 1.22, 1.2, 3.42, 3.2], [1.0, 1.25, 1.1, 3.5, 3.2], [1.9, 1.25, 1.1, 3.48, 3.2], [2.3, 1.22, 1.1, 3.2, 3.2], [2.38, 1.18, 1.15, 2.6, 3.2]]);
  const cm = new THREE.Mesh(cab.patch(0, 1, 0, 1, 30, 40), paint); cm.castShadow = true; body.add(cm); deform.push(cm);
  const lining = std({ color: 0x3a3d42, roughness: 0.85, side: THREE.BackSide }); for (const [t0, t1, a0, a1] of [[0, 1, 0, 0.3], [0, 1, 0.7, 1], [0, 0.95, 0.43, 0.57], [0, 0.3, 0.3, 0.7], [0.3, 0.95, 0.3, 0.33], [0.3, 0.95, 0.67, 0.7]]) { const lm = new THREE.Mesh(cab.patch(t0, t1, a0, a1, 10, 10), lining); lm.scale.set(0.99, 0.997, 0.997); body.add(lm); }
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.85), glass); ws.position.set(0, 3.0, 2.28); ws.rotation.x = -0.32; body.add(ws);
  for (const s of [1, -1]) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.75), glass); sw.position.set(s * 1.255, 2.95, 1.62); sw.rotation.y = s * Math.PI / 2; body.add(sw); }
  const visor = box(2.3, 0.08, 0.35, paint); visor.position.set(0, 3.46, 2.3); visor.rotation.x = 0.2; body.add(visor);
  // grille, bumper, lights
  const head = emissive(0xfff4e0, 1.2); const { bump } = H.truckFront(body, { front: 4.2, gy: 1.62, gw: 1.7, gh: 1.0, hy: 1.25, hx: 0.98, by: 0.95, bw: 2.5, lampGroups, deform, head, steel, plate: '경기 82 사 2501' });
  for (const s of [1, -1]) { const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.55, 14, 1, true), chrome); horn.rotation.x = Math.PI / 2; horn.position.set(s * 0.35, 3.62, 1.6); body.add(horn); }
  const amber = emissive(0xffa020, 0.6); for (let i = -2; i <= 2; i++) { const m = box(0.12, 0.06, 0.08, amber); m.position.set(i * 0.3, 3.56, 2.2); body.add(m); }
  // exhaust stack, air intake, tanks, steps, mirrors
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 16), chrome); stack.position.set(-1.05, 2.6, 0.75); body.add(stack); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 16), black); cap.position.set(-1.05, 3.85, 0.75); body.add(cap);
  const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.0, 18), chrome); intake.position.set(1.08, 2.2, 0.72); body.add(intake);
  for (const s of [1, -1]) { const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.1, 24), chrome); tk.rotation.x = Math.PI / 2; tk.position.set(s * 1.0, 0.95, 0.35); body.add(tk); const st = box(0.4, 0.04, 0.4, chrome); st.position.set(s * 1.1, 0.62, 1.35); body.add(st);
    body.add(rod(V(s * 1.25, 3.0, 2.15), V(s * 1.55, 3.1, 2.05), 0.02, black)); const mr = box(0.06, 0.55, 0.22, black); mr.position.set(s * 1.6, 2.95, 2.0); body.add(mr); const mg = box(0.01, 0.5, 0.18, M.mirror); mg.position.set(s * 1.6 - s * 0.03, 2.95, 1.98); body.add(mg); }
  // dump body on a rear hinge
  const bed = new THREE.Group(); bed.position.set(0, 1.25, -4.3); body.add(bed);
  const bedParts = [[2.5, 0.12, 5.0, 0, 0.06, 2.5], [0.1, 1.55, 5.0, 1.2, 0.84, 2.5], [0.1, 1.55, 5.0, -1.2, 0.84, 2.5], [2.5, 1.9, 0.1, 0, 1.0, 5.0], [2.5, 1.3, 0.1, 0, 0.72, 0.02]];
  for (const [w, h, d, x, y, z] of bedParts) { const m = box(w, h, d, paint); m.position.set(x, y, z); m.castShadow = true; bed.add(m); deform.push(m); }
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const rb = box(0.08, 1.5, 0.1, paint); rb.position.set(s * 1.27, 0.8, 0.5 + i * 1.0); bed.add(rb); }
  const canopy = box(2.5, 0.1, 0.9, paint); canopy.position.set(0, 2.0, 5.4); canopy.rotation.x = 0.12; bed.add(canopy);
  const floor = box(2.3, 0.02, 4.8, bedM); floor.position.set(0, 0.13, 2.5); bed.add(floor);
  const load = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x6e4d2e, roughness: 1, flatShading: true })); load.scale.set(1.08, 0.95, 2.3); load.position.set(0, 0.14, 2.55); load.castShadow = true; bed.add(load); const tip = new THREE.Object3D(); tip.position.set(0, 0.45, -0.25); bed.add(tip);
  const ram = new THREE.Group(); ram.position.set(0, 1.25, -0.9); body.add(ram); const ram1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 16), steel), ram2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 16), chrome); ram.add(ram1, ram2);
  // rear lights, mud flaps
  const tail = emissive(0xff1a1a, 0.3), rev = emissive(0xffffff, 0); for (const s of [1, -1]) { const t = box(0.3, 0.14, 0.05, tail); t.position.set(s * 1.0, 1.05, -4.42); body.add(t); lampGroups.push({ g: t, mats: [tail], kind: 'tail', c: V(s * 1.0, 1.05, -4.42) }); const r = box(0.12, 0.1, 0.05, rev); r.position.set(s * 0.7, 1.05, -4.42); body.add(r); const mf = box(0.6, 0.5, 0.02, black); mf.position.set(s * 1.0, 0.55, -3.75); body.add(mf); }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.26), std({ map: TEX.plate('경기 82 사 2501'), roughness: 0.4 })); plate.rotation.y = Math.PI; plate.position.set(0, 0.95, -4.45); body.add(plate);
  // wheels: front single, rear tandem duals
  const rimM = std({ color: 0xd8d8d8, metalness: 0.85, roughness: 0.3 }); const wheels = [];
  for (const [z, front] of [[2.9, true], [-2.1, false], [-3.1, false]]) for (const s of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(s * (front ? 1.02 : 0.88), 0.55, z); body.add(piv); const spin = new THREE.Group(); piv.add(spin);
    for (const off of front ? [0] : [-0.17, 0.17]) { const tg = tireGeo(0.55, 0.3, 0.3); const t = new THREE.Mesh(tg.g, M.tire); t.position.x = off; t.castShadow = true; spin.add(t); const rim = new THREE.Mesh(discGeo(tg.rimR * 0.98, 10), rimM); rim.position.x = off + s * 0.15; rim.rotation.y = Math.PI / 2; spin.add(rim); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.12, 16), chrome); hub.rotation.z = Math.PI / 2; hub.position.x = s * 0.2; spin.add(hub); wheels.push({ piv, spin, front, z });
  }
  // cab interior
  const dashM = std({ color: 0x24262a, roughness: 0.7 }); const dash = box(2.3, 0.5, 0.5, dashM); dash.position.set(0, 2.25, 2.05); body.add(dash);
  const cl = canvasScreen(512, 200); const clm = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.22), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); clm.position.set(0.55, 2.52, 1.84); clm.rotation.x = -0.35; body.add(clm);
  const swg = new THREE.Group(); swg.position.set(0.55, 2.38, 1.62); swg.rotation.x = -1.0; body.add(swg); swg.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 10, 40), black)); for (const a of [0, 2.1, 4.2]) { const sp = box(0.03, 0.22, 0.02, black); sp.position.set(Math.sin(a) * 0.11, Math.cos(a) * 0.11, 0); sp.rotation.z = -a; swg.add(sp); }
  for (const s of [1, -1]) { const seat = box(0.55, 0.5, 0.5, std({ map: TEX.leather('#2b2b2d', '#555'), roughness: 0.7 })); seat.position.set(s * 0.55, 1.75, 1.15); body.add(seat); const bk = box(0.55, 0.75, 0.12, seat.material); bk.position.set(s * 0.55, 2.3, 0.92); body.add(bk); }
  flattenByMaterial(body, new Set([bed, ram, swg, hm, cm, bump, ...wheels.map(w => w.piv)]), new Set([chrome, steel, black]));
  let tilt = 0;
  const extra = {
    inter: interStub(V(0.55, 2.95, 1.25), { steer: swg, cluster: cl, accent: std({ emissive: 0xffb020 }) }),
    dumpUp: false, pourRig: { mode: 'bed', tip, load, loadS: [1.08, 0.95, 2.3], left: 1, tilt: () => tilt, at: 0.42, rate: 0.2, vol: 1.1, spread: 1.6 },
    animate(v, dt) {
      root.position.set(v.x, v.y - v.wr, v.z); root.rotation.set(-v.pitch, v.yaw, v.roll, 'YXZ');
      for (const w of wheels) { const pi = w.front ? 0 : 2; const pw = v.wheels[pi] || { rot: 0 }; w.piv.position.y = 0.55 - clamp(pw.susp || 0, -0.1, 0.2); w.piv.rotation.y = w.front ? v.steerAngle : 0; w.spin.rotation.x = pw.rot; }
      swg.rotation.z = (v.steer || 0) * 2.6;
      tilt = lerp(tilt, this && this.dumpUp ? 0.78 : 0, 1 - Math.exp(-dt * 0.9)); bed.rotation.x = -tilt;
      // ram from frame to bed front underside
      bed.updateMatrix(); const tip = V(0, 0.05, 3.6).applyMatrix4(bed.matrix); const base = ram.position; const d = V(0, 0, 0).subVectors(tip, base); const L = d.length(); ram.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      ram1.scale.y = Math.max(0.6, L * 0.55); ram1.position.y = ram1.scale.y / 2; ram2.scale.y = L; ram2.position.y = L / 2;
    },
  };
  return finish(spec, { root, body, paint, deform, glassParts: [], glass, lampGroups, lamps: { head: [head], tail: [tail], rev: [rev] }, extra });
}

// ------------------------------------------------------------------ LIGHT AIRPLANE
function buildPlane(spec, opt) {
  const M = shared(); const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = physPaint(spec, opt, { roughness: 0.28 }); const stripe = new THREE.MeshPhysicalMaterial({ color: opt.paint === '#1b3a6b' ? 0xe8b400 : 0x1b3a6b, roughness: 0.3, clearcoat: 1 }); const stripe2 = new THREE.MeshPhysicalMaterial({ color: 0xc8102e, roughness: 0.3, clearcoat: 1 });
  const metal = std({ color: 0xb8bcc2, metalness: 0.85, roughness: 0.3 }); const black = std({ color: 0x141416, roughness: 0.5 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x223040, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
  const deform = [];
  // fuselage
  const fus = loft([[-5.3, 0.04, 1.55, 1.75, 2.2], [-4.6, 0.12, 1.45, 1.82, 2.2], [-3.2, 0.3, 1.15, 1.95, 2.3], [-1.9, 0.5, 0.95, 2.08, 2.5], [-0.8, 0.58, 0.9, 2.22, 2.7], [0.5, 0.6, 0.92, 2.25, 2.7], [1.3, 0.56, 0.98, 2.0, 2.6], [2.05, 0.48, 1.05, 1.78, 2.4], [2.55, 0.3, 1.18, 1.62, 2.2], [2.75, 0.12, 1.3, 1.52, 2.0]]);
  const fm = new THREE.Mesh(fus.patch(0, 1, 0, 1, 70, 48), paint); fm.castShadow = true; body.add(fm); deform.push(fm);
  const strips = []; for (const [a, b, m] of [[0.27, 0.3, stripe], [0.7, 0.73, stripe], [0.305, 0.317, stripe2], [0.683, 0.695, stripe2]]) { const sm = new THREE.Mesh(fus.patch(0.02, 0.9, a, b, 60, 3), m); sm.scale.set(1.004, 1.002, 1); body.add(sm); deform.push(sm); strips.push(sm); }
  // windows
  const wsm = new THREE.Mesh(fus.patch(0.79, 0.86, 0.4, 0.6, 14, 14), glass); wsm.scale.set(1.008, 1.008, 1); wsm.renderOrder = 2; body.add(wsm);
  for (const [a, b] of [[0.33, 0.42], [0.58, 0.67]]) { const sg = new THREE.Mesh(fus.patch(0.6, 0.78, a, b, 14, 8), glass); sg.scale.set(1.01, 1.004, 1); sg.renderOrder = 2; body.add(sg); }
  // cabin lining seen from inside (leaves the windows open)
  const lining = std({ color: 0x55585e, roughness: 0.85, side: THREE.BackSide });
  for (const [t0, t1, a0, a1] of [[0.45, 0.9, 0.0, 0.33], [0.45, 0.9, 0.67, 1.0], [0.45, 0.79, 0.42, 0.58], [0.45, 0.6, 0.33, 0.42], [0.45, 0.6, 0.58, 0.67], [0.78, 0.9, 0.33, 0.4], [0.78, 0.9, 0.6, 0.67]]) { const lm = new THREE.Mesh(fus.patch(t0, t1, a0, a1, 12, 10), lining); lm.scale.set(0.985, 0.995, 1); body.add(lm); }
  // wing (high, slight taper), struts, ailerons
  const wingG = new THREE.BoxGeometry(11, 0.14, 1.55, 40, 1, 6); const wp = wingG.attributes.position; for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), y = wp.getY(i), z = wp.getZ(i); const t = Math.abs(x) / 5.5; const ch = lerp(1, 0.72, Math.max(0, (t - 0.45) / 0.55)); const zz = (z + 0.4) * ch - 0.4; const camber = (1 - ((z + 0.1) / 0.8) ** 2) * 0.06; wp.setXYZ(i, x, (y > 0 ? y + camber : y * 0.6) + Math.abs(x) * 0.025, zz); } wingG.computeVertexNormals();
  const wing = new THREE.Mesh(wingG, paint); wing.position.set(0, 2.28, -0.35); wing.castShadow = true; body.add(wing); deform.push(wing);
  const ail = []; for (const s of [1, -1]) { const a = new THREE.Group(); a.position.set(s * 4.0, 2.28 + 4.0 * 0.025, -1.08); body.add(a); const m = box(2.4, 0.06, 0.32, paint); m.position.set(0, 0, -0.16); a.add(m); ail.push(a);
    body.add(rod(V(s * 0.55, 1.05, -0.2), V(s * 2.7, 2.28, -0.25), 0.045, metal)); const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), emissive(s > 0 ? 0xff2020 : 0x20ff40, 0.6)); tip.position.set(s * 5.52, 2.28 + 5.5 * 0.025, -0.1); tip.name = s > 0 ? 'navL' : 'navR'; body.add(tip); }
  // tail: stabilizer + elevator, fin + rudder
  const stab = box(3.4, 0.08, 0.8, paint); stab.position.set(0, 1.62, -4.85); body.add(stab); deform.push(stab);
  const elev = new THREE.Group(); elev.position.set(0, 1.62, -5.25); body.add(elev); const em = box(3.2, 0.05, 0.4, paint); em.position.z = -0.2; elev.add(em);
  const fsh = new THREE.Shape(); fsh.moveTo(-4.55, 1.7); fsh.lineTo(-5.15, 3.0); fsh.lineTo(-5.5, 3.0); fsh.lineTo(-5.45, 1.7); fsh.closePath(); const finG = new THREE.ExtrudeGeometry(fsh, { depth: 0.07, bevelEnabled: false }); finG.rotateY(-Math.PI / 2); finG.translate(0.035, 0, 0);
  const fin = new THREE.Mesh(finG, paint); fin.castShadow = true; body.add(fin);
  const rud = new THREE.Group(); rud.position.set(0, 2.35, -5.5); body.add(rud); const rm = box(0.05, 1.3, 0.38, stripe); rm.position.set(0, 0, -0.17); rud.add(rm);
  const strobe = emissive(0xffffff, 0.3); const sb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), strobe); sb.position.set(0, 3.05, -5.4); body.add(sb);
  // engine cowl + spinner + propeller
  const prop = new THREE.Group(); prop.position.set(0, 1.42, 2.82); body.add(prop);
  const spin = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 24), metal); spin.rotation.x = Math.PI / 2; spin.position.z = 0.16; prop.add(spin);
  const blades = new THREE.Group(); prop.add(blades); for (const s of [1, -1]) { const bl = box(0.13, 0.95, 0.04, black); bl.position.y = s * 0.5; bl.rotation.y = s * 0.3; blades.add(bl); const tipm = box(0.13, 0.08, 0.045, std({ color: 0xf2c200 })); tipm.position.y = s * 0.93; blades.add(tipm); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })); disc.position.z = 0.02; prop.add(disc);
  // landing gear with wheel fairings
  const wh = []; const tg = tireGeo(0.2, 0.15, 0.4);
  for (const [x, z, y] of [[1.25, -0.25, 0.2], [-1.25, -0.25, 0.2], [0, 1.65, 0.19]]) { const g = new THREE.Group(); g.position.set(x, y, z); body.add(g); const sp = new THREE.Group(); g.add(sp); sp.add(new THREE.Mesh(tg.g, M.tire)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14), metal); hub.rotation.z = Math.PI / 2; sp.add(hub); const fair = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 10), paint); fair.scale.set(0.45, 0.8, 1.6); fair.position.set(0, 0.08, 0); g.add(fair); wh.push(sp);
    body.add(rod(V(x === 0 ? 0 : x * 0.35, x === 0 ? 1.05 : 0.95, z), V(x, y + 0.12, z), x === 0 ? 0.04 : 0.05, metal)); }
  // cockpit interior
  const panelM = std({ color: 0x1c1e22, roughness: 0.75 }); const panel = box(1.05, 0.28, 0.12, panelM); panel.position.set(0, 1.58, 1.15); body.add(panel);
  const cl = canvasScreen(512, 200); const clm = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); clm.position.set(0.12, 1.6, 1.085); clm.rotation.y = Math.PI; body.add(clm);
  const yoke = new THREE.Group(); yoke.position.set(0.3, 1.45, 0.98); body.add(yoke); yoke.add(rod(V(0, 0, 0), V(0, 0, 0.2), 0.02, metal)); const yh = box(0.3, 0.05, 0.04, black); yh.position.z = -0.02; yoke.add(yh); for (const s of [1, -1]) { const hg = box(0.04, 0.12, 0.04, black); hg.position.set(s * 0.15, 0.04, -0.02); yoke.add(hg); }
  for (const s of [1, -1]) { const seat = box(0.48, 0.12, 0.5, std({ map: TEX.leather('#3a3328', '#6a5a44'), roughness: 0.7 })); seat.position.set(s * 0.3, 1.18, 0.35); body.add(seat); const bk = box(0.48, 0.7, 0.1, seat.material); bk.position.set(s * 0.3, 1.55, 0.08); bk.rotation.x = -0.15; body.add(bk); }
  const pilot = buildRider({ suit: 0x3a4a5a, suit2: 0x22262b, helmet: 0x2a2d32, kind: 'cyclist' }); body.add(pilot.group);
  const land = emissive(0xfff6e0, 0.6); const ll = box(0.18, 0.06, 0.05, land); ll.position.set(1.6, 2.24, 0.42); body.add(ll);
  const navL = body.getObjectByName('navL').material, navR = body.getObjectByName('navR').material;
  flattenByMaterial(body, new Set([prop, pilot.group, yoke, elev, rud, fm, ...strips, wing, stab, fin, ...ail, ...wh.map(w => w.parent)]), new Set([metal, black]));
  let ft = 0;
  const extra = {
    inter: interStub(V(0.3, 2.02, 0.38), { steer: yoke, cluster: cl, accent: std({ emissive: 0x40c8ff }), hideInFP: [pilot.head, pilot.parts.torso] }), rider: pilot,
    animate(v, dt, fp, night) {
      root.position.set(v.x, v.y, v.z); const q = v.q || [0, 0, 0, 1]; root.quaternion.set(q[0], q[1], q[2], q[3]);
      blades.rotation.z = -(v.prop || 0); const fast = (v.thr || 0) > 0.12 || (v.prop || 0) > 0 && (v.rpm || 0) > 1200; blades.visible = !fast; disc.visible = fast;
      const jx = v.joyX || 0, jy = v.joyY || 0; ail[0].rotation.x = -jx * 0.35; ail[1].rotation.x = jx * 0.35; elev.rotation.x = jy * 0.4; rud.rotation.y = clamp(-(v.w ? v.w[1] : 0) * 0.6, -0.4, 0.4);
      for (const w of wh) w.rotation.x = v.wheels ? v.wheels[0].rot : 0;
      yoke.position.z = 0.98 - jy * 0.06; yoke.rotation.z = -jx * 0.6;
      ft += dt; strobe.emissiveIntensity = (ft % 1.3) < 0.06 ? 8 : 0.2; navL.emissiveIntensity = navR.emissiveIntensity = night ? 3 : 1.2;
      root.updateMatrixWorld(true);
      pilot.pose({ hip: V(0.3, 1.32, 0.3), neck: V(0.3, 1.82, 0.18), hands: [V(0.44, 1.5, 0.9).add(V(0, jy * -0.05, jy * 0.06)), V(0.16, 1.5, 0.9).add(V(0, jy * -0.05, jy * 0.06))], feet: [V(0.4, 1.08, 1.0), V(0.2, 1.08, 1.0)], kneeOut: 0.1, headPitch: 0 });
      pilot.head.visible = pilot.parts.torso.visible = !fp; for (const k of ['sL', 'sR', 'uaL', 'uaR']) pilot.parts[k].visible = !fp;
      ck.update(v, fp, dt); clm.visible = yoke.visible = pilot.group.visible = !fp; // first person: the real instrument panel instead
    },
  };
  const ck = buildCockpit('ga', V(0.3, 2.02, 0.38)); root.add(ck.group);
  return finish(spec, { root, body, paint, deform, glass, glassParts: [], lampGroups: [{ g: ll, mats: [land], kind: 'head', c: V(1.6, 2.24, 0.42) }], lamps: { head: [land], tail: [navL, navR], rev: [] }, extra });
}
