// ALL DRIVE — tanks and their weapons: a main battle tank with a cannon, a missile tank whose guided missile you fly yourself,
// and what they do to the world: explosions with a boom, craters dug into the ground, holes punched in walls, and buildings
// that collapse into rubble after enough hits.
import * as THREE from 'three';
import { clamp, lerp } from './util.js?v=56';
import { physPaint, interStub, rearLights, truckAnim, rbox } from './vehicles4.js?v=56';
import { buildRider, H } from './vehicles2.js?v=56';
const { box, V, emissive, finish } = H;
const std = (o) => new THREE.MeshStandardMaterial(o);

// ------------------------------------------------------------------ specs
const heavy = { type: 'diesel', cyl: 12, rough: 0.95, formant: 0.3, turbo: 0.75, pops: 0, sc: 0 };
const tankBase = { tank: true, cat: '군사', kind: 'truck', tracked: true, engine: '1500마력 디젤', hp: 1500, torque: 4600, mass: 55000, drive: '궤도', top: 70, z100: '—',
  gears: [3.2, 2.1, 1.4, 1.0], final: 6.5, redline: 2700, idle: 650, grip: 1.4, cgz: 0, hcg: 1.2, curve: 'turbo', maxSteer: 0.25, susp: { sag: 0.06, travel: 0.12 }, sound: heavy, metal: 0.15,
  paints: ['#4b5a35', '#a8905e', '#5f6468', '#d6dad4', '#2c302a'], shape: { L: 7.4, W: 3.6, wr: 0.45, ww: 0.6, zf: 2.4, zr: -2.4, track: 2.9, clear: 0.45, H: 2.6 }, style: { hlY: 1.3, tlY: 1.2 }, inter: { accent: 0x9bd26a }, cam: [15, 5.6] };
export const TANKS = [
  { ...tankBase, id: 'tank', badge: 'T', name: '흑표 전차', short: '탱크', cls: '주력 전차', desc: '화면을 끌어서 포탑을 돌리고, 발사 버튼으로 포탄을 쏴요. 벽에 맞으면 구멍이 나고 여러 번 맞으면 무너져요' },
  { ...tankBase, id: 'atgm', missile: true, badge: 'M', name: '현무 유도탄 전차', short: '유도탄 탱크', cls: '유도탄 전차', desc: '유도탄을 쏘면 화면이 유도탄을 따라가요. 조이스틱으로 직접 조종하고, 땅이나 벽에 박히면 펑! 하고 탱크로 돌아와요', paints: ['#5a6340', '#8f7a52', '#4d5358', '#c9cec6', '#2c302a'] },
];

// ------------------------------------------------------------------ textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c, rep = [1, 1]) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; return t; }
let CAMO = null; function camoTex() { // grey-scale blotches, multiplied by the chosen paint colour
  if (CAMO) return CAMO; const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 512, 512); let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [col, n, sz] of [['#9a9a9a', 26, 70], ['#6a6a6a', 22, 55], ['#f2f2f2', 14, 40]]) { g.fillStyle = col; for (let i = 0; i < n; i++) { const x = r() * 512, y = r() * 512; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = sz * (0.55 + r() * 0.6); const px = x + Math.cos(a) * rr * 1.4, py = y + Math.sin(a) * rr; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.fill(); for (const [dx, dy] of [[512, 0], [-512, 0], [0, 512], [0, -512]]) { g.save(); g.translate(dx, dy); g.fill(); g.restore(); } } }
  for (let i = 0; i < 9000; i++) { const v = 120 + r() * 120; g.fillStyle = `rgba(${v},${v},${v},.08)`; g.fillRect(r() * 512, r() * 512, 2, 2); } // dust and wear
  return (CAMO = ctex(c, [0.35, 0.35])); }
let TRK = null; function trackTex() { if (TRK) return TRK; const c = canvas(64, 256), g = c.getContext('2d'); g.fillStyle = '#17181a'; g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 16) { g.fillStyle = '#2c2e31'; g.fillRect(2, y + 2, 60, 10); g.fillStyle = '#4a4c50'; g.fillRect(4, y + 3, 56, 2); g.fillStyle = '#0c0c0d'; g.fillRect(28, y + 4, 8, 8); } return (TRK = ctex(c, [1, 1])); }

// ------------------------------------------------------------------ the tank model
export function buildTank(spec, opt = {}) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const deform = [], lampGroups = [];
  const paint = physPaint(spec, opt, { clearcoat: 0, roughness: 0.82, metalness: 0.12, map: camoTex() });
  const steel = std({ color: 0x3a3d3f, metalness: 0.55, roughness: 0.55 }), black = std({ color: 0x141516, roughness: 0.8 }), rubber = std({ color: 0x1a1b1c, roughness: 0.95 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0c1a24, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.85 });
  const eUV = (g, k = 0.25) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); return g; };
  // ---- running gear: tracks, seven road wheels a side, drive sprocket at the back, idler at the front, skirts
  const tm = std({ map: trackTex().clone(), roughness: 0.9, metalness: 0.3 }); tm.map.needsUpdate = true; const tracks = [], wheels = [];
  for (const s of [1, -1]) {
    const tr = new THREE.Group(); tr.position.set(s * 1.45, 0, 0); body.add(tr); const len = 6.0, rr = 0.52; const sh = new THREE.Shape(); sh.moveTo(-len / 2, 0); sh.lineTo(len / 2, 0); sh.absarc(len / 2, rr, rr, -Math.PI / 2, Math.PI / 2, false); sh.lineTo(-len / 2, rr * 2); sh.absarc(-len / 2, rr, rr, Math.PI / 2, Math.PI * 1.5, false);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.62, bevelEnabled: false, curveSegments: 18 }); g.rotateY(Math.PI / 2); g.translate(-0.31, 0, 0); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + 0.31, p.getZ(i) * 0.9 + p.getY(i) * 0.9);
    const m = new THREE.Mesh(g, s > 0 ? tm : tm.clone()); if (s < 0) { m.material.map = tm.map.clone(); m.material.map.needsUpdate = true; } m.castShadow = true; tr.add(m); tracks.push(m);
    for (let i = 0; i < 7; i++) { const z = -2.6 + i * 0.866; const w = new THREE.Group(); w.position.set(0, 0.42, z); tr.add(w); const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.5, 20), rubber); rim.rotation.z = Math.PI / 2; w.add(rim);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.52, 16), paint); hub.rotation.z = Math.PI / 2; w.add(hub); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.56, 10), steel); cap.rotation.z = Math.PI / 2; w.add(cap); wheels.push(w); }
    for (const [z, y, r, teeth] of [[-3.0, 0.62, 0.42, true], [3.0, 0.6, 0.4, false]]) { const w = new THREE.Group(); w.position.set(0, y, z); tr.add(w); const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.56, teeth ? 12 : 20), teeth ? steel : paint); d.rotation.z = Math.PI / 2; w.add(d); const c2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.35, 0.6, 10), steel); c2.rotation.z = Math.PI / 2; w.add(c2); wheels.push(w); }
    for (let i = 0; i < 4; i++) { const ret = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 10), steel); ret.rotation.z = Math.PI / 2; ret.position.set(0, 0.97, -2.1 + i * 1.4); tr.add(ret); }
    for (let i = 0; i < 6; i++) { const sk = box(0.07, 0.68, 1.02, paint); sk.position.set(s * 1.79, 0.92, -2.85 + i * 1.08); body.add(sk); deform.push(sk); } // skirt panels
    const fen = box(0.72, 0.06, 6.9, paint); fen.position.set(s * 1.5, 1.28, -0.15); body.add(fen); }
  // ---- hull: sloped glacis, engine deck at the back
  const hs = new THREE.Shape(); [[-3.45, 0.5], [3.0, 0.5], [3.62, 0.92], [2.42, 1.5], [-3.3, 1.52], [-3.45, 1.3]].forEach(([z, y], i) => (i ? hs.lineTo(z, y) : hs.moveTo(z, y))); hs.closePath(); // side profile (z, y)
  const hg = eUV(new THREE.ExtrudeGeometry(hs, { depth: 2.4, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 })); hg.rotateY(-Math.PI / 2); hg.translate(1.2, 0, 0); const hull = new THREE.Mesh(hg, paint); hull.castShadow = true; hull.receiveShadow = true; body.add(hull); deform.push(hull);
  const deck = box(3.0, 0.08, 3.4, paint); deck.position.set(0, 1.53, -1.6); body.add(deck);
  for (let i = 0; i < 8; i++) { const gr = box(2.2, 0.03, 0.07, black); gr.position.set(0, 1.58, -3.1 + i * 0.16); body.add(gr); } // engine grilles
  for (const s of [1, -1]) { const ex = box(0.5, 0.25, 0.08, black); ex.position.set(s * 0.8, 1.15, -3.47); body.add(ex); } // exhaust outlets
  for (const s of [1, -1]) { const tow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 6, 12), steel); tow.position.set(s * 0.95, 0.72, 3.25); tow.rotation.y = Math.PI / 2; body.add(tow); }
  const hl = emissive(0xfff4e0, 1.2); for (const s of [1, -1]) { const h = box(0.22, 0.14, 0.08, hl); h.position.set(s * 1.3, 1.36, 2.6); body.add(h); const guard = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 4, 10, Math.PI), steel); guard.position.set(s * 1.3, 1.36, 2.66); body.add(guard); }
  lampGroups.push({ g: hull, mats: [hl], kind: 'head', c: V(0, 1.36, 2.7) });
  const { tail } = rearLights(body, -3.48, lampGroups, 1.3);
  // ---- turret (yaws), gun (elevates and recoils)
  const turret = new THREE.Group(); turret.position.set(0, 1.52, -0.25); body.add(turret);
  const ts = new THREE.Shape(); const tp = [[-1.55, -1.85], [-1.72, 0.35], [-1.3, 1.75], [-0.5, 2.3], [0.5, 2.3], [1.3, 1.75], [1.72, 0.35], [1.55, -1.85]]; ts.moveTo(tp[0][0], -tp[0][1]); for (const [x, z] of tp.slice(1)) ts.lineTo(x, -z); ts.closePath(); // top view, shape y = -z so that after rotating up the front faces +z
  const tg = eUV(new THREE.ExtrudeGeometry(ts, { depth: 0.82, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 })); tg.rotateX(-Math.PI / 2); tg.translate(0, 0.06, 0); const tur = new THREE.Mesh(tg, paint); tur.castShadow = true; tur.receiveShadow = true; turret.add(tur); deform.push(tur);
  const bustle = box(2.7, 0.62, 0.9, paint); bustle.position.set(0, 0.44, -2.25); turret.add(bustle); for (let i = 0; i < 5; i++) { const rail = box(2.9, 0.04, 0.04, black); rail.position.set(0, 0.85, -1.9 - i * 0.22); turret.add(rail); } // stowage basket
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.3, 0.12, 32), steel); ring.position.y = 0.02; turret.add(ring);
  const cup = new THREE.Group(); cup.position.set(-0.62, 0.9, -0.35); turret.add(cup); cup.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.24, 18), paint), { castShadow: true })); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const pr = box(0.12, 0.08, 0.05, glass); pr.position.set(Math.cos(a) * 0.4, 0.06, Math.sin(a) * 0.4); pr.rotation.y = -a + Math.PI / 2; cup.add(pr); }
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16), paint); hatch.position.set(-0.32, 0.16, 0.0); hatch.rotation.z = 1.25; cup.add(hatch);
  const gs = box(0.36, 0.36, 0.5, paint); gs.position.set(0.72, 1.06, 1.0); turret.add(gs); const gsg = box(0.28, 0.24, 0.02, glass); gsg.position.set(0.72, 1.08, 1.26); turret.add(gsg); // gunner's sight
  const pano = new THREE.Group(); pano.position.set(-0.75, 0.9, 0.55); turret.add(pano); pano.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.45, 12), steel).translateY(0.22)); const ph = box(0.34, 0.26, 0.3, paint); ph.position.y = 0.55; pano.add(ph); const pg = box(0.24, 0.16, 0.02, glass); pg.position.set(0, 0.56, 0.16); pano.add(pg);
  for (const s of [1, -1]) { for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 10), steel); t.rotation.x = -0.9; t.rotation.z = s * 0.35; t.position.set(s * (1.45 - i * 0.12), 0.75, 1.05 + i * 0.09); turret.add(t); } // smoke grenade launchers
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 2.4, 6), black); ant.position.set(s * 1.25, 2.0, -2.45); turret.add(ant); }
  const mg = new THREE.Group(); mg.position.set(0.3, 0.92, -0.6); turret.add(mg); mg.add(box(0.22, 0.2, 0.5, steel)); const mgb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), black); mgb.rotation.x = Math.PI / 2; mgb.position.set(0, 0.05, 0.6); mg.add(mgb);
  const gun = new THREE.Group(); gun.position.set(0, 0.45, 2.1); turret.add(gun); const mant = rbox(0.95, 0.62, 0.5, 0.06, paint); mant.position.set(0, 0, 0.12); gun.add(mant);
  const slide = new THREE.Group(); gun.add(slide); const bar = (r0, r1, z0, z1, m = paint) => { const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, 20); g.rotateX(Math.PI / 2); g.translate(0, 0, (z0 + z1) / 2); const me = new THREE.Mesh(g, m); me.castShadow = true; slide.add(me); return me; };
  const bm = std({ color: 0x3f4a2e, roughness: 0.7, metalness: 0.2 }); bar(0.13, 0.12, 0.3, 1.4); bar(0.1, 0.095, 1.4, 2.6, bm); bar(0.14, 0.14, 2.6, 3.2); bar(0.095, 0.09, 3.2, 4.9, bm); bar(0.09, 0.085, 4.9, 6.3, bm); bar(0.105, 0.105, 6.3, 6.45, steel); // thermal sleeve, fume extractor, muzzle sensor
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, 6.5); slide.add(muzzle);
  let pod = null; const podTubes = [];
  if (spec.missile) { // four missiles in a launcher on the right of the turret, their noses showing
    pod = new THREE.Group(); pod.position.set(1.78, 0.55, 0.3); turret.add(pod); const cas = rbox(0.62, 0.62, 1.7, 0.05, paint); pod.add(cas); const arm = box(0.3, 0.2, 0.5, steel); arm.position.set(-0.35, -0.1, 0); pod.add(arm);
    for (let i = 0; i < 4; i++) { const x = (i % 2 ? 0.14 : -0.14), y = (i < 2 ? 0.14 : -0.14); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), black); t.rotation.x = Math.PI / 2; t.position.set(x, y, 0.86); pod.add(t); const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x9a9fa6, metalness: 0.5, roughness: 0.35 })); nose.rotation.x = Math.PI / 2; nose.position.set(x, y, 0.86); pod.add(nose); podTubes.push(nose); } }
  // commander standing in the hatch
  const cmd = buildRider({ suit: 0x55603d, suit2: 0x3d4530, helmet: 0x4a5236, kind: 'cyclist' }); cup.add(cmd.group); cmd.pose({ hip: V(0, -0.45, 0), neck: V(0, 0.18, 0.02), hands: [V(0.3, 0.12, 0.28), V(-0.3, 0.12, 0.28)], feet: [V(0.14, -1.2, 0.1), V(-0.14, -1.2, 0.1)], kneeOut: 0.1 });
  const eye = V(0.72, 2.85, 0.95);
  let recoil = 0, rock = 0, rockV = 0; const tmpQ = new THREE.Quaternion();
  const extra = { tankParts: { turret, gun, slide, muzzle, pod, podTubes },
    inter: interStub(eye, { accent: std({ emissive: 0x9bd26a }), hideInFP: [cmd.head, cmd.parts.torso], noMirror: true }),
    // the gun just fired: barrel slides back, the hull rocks
    kick(k = 1) { recoil = 0.55 * k; rockV -= 0.9 * k; },
    animate(v, dt, fp) {
      dt = dt || 0.016; truckAnim(root, v); const yr = v.yawRate || 0;
      for (const [i, m] of tracks.entries()) { const side = i ? -1 : 1; m.material.map.offset.y = (m.userData.o = (m.userData.o || 0) - (v.vLong || 0) * dt * 0.42 + side * yr * dt * 0.6); }
      for (const w of wheels) w.rotation.x += ((v.vLong || 0) + (w.parent.position.x > 0 ? -1 : 1) * yr * 1.4) * dt / 0.4;
      const aim = this.aim || { yaw: 0, pitch: 0 }; turret.rotation.y += Math.atan2(Math.sin(aim.yaw - turret.rotation.y), Math.cos(aim.yaw - turret.rotation.y)) * Math.min(1, dt * 4);
      gun.rotation.x = lerp(gun.rotation.x, -clamp(aim.pitch, -0.08, 0.3), Math.min(1, dt * 4));
      recoil = Math.max(0, recoil - dt * 1.2); slide.position.z = -recoil; rockV += (-rock * 60 - rockV * 7) * dt; rock += rockV * dt; body.rotation.x = rock * 0.05;
      if (pod) for (const [i, t] of podTubes.entries()) t.visible = (this.ammo ?? 4) > i;
      cmd.head.visible = cmd.parts.torso.visible = !fp; void tmpQ;
    } };
  void tail; void deck;
  return finish(spec, { root, body, paint, deform, lampGroups, lamps: { head: [hl], tail: [tail], rev: [] }, glass: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.4 }), extra });
}

// ------------------------------------------------------------------ the weapon system
// env: { scene(), map(), smoke, sparks, audio, onShake(k), onFlash(), onMissileEnd() }
export function makeWeapons(env) {
  const shells = [], blasts = [], rubble = []; let missile = null, hold = 0, holdPos = null, camPos = null, camLook = null;
  const tv = V(), tv2 = V(), q = [];
  // ---- shared visuals
  const glowT = (() => { const c = canvas(128, 128), g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,200,90,.95)'); gr.addColorStop(0.6, 'rgba(255,110,20,.45)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const fireMat = () => new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  const flashL = new THREE.PointLight(0xffb060, 0, 80, 1.6); let flashT = 0;
  const craterTex = (() => { const c = canvas(256, 256), g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 4, 128, 128, 128); gr.addColorStop(0, 'rgba(14,10,8,1)'); gr.addColorStop(0.35, 'rgba(34,26,20,.97)'); gr.addColorStop(0.62, 'rgba(70,56,42,.9)'); gr.addColorStop(0.8, 'rgba(40,32,26,.55)'); gr.addColorStop(1, 'rgba(30,26,22,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 140; i++) { const a = r() * 6.283, d = 30 + r() * 95; g.fillStyle = `rgba(${20 + r() * 30 | 0},${16 + r() * 22 | 0},${12 + r() * 16 | 0},${0.3 + r() * 0.5})`; g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 7, 1 + r() * 4, a, 0, 6.283); g.fill(); }
    for (let i = 0; i < 14; i++) { const a = r() * 6.283; g.strokeStyle = 'rgba(10,8,6,.5)'; g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(128 + Math.cos(a) * 40, 128 + Math.sin(a) * 40); g.lineTo(128 + Math.cos(a + (r() - 0.5) * 0.3) * (90 + r() * 30), 128 + Math.sin(a + (r() - 0.5) * 0.3) * (90 + r() * 30)); g.stroke(); } // scorch streaks
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const holeTex = (() => { const c = canvas(128, 128), g = c.getContext('2d'); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(6,5,5,1)'); gr.addColorStop(0.45, 'rgba(18,16,15,.95)'); gr.addColorStop(0.7, 'rgba(40,36,32,.6)'); gr.addColorStop(1, 'rgba(30,28,26,0)'); g.fillStyle = gr; g.beginPath(); for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283, d = 42 + r() * 22; k ? g.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d) : g.moveTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); } g.closePath(); g.fill();
    g.strokeStyle = 'rgba(12,10,9,.7)'; for (let i = 0; i < 9; i++) { const a = r() * 6.283; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30); let x = 64 + Math.cos(a) * 30, y = 64 + Math.sin(a) * 30; for (let k = 0; k < 4; k++) { x += Math.cos(a + (r() - 0.5)) * 9; y += Math.sin(a + (r() - 0.5)) * 9; g.lineTo(x, y); } g.stroke(); } // cracks
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const craterMat = std({ map: craterTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const holeMat = std({ map: holeTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const dirtMat = std({ color: 0x5a4a38, roughness: 1, flatShading: true }); const chunkMat = std({ color: 0x8d8a84, roughness: 0.9, flatShading: true });
  let decals = new THREE.Group(); decals.name = 'weaponDecals';
  const ensure = () => { const sc = env.scene(); if (!sc) return; if (decals.parent !== sc) sc.add(decals); if (flashL.parent !== sc) sc.add(flashL); };

  // ---- craters: they dip the ground (physics) and leave a scorched bowl with a raised dirt rim
  function craterAt(x, z, r, depth) {
    const map = env.map(); if (!map) return; if (!map._crat) { const h0 = map.height; map._h0 = h0; map._crat = [];
      map._cb = [1e9, -1e9, 1e9, -1e9]; map.height = (px, pz) => { let h = h0(px, pz); const b = map._cb; if (px < b[0] || px > b[1] || pz < b[2] || pz > b[3]) return h; for (const c of map._crat) { const dx = px - c.x, dz = pz - c.z; const d2 = dx * dx + dz * dz; if (d2 > c.R2) continue; const d = Math.sqrt(d2) / c.r; h += d < 1 ? -c.depth * (1 - d * d) : c.depth * 0.3 * Math.max(0, 1 - Math.abs(d - 1.15) / 0.2); } return h; }; }
    let c = map._crat.find(k => Math.hypot(k.x - x, k.z - z) < k.r * 0.8);
    if (c) { c.r = Math.min(7, c.r + r * 0.35); c.depth = Math.min(2.2, c.depth + depth * 0.45); } else { c = { x, z, r, depth, mesh: null }; map._crat.push(c); if (map._crat.length > 30) { const o = map._crat.shift(); if (o.mesh) { o.mesh.parent && o.mesh.parent.remove(o.mesh); o.mesh.traverse(m => m.geometry && m.geometry.dispose()); } } }
    c.R2 = (c.r * 1.4) ** 2; { const b = map._cb, R = c.r * 1.4; b[0] = Math.min(b[0], c.x - R); b[1] = Math.max(b[1], c.x + R); b[2] = Math.min(b[2], c.z - R); b[3] = Math.max(b[3], c.z + R); } /* quick reject for everything far from any crater */ if (c.mesh) { c.mesh.parent && c.mesh.parent.remove(c.mesh); c.mesh.traverse(m => m.geometry && m.geometry.dispose()); }
    const h0 = map._h0; const g = new THREE.Group(); g.userData.weapon = true;
    const R = c.r * 1.3; const dg = new THREE.CircleGeometry(R, 28, 0, Math.PI * 2); dg.rotateX(-Math.PI / 2); const p = dg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, h0(c.x + p.getX(i), c.z + p.getZ(i)) + 0.04); dg.translate(c.x, 0, c.z); dg.computeVertexNormals(); const dm = new THREE.Mesh(dg, craterMat); dm.receiveShadow = true; dm.renderOrder = 2; g.add(dm);
    const rim = new THREE.TorusGeometry(c.r * 1.08, Math.max(0.18, c.depth * 0.35), 5, 26); rim.rotateX(Math.PI / 2); rim.scale(1, 0.45, 1); const rp = rim.attributes.position; for (let i = 0; i < rp.count; i++) { const px = rp.getX(i), pz = rp.getZ(i); const n = Math.sin(px * 3.1) * Math.cos(pz * 2.7) * 0.18 + Math.sin(px * 7 + pz * 5) * 0.06; rp.setXYZ(i, px * (1 + n * 0.12), rp.getY(i) * (1 + n) + h0(c.x + px, c.z + pz) + 0.02, pz * (1 + n * 0.12)); }
    rim.translate(c.x, 0, c.z); rim.computeVertexNormals(); const rm = new THREE.Mesh(rim, dirtMat); rm.castShadow = true; rm.receiveShadow = true; g.add(rm);
    for (let i = 0; i < 10 + c.r * 3; i++) { const a = Math.random() * 6.283, d = c.r * (1.1 + Math.random() * 1.1); const s = 0.08 + Math.random() * 0.22; const cl = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), dirtMat); const px = c.x + Math.cos(a) * d, pz = c.z + Math.sin(a) * d; cl.position.set(px, h0(px, pz) + s * 0.4, pz); cl.rotation.set(Math.random() * 3, Math.random() * 3, 0); g.add(cl); }
    c.mesh = g; decals.add(g);
  }
  function holeAt(x, y, z, nx, nz, r, ny = 0) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 18), holeMat); m.position.set(x + nx * 0.06, y + ny * 0.06, z + nz * 0.06); m.lookAt(x + nx, y + ny, z + nz); m.rotation.z = Math.random() * 6.283; m.userData.weapon = true; decals.add(m); if (decals.children.length > 160) { const o = decals.children.find(k => !k.userData.keep && k.isMesh); if (o) { decals.remove(o); o.geometry.dispose(); } } }

  // ---- what got hit: ground, water, a collider (wall / building / tree / pole), or nothing
  const colTop = (c) => c.h ?? ({ building: 40, car: 1.7, concrete: 1.3, metal: 1.2, tree: 10, pole: 8, rock: 2.5, wall: 1.3, pine: 10 }[c.kind] ?? 2);
  function probe(x, y, z) {
    const map = env.map(); const wl = map.water ? map.water(x, z) : null; const g = map.height(x, z);
    if (wl != null && wl > g && y <= wl) return { t: 'water', y: wl };
    if (y <= g + 0.05) return { t: 'ground', y: g };
    for (const c of map.colliders.query(x, z, 0.5, q)) { if (c.dead || c.t === 's' && c.kind === 'rope') continue; const top = colTop(c); if (y > top + 0.05 || (c.y0 !== undefined && y < c.y0)) continue;
      if (c.t === 'b') { const dx = x - c.x, dz = z - c.z; const u = dx * c.c + dz * c.s, w = -dx * c.s + dz * c.c; if (Math.abs(u) <= c.hx + 0.1 && Math.abs(w) <= c.hz + 0.1) { const fu = Math.abs(u) / Math.max(0.01, c.hx), fw = Math.abs(w) / Math.max(0.01, c.hz); const nx = fu > fw ? Math.sign(u) * c.c : -Math.sign(w) * c.s, nz = fu > fw ? Math.sign(u) * c.s : Math.sign(w) * c.c; return { t: 'wall', c, nx, nz }; } }
      else if (c.t === 'c') { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d <= c.r + 0.1) return { t: 'wall', c, nx: dx / (d || 1), nz: dz / (d || 1) }; }
      else { const ex = c.bx - c.ax, ez = c.bz - c.az, L2 = ex * ex + ez * ez || 1; const t = clamp(((x - c.ax) * ex + (z - c.az) * ez) / L2, 0, 1); const px = c.ax + ex * t, pz = c.az + ez * t, d = Math.hypot(x - px, z - pz); if (d <= c.r + 0.1) return { t: 'wall', c, nx: (x - px) / (d || 1), nz: (z - pz) / (d || 1) }; } }
    return null;
  }

  // ---- collapse: the collider goes, and so do the triangles of the scenery inside it; rubble falls
  const refCount = new Map();
  function collapse(c) {
    const map = env.map(); const sc = env.scene(); c.dead = true; removeCollider(map.colliders, c); if (c.link && !c.link.dead) { c.link.dead = true; removeCollider(map.colliders, c.link); }
    const base = (c.y0 ?? (map._h0 || map.height)(c.x, c.z)) + 0.06, top = colTop(c) + 0.6; const M = 0.45;
    const inside = (x, y, z) => { if (y < base || y > top) return false; const dx = x - c.x, dz = z - c.z; if (c.t === 'b') { const u = dx * c.c + dz * c.s, w = -dx * c.s + dz * c.c; return Math.abs(u) <= c.hx + M && Math.abs(w) <= c.hz + M; } if (c.t === 'c') return Math.hypot(dx, dz) <= c.r + M + 0.5; const ex = c.bx - c.ax, ez = c.bz - c.az, L2 = ex * ex + ez * ez || 1; const t = clamp(((x - c.ax) * ex + (z - c.az) * ez) / L2, 0, 1); return Math.hypot(x - c.ax - ex * t, z - c.az - ez * t) <= c.r + M; };
    const ext = c.t === 'b' ? Math.hypot(c.hx, c.hz) + 1 : c.t === 'c' ? c.r + 1.5 : Math.hypot(c.bx - c.ax, c.bz - c.az) / 2 + c.r + 1; const cx = c.t === 's' ? (c.ax + c.bx) / 2 : c.x, cz = c.t === 's' ? (c.az + c.bz) / 2 : c.z;
    const box3 = new THREE.Box3(V(cx - ext, base - 1, cz - ext), V(cx + ext, top + 1, cz + ext)); const mb = new THREE.Box3(); const mi = new THREE.Matrix4(), mm = new THREE.Matrix4(), pa = V(), pb = V(), pc = V(), sc0 = new THREE.Vector3();
    if (!refCount.size) map.group.traverse(o => { if (o.isMesh && o.geometry) refCount.set(o.geometry, (refCount.get(o.geometry) || 0) + 1); });
    map.group.updateMatrixWorld(true);
    map.group.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.userData.weapon) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (o.isInstancedMesh) { // trees, poles and other repeated things: drop the instances standing inside
        let hit = false; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mi); mm.multiplyMatrices(o.matrixWorld, mi); pa.setFromMatrixPosition(mm); if (inside(pa.x, Math.max(base + 0.1, pa.y + 0.5), pa.z)) { mi.makeScale(0, 0, 0); o.setMatrixAt(i, mi); hit = true; } } if (hit) o.instanceMatrix.needsUpdate = true; return; }
      mb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (!mb.intersectsBox(box3)) return;
      let g = o.geometry; if ((refCount.get(g) || 0) > 1) { refCount.set(g, refCount.get(g) - 1); g = o.geometry = g.clone(); refCount.set(g, 1); }
      const P = g.attributes.position, I = g.index; const n = I ? I.count : P.count; let ch = false; const mw = o.matrixWorld;
      for (let t = 0; t < n; t += 3) { const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, cc = I ? I.getX(t + 2) : t + 2; pa.fromBufferAttribute(P, a); pb.fromBufferAttribute(P, b); pc.fromBufferAttribute(P, cc); sc0.copy(pa).add(pb).add(pc).multiplyScalar(1 / 3).applyMatrix4(mw);
        if (!inside(sc0.x, sc0.y, sc0.z)) continue; ch = true; if (I) { I.setX(t + 1, a); I.setX(t + 2, a); } else { P.setXYZ(b, pa.x, pa.y, pa.z); P.setXYZ(cc, pa.x, pa.y, pa.z); } }
      if (ch) { if (I) I.needsUpdate = true; else P.needsUpdate = true; }
    });
    // rubble: chunks thrown out, settling in a heap; a big dust cloud
    const size = c.t === 'b' ? Math.min(30, Math.max(c.hx, c.hz)) : 2; const hgt = Math.min(40, top - base); const N = Math.min(90, 14 + Math.round(size * 3 + hgt));
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), chunkMat, N); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.weapon = true; mesh.frustumCulled = false; decals.add(mesh);
    const parts = []; for (let i = 0; i < N; i++) { const s = 0.3 + Math.random() * Math.min(2.2, 0.4 + size * 0.12); const a = Math.random() * 6.283, d = Math.random() * size * 0.8; parts.push({ x: cx + Math.cos(a) * d, y: base + Math.random() * hgt, z: cz + Math.sin(a) * d, vx: Math.cos(a) * (1 + Math.random() * 5), vy: Math.random() * 4, vz: Math.sin(a) * (1 + Math.random() * 5), s, rx: Math.random() * 3, ry: Math.random() * 3, w: (Math.random() - 0.5) * 6, rest: false }); }
    rubble.push({ mesh, parts, t: 0 }); map._hitList = null;
    for (let i = 0; i < 60 + size * 4; i++) { const a = Math.random() * 6.283, d = Math.random() * size; env.smoke.spawn(cx + Math.cos(a) * d, base + Math.random() * Math.min(hgt, 14), cz + Math.sin(a) * d, Math.cos(a) * (1 + Math.random() * 4), 1 + Math.random() * 3, Math.sin(a) * (1 + Math.random() * 4), 3 + size * 0.2, 4, 5 + Math.random() * 5, 0.62, 0.6, 0.56, 0.75, 0.9, -0.2); }
    env.audio.boom && env.audio.boom(1.6, 0); setTimeout(() => env.audio.crash && env.audio.crash(26, 'rock'), 180); setTimeout(() => env.audio.crash && env.audio.crash(20, 'rock'), 520); env.onShake(1.4); void sc;
  }
  function removeCollider(C, c) { for (const a of C.grid.values()) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } const j = C.list.indexOf(c); if (j >= 0) C.list.splice(j, 1); }

  // ---- explosion at a point: fireball, flash, sparks, smoke, dirt; then the damage
  function explode(x, y, z, k, hit, from) {
    ensure(); const map = env.map(); const s = k; // k: 1 shell, 1.5 missile
    flashL.position.set(x, y + 1.5, z); flashL.intensity = 2600 * s; flashT = 0.18; flashL.distance = 60 * s;
    for (let i = 0; i < 3; i++) { const sp = new THREE.Sprite(fireMat()); sp.position.set(x + (Math.random() - 0.5) * s, y + 0.6 + i * 0.5 * s, z + (Math.random() - 0.5) * s); sp.scale.setScalar(0.5); env.scene().add(sp); blasts.push({ sp, t: 0, life: 0.45 + i * 0.12, max: (4.5 + i * 1.6) * s }); }
    for (let i = 0; i < 70 * s; i++) { const a = Math.random() * 6.283, u = Math.random(), sp = (5 + Math.random() * 18) * s; env.sparks.spawn(x, y + 0.5, z, Math.cos(a) * sp * (1 - u * 0.6), (3 + Math.random() * 14) * s, Math.sin(a) * sp * (1 - u * 0.6), 1.3 * s, 0, 0.5 + Math.random() * 0.7, 1, 0.55 + Math.random() * 0.35, 0.18, 1, 0.8, 9); }
    const water = hit && hit.t === 'water'; const dc = water ? [0.86, 0.9, 0.94] : [0.22, 0.19, 0.17];
    for (let i = 0; i < 46 * s; i++) { const a = Math.random() * 6.283, sp = (1.5 + Math.random() * 5) * s; env.smoke.spawn(x + Math.cos(a) * 0.6, y + 0.4 + Math.random() * 2 * s, z + Math.sin(a) * 0.6, Math.cos(a) * sp, (2 + Math.random() * 6) * s, Math.sin(a) * sp, 1.6 * s, 3 * s, 2.5 + Math.random() * 3.5, dc[0], dc[1], dc[2], 0.85, 1.1, water ? 6 : -0.4); }
    if (!water) for (let i = 0; i < 30 * s; i++) { const a = Math.random() * 6.283, sp = 3 + Math.random() * 9; env.smoke.spawn(x, y + 0.3, z, Math.cos(a) * sp, 4 + Math.random() * 9, Math.sin(a) * sp, 0.35, 0.2, 1.4 + Math.random(), 0.32, 0.26, 0.2, 1, 0.3, 16); } // clods of earth
    // damage
    if (hit && hit.t === 'ground') craterAt(x, z, 1.6 * s, 0.5 * s);
    else if (hit && hit.t === 'mesh') holeAt(x, y, z, hit.nx, hit.nz, 0.8 * s);
    else if (hit && hit.t === 'wall') { const c = hit.c; const top = colTop(c); const onTop = y > top - 0.7 || c.y0 !== undefined; /* a roof: the scorch lies on it, not across it */ const up = onTop ? (c.y0 !== undefined ? 0.8 : 1) : 0; const hk = Math.hypot(hit.nx * (1 - up), up, hit.nz * (1 - up)) || 1; holeAt(x, y, z, hit.nx * (1 - up) / hk, hit.nz * (1 - up) / hk, 0.9 * s, up / hk);
      const vol = c.t === 'b' ? (c.hx * 2) * (c.hz * 2) * Math.max(1, top - (c.y0 ?? 0)) : c.t === 'c' ? 4 : 8; const need = c.t === 'c' ? 1 : clamp(Math.round(Math.cbrt(vol) / 2.6), 3, 10); c._dmg = (c._dmg || 0) + (s > 1.2 ? 2 : 1);
      for (let i = 0; i < 16 * s; i++) { const sp = 3 + Math.random() * 7; env.smoke.spawn(x, y, z, hit.nx * sp + (Math.random() - 0.5) * 4, 1 + Math.random() * 5, hit.nz * sp + (Math.random() - 0.5) * 4, 0.3, 0.1, 1.5 + Math.random(), 0.55, 0.53, 0.5, 1, 0.4, 14); } // chips of wall
      if (c._dmg >= need) collapse(c); }
    // push loose things (cones, barrels) away
    for (const p of (map.props || [])) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d > 9 * s) continue; const f = (1 - d / (9 * s)) * 14 * s / Math.max(0.5, p.mass / 10); p.vx += dx / (d || 1) * f; p.vz += dz / (d || 1) * f; p.vy += f * 0.6; p.av = (Math.random() - 0.5) * 10; p.live = true; }
    const cam = from || V(); const dist = cam.distanceTo ? cam.distanceTo(tv.set(x, y, z)) : 0; env.audio.boom && env.audio.boom(s, dist); env.onShake(clamp(1.3 * s - dist / 120, 0.15, 1.6)); env.onFlash && dist < 40 && env.onFlash();
  }

  // ---- projectiles
  const ray = new THREE.Raycaster(); const rO = V(), rD = V();
  function hitList(map) { if (map._hitList) return map._hitList; const L = []; map.group.traverse(o => { if (!o.isInstancedMesh || !o.geometry || o.userData.weapon || o.count === 0) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < 0.9) return; L.push(o); }); return (map._hitList = L); } // grass is too small to stop anything
  function meshHit(o, dt) { const sp = Math.hypot(o.vx, o.vy, o.vz); if (sp < 1) return null; const map = env.map(); rO.set(o.x, o.y, o.z); rD.set(o.vx / sp, o.vy / sp, o.vz / sp); ray.set(rO, rD); ray.far = sp * dt + 0.3; const hs = ray.intersectObjects(hitList(map), false); return hs.length ? hs[0] : null; }
  function step(o, dt, k) { // advance in short hops so nothing passes through a thin wall
    const n = Math.max(1, Math.ceil(Math.hypot(o.vx, o.vy, o.vz) * dt / 0.45)); const h = dt / n;
    const mh = o.arm > 0 ? null : meshHit(o, dt); let left = mh ? mh.distance : Infinity;
    for (let i = 0; i < n; i++) { const sx = o.x, sy = o.y, sz = o.z; o.vy -= o.g * h; o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h; if (o.arm > 0) { o.arm -= h; continue; }
      left -= Math.hypot(o.x - sx, o.y - sy, o.z - sz); if (left <= 0) { const p = mh.point; o.x = p.x; o.y = p.y; o.z = p.z; const c = probe(p.x + rD.x * 0.4, p.y + rD.y * 0.4, p.z + rD.z * 0.4); const hit = c && c.t === 'wall' ? c : { t: 'mesh', nx: -rD.x, nz: -rD.z }; explode(o.x, o.y, o.z, k, hit, env.camPos && env.camPos()); return true; } const hit = probe(o.x, o.y, o.z); if (hit) { if (hit.t === 'ground' || hit.t === 'water') o.y = hit.y; explode(o.x, o.y, o.z, k, hit, env.camPos && env.camPos()); return true; } }
    return false;
  }
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd080, toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  function fire(car, veh) {
    const T = car.tankParts; if (!T || (car.reload || 0) > 0) return false; ensure(); car.reload = 2.2;
    car.root.updateMatrixWorld(true); const p = T.muzzle.getWorldPosition(V()); const d = V(0, 0, 1).transformDirection(T.muzzle.matrixWorld).normalize();
    const sp = 230; const o = { x: p.x, y: p.y, z: p.z, vx: d.x * sp + (veh.vx || 0), vy: d.y * sp, vz: d.z * sp + (veh.vz || 0), g: 9.81 * 0.55, t: 0, arm: 0.02 };
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 6).rotateX(Math.PI / 2), tracerMat); tr.position.set(o.x, o.y, o.z); env.scene().add(tr); o.mesh = tr; shells.push(o);
    // muzzle flash, blast ring of smoke, dust kicked up around the tank
    flashL.position.copy(p); flashL.intensity = 1800; flashT = 0.1; flashL.distance = 40;
    { const s1 = new THREE.Sprite(fireMat()); s1.position.copy(p).addScaledVector(d, 0.8); env.scene().add(s1); blasts.push({ sp: s1, t: 0, life: 0.14, max: 3.4 }); }
    for (let i = 0; i < 30; i++) { const a = Math.random() * 6.283, r = 1.5 + Math.random() * 3; env.smoke.spawn(p.x + d.x, p.y, p.z + d.z, d.x * 9 + Math.cos(a) * r, Math.sin(a) * r * 0.6 + 0.6, d.z * 9 + Math.sin(a) * r, 0.9, 2.4, 1.6 + Math.random() * 1.6, 0.78, 0.76, 0.72, 0.6, 2.2, -0.3); }
    const gx = car.root.position.x, gz = car.root.position.z; for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283; env.smoke.spawn(gx + Math.cos(a) * 3, car.root.position.y + 0.2, gz + Math.sin(a) * 3, Math.cos(a) * 5, 0.6, Math.sin(a) * 5, 1.2, 2.6, 2 + Math.random() * 2, 0.62, 0.56, 0.48, 0.5, 1.5, 0); }
    car.kick && car.kick(1); env.audio.cannon && env.audio.cannon(); env.onShake(0.9); return true;
  }
  // ---- the guided missile
  const mBody = () => { const g = new THREE.Group(); const m = std({ color: 0xd4d6d2, metalness: 0.4, roughness: 0.4 }), dk = std({ color: 0x3b3f36, roughness: 0.6 });
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.15, 14).rotateX(Math.PI / 2), m); g.add(b); const n = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), m); n.position.z = 0.575; g.add(n);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.12, 14).rotateX(Math.PI / 2), dk); band.position.z = 0.25; g.add(band);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.2, 0.22), dk); f.position.set(0, 0, -0.45); f.rotation.z = i * Math.PI / 2; f.translateY(0.14); g.add(f); const w = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.12, 0.14), dk); w.position.set(0, 0, 0.15); w.rotation.z = i * Math.PI / 2 + Math.PI / 4; w.translateY(0.12); g.add(w); }
    const fl = new THREE.Sprite(fireMat()); fl.position.z = -0.85; fl.scale.setScalar(0.45); g.add(fl); g.userData.flame = fl; return g; };
  function launch(car, veh) {
    const T = car.tankParts; if (!T || missile || hold > 0 || !T.pod) return false; ensure(); car.root.updateMatrixWorld(true);
    car.ammo = car.ammo == null ? 4 : car.ammo; if (car.ammo <= 0) car.ammo = 4; const slot = 4 - car.ammo; car.ammo--; // the pod reloads itself after four
    const p = T.podTubes[slot] ? T.podTubes[slot].getWorldPosition(V()) : T.pod.getWorldPosition(V()); const d = V(0, 0, 1).transformDirection(T.pod.matrixWorld).normalize();
    let yaw = Math.atan2(d.x, d.z), pitch = Math.asin(clamp(d.y, -1, 1)) + 0.1;
    const g = mBody(); g.position.copy(p); env.scene().add(g);
    missile = { x: p.x, y: p.y, z: p.z, yaw, pitch, sp: 38, bank: 0, t: 0, g, car, jx: 0, jy: 0, fast: false, slow: false, trail: 0 };
    camPos = null; camLook = null; env.audio.boom && env.audio.boom(0.45, 6); env.audio.missile && env.audio.missile(true); env.onShake(0.4);
    for (let i = 0; i < 24; i++) { const a = Math.random() * 6.283; env.smoke.spawn(p.x, p.y, p.z, -d.x * 6 + Math.cos(a) * 2, Math.random() * 2, -d.z * 6 + Math.sin(a) * 2, 0.6, 2.2, 1.5 + Math.random(), 0.85, 0.85, 0.83, 0.6, 1.8, -0.2); }
    return true;
  }
  function steer(jx, jy, fast, slow) { if (!missile) return; missile.jx = jx; missile.jy = jy; missile.fast = fast; missile.slow = slow; }
  function endMissile(boom) { const m = missile; if (!m) return; env.audio.missile && env.audio.missile(false); m.g.parent && m.g.parent.remove(m.g); if (boom) { holdPos = V(m.x, m.y, m.z); hold = 1.3; } missile = null; if (!boom) env.onMissileEnd(); }

  return {
    TANKS,
    fire, launch, steer,
    steering: () => !!missile,
    busy: () => !!missile || hold > 0,
    clear() { for (const o of shells) o.mesh && o.mesh.parent && o.mesh.parent.remove(o.mesh); shells.length = 0; for (const b of blasts) b.sp.parent && b.sp.parent.remove(b.sp); blasts.length = 0; if (missile) { env.audio.missile && env.audio.missile(false); missile.g.parent && missile.g.parent.remove(missile.g); missile = null; } hold = 0; },
    // a new world: craters, holes and rubble belonged to the old one
    reset() { this.clear(); for (const r of rubble) r.mesh.dispose && r.mesh.dispose(); rubble.length = 0; decals.parent && decals.parent.remove(decals); decals.traverse(o => o.geometry && o.geometry.dispose()); decals = new THREE.Group(); refCount.clear(); },
    update(dt) {
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) flashL.intensity = 0; else flashL.intensity *= Math.exp(-dt * 18); }
      for (let i = blasts.length - 1; i >= 0; i--) { const b = blasts[i]; b.t += dt; const u = b.t / b.life; if (u >= 1) { b.sp.parent && b.sp.parent.remove(b.sp); b.sp.material.dispose(); blasts.splice(i, 1); continue; } b.sp.scale.setScalar(b.max * (0.35 + 0.65 * Math.sqrt(u))); b.sp.material.opacity = 1 - u * u; }
      for (let i = shells.length - 1; i >= 0; i--) { const o = shells[i]; o.t += dt; const done = step(o, dt, 1) || o.t > 4; if (o.mesh) { o.mesh.position.set(o.x, o.y, o.z); o.mesh.lookAt(o.x + o.vx, o.y + o.vy, o.z + o.vz); } if (done) { if (o.mesh) { o.mesh.parent && o.mesh.parent.remove(o.mesh); o.mesh.geometry.dispose(); } shells.splice(i, 1); } }
      for (const r of rubble) { if (r.t > 12) continue; r.t += dt; const map = env.map(); const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(); r.parts.forEach((p, i) => { if (!p.rest) { p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.w * dt; const g = map.height(p.x, p.z) + p.s * 0.35; if (p.y < g) { p.y = g; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; p.w *= 0.5; if (Math.abs(p.vy) < 0.6 && Math.hypot(p.vx, p.vz) < 0.4) p.rest = true; } }
        qq.setFromEuler(e.set(p.rx, p.ry, 0)); m4.compose(tv2.set(p.x, p.y, p.z), qq, tv.set(p.s, p.s * 0.7, p.s * 0.9)); r.mesh.setMatrixAt(i, m4); }); r.mesh.instanceMatrix.needsUpdate = true; }
      if (missile) { const m = missile; m.t += dt;
        const pitchSign = env.pitchSign ? env.pitchSign() : 1; m.yaw -= m.jx * 1.5 * dt; m.pitch = clamp(m.pitch + m.jy * pitchSign * 1.2 * dt, -1.3, 1.1); m.bank = lerp(m.bank, m.jx * 0.7, Math.min(1, dt * 5)); /* lean into the turn */
        const want = m.fast ? 95 : m.slow ? 32 : 62; m.sp = lerp(m.sp, want, Math.min(1, dt * (m.t < 1 ? 2.5 : 1.2)));
        const cp = Math.cos(m.pitch); const o = { x: m.x, y: m.y, z: m.z, vx: Math.sin(m.yaw) * cp * m.sp, vy: Math.sin(m.pitch) * m.sp, vz: Math.cos(m.yaw) * cp * m.sp, g: 0, arm: m.t < 0.3 ? 0.3 - m.t : 0 };
        const hit = step(o, dt, 1.6); m.x = o.x; m.y = o.y; m.z = o.z;
        m.g.position.set(m.x, m.y, m.z); m.g.rotation.set(-m.pitch, m.yaw, m.bank, 'YXZ'); m.g.userData.flame.scale.setScalar(0.35 + Math.random() * 0.25);
        m.trail += dt; while (m.trail > 0.02) { m.trail -= 0.02; env.smoke.spawn(m.x - o.vx * 0.02, m.y - o.vy * 0.02, m.z - o.vz * 0.02, (Math.random() - 0.5) * 0.6, 0.3, (Math.random() - 0.5) * 0.6, 0.35, 1.2, 2.2 + Math.random(), 0.88, 0.88, 0.86, 0.55, 0.8, -0.1); }
        if (hit) endMissile(true); else if (m.t > 22) { explode(m.x, m.y, m.z, 1.4, null, V(m.x, m.y, m.z)); endMissile(true); } }
      else if (hold > 0) { hold -= dt; if (hold <= 0) { hold = 0; env.onMissileEnd(); } }
    },
    tickCar(car, dt) { if (car && car.reload > 0) car.reload = Math.max(0, car.reload - dt); },
    // chase camera behind the missile; after the bang it holds on the blast for a moment
    camera(cam, dt, snap) {
      if (!missile && !(hold > 0)) return false; const k = snap || !camPos ? 1 : 1 - Math.exp(-dt * 16);
      if (missile) { const m = missile, cp = Math.cos(m.pitch); const f = tv.set(Math.sin(m.yaw) * cp, Math.sin(m.pitch), Math.cos(m.yaw) * cp); const want = V(m.x, m.y, m.z).addScaledVector(f, -3.4); want.y += 1.1; const map = env.map(); want.y = Math.max(want.y, map.height(want.x, want.z) + 0.6);
        camPos = camPos ? camPos.lerp(want, k) : want; camLook = V(m.x, m.y, m.z).addScaledVector(f, 14); }
      else if (camPos && holdPos) camLook = camLook ? camLook.lerp(holdPos, 1 - Math.exp(-dt * 6)) : holdPos.clone();
      if (!camPos) return false; cam.position.copy(camPos); cam.up.set(0, 1, 0); cam.lookAt(camLook); const fov = 70; if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); } return true;
    },
    focus() { return missile ? V(missile.x, missile.y, missile.z) : hold > 0 && holdPos ? holdPos : null; },
  };
}
