import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { deformStatic } from './cars.js?v=63';
import { CARS, buildCar } from './cars.js?v=63';
import { MAPS, buildMap, resetProps, SURF, crowdCheer } from './maps.js?v=63';
import { ROCKETS, buildRocket, Rocket, rocketCamera, rocketFx } from './rocket.js?v=63';
import { TANKS, buildTank, makeWeapons } from './weapons.js?v=63';
import { buildSpaceport, buildSpace, buildPlanet, buildStation, WORLD_IDS, worldName } from './spacemaps.js?v=63';
import { WALKERS, buildWalker, Walker, walkerCamera } from './walker.js?v=63';
import { makeTutorial } from './tutorial.js?v=63';
import { makeFx, fxOf, fx2Of, blinkOf } from './fx.js?v=63';
import { Vehicle, Heli, Plane, Boat, Sub, updateProps, setGravity } from './physics.js?v=63';
import { EXTRA, buildExtraVehicle, buildRider } from './vehicles2.js?v=63';
import { EXTRA2, buildExtra3 } from './vehicles3.js?v=63';
import { EXTRA3, buildExtra4 } from './vehicles4.js?v=63';
import { EXTRA5, buildExtra5 } from './vehicles5.js?v=63';
import { WEIRD_CARS, buildWeird, resetWeird } from './weird.js?v=63';
import { AudioFX } from './audio.js?v=63';
import { net, preloadNet } from './net.js?v=63';
import { TEX, clamp, lerp, smooth, setAniso } from './util.js?v=63';
// film look: a gentle S-curve, a touch more colour, cool shadows and warm highlights, folded into the ACES tone mapper (no extra render pass)
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 ACESFilmicToneMapping( vec3 color ) {', 'vec3 ACESFilmicToneMapping0( vec3 color ) {') + `
vec3 ACESFilmicToneMapping( vec3 color ) {
	vec3 g = pow( ACESFilmicToneMapping0( color ), vec3( 0.4545 ) );
	g = mix( g, g * g * ( 3.0 - 2.0 * g ), 0.2 );
	float l = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) );
	g = mix( vec3( l ), g, 1.08 );
	g += vec3( -0.006, 0.0, 0.012 ) * ( 1.0 - l ) + vec3( 0.012, 0.005, -0.012 ) * l;
	return pow( clamp( g, 0.0, 1.0 ), vec3( 2.2 ) );
}`;

const $ = (id) => document.getElementById(id);
let TUT = null; // practice-ground tutorial (made once the page is ready)
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const isMobile = isTouch && Math.min(screen.width, screen.height) < 900;
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// ------------------------------------------------------------------ settings
const ALL = [...CARS, ...EXTRA, ...EXTRA2, ...EXTRA3, ...EXTRA5, ...WEIRD_CARS, ...TANKS, ...ROCKETS, ...WALKERS];
// easy names: what it is called and what kind of vehicle it is, in plain words
const EASY = {gt: ['스포츠카', '스포츠카'], hyper: ['슈퍼카', '스포츠카'], sedan: ['고급 세단', '승용차'], suv: ['SUV', '승용차'], pickup: ['픽업트럭', '트럭'], hatch: ['작은 승용차', '승용차'], muscle: ['힘센 스포츠카', '스포츠카'], ev: ['전기차', '승용차'], formula: ['경주용 자동차', '경주차'], taxi: ['택시', '승용차'], police: ['경찰차', '특수차'], retro: ['옛날 자동차', '승용차'], van: ['캠핑 밴', '승합차'], ambulance: ['구급차', '특수차'], bus: ['시내버스', '버스'], monster: ['몬스터 트럭', '트럭'], mini: ['꼬마 자동차', '승용차'], minivan: ['가족 승합차', '승합차'], jeep: ['지프', '오프로드차'], rally: ['흙길 경주차', '경주차'], limo: ['리무진', '승용차'], wagon: ['트렁크 큰 차', '승용차'], schoolbus: ['노란 스쿨버스', '버스'], icecream: ['아이스크림 트럭', '트럭'], superbike: ['오토바이', '오토바이'], roadbike: ['자전거', '자전거'], heli: ['헬리콥터', '헬리콥터'], scooter: ['스쿠터', '오토바이'], kart: ['카트', '카트'], dumptruck: ['덤프트럭', '트럭'], plane: ['작은 비행기', '비행기'], excavator: ['포크레인', '공사차'], mixer: ['레미콘 트럭', '트럭'], semi: ['컨테이너 트럭', '트럭'], forklift: ['지게차', '공사차'], firetruck: ['소방차', '특수차'], garbage: ['쓰레기차', '트럭'], tractor: ['트랙터', '농기계'], atv: ['사륜 오토바이', '오토바이'], speedboat: ['모터보트', '배'], jetski: ['수상 오토바이', '배'], submarine: ['잠수함', '잠수함'], cruise: ['큰 유람선', '배'], cargo: ['큰 화물선', '배'], jumbo: ['큰 여객기', '비행기'], airshow: ['전투기', '비행기'], haul: ['거대 덤프트럭', '트럭'], double: ['2층 버스', '버스'], camper: ['캠핑카', '승합차'], academy: ['학원차', '승합차'], kickboard: ['킥보드', '킥보드'], skate: ['스케이트보드', '보드'], golf: ['골프 카트', '카트'], kidcar: ['어린이 자동차', '카트'], drone: ['드론', '드론'], kayak: ['카약', '배']};
for (const sp of ALL) { const e = EASY[sp.id]; if (e) { sp.name = e[0]; sp.short = e[0]; sp.cls = e[1]; } } const CATS = ['전체', '초대형', '미니', '스포츠', '일상', '공공', '공사', '운반', '특수', '이륜', '하늘', '우주', '바다', '사람', '군사', '이상한'];
const inCat = (sp, c) => sp.cat === c || !!(sp.tags && sp.tags.includes(c));
const SEA = (sp) => sp.kind === 'boat' || sp.kind === 'sub'; const WATER_MAPS = new Set(MAPS.filter(m => m.water).map(m => m.id));
const unlocked = () => true; /* every map is open */ const mapOK = (sp, id) => { const m = MAPS.find(x => x.id === id); if (m && m.rocketOnly) return !!sp.rocket; if (m && m.orbit) return RACE_KINDS.has(sp.kind) || !!sp.rocket || !!sp.walk; if (m && m.ground) return RACE_KINDS.has(sp.kind); return sp.maps ? sp.maps.includes(id) : !SEA(sp) || WATER_MAPS.has(id); }; /* the stadium is for things that drive on wheels */ const homeMap = (sp) => (sp.maps ? sp.maps[0] : 'coast');
const mapMsg = (sp) => (sp.maps ? `${sp.name}은(는) ${sp.maps.map(id => (MAPS.find(m => m.id === id) || {}).name).join(' · ')}에서만 탈 수 있어요` : '보트·잠수정은 바다·강·호수가 있는 맵에서만 탈 수 있어요');
const buildAny = (spec, opt) => (spec.weird ? buildWeird(spec, opt) : spec.tank ? buildTank(spec, opt) : spec.walk ? buildWalker(spec, opt) : spec.vS ? buildRocket(spec, opt) : spec.v5 ? buildExtra5(spec, opt) : spec.kind === 'car' ? buildCar(spec, opt) : spec.v4 ? buildExtra4(spec, opt) : spec.v3 ? buildExtra3(spec, opt) : buildExtraVehicle(spec, opt));
const DEF = { carId: 'sedan', cat: '전체', paints: {}, mapId: 'city', tod: 'day', quality: isMobile ? 'medium' : 'high', res: '1', cam: 'third', steerMode: 'wheel', assist: 'on', vol: 80, fps: 'off', unlocked: [], flyPitch: 'pull' };
const S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem('alldrive.v1') || localStorage.getItem('realdrive.v2') || '{}')); } catch (_) { }
// ---- economy: coins (earned only by driving and racing) buy vehicles in the shop
const PRICE = { sedan: 0, hatch: 0, roadbike: 0, scooter: 0, kart: 1500, taxi: 1500, van: 1500, forklift: 1500, suv: 2500, ev: 2500, retro: 2500, pickup: 2500, jetski: 2500, muscle: 4000, police: 4000, ambulance: 4000, bus: 4000, dumptruck: 4000, excavator: 4000, mixer: 6000, superbike: 6000, speedboat: 6000, monster: 6000, gt: 8000, semi: 8000, firetruck: 8000, formula: 12000, heli: 12000, submarine: 12000, plane: 15000, hyper: 20000 };
const price = (sp) => PRICE[sp.id] ?? 5000;
if (!Array.isArray(S.owned)) S.owned = ALL.filter(sp => !price(sp)).map(sp => sp.id); for (const sp of ALL) if (!price(sp) && !S.owned.includes(sp.id)) S.owned.push(sp.id);
if (typeof S.coins !== 'number' || !isFinite(S.coins)) S.coins = 3000;
const owns = () => true; /* every vehicle is free */ const RACE_KINDS = new Set(['car', 'truck', 'bike', 'bicycle', 'kart']); const raceOK = (sp) => RACE_KINDS.has(sp.kind);
if (!ALL.find(c => c.id === S.carId) || !owns(S.carId)) S.carId = 'sedan'; if (!MAPS.find(m => m.id === S.mapId)) S.mapId = DEF.mapId; /* a saved map that was removed (그랑프리 서킷, 스턴트 파크, 태양) */ const curSpec = () => ALL.find(c => c.id === S.carId);
let GCTX = 'single', shopId = null; const viewSpec = () => ALL.find(c => c.id === (shopId || S.carId));
const save = () => { try { localStorage.setItem('alldrive.v1', JSON.stringify(S)); } catch (_) { } };
const QUAL = {
  low: { shadow: 0, bloom: false, density: 0.35, aniso: 4, mirror: false, far: 1100, maxDpr: 1.5 },
  medium: { shadow: 2048, bloom: false, density: 0.6, aniso: 8, mirror: false, far: 1800, maxDpr: 1.6 },
  high: { shadow: 2048, bloom: true, density: 1, aniso: 16, mirror: true, far: 2400, maxDpr: 2.5 },
  ultra: { shadow: 4096, bloom: true, density: 1.35, aniso: 16, mirror: true, far: 3200, maxDpr: 3 },
};
const Q = () => QUAL[S.quality] || QUAL.medium;

// ------------------------------------------------------------------ renderer + post
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
setAniso(Math.min(Q().aniso, renderer.capabilities.getMaxAnisotropy()));
const pmrem = new THREE.PMREMGenerator(renderer);
let composer = null, renderPass = null, bloom = null;
function setupPost() {
  if (!Q().bloom) { composer = null; return; }
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: S.quality === 'ultra' || S.quality === 'high' ? 4 : 0 }); // MSAA: smooth edges with bloom on
  composer = new EffectComposer(renderer, rt); renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.55, 0.9); composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass()); resize();
}
let dynScale = 1, fAvg = 16.7, dynT = 0, dynCool = 3; let dynHold = 0, dynUpAt = -1e9;
function pixelRatio() { const base = Math.min(window.devicePixelRatio || 1, Q().maxDpr) * parseFloat(S.res); return Math.max(Math.min(base, 1), base * dynScale); }
function autoRes(dt) { // keeps the frame rate up on slower phones
  if (document.hidden) return; fAvg += (dt * 1000 - fAvg) * 0.06; dynCool -= dt; if (dynCool > 0) return;
  // each resize reallocates the frame buffers (a visible hitch), so step down quickly but step back up only with clear headroom,
  // and stop stepping up once the scale has bounced (up, then straight back down) - that see-saw was a regular stutter on mid-range phones
  if (fAvg > 29 && dynScale > 0.85) { if (performance.now() - dynUpAt < 30000) dynHold = performance.now() + 45000; dynScale = Math.max(0.85, dynScale * 0.92); dynCool = 2.5; dynT = 0; resize(); }
  else if (fAvg < 15.5 && dynScale < 1 && performance.now() > dynHold) { dynT += dt; if (dynT > 8) { dynScale = Math.min(1, dynScale * 1.1); dynUpAt = performance.now(); dynCool = 6; dynT = 0; resize(); } }
  else dynT = 0;
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pixelRatio()); renderer.setSize(w, h, false);
  for (const c of [garage.cam, world.cam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  if (composer) { composer.setPixelRatio(pixelRatio()); composer.setSize(w, h); bloom.resolution.set(w * pixelRatio() / 2, h * pixelRatio() / 2); }
  checkRotate();
}
function render(scene, cam) { if (composer) { renderPass.scene = scene; renderPass.camera = cam; if (scene === garage.scene) { bloom.strength = 0.22; bloom.threshold = 0.96; } composer.render(); } else renderer.render(scene, cam); }

// ------------------------------------------------------------------ audio
const audio = new AudioFX();
function audioOn() { audio.init(); audio.setVolume(S.vol / 100); const ss = window.speechSynthesis; if (ss && !audioOn.sp) { audioOn.sp = 1; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; ss.speak(u); ss.onvoiceschanged = () => { koVoice = null; for (const k in VOICE) delete VOICE[k]; }; } catch (_) { } } }

// ------------------------------------------------------------------ GARAGE (showroom)
const garage = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(30, 1, 0.1, 300), turn: new THREE.Group(), car: null, ang: 0.7, vel: 0, drag: null, rev: 0 };
(function buildGarage() {
  const sc = garage.scene;
  // studio environment with softboxes
  const env = new THREE.Scene(); const room = new THREE.Mesh(new THREE.BoxGeometry(36, 16, 36), new THREE.MeshBasicMaterial({ color: 0x1d2027, side: THREE.BackSide })); room.position.y = 7; env.add(room);
  const panel = (w, h, x, y, z, rx, ry, k, col = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m); };
  panel(22, 7, 0, 14.8, 0, Math.PI / 2, 0, 3.2); for (const x of [-6, 6]) panel(1.4, 26, x, 14.6, 0, Math.PI / 2, 0, 3.6); panel(3, 10, -17.8, 7, -4, 0, Math.PI / 2, 2.4); panel(3, 10, 17.8, 7, 4, 0, -Math.PI / 2, 2.4); panel(18, 4, 0, 4.5, -17.8, 0, 0, 1.5, 0xffe2c4); panel(18, 4, 0, 4.5, 17.8, 0, Math.PI, 1.6, 0xd2e2ff); panel(36, 1.2, 0, 1.4, 17.8, 0, Math.PI, 0.8);
  const ef = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshBasicMaterial({ color: 0x24272d })); ef.rotation.x = -Math.PI / 2; ef.position.y = -0.9; env.add(ef);
  sc.environment = pmrem.fromScene(env, 0.02).texture;
  // backdrop
  const bd = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: {}, vertexShader: 'varying vec3 vp; void main(){ vp=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vp; void main(){ float h=normalize(vp).y; vec3 a=vec3(.05,.055,.065), b=vec3(.17,.175,.19); vec3 c=mix(b,a,smoothstep(-.02,.45,h)); c+=vec3(.6,.15,.1)*.05*exp(-abs(h)*18.); gl_FragColor=vec4(c,1.); }' }));
  sc.add(bd);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 96), new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.42, metalness: 0.1, envMapIntensity: 0.45 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; floor.receiveShadow = true; sc.add(floor);
  const tt = garage.tt = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.7, 0.08, 96), new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.22, metalness: 0.85 })); tt.position.y = -0.032; tt.receiveShadow = true; garage.turn.add(tt);
  const ring = garage.ring = new THREE.Mesh(new THREE.TorusGeometry(3.66, 0.018, 8, 160), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3b2f, emissiveIntensity: 2.2 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.0; sc.add(ring);
  for (const r of [5.5, 8, 11]) { const g = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.015, 160), new THREE.MeshBasicMaterial({ color: 0x2a2d33 })); g.rotation.x = -Math.PI / 2; g.position.y = 0.002; sc.add(g); }
  sc.add(garage.turn);
  const key = new THREE.SpotLight(0xffffff, 170, 40, 0.9, 1.0, 1.6); key.position.set(3.5, 10, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; key.shadow.radius = 6; sc.add(key, key.target);
  const rim = new THREE.SpotLight(0xbcd2ff, 140, 40, 0.7, 0.9, 1.6); rim.position.set(-6, 6, -7); sc.add(rim, rim.target);
  sc.add(new THREE.HemisphereLight(0xdfe7ff, 0x1a1410, 0.5)); const fill = new THREE.DirectionalLight(0xfff4e8, 0.9); fill.position.set(6, 3, 8); sc.add(fill);
})();
// soft contact shadow under vehicles: grounds them even when real shadows are off
const BLOB_TEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return t; })();
const BLOB_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function makeBlob(car, op = 0.62) { const m = new THREE.Mesh(BLOB_GEO, new THREE.MeshBasicMaterial({ map: BLOB_TEX, color: 0x000000, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); const d = car.dims || {}; m.scale.set((d.W || 1.9) * 1.35, 1, (d.L || 4.5) * 1.12); m.renderOrder = 1; m.userData.op = op; return m; }
const GROUNDY = new Set(['car', 'truck', 'bike', 'kart', 'bicycle']);
function placeBlob(blob, car, x, y, z, yaw, alt) { const k = clamp(1 - (alt || 0) / 25, 0, 1); blob.visible = k > 0.02; if (!blob.visible) return; blob.position.set(x, y + 0.03, z); blob.rotation.y = yaw; blob.material.opacity = blob.userData.op * k; const s = 1 + (alt || 0) * 0.04; blob.scale.x = (car.dims.W || 1.9) * 1.35 * s; blob.scale.z = (car.dims.L || 4.5) * 1.12 * s; }
// vehicle cache: each vehicle is built once and reused (switching is instant afterwards)
const carCache = new Map();
function neutral(car) {
  car.root.position.set(0, 0, 0); car.root.rotation.set(0, 0, 0);
  if (car.kind === 'car') for (const w of car.wheels) { w.pivot.position.y = car.dims.wr; w.pivot.rotation.y = 0; }
  else if (car.kind === 'heli') car.animate({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, rotor: 0, joyX: 0, joyY: 0 }, 0, false, false);
  else if (car.kind === 'plane') car.animate({ x: 0, y: 0, z: 0, q: [0, 0, 0, 1], prop: 0, thr: 0, rpm: 0, joyX: 0, joyY: 0, w: [0, 0, 0], wheels: [{ rot: 0 }] }, 0.016, false, false);
  else car.animate({ x: 0, y: car.dims.wr, z: 0, yaw: 0, pitch: 0, roll: 0, ayLat: 0, axLong: 0, speed: 0, kmh: 0, steerAngle: 0, steer: 0, thr: 0, rpm: 0, vLong: 0, wr: car.dims.wr, wheels: [{ rot: 0, susp: 0 }, { rot: 0, susp: 0 }, { rot: 0, susp: 0 }, { rot: 0, susp: 0 }] }, 0.016, false);
  if (car.inter && car.inter.hideInFP) for (const o of car.inter.hideInFP) o.visible = true;
  if (car.inter && car.inter.driver) { if (car.inter.steer) car.inter.steer.rotation.z = 0; car.inter.driver.update(0, false); }
  if (car.stand) car.stand.visible = true;
}
function getCar(spec) {
  let car = carCache.get(spec.id); const pi = S.paints[spec.id] ?? 0;
  if (!car) { car = buildAny(spec, { paint: spec.paints[pi] }); car.root.traverse(o => { if (o.isMesh && !(o.material && o.material.transparent)) o.castShadow = true; }); carCache.set(spec.id, car); }
  car.setPaint(spec.paints[pi]); return car;
}
let garageBox = { size: new THREE.Vector3(4.6, 1.3, 2), center: new THREE.Vector3(0, 0.6, 0) };
let garageGen = 0;
function garageCar() {
  const spec = viewSpec(); fillGarageUI(); const gen = ++garageGen;
  const doIt = () => {
    if (gen !== garageGen || !SHOWM.has(mode)) { $('gBusy').classList.add('hidden'); return; }
    if (garage.car) garage.turn.remove(garage.car.root);
    const car = getCar(spec); if (car.root.parent) car.root.parent.remove(car.root); if (car === W.car) detachLights(); car.repair(); neutral(car); car.glass.opacity = 0.42;
    if (car.special && car.special.lightbar) { car.special.lightbar.r.emissiveIntensity = car.special.lightbar.b.emissiveIntensity = 0.2; }
    for (const m of car.lamps.head) m.emissiveIntensity = car.kind === 'heli' || car.kind === 'plane' || car.kind === 'truck' ? 0.5 : 1.4; for (const m of car.lamps.tail) m.emissiveIntensity = car.kind === 'heli' ? 3 : 0.8; for (const m of car.lamps.rev) m.emissiveIntensity = 0;
    garage.car = car; garage.turn.add(car.root); if (garage.blob) garage.turn.remove(garage.blob); const sea = car.kind === 'boat' || car.kind === 'sub'; garage.blob = makeBlob(car, sea ? 0.35 : 0.7); garage.blob.position.y = 0.012; if (car.kind === 'heli' || car.kind === 'plane' || sea) garage.blob.scale.multiplyScalar(0.8); garage.turn.add(garage.blob); garage.turn.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(car.root); garageBox = { size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()) };
    const k = Math.max(1, Math.max(garageBox.size.x, garageBox.size.z) * 0.55 / 3.6); garage.tt.scale.set(k, 1, k); garage.ring.scale.set(k, k, 1);
    $('gBusy').classList.add('hidden'); frameStage(); idlePrebuild();
  };
  if (carCache.has(spec.id)) doIt(); else { $('gBusy').classList.remove('hidden'); requestAnimationFrame(() => setTimeout(doIt, 16)); }
}
let prebuildT = null;
function prewarm(c) { const car = getCar(c); try { if (renderer.compileAsync) renderer.compileAsync(car.root, garage.cam, garage.scene).catch(() => { }); } catch (_) { } idlePrebuild(); }
function idlePrebuild() { clearTimeout(prebuildT); prebuildT = setTimeout(() => { if (!SHOWM.has(mode)) return; const list = visibleList(); if (!list.length) return; const i = Math.max(0, list.findIndex(c => c.id === viewSpec().id)); for (const d of [1, -1, 2, -2, 3]) { const c = list[(i + d + list.length) % list.length]; if (c && !carCache.has(c.id)) { prewarm(c); return; } } for (const c of ALL) if (!carCache.has(c.id)) { prewarm(c); return; } }, 900); }
let stageRect = null;
const SHOWM = new Set(['garage', 'mapsel', 'boot', 'home', 'lobby']);
function frameStage() { const el = mode === 'home' ? $('hStage') : mode === 'lobby' ? $('lStage') : $('stage'); stageRect = el && mode !== 'boot' ? el.getBoundingClientRect() : null; }
function garageUpdate(dt) {
  if (!garage.drag) { garage.vel = lerp(garage.vel, 0.18, dt * 0.8); } garage.ang += garage.vel * dt; garage.turn.rotation.y = garage.ang;
  const c = garage.cam; const t = performance.now() / 1000; const Wd = innerWidth, Hd = innerHeight;
  const R = stageRect && stageRect.width > 40 ? stageRect : { left: 0, top: 0, width: Wd, height: Hd };
  const f = (Hd / 2) / Math.tan(THREE.MathUtils.degToRad(c.fov / 2)); const sz = garageBox.size;
  const halfW = Math.max(sz.x, sz.z) * 0.5 * 0.92, halfH = sz.y * 0.5 + Math.max(sz.x, sz.z) * 0.12;
  let d = Math.max(3.2, halfW * f / (R.width / 2 * 0.92), halfH * f / (R.height / 2 * 0.9)) + halfW * 0.35;
  const ty = garageBox.center.y; const el = 0.19; if (mode === 'mapsel') d *= 1.45;
  c.position.set(Math.sin(0.55) * d * Math.cos(el), ty + d * Math.sin(el) + Math.sin(t * 0.3) * 0.05, Math.cos(0.55) * d * Math.cos(el)); c.lookAt(0, ty, 0);
  c.setViewOffset(Wd, Hd, Wd / 2 - (R.left + R.width / 2), Hd / 2 - (R.top + R.height / 2), Wd, Hd);
  if (garage.rev > 0 && garage.car) { garage.rev -= dt; const sp = garage.car.spec; const ph = 3.2 - garage.rev; const env = ph < 0.3 ? 0 : ph < 1.0 ? (ph - 0.3) / 0.7 : ph < 1.3 ? 1 : ph < 1.8 ? 0.35 : ph < 2.4 ? 0.9 : 0;
    const heli = sp.kind === 'heli', bic = sp.kind === 'bicycle'; const rpm = heli ? 100 * Math.min(1, ph / 1.5) : bic ? 90 : (sp.idle || 0) + (sp.redline * (sp.ev ? 0.3 : 0.88) - (sp.idle || 0)) * env;
    audio.update({ rpm, thr: heli ? 0.5 : env > 0.5 ? 1 : 0, speed: sp.ev || bic ? env * 20 : 0, skid: 0, surf: 'asphalt', boost: env, scrape: 0, fp: false, horn: false }, dt); if (garage.car.kind === 'heli') garage.car.animate({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, rotor: Math.min(1, ph / 1.5), joyX: 0, joyY: 0 }, dt, false, false);
    if (garage.car.kind === 'plane') { garage.propA = (garage.propA || 0) + dt * (8 + env * 50); garage.car.animate({ x: 0, y: 0, z: 0, q: [0, 0, 0, 1], prop: garage.propA, thr: env, rpm: rpm, joyX: 0, joyY: 0, w: [0, 0, 0], wheels: [{ rot: 0 }] }, dt, false, false); }
    if (garage.rev <= 0) { audio.stopEngine(); if (garage.car.kind === 'heli' || garage.car.kind === 'plane') neutral(garage.car); } }
}

// ------------------------------------------------------------------ WORLD
const world = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(60, 1, 0.08, 2400), map: null, car: null, veh: null, camYaw: 0, shake: 0, look: { yaw: 0, pitch: 0, drag: null }, time: 0, lap: null, mirror: null };
const W = world;
// deeper, more saturated daytime sky: the stock sky saturates to near-white under ACES at our exposure
function patchSky(sk) { const m = sk.material; m.uniforms.uGain = { value: 0.62 }; m.uniforms.uSat = { value: 1.35 };
  m.fragmentShader = 'uniform float uGain; uniform float uSat;\n' + m.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'float lum = dot(retColor, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(max(mix(vec3(lum), retColor, uSat), 0.0) * uGain, 1.0);'); return sk; }
const sky = patchSky(new Sky()); sky.scale.setScalar(4500); W.scene.add(sky);
const nightDome = new THREE.Mesh(new THREE.SphereGeometry(4400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { hz: { value: new THREE.Color(0x1b2440) }, zn: { value: new THREE.Color(0x020309) } }, vertexShader: 'varying vec3 vp; void main(){ vp=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 hz; uniform vec3 zn; varying vec3 vp; void main(){ float h=normalize(vp).y; vec3 c=mix(hz,zn,pow(clamp(h,0.,1.),.45)); if(h<0.) c=hz*.6; gl_FragColor=vec4(c,1.); }' }));
W.scene.add(nightDome);
const stars = (() => { const n = 2200, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { const u = Math.random(), v = Math.random() * 0.95; const th = u * Math.PI * 2, ph = Math.acos(1 - v); p.set([Math.sin(ph) * Math.cos(th) * 4000, Math.cos(ph) * 4000, Math.sin(ph) * Math.sin(th) * 4000], i * 3); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  return new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, vertexShader: 'attribute float s; varying float vs; void main(){ vs=s; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=1.+s*2.2; gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying float vs; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.85,.9,1.),(1.-d*2.)*(.35+vs*.65)); }' })); })();
W.scene.add(stars);
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.sprite(), color: 0xdfe8ff, fog: false, depthWrite: false })); moon.scale.setScalar(320); W.scene.add(moon);
// cloud layer: a dome pinned to the far plane, two octaves of a tileable value-noise texture drifting with the wind
const clouds = (() => {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const img = x.createImageData(N, N); let sd = 12345; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const oct = [[4, 0.46], [8, 0.25], [16, 0.13], [32, 0.08], [64, 0.05], [128, 0.03]].map(([g, w]) => { const a = new Float32Array(g * g); for (let i = 0; i < a.length; i++) a[i] = rnd(); return { g, w, a }; });
  const sm = (t) => t * t * (3 - 2 * t);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) { let v = 0; for (const o of oct) { const fx = px / N * o.g, fy = py / N * o.g; const i0 = Math.floor(fx), j0 = Math.floor(fy); const tx = sm(fx - i0), ty = sm(fy - j0); const i1 = (i0 + 1) % o.g, j1 = (j0 + 1) % o.g; const A = o.a; const a = A[j0 * o.g + i0], b = A[j0 * o.g + i1], cc = A[j1 * o.g + i0], d = A[j1 * o.g + i1]; v += o.w * ((a + (b - a) * tx) * (1 - ty) + (cc + (d - cc) * tx) * ty); } const k = (py * N + px) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.max(0, Math.min(255, v * 255)); img.data[k + 3] = 255; }
  x.putImageData(img, 0, 0); const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    uniforms: { uTex: { value: tex }, uT: { value: 0 }, uCover: { value: 0.5 }, uOp: { value: 0.95 }, uLit: { value: new THREE.Color(1.3, 1.3, 1.3) }, uShade: { value: new THREE.Color(0.66, 0.7, 0.78) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCirrus: { value: 0.35 }, uHQ: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D uTex; uniform float uT, uCover, uOp, uCirrus, uHQ; uniform vec3 uLit, uShade, uSun; varying vec3 vP;
      float dens(vec2 uv){ float v = texture2D(uTex, uv).r * 0.62 + texture2D(uTex, uv * 2.7 + 0.37).r * 0.38; if (uHQ > 0.5) v = v * 0.86 + texture2D(uTex, uv * 6.9 + 0.11).r * 0.14; return (v - 0.5) * 1.75 + 0.5; }
      void main(){ vec3 d = normalize(vP); if (d.y < 0.004) discard;
        vec2 base = d.xz / (d.y + 0.14) * 0.42; vec2 uv = base + vec2(uT * 0.004, uT * 0.0015);
        vec2 w = uHQ > 0.5 ? vec2(texture2D(uTex, uv * 0.45 + 0.13).r, texture2D(uTex, uv * 0.45 + 0.71).r) - 0.5 : vec2(0.0); uv += w * 0.1 + vec2(sin(uT * 0.013), cos(uT * 0.011)) * 0.004;
        float n = dens(uv); float cov = smoothstep(uCover, uCover + 0.2, n);
        vec2 toS = normalize(uSun.xz + vec2(1e-4)) * 0.03; float occ = max(dens(uv + toS * 1.5) - uCover, 0.0); /* cloud lying between this point and the sun */
        float lit = exp(-occ * 5.5); float thick = smoothstep(uCover, uCover + 0.45, n);
        float sunA = max(dot(d, uSun), 0.0); float rim = (1.0 - thick) * pow(sunA, 10.0) * 1.6; float fwd = pow(sunA, 4.0) * 0.35;
        vec3 col = mix(uShade, uLit, clamp(lit * (1.0 - thick * 0.35) + 0.12, 0.0, 1.0)) * (1.0 + fwd) + uLit * rim;
        float hz = smoothstep(0.0, 0.18, d.y); col = mix(mix(uShade, uLit, 0.7) * 0.92, col, hz); /* far clouds melt into the haze */
        float a = cov * smoothstep(0.0, 0.12, d.y) * uOp;
        vec2 cu = base * vec2(0.22, 1.5) * 0.7 + vec2(uT * 0.006, 0.0); float ci = uHQ > 0.5 ? smoothstep(0.52, 0.86, texture2D(uTex, cu).r * 0.7 + texture2D(uTex, cu * 3.1 + 0.5).r * 0.3) * uCirrus * smoothstep(0.03, 0.3, d.y) : 0.0; /* high wispy cirrus */
        col = mix(uLit * (1.05 + fwd), col, a / max(a + ci * (1.0 - a), 1e-3)); a = a + ci * (1.0 - a);
        if (a < 0.004) discard; gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat); m.frustumCulled = false; m.renderOrder = -1; return m;
})(); W.scene.add(clouds);
const CLOUD_TOD = { day: { cover: 0.55, op: 0.97, lit: [1.34, 1.33, 1.32], shade: [0.55, 0.6, 0.7], ci: 0.4 }, sunset: { cover: 0.57, op: 0.94, lit: [1.6, 0.95, 0.62], shade: [0.36, 0.3, 0.4], ci: 0.55 }, night: { cover: 0.56, op: 0.55, lit: [0.1, 0.12, 0.17], shade: [0.04, 0.05, 0.08], ci: 0.1 } };
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; W.scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a4b3a, 0.6); W.scene.add(hemi);
const TOD = {
  day: { elev: 48, az: 140, sun: 0xfff2e0, sI: 3.2, hs: 0xbfd8ff, hg: 0x6b5d4a, hI: 0.75, turb: 2.0, ray: 1.2, mie: 0.003, g: 0.82, exp: 0.86 },
  sunset: { elev: 5, az: 250, sun: 0xffa86a, sI: 2.4, hs: 0xffc0a0, hg: 0x3a2c2a, hI: 0.5, turb: 9, ray: 2.8, mie: 0.009, g: 0.9, exp: 0.74 },
  night: { elev: 35, az: 60, sun: 0x9fb4ff, sI: 0.3, hs: 0x31406a, hg: 0x0a0a10, hI: 0.2, exp: 1.0 },
};
const sunDir = new THREE.Vector3(); const ENVS = new Map();
function applyTOD() {
  const T = TOD[S.tod]; const night = S.tod === 'night'; const map = W.map;
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - T.elev), THREE.MathUtils.degToRad(T.az));
  sky.visible = !night; nightDome.visible = stars.visible = moon.visible = night;
  if (!night) { const u = sky.material.uniforms; u.uGain.value = S.tod === 'sunset' ? 0.85 : 0.62; u.uSat.value = S.tod === 'sunset' ? 1.15 : 1.35; u.turbidity.value = T.turb; u.rayleigh.value = T.ray; u.mieCoefficient.value = T.mie; u.mieDirectionalG.value = T.g; u.sunPosition.value.copy(sunDir); }
  moon.position.copy(sunDir).multiplyScalar(3800);
  sun.color.set(T.sun); sun.intensity = T.sI; hemi.color.set(T.hs); hemi.groundColor.set(T.hg); hemi.intensity = T.hI;
  if (map && map.floodlit && night) { sun.color.set(0xe8eeff); sun.intensity = 1.5; hemi.color.set(0x7d8db0); hemi.groundColor.set(0x2a2a30); hemi.intensity = 0.6; } // a floodlit stadium stays bright at night
  renderer.toneMappingExposure = T.exp;
  if (map) {
    const fc = map.fog[S.tod]; W.scene.fog = new THREE.FogExp2(fc, map.fogDen * (night ? 1.0 : 0.78)); W.under = false; W.scene.background = null; $('uw').classList.remove('on'); if (audio.ctx) audio.setUnder(false);
    for (const nm of map.nightMats) nm.m.emissiveIntensity = night ? nm.night : S.tod === 'sunset' ? (nm.sunset ?? nm.night * 0.3) : nm.day;
    for (const o of map.nightObjs) if (o.obj) o.obj.visible = night;
    nightDome.material.uniforms.hz.value.set(map.id === 'city' ? 0x2a2a3c : 0x18213a);
  }
  if (bloom) { bloom.strength = night ? 0.5 : S.tod === 'sunset' ? 0.4 : 0.28; bloom.threshold = night ? 0.78 : 0.9; bloom.radius = 0.42; }
  const envKey = (map ? map.id : '-') + '|' + S.tod; let envTex = ENVS.get(envKey);
  if (!envTex) {
  const es = new THREE.Scene();
  if (!night) { const s2 = patchSky(new Sky()); s2.material.uniforms.uGain.value = sky.material.uniforms.uGain.value; s2.scale.setScalar(1000); Object.assign(s2.material.uniforms.turbidity, { value: T.turb }); s2.material.uniforms.rayleigh.value = T.ray; s2.material.uniforms.mieCoefficient.value = T.mie; s2.material.uniforms.mieDirectionalG.value = T.g; s2.material.uniforms.sunPosition.value.copy(sunDir); es.add(s2); }
  else { const d = nightDome.clone(); d.scale.setScalar(0.2); es.add(d); if (map && map.id === 'city') for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.45).multiplyScalar(0.22), side: THREE.DoubleSide })); const a = i / 24 * Math.PI * 2; m.position.set(Math.cos(a) * 300, 20, Math.sin(a) * 300); m.lookAt(0, 20, 0); es.add(m); } }
  const gcol = map ? ({ city: 0x4a4a4c, circuit: 0x3c5a30, mountain: 0x45553a, desert: 0xc9a77a, snow: 0xe0e6ee, coast: 0x5d7f86, canyon: 0x6e5236, airport: 0x4a4d50, stunt: 0x56595e })[map.id] ?? 0x444444 : 0x444444;
  const gd = new THREE.Mesh(new THREE.CircleGeometry(900, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(gcol).multiplyScalar(night ? 0.05 : S.tod === 'sunset' ? 0.35 : 0.6) })); gd.rotation.x = -Math.PI / 2; gd.position.y = -5; es.add(gd);
  envTex = pmrem.fromScene(es, 0, 1, 3000).texture; ENVS.set(envKey, envTex); }
  W.scene.environment = envTex;
  if (map && map.skyMode) { // space, the Moon and Mars bring their own sky and sunlight
    sky.visible = nightDome.visible = stars.visible = moon.visible = false; W.scene.background = new THREE.Color(map.skyMode === 'mars' ? 0xd8a47a : 0x000000);
    const L = { sun, hemi, sunDir, exposure: 1 }; map.light(L); renderer.toneMappingExposure = L.exposure; if (bloom) { bloom.strength = 0.35; bloom.threshold = 0.85; }
    let e2 = ENVS.get('sky:' + map.skyMode); if (!e2) { const es = new THREE.Scene(); es.background = new THREE.Color(map.skyMode === 'mars' ? 0x6a4a3a : 0x050608); const lt = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); lt.position.copy(map.sunDir).multiplyScalar(400); es.add(lt); e2 = pmrem.fromScene(es, 0, 1, 3000).texture; ENVS.set('sky:' + map.skyMode, e2); } W.scene.environment = e2; }
  W.skyK = -1; W.skyGain = sky.material.uniforms.uGain.value;
  { const C = CLOUD_TOD[S.tod] || CLOUD_TOD.day, u = clouds.material.uniforms; u.uCover.value = C.cover; u.uOp.value = C.op; u.uLit.value.setRGB(...C.lit); u.uShade.value.setRGB(...C.shade); u.uSun.value.copy(sunDir); u.uCirrus.value = C.ci; u.uHQ.value = S.quality === 'high' || S.quality === 'ultra' ? 1 : 0; }
  updateCarLights();
}

// ------------------------------------------------------------------ particles
class Particles {
  constructor(max, map, additive) {
    this.max = max; this.n = 0; this.p = []; const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.sz = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('size', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: map }, scale: { value: 400 } },
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vc; uniform float scale; void main(){ vc=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*scale/max(.1,-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vc; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vc.rgb*t.rgb, vc.a*t.a); }' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.g = g;
  }
  spawn(x, y, z, vx, vy, vz, size, grow, life, r, gg, b, a, drag = 1.5, grav = 0) { if (this.p.length >= this.max) this.p.shift(); this.p.push({ x, y, z, vx, vy, vz, size, grow, life, t: 0, r, g: gg, b, a, drag, grav }); }
  update(dt) {
    const P = this.p; let k = 0;
    for (let i = 0; i < P.length; i++) { const q = P[i]; q.t += dt; if (q.t >= q.life) continue; q.vx *= 1 - q.drag * dt; q.vz *= 1 - q.drag * dt; q.vy = q.vy * (1 - q.drag * dt) - q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; P[k++] = q; }
    P.length = k;
    for (let i = 0; i < k; i++) { const q = P[i]; const f = q.t / q.life; this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z; this.sz[i] = q.size + q.grow * q.t; this.col[i * 4] = q.r; this.col[i * 4 + 1] = q.g; this.col[i * 4 + 2] = q.b; this.col[i * 4 + 3] = q.a * (f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85); }
    this.g.setDrawRange(0, k); for (const a of ['position', 'color', 'size']) this.g.attributes[a].needsUpdate = true;
  }
  clear() { this.p.length = 0; this.g.setDrawRange(0, 0); }
}
const smoke = new Particles(700, TEX.smoke(), false); const sparks = new Particles(500, TEX.sprite(), true);
// tank guns and guided missiles: explosions, craters, holes in walls, collapsing buildings
const WEAP = makeWeapons({ scene: () => W.scene, map: () => W.map, smoke, sparks, audio, camPos: () => W.cam.position,
  onShake: (k) => { W.shake = Math.max(W.shake, k); }, onFlash: () => { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); },
  onMissileEnd: () => missileControls(false), pitchSign: () => 1 });
function missileControls(on) { // while a missile flies the stick steers it; afterwards the tank's own controls come back
  if (on) { $('joyUI').classList.remove('hidden'); $('wheelUI').classList.add('hidden'); $('steerZone').classList.remove('hidden'); $('btnSteer').classList.add('hidden'); $('gasLbl').textContent = '빠르게'; $('brakeLbl').textContent = '느리게'; $('minis').classList.add('hidden'); touch.jx = touch.jy = 0; return; }
  $('minis').classList.remove('hidden'); if (W.car && mode === 'drive') { setupControls(W.car.spec.kind); placeCamera(true); } }
const FX = makeFx({ W, audio, smoke, weirdOut: (t, d) => { if (net.on) net.send(t, d); }, onBlink: (b, on) => { $('blkL').classList.toggle('lit', on && b === 1); $('blkR').classList.toggle('lit', on && b === -1); }, getHeight: (x, z) => (W.map ? W.map.height(x, z) : 0), getWater: (x, z) => (W.map && W.map.water ? W.map.water(x, z) : null) }); FX.setScene(W.scene); // each vehicle's own function button
smoke.pts.renderOrder = 3; sparks.pts.renderOrder = 3; W.scene.add(smoke.pts, sparks.pts);
// skid marks
class Skids {
  constructor(max = 2400) { this.max = max; this.i = 0; const g = new THREE.BufferGeometry(); this.pos = new Float32Array(max * 4 * 3); this.col = new Float32Array(max * 4 * 4); const idx = new Uint32Array(max * 6); for (let q = 0; q < max; q++) { const v = q * 4; idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], q * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(idx, 1)); this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); this.mesh.frustumCulled = false; this.last = [null, null, null, null]; this.dirty = false; }
  add(k, x, y, z, lx, lz, w, a, c) {
    const L = this.last[k]; const cur = { x1: x + lx * w, z1: z + lz * w, x2: x - lx * w, z2: z - lz * w, y };
    if (L && Math.hypot(L.x1 - cur.x1, L.z1 - cur.z1) < 4) { const q = this.i % this.max; const v = q * 12; this.pos.set([L.x1, L.y, L.z1, L.x2, L.y, L.z2, cur.x1, y, cur.z1, cur.x2, y, cur.z2], v); for (let j = 0; j < 4; j++) this.col.set([c, c, c, a * (j < 2 ? L.a : 1)], q * 16 + j * 4); this.i++; this.dirty = true; }
    cur.a = a; this.last[k] = cur;
  }
  cut(k) { this.last[k] = null; }
  flush() { if (!this.dirty) return; this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true; this.dirty = false; }
  clear() { this.pos.fill(0); this.col.fill(0); this.i = 0; this.last = [null, null, null, null]; this.dirty = true; this.flush(); }
}
const skids = new Skids(); W.scene.add(skids.mesh);
// falling snow
const snowPts = (() => { const n = 3000; const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 80, Math.random() * 40, (Math.random() - 0.5) * 80], i * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: TEX.sprite(), transparent: true, depthWrite: false, opacity: 0.9 }); const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.visible = false; return pts; })();
W.scene.add(snowPts);

// ------------------------------------------------------------------ drive setup
function dispose(obj) { obj.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
let headL = [], brakeGlow = null;
function detachLights() { if (W.sirenLight) { W.sirenLight.parent && W.sirenLight.parent.remove(W.sirenLight); W.sirenLight = null; } for (const L of headL) { if (L.parent) L.parent.remove(L); if (L.target.parent) L.target.parent.remove(L.target); } headL = []; if (brakeGlow && brakeGlow.parent) brakeGlow.parent.remove(brakeGlow); brakeGlow = null; }
function setupPlayerCar() {
  const spec = curSpec(); detachLights(); garageGen++; $('gBusy').classList.add('hidden');
  if (garage.car && garage.car.root.parent === garage.turn) garage.turn.remove(garage.car.root);
  if (W.car && W.car.root.parent === W.scene) W.scene.remove(W.car.root);
  const car = getCar(spec); if (car.root.parent) car.root.parent.remove(car.root); car.repair(); neutral(car); if (W.blob) W.scene.remove(W.blob); W.blob = makeBlob(car); W.scene.add(W.blob);
  if (car.stand) car.stand.visible = false; car.fxOn = false; car.blink = 0; car.blkPeak = 0; car.dumpUp = false; car.ladderUp = false; car.ollie = 0; resetWeird(car); if (car.pourRig && car.pourRig.left != null) car.pourRig.left = 1; W.car = car; W.scene.add(car.root); W.veh = spec.walk ? new Walker(spec, car) : spec.rocket ? new Rocket(spec, car) : spec.kind === 'heli' ? new Heli(spec, car) : spec.kind === 'plane' ? new Plane(spec, car) : spec.kind === 'boat' ? new Boat(spec, car) : spec.kind === 'sub' ? new Sub(spec, car) : new Vehicle(spec, car);
  const st = spec.style; const heli = spec.kind === 'heli', plane = spec.kind === 'plane';
  for (const s of (spec.kind === 'car' || spec.kind === 'truck' ? [1, -1] : spec.kind === 'kart' ? [] : [0])) { const L = new THREE.SpotLight(0xfff4e0, 0, heli || plane ? 240 : 170, heli ? 0.55 : 0.48, 0.6, 1.6);
    if (heli) { L.position.set(0, 0.7, 2.1); L.target.position.set(0, -30, 26); } else if (plane) { L.position.set(1.6, 2.2, 0.5); L.target.position.set(1.6, -6, 40); } else { L.position.set(s * spec.shape.W / 2 * 0.6, st.hlY, spec.shape.L / 2 - 0.2); L.target.position.set(s * 1.2, 0, 30); }
    car.root.add(L, L.target); L.castShadow = S.quality === 'ultra'; L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -0.0005; headL.push(L); }
  if (spec.kind === 'car' || spec.kind === 'truck') { brakeGlow = new THREE.PointLight(0xff2a1a, 0, 7, 2); brakeGlow.position.set(0, st.tlY, -spec.shape.L / 2 - 0.5); car.root.add(brakeGlow); }
  if (W.mirror) W.mirror.rt.dispose(); W.mirror = null; if (W.sirenLight) { W.sirenLight.parent && W.sirenLight.parent.remove(W.sirenLight); W.sirenLight = null; }
  if (car.special && car.special.lightbar) { W.sirenLight = new THREE.PointLight(0xff2020, 0, 22, 2); W.sirenLight.position.set(0, car.dims.H + 0.4, 0); car.root.add(W.sirenLight); }
  if (car.inter && !car.inter.noMirror) { W.mirror = { rt: new THREE.WebGLRenderTarget(320, 112), cam: new THREE.PerspectiveCamera(28, 320 / 112, 0.1, 600), n: 0 }; const t = W.mirror.rt.texture; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
  W.siren = false; W.fare = 0; W.dist = 0; W.wasMoving = false; setupControls(spec.kind);
}
function spawnCar(at) { // at: optional {x, z, yaw} (quick travel); otherwise the map's start
  if (W.spec) { placeCamera(true); return; }
  if (WEAP.busy()) { WEAP.clear(); missileControls(false); } else WEAP.clear(); W.padIn = null; W.padCool = 0; W.boostIn = null; if (W.veh) { W.veh.padAir = false; W.veh.boostT = 0; }
  if (W.veh && W.veh.isRocket) { if (W.map.space && S.mapId !== 'space') { travel(S.mapId === 'station' ? 'station' : 'spaceport', 'pad'); return; } rocketPlace(W.map, W.veh, null); updateCarVisual(0); W.camYaw = W.veh.hdg; W.car.repair(); skids.clear(); smoke.clear(); sparks.clear(); resetProps(W.map); W.dist = 0; W.lap = null; $('lap').classList.add('hidden'); placeCamera(true); return; }
  const m = W.map, v = W.veh; const heli = v instanceof Heli, plane = v instanceof Plane, sea = v instanceof Boat || v instanceof Sub; const sp = at ? at : heli && m.heliSpawn ? m.heliSpawn : plane && m.planeSpawn ? m.planeSpawn : sea && v instanceof Sub && m.subSpawn ? m.subSpawn : sea && m.waterSpawn ? m.waterSpawn : m.spawn;
  if (!at && W.race && W.race.T && racePlace()) return;
  let sx = sp.x, sz = sp.z; if (net.on && !at) { const ids = [...net.players.keys()].sort(); const k = Math.max(0, ids.indexOf(net.id)); if (k) { const side = k % 2 ? 1 : -1, row = Math.ceil(k / 2); const lat = side * Math.min(row, 1) * (plane || heli ? 16 : sea ? 7 : 4.2), back = -(row - 1) * (plane || heli ? 24 : sea ? 14 : 9); sx += Math.cos(sp.yaw) * lat + Math.sin(sp.yaw) * back; sz += -Math.sin(sp.yaw) * lat + Math.cos(sp.yaw) * back; } }
  let syaw = sp.yaw; if (sea && v instanceof Boat && W.car.dims.L > 20 && m.water) { const R = W.car.dims.L * 0.6, dr = (v.spec.draft || 1) + 0.5; const ok = (x, z) => { for (let a = 0; a < 16; a++) { const t = a / 16 * Math.PI * 2; if (!v.navigable(m, x + Math.cos(t) * R, z + Math.sin(t) * R, dr)) return false; } return v.navigable(m, x, z, dr); };
    const clear = (x, z, lim) => { let c = 1e9; for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2; let run = 0; for (let d = 20; d <= lim; d += 20) { if (!v.navigable(m, x + Math.cos(t) * d, z + Math.sin(t) * d, dr)) break; run = d; } c = Math.min(c, run); if (c < lim * 0.5) return c; } return c; };
    const need = W.car.dims.L * 2.2; let best = null, bc = -1; if (!(ok(sx, sz) && clear(sx, sz, need) >= need)) { for (let rr = 40; rr <= 1200 && bc < need; rr += 40) for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2, x = sx + Math.cos(t) * rr, z = sz + Math.sin(t) * rr; if (!ok(x, z)) continue; const c = clear(x, z, need); if (c > bc) { bc = c; best = { x, z }; } if (bc >= need) break; } if (best) { sx = best.x; sz = best.z; } }
    let bd = -1; for (let a = 0; a < 16; a++) { const t = a / 16 * Math.PI * 2; let run = 0; for (let k = 1; k <= 60; k++) { if (!v.navigable(m, sx + Math.sin(t) * k * 15, sz + Math.cos(t) * k * 15, dr)) break; run = k; } if (run > bd) { bd = run; syaw = t; } } }
  if (heli || plane) v.reset(sx, v.ground(m, sx, sz), sz, sp.yaw); else if (sea) { const wl = m.water ? m.water(sx, sz) : null; v.reset(sx, wl === null ? m.height(sx, sz) : v instanceof Sub ? v.ground(m, sx, sz) : wl + (v.spec.float || [0.3])[0], sz, syaw); } else v.reset(sx, m.height(sx, sz), sz, sp.yaw); if (net.on) net.send('rep');
  W.camYaw = syaw; W.car.repair(); skids.clear(); smoke.clear(); sparks.clear(); resetProps(m); W.dist = 0;
  W.lap = m.track && !heli && !plane && !net.on ? { t: 0, best: null, last: null, idx: -1, half: false, started: false, n: 0 } : null; $('lap').classList.toggle('hidden', !W.lap);
  placeCamera(true);
  if (TUT && TUT.active) TUT.onRespawn();
}
function setupControls(kind) {
  const heli = kind === 'heli' || kind === 'plane' || kind === 'sub' || kind === 'walk';
  $('joyUI').classList.toggle('hidden', !heli); $('wheelUI').classList.toggle('hidden', heli);
  $('steerZone').classList.toggle('hidden', !heli && S.steerMode !== 'wheel'); $('btnSteer').classList.toggle('hidden', heli || S.steerMode !== 'buttons');
  $('pedals').classList.toggle('walk', kind === 'walk'); $('gasLbl').textContent = kind === 'walk' ? '뛰기' : kind === 'plane' ? '가속' : heli ? '상승' : kind === 'bicycle' ? '페달' : kind === 'boat' ? '전진' : '엑셀'; $('brakeLbl').textContent = kind === 'walk' ? '점프' : kind === 'plane' ? '감속' : heli ? (kind === 'sub' ? '잠수' : '하강') : kind === 'boat' ? '후진' : '브레이크';
  const sp = W.car && mode === 'drive' ? W.car.spec : curSpec(); $('hbBtn').classList.toggle('hidden', heli || kind === 'bicycle'); $('hornBtn').classList.toggle('hidden', (heli && kind !== 'sub') || sp.id === 'skate'); $('hornBtn').setAttribute('aria-label', BELL(sp) ? '벨' : kind === 'sub' ? '소나' : '경적'); $('hornBtn').classList.remove('siren'); renderFxBtn(sp);
}
// ------------------------------------------------------------------ rockets: worlds and travelling between them
const WORLDS = new Map(); let traveling = false; const marksEl = $('spaceMarks'); marksEl.style.display = 'none';
function makeWorld(id) { const q = { density: Q().density, treeShadow: S.quality === 'high' || S.quality === 'ultra' }; return id === 'space' ? buildSpace() : id === 'station' ? buildStation() : WORLD_IDS.includes(id) ? buildPlanet(id) : id === 'spaceport' ? buildSpaceport(q) : buildMap(id, q); }
function clearWorlds(keep) { for (const m of WORLDS.values()) if (m !== keep) { if (m.group.parent) m.group.parent.remove(m.group); dispose(m.group); } WORLDS.clear(); }
const tv0 = new THREE.Vector3(), tv1 = new THREE.Vector3();
function rocketPlace(m, v, from) { // where a rocket appears in world m (from = the world it came from, null = respawn)
  const prevQ = v.quat ? v.quat.clone() : null, sp0 = Math.hypot(v.vx || 0, v.vy || 0, v.vz || 0), hdg = v.hdg || 0;
  const rs = m.rocketSpawn ? m.rocketSpawn(v.spec) : { x: m.spawn.x, z: m.spawn.z, yaw: m.spawn.yaw };
  if (m.space) { v.reset(0, 0, 0, hdg); v.landed = false; v.padStart = false; v.stage = 2; v.flight = 10;
    const pl = from && from.planet ? m.planets.find(p => p.id === from.planet) : null;
    if (pl) { const e = m.planets[0]; tv0.copy(e.c).sub(pl.c).normalize(); if (pl.station) tv0.negate(); tv1.copy(pl.c).addScaledVector(tv0, pl.r + pl.cap * 1.7); v.x = tv1.x; v.y = tv1.y; v.z = tv1.z; spaceAim(v, tv0); v.vx = tv0.x * 120; v.vy = tv0.y * 120; v.vz = tv0.z * 120; }
    else { const mo = m.planets.find(p => p.id === 'moon'); tv0.copy(mo.c).normalize(); spaceAim(v, tv0); const s = Math.max(160, sp0 * 0.6); v.vx = tv0.x * s; v.vy = tv0.y * s; v.vz = tv0.z * s; v.hdg = Math.atan2(tv0.x, tv0.z); } // out of the air: pitched over, flying along above the Earth toward the Moon
    v.syncQ(); v.euler(); return; }
  const gy = v.ground(m, rs.x, rs.z); v.reset(rs.x, gy, rs.z, rs.yaw); v.stage = from && from.space ? 2 : 1;
  if (from && from.space) { const hi = m.planet ? 230 : 600; v.y = gy + hi; v.landed = false; v.padStart = false; v.vy = -30; v.flight = 6; v.alt = hi; v.autoLand = true; v.alHold = true; } // comes down by itself; touch any control to fly it yourself
  v.syncQ(); v.euler();
}
const qm = new THREE.Matrix4(); function spaceAim(v, dir) { // nose along dir, belly toward the world's "down"
  const Y = dir.clone().normalize(), up = new THREE.Vector3(0, 1, 0); const Z = up.addScaledVector(Y, -up.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1); Z.normalize().negate(); const X = new THREE.Vector3().crossVectors(Y, Z); qm.makeBasis(X, Y, Z); v.quat.setFromRotationMatrix(qm); }
async function travel(id, how) {
  if (traveling || !W.veh || !W.veh.isRocket) return; traveling = true; const v = W.veh, from = W.map; const fade = $('fade');
  fade.classList.add('on'); audio.whoosh && audio.whoosh(); await new Promise(r => setTimeout(r, 480));
  try {
    if (!WORLDS.has(from.id)) WORLDS.set(from.id, from);
    let m = WORLDS.get(id); if (!m) { m = makeWorld(id); m.group.traverse(o => { if (o.isMesh && o.receiveShadow === false) o.receiveShadow = true; }); WORLDS.set(id, m); }
    W.scene.remove(from.group); W.map = m; W.mapKey = id === S.mapId ? W.homeKey : 'world:' + id; W.scene.add(m.group); m.dyn = []; setGravity(m.gravity ?? 9.81); hookWorld(m);
    if (how === 'pad') { v.stage = 1; rocketPlace(m, v, null); } else rocketPlace(m, v, from);
    v.sent = false; v.events.length = 0; skids.clear(); smoke.clear(); sparks.clear(); FX.clear(); applyTOD(); W.look.yaw = W.look.pitch = 0; updateCarVisual(0); placeCamera(true); if (m.onCam) m.onCam(W.cam, 0);
    try { if (renderer.compileAsync) await renderer.compileAsync(W.scene, W.cam); } catch (_) { }
  } catch (err) { console.error(err); }
  await nextFrame(); fade.classList.remove('on'); traveling = false;
}
function unlockWorld(id) { // first rocket landing on a world opens it as a map for every vehicle
  S.unlocked = S.unlocked || []; if (!S.unlocked.includes(id)) { S.unlocked.push(id); save(); }
  const n = $('unlockNote'); n.innerHTML = id === 'station' ? '<b>우주 정거장 도킹 성공!</b><small>차고에 차들이 기다리고 있어요</small>' : `<b>${worldName(id)} 착륙 성공!</b><small>깃발을 꽂았어요</small>`; n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('on'), 5200);
}
function hookWorld(m) { // meteors hitting the ground near you
  if (!m || m._hooked) return; m._hooked = true;
  m.onImpact = (x, y, z, s) => { const d = W.car ? W.car.root.position.distanceTo(new THREE.Vector3(x, y, z)) : 999; if (d > 900) return; const k = Math.max(0.15, 1 - d / 700);
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, sp = 6 + Math.random() * 20; sparks.spawn(x, y + 1, z, Math.cos(a) * sp, 6 + Math.random() * 18, Math.sin(a) * sp, 1.6 + s * 0.4, 0, 0.5 + Math.random() * 0.6, 1, 0.6, 0.25, 1, 0.8, m.gravity || 4); }
    const dc = m.dust || [0.6, 0.6, 0.6]; for (let i = 0; i < 24; i++) { const a = Math.random() * 6.283, sp = 3 + Math.random() * 9; smoke.spawn(x, y + 1, z, Math.cos(a) * sp, 2 + Math.random() * 5, Math.sin(a) * sp, 3 + s, 3, 3 + Math.random() * 3, dc[0], dc[1], dc[2], 0.6, 0.6, 0); }
    W.shake = Math.max(W.shake, 0.8 * k); audio.crash && audio.crash(8 + 16 * k, 'metal'); };
}
/* planet labels in space are plain text now: no shortcut taps */
function rocketSky(v, map) { // climbing out of the air: the blue sky fades to black and the stars come out
  if (map.skyMode || S.tod === 'night') return; const k = Math.round(smooth(220, (map.exitAlt || 1500) * 1.02, v.alt || 0) * 50) / 50; if (k === W.skyK) return; W.skyK = k;
  sky.material.uniforms.uGain.value = W.skyGain * (1 - 0.93 * k); stars.visible = k > 0.35; if (W.scene.fog) W.scene.fog.density = map.fogDen * 0.78 * (1 - k * 0.95); renderer.toneMappingExposure = TOD[S.tod].exp * (1 - 0.25 * k);
}
let building = false;
async function startDrive() {
  if (building) return; if (TUT) TUT.stop(); const mp = net.on; const R = net.room; const racing = mp && R.mode === 'race', tagging = mp && R.mode === 'tag'; if (mp) { S.mapId = R.map; if (R.tod) S.tod = R.tod; } building = true; audioOn(); for (const k of ['gas', 'brake', 'hb', 'horn', 'l', 'r']) touch[k] = false; touch.jx = touch.jy = touch.wheel = 0;
  for (const id of ['playSheet', 'mpSheet', 'resSheet', 'buySheet', 'nameSheet', 'settings']) $(id).classList.add('hidden'); closeMenu(); show('loading'); const bar = $('ldBar'), txt = $('ldText'); const step = async (p, t) => { bar.style.width = p + '%'; txt.textContent = t; await nextFrame(); };
  await step(8, '노면과 텍스처 굽는 중…');
  const key = S.mapId + '|' + Q().density + '|' + (S.quality === 'high' || S.quality === 'ultra');
  W.homeKey = key; if (W.map && W.mapKey !== key && WORLDS.size) { for (const m of WORLDS.values()) if (m !== W.map && m.group.parent) m.group.parent.remove(m.group); }
  if (!W.map || W.mapKey !== key) {
    if (W.map) { W.scene.remove(W.map.group); if (![...WORLDS.values()].includes(W.map)) dispose(W.map.group); }
    await step(25, MAPS.find(m => m.id === S.mapId).name + ' 만드는 중…');
    WEAP.reset(); clearWorlds(null); W.map = makeWorld(S.mapId); W.mapKey = key; W.scene.add(W.map.group);
    W.map.group.traverse(o => { if (o.isMesh && o.receiveShadow === false) o.receiveShadow = true; });
    beacons();
  }
  if (tagging && (R.cops || []).includes(net.id) && S.carId !== 'police') { W.tagPrev = S.carId; S.carId = 'police'; net.updateMe(myInfo()); } // police players drive police cars
  let swapped = false; if (!mapOK(curSpec(), S.mapId) || ((racing || tagging) && !raceOK(curSpec()))) { S.carId = ALL.find(c => owns(c.id) && raceOK(c)).id; save(); swapped = true; net.updateMe(myInfo()); }
  W.race = racing ? newRace(R) : null; W.tag = tagging ? newTag(R) : null; W.finStop = false; W.hold = mp && (R.state === 'loading' || (R.state === 'race' && (racing || tagging))); W.coinAcc = 0;
  await step(70, '차량 조립 중…'); FX.clear(); W.siren = false; setupPlayerCar();
  await step(88, '하늘과 조명 맞추는 중…'); applyQuality(); applyTOD(); spawnCar(); snowPts.visible = !!W.map.snow;
  if (mp) await prebuildRemotes(); // build friends' cars now, not mid-drive
  try { if (renderer.compileAsync) await renderer.compileAsync(W.scene, W.cam); } catch (_) { }
  audio.setCar(curSpec()); if (W.map.crowd) audio.crowdPrep(); audio.crowdOn(!!W.map.crowd);
  await step(100, racing || tagging ? '모두 기다리는 중…' : '준비 완료!'); applyTOD(); show('drive'); building = false; if (W.map) { W.map.dyn = []; setGravity(W.map.gravity ?? 9.81); hookWorld(W.map); } renderCoins(); afterLoad(mp, racing || tagging);
  const heli = W.veh instanceof Heli, plane = W.veh instanceof Plane; const sea = W.veh instanceof Boat ? 1 : W.veh instanceof Sub ? 2 : 0; if (mp && W.hold) { if (swapped) toast(curSpec().name + '(으)로 바꿔 탔어요', 2200); return; } if (swapped) toast('물이 없는 맵이라 ' + curSpec().name + '(으)로 바꿔 탔어요', 2600); else if (sea) toast(sea === 2 ? '조이스틱으로 이동, 잠수 버튼으로 내려가고 상승 버튼으로 올라와요' : '전진을 누르고 핸들로 방향을 잡아요. 해안에 부딪히지 않게!', 3600); else toast(heli ? '로터 회전 중… 잠시 후 상승!' : plane ? '가속을 눌러 출력을 올리고, 시속 110km에서 조이스틱을 위로 올리면 이륙해요' : W.map.track ? '' : '출발!', heli || plane ? 3600 : 1200); if (W.map.track && !heli && !plane) startLights();
}
let beaconMeshes = [];
function beacons() { for (const b of beaconMeshes) W.scene.remove(b); beaconMeshes = []; const mat = new THREE.MeshBasicMaterial({ color: 0xff2020 }); for (const o of W.map.nightObjs) if (o.beacon) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), mat); m.position.set(o.x, o.y, o.z); W.scene.add(m); beaconMeshes.push(m); } W.beaconMat = mat; }
function startLights() { const L = W.map.startLights; if (!L) return; L.forEach(m => (m.emissiveIntensity = 0)); let k = 0; const iv = setInterval(() => { if (k < 5) { L[k].emissiveIntensity = 4; k++; } else { L.forEach(m => (m.emissiveIntensity = 0)); clearInterval(iv); toast('GO!', 900); } }, 600); }
function applyQuality() {
  const q = Q(); const shadowFlip = renderer.shadowMap.enabled !== (q.shadow > 0); renderer.shadowMap.enabled = q.shadow > 0; sun.castShadow = q.shadow > 0;
  if (q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); const c = sun.shadow.camera; const R = q.shadow >= 4096 ? 60 : 45; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 400; c.updateProjectionMatrix(); if (sun.shadow.map && sun.shadow.map.width !== q.shadow) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  W.cam.far = q.far; W.cam.updateProjectionMatrix(); for (const L of headL) L.castShadow = S.quality === 'ultra';
  if (shadowFlip) for (const sc of [W.scene, garage.scene]) sc.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  setAniso(Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy()));
  if (!!composer !== q.bloom || (composer && composer.renderTarget1.samples !== (S.quality === 'ultra' || S.quality === 'high' ? 4 : 0))) setupPost(); resize();
}

// ------------------------------------------------------------------ input
const inp = { throttle: 0, brake: 0, steer: 0, handbrake: false, horn: false, joyX: 0, joyY: 0, up: false, down: false };
const keys = new Set(); const touch = { gas: false, brake: false, hb: false, horn: false, l: false, r: false, wheel: 0, wheelOn: false, btnSteer: 0, jx: 0, jy: 0 };
const isHeli = () => W.veh instanceof Heli; const isPlane = () => W.veh instanceof Plane; const isAir = () => isHeli() || isPlane(); const isSub = () => W.veh instanceof Sub; const isBoat = () => W.veh instanceof Boat; const isJoy = () => isAir() || isSub() || !!(W.veh && W.veh.isWalker) || WEAP.steering() || !!W.ride;
addEventListener('keydown', e => {
  if (e.repeat) return; keys.add(e.code);
  if (mode === 'drive') { if (e.code === 'KeyC') setCam(S.cam === 'first' ? 'third' : 'first'); if (e.code === 'KeyR') userReset(); if (e.code === 'Escape') openMenu(); if (e.code === 'KeyH') hornPress(); if (e.code === 'KeyF') fxPress(); if (e.code === 'KeyG') fx2Press(); if (e.code === 'KeyQ') blinkPress(1); if (e.code === 'KeyX') blinkPress(-1); if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); }
  else if (mode === 'garage' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !e.target.closest?.('input')) { e.preventDefault(); stepCar(e.code === 'ArrowRight' ? 1 : -1); }
  audioOn();
});
addEventListener('keyup', e => keys.delete(e.code));
const BELL = (sp) => !!sp && (sp.kind === 'bicycle' || sp.id === 'kickboard'); // bicycles and kickboards ring a bell instead of a horn
function hornPress() {
  const sp = W.car && W.car.spec; if (!sp || mode !== 'drive' || W.spec) return;
  if (sp.kind === 'sub') { audio.ping ? audio.ping() : audio.bell(); W.sonar = 1; }
  else if (BELL(sp)) audio.bell();
}
const FXI = {
  fire: '<path d="M2 17h13l-1.6 3H3.6z" fill="#fff"/><path d="M4.5 16.5V14a3.5 3 0 0 1 7 0v2.5z" fill="#fff"/><path d="M11 12.8h6.5v1.8H11z" fill="#fff"/><path d="M19.6 13.7h3M19.2 11l2-1.6M19.2 16.4l2 1.6" stroke="#ffb020" stroke-width="2" stroke-linecap="round"/>',
  missile: '<g transform="rotate(45 12 12)"><path d="M12 1.8c2.1 2 3.1 4.6 3.1 8.2v6H8.9v-6c0-3.6 1-6.2 3.1-8.2z" fill="#fff"/><path d="M8.9 12.5 6.3 15.6v2.4h2.6M15.1 12.5l2.6 3.1v2.4h-2.6" fill="#fff"/><path d="M10.3 18.5h3.4L12 22.4z" fill="#ffb020"/></g>',
  sat: '<rect x="9.4" y="9.4" width="5.2" height="5.2" rx="1" fill="#fff"/><path d="M1.8 8.6h6.2v6.8H1.8zM16 8.6h6.2v6.8H16z" fill="rgba(127,216,255,.25)" stroke="#7fd8ff" stroke-width="1.5"/><path d="M4.9 8.6v6.8M19.1 8.6v6.8M8 12h1.4M14.6 12H16" stroke="#7fd8ff" stroke-width="1.3"/><path d="M12 9.4V6.6M9.6 4.6a3.4 3.4 0 0 0 4.8 0" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  sirenFire: '<path d="M12 2.6c.6 2.6 3.6 4 3.6 7.6a3.6 3.6 0 0 1-7.2 0c0-1.5.7-2.6 1.6-3.4.1 1.4.8 2.2 1.6 2.4-.6-2.4.4-4.6.4-6.6z" fill="#ffb020"/><path d="M12 8.8c.5 1.3 1.7 2 1.7 3.4a1.7 1.7 0 0 1-3.4 0c0-.9.6-1.5 1.1-1.9.1.6.4.9.7 1-.2-1 .1-1.7-.1-2.5z" fill="#ffe27a"/><path d="M6.4 18.4v-3.2a5.6 3 0 0 1 11.2 0v3.2z" fill="#ff3b30"/><path d="M4.6 18.4h14.8v2.8H4.6z" fill="#fff"/><path d="M3 8.2 4.6 10M21 8.2 19.4 10M1.8 14h2.4M19.8 14h2.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  siren: '<path d="M7 18v-5a5 5 0 0 1 5-5v10z" fill="#2f7bff"/><path d="M12 8a5 5 0 0 1 5 5v5h-5z" fill="#ff3b30"/><path d="M5 18h14v3H5z" fill="#fff"/><path d="M12 2.4v3M4.3 5.4l2 2M19.7 5.4l-2 2M2.4 12.6h2.4M19.2 12.6h2.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  dig: '<path d="M2.4 18.2h11.4a1.6 1.6 0 0 1 0 3.2H2.4a1.6 1.6 0 0 1 0-3.2z" fill="#fff"/><path d="M3.6 11h6.6v6.4H3.6z" fill="#ffc400"/><path d="M10 12.6 15.6 5l4.4 5.6" stroke="#ffc400" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.6 10.6h4.8l-1 4.6-3.6-1.2z" fill="#fff"/>',
  dump: '<path d="M3.5 14.5 13 5.5l7 3.2-7.6 9.4z" fill="#ffc400"/><path d="M3 21h18" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="5" cy="17.6" r="1.4" fill="#d8b07a"/><circle cx="8.2" cy="19" r="1.2" fill="#d8b07a"/><circle cx="4" cy="12.2" r="1.1" fill="#d8b07a"/>',
  pour: '<path d="M19.2 12a7.2 7.2 0 1 1-2.1-5.1" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.6 3.2v4.2h-4.2" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.6 9.6l6.8 4.8M8.6 14.4l3.4-2.4" stroke="#ffc400" stroke-width="2" stroke-linecap="round"/>',
  lift: '<path d="M6 2.8V20h13" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 15V5.2M10.8 8.4 14 5.2l3.2 3.2" stroke="#ffc400" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  music: '<path d="M9 17.4V5.2l10.2-2.2v12.2" stroke="#fff" stroke-width="2" fill="none" stroke-linejoin="round"/><circle cx="6.4" cy="17.6" r="2.7" fill="#fff"/><circle cx="16.6" cy="15.4" r="2.7" fill="#fff"/>',
  jump: '<path d="M3.6 17.2C5.4 8.2 15 7.6 18.8 12.6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M19.8 7.8l-.8 5-4.8-1.4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.6 21h18.8" stroke="#7fd8ff" stroke-width="2" stroke-linecap="round"/>',
  smoke: '<path d="M6.6 17.6a3.6 3.6 0 0 1-.4-7.2 5.2 5.2 0 0 1 10-1.3 4 4 0 1 1 1 8.5z" fill="#fff"/><path d="M2.2 21.2c2.6-1.2 4.6 1 7.4 0s4.4-1.2 6.6 0" stroke="#ff6ad5" stroke-width="2" fill="none" stroke-linecap="round"/>',
  photo: '<rect x="2.8" y="7" width="18.4" height="13" rx="2.6" fill="none" stroke="#fff" stroke-width="2"/><path d="M8.4 7l1.6-2.6h4L15.6 7" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="13.5" r="3.6" fill="none" stroke="#fff" stroke-width="2"/>',
  ladder: '<path d="M7.4 21.4 16.6 5.2M12.4 22.4 21.6 6.2" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M8.9 18.8l5 1M11.2 14.8l5 1M13.5 10.8l5 1M15.8 6.8l5 1" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path d="M4.6 12.6V3.2M1.8 6 4.6 3.2 7.4 6" stroke="#ffc400" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  light: '<path d="M10.4 8.4 22.4 3.6v16.8l-12-4.8z" fill="rgba(255,226,122,.5)"/><circle cx="7.6" cy="12" r="5.2" fill="#fff"/><circle cx="7.6" cy="12" r="2.6" fill="#ffe27a"/>',
  wspin: '<path d="M5 8.5h14l-7 12z" fill="#ff3b6b"/><path d="M6.6 11.2h10.8M8.4 14.3h7.2" stroke="#fff" stroke-width="1.4"/><path d="M12 8.5V4" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M3.4 6.2a9.6 4 0 0 1 17.2 0" stroke="#ffc400" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M20.6 6.2l-2.6.1 1.2-2.3" stroke="#ffc400" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  wflip: '<rect x="7" y="13.4" width="10" height="4.6" rx="1.6" fill="#fff"/><circle cx="9" cy="19" r="1.6" fill="#fff"/><circle cx="15" cy="19" r="1.6" fill="#fff"/><path d="M5.4 11.2a7.4 7.4 0 0 1 13.2-4.6" stroke="#ffc400" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M19.4 2.8l-.6 4.2-4.1-1" stroke="#ffc400" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  wspike: '<path d="M12 2.6l1.6 5.4 4.6-3.2-1.6 5.4 5.6.4-4.6 3.2 4 4-5.6-.4.6 5.6L12 19.6 7.4 23l.6-5.6-5.6.4 4-4-4.6-3.2 5.6-.4-1.6-5.4L10.4 8z" fill="#fff"/><circle cx="12" cy="13.2" r="3.4" fill="#8b5a2b"/>',
  wwall: '<path d="M2.6 20.6h18.8" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M3.6 6h16.8v13.4H3.6z" fill="#e2603a"/><path d="M3.6 10.4h16.8M3.6 14.9h16.8M9.2 6v4.4M15 6v4.4M6.4 10.4v4.5M12 10.4v4.5M17.6 10.4v4.5M9.2 14.9v4.5M15 14.9v4.5" stroke="#fff" stroke-width="1.3"/>',
  wsize: '<rect x="2.4" y="15" width="6" height="3.4" rx="1.2" fill="#fff"/><rect x="11" y="8.6" width="10.6" height="7.4" rx="2.2" fill="#ff4fa3"/><circle cx="14" cy="17.6" r="2" fill="#fff"/><circle cx="18.6" cy="17.6" r="2" fill="#fff"/><path d="M4 9.6l3.6-3.6M7.6 6H4.8M7.6 6v2.8" stroke="#ffc400" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  wghost: '<path d="M5 21V10.6a7 7 0 0 1 14 0V21l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2z" fill="rgba(255,255,255,.85)"/><circle cx="9.4" cy="11" r="1.5" fill="#1b1d22"/><circle cx="14.6" cy="11" r="1.5" fill="#1b1d22"/><ellipse cx="12" cy="15" rx="1.4" ry="1.1" fill="#1b1d22"/>',
  wfly: '<path d="M12 13.2c-3.4-4.6-7.4-6.2-10.6-6 1 2.8 3.3 5.2 6.4 6.4" fill="#fff"/><path d="M12 13.2c3.4-4.6 7.4-6.2 10.6-6-1 2.8-3.3 5.2-6.4 6.4" fill="#fff"/><path d="M3.6 9.6l3 1.4M4.6 7.6l2.4 2M20.4 9.6l-3 1.4M19.4 7.6l-2.4 2" stroke="#9ad0ff" stroke-width="1.1" stroke-linecap="round"/><rect x="6.6" y="13.6" width="10.8" height="4.4" rx="1.8" fill="#e11d48"/><circle cx="9" cy="18.6" r="1.6" fill="#fff"/><circle cx="15" cy="18.6" r="1.6" fill="#fff"/>',
  land: '<path d="M2.5 20.5h19" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M5 18.4h2.4M10.8 18.4h2.4M16.6 18.4h2.4" stroke="#ffc400" stroke-width="1.4" stroke-linecap="round"/><path d="M3.2 8.6l2.2-.5 3.4 2.1 4.6-1.6-4-4.2 1.9-.6 6.2 3.5 3.1-1c1-.3 1.8.3 1.4 1.1-.3.5-.9.9-1.6 1.2L6.8 13.9z" fill="#fff" transform="rotate(14 12 10)"/><path d="M18.5 12.4v3.6M17 14.6l1.5 1.6 1.5-1.6" stroke="#9ad0ff" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
}; /* feature-button pictures (drawn, not emoji) */
const ICO = {
  cop: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 3.4h3.4v2.6H8.6z" fill="#2f7bff"/><path d="M12 3.4h3.4v2.6H12z" fill="#ff3b30"/><path d="M3.6 13.6 5.8 8h12.4l2.2 5.6V19h-3v-2H6.6v2h-3z" fill="currentColor"/><circle cx="7.4" cy="14" r="1.4" fill="#ffd23f"/><circle cx="16.6" cy="14" r="1.4" fill="#ffd23f"/></svg>',
  thief: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="14.4" cy="4.4" r="2.3" fill="currentColor"/><path d="M12.6 8.2 9.6 12.6l3.6 2.2-1.2 6.2M12.6 8.2l3 3.6 3.6-.6M9.6 12.6l-4.2 1.4M13.2 14.8l3.6 3" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  spec: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.4 10-6.4S22 12 22 12s-3.6 6.4-10 6.4S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.1" fill="currentColor"/></svg>',
  lock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.4" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10.4V8a4 4 0 0 1 8 0v2.4" stroke="currentColor" stroke-width="2.2" fill="none"/></svg>',
  trophy: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v5.2a5 5 0 0 1-10 0z" fill="#ffc83d"/><path d="M7 5H4.2v1.4A3.6 3.6 0 0 0 7.6 10M17 5h2.8v1.4A3.6 3.6 0 0 1 16.4 10" stroke="#ffc83d" stroke-width="1.8" fill="none"/><path d="M10.6 13h2.8v3.6h-2.8zM8 17h8v3.6H8z" fill="#ffc83d"/></svg>',
  people: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="currentColor"/><path d="M3 19.6c0-3.6 2.7-6.1 6-6.1s6 2.5 6 6.1z" fill="currentColor"/><circle cx="16.6" cy="8.6" r="2.6" fill="currentColor" opacity=".65"/><path d="M15.6 13.7c3 0 5.4 2.1 5.4 5.9h-4.4" fill="currentColor" opacity=".65"/></svg>'
}; /* small pictures for the tag game and results */
function renderFx2(sp) { const b = $('fxBtn2'); const f = fx2Of(sp); if (!f) { b.classList.add('hidden'); return; } b.classList.remove('hidden'); const fi = $('fxIco2'); if (fi.dataset.t !== f.t) { fi.dataset.t = f.t; fi.innerHTML = `<svg viewBox="0 0 24 24">${FXI[f.t]}</svg>`; }
  const on = mode === 'drive' && W.car && W.car.spec === sp && FX.isOn(W.car, f); b.classList.toggle('on', on); b.setAttribute('aria-label', on ? f.l2 : f.l); }
function fx2Press() { const car = W.car; if (!car || mode !== 'drive' || W.spec) return; const f = fx2Of(car.spec); if (!f) return; FX.press(car, W.veh, f); renderFx2(car.spec); }
function renderFxBtn(sp) { // the vehicle's own function: siren, dig, dump, pour, forks, jump, searchlight, smoke, photo, music; plus the turn signals
  renderBlink(sp); renderFx2(sp); const b = $('fxBtn'); const f = fxOf(sp); if (!f) { b.classList.add('hidden'); return; } b.classList.remove('hidden');
  const on = mode === 'drive' && W.car && W.car.spec === sp && FX.isOn(W.car, f); const fi = $('fxIco'); const ik = f.t === 'siren' && sp.id === 'firetruck' ? 'sirenFire' : f.t; /* the fire engine's siren has its own picture */ if (fi.dataset.t !== ik) { fi.dataset.t = ik; fi.innerHTML = FXI[ik] ? `<svg viewBox="0 0 24 24">${FXI[ik]}</svg>` : ''; } b.classList.toggle('on', on); b.classList.toggle('haz', f.t === 'hazard'); if (!on) b.classList.remove('lit'); b.setAttribute('aria-label', on && f.l2 ? f.l2 : f.l);
  const car = mode === 'drive' && W.car && W.car.spec === sp ? W.car : null; const low = !!car && f.t === 'sat' && !car.satGone && (W.veh.alt || 0) < 40 && !W.map.space; const cool = !!car && ((f.t === 'fire' && car.reload > 0) || (f.t === 'sat' && car.satGone) || low); b.classList.toggle('cool', cool); if (cool) b.setAttribute('aria-label', f.t === 'fire' ? '장전 중' : low ? '하늘에서 분리' : '분리됨');
}
function renderBlink(sp) {
  const ok = blinkOf(sp); $('blkL').classList.toggle('hidden', !ok); $('blkR').classList.toggle('hidden', !ok);
  const b = mode === 'drive' && W.car && W.car.spec === sp ? (W.car.blink | 0) : 0; $('blkL').classList.toggle('on', b === 1); $('blkR').classList.toggle('on', b === -1);
  if (!b) { $('blkL').classList.remove('lit'); $('blkR').classList.remove('lit'); }
}
// jump pads (연습장): roll or walk onto one and it fires you about 30 m up; the fall is cushioned near the ground so the landing doesn't wreck the car
function padTick(v, map, dt) {
  if (!v || v.isRocket || isAir() || isSub() || isBoat()) return; W.padCool = Math.max(0, (W.padCool || 0) - dt);
  const onGround = v.isWalker ? v.onGround : !!(v.wheels && v.wheels.some(w => w.grounded));
  if (v.padAir) { if (onGround && v.vy <= 0.5) v.padAir = false; else if (v.vy < 0) { const above = v.y - map.height(v.x, v.z); if (above < 12) v.vy = Math.max(v.vy, -lerp(9, 16, clamp(above / 12, 0, 1))); } }
  if (W.padIn && onGround && !v.padAir) { const p = W.padIn; if (Math.hypot(v.x - p.x, v.z - p.z) > p.r + 0.6) W.padIn = null; } // landed back on the same pad: it waits until you roll off (no endless bouncing, never stuck)
  if (W.padCool > 0) return;
  for (const p of map.pads) { if (p === W.padIn) continue; const dx = v.x - p.x, dz = v.z - p.z; if (dx * dx + dz * dz > p.r * p.r) continue; if (v.y - map.height(v.x, v.z) > 2.6) continue;
    v.vy = v.isWalker ? 17 : 24.5; v.y += 0.15; if (v.isWalker) v.onGround = false; v.padAir = true; W.padCool = 1.2; W.padIn = p; p.hit = 0.5; audio.boing && audio.boing(); W.shake = Math.max(W.shake, 0.35);
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; sparks.spawn(p.x + Math.cos(a) * p.r, 0.2, p.z + Math.sin(a) * p.r, Math.cos(a) * 2, 6 + Math.random() * 5, Math.sin(a) * 2, 0.9, 0, 0.6 + Math.random() * 0.4, 0.3, 1, 0.65, 1, 0.5, 9); }
    break; }
}
// booster pads: roll onto one and you are pushed forward hard for a moment; it re-arms once you leave it
const inBoost = (b, v, m) => { const dx = v.x - b.x, dz = v.z - b.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw); return Math.abs(dx * s + dz * c) < b.hl + m && Math.abs(dx * c - dz * s) < b.hw + m; };
function boostTick(v, map, dt) {
  if (!v || v.isRocket || isAir() || isSub() || isBoat()) return;
  if (v.boostT > 0) { v.boostT -= dt; const d = v.boostDir; const fwd = v.vx * d[0] + v.vz * d[1]; if (fwd < v.boostTo) { const dv = Math.min(v.boostTo - fwd, (v.isWalker ? 60 : 30) * dt); v.vx += d[0] * dv; v.vz += d[1] * dv; } }
  if (W.boostIn && !inBoost(W.boostIn, v, 0.8)) W.boostIn = null;
  for (const b of map.boosts) { if (b === W.boostIn || !inBoost(b, v, 0) || v.y - map.height(v.x, v.z) > 1.6) continue;
    const sp = Math.hypot(v.vx, v.vz); let d = v.isWalker && sp > 0.5 ? [v.vx / sp, v.vz / sp] : [Math.sin(v.yaw), Math.cos(v.yaw)]; const fwd = v.vx * d[0] + v.vz * d[1];
    W.boostIn = b; if (!v.isWalker && fwd < -0.5) break; /* reversing over it: nothing */
    v.boostDir = d; v.boostTo = v.isWalker ? 16 : Math.min(Math.max(fwd, 6) + 20, 64); v.boostT = v.isWalker ? 0.6 : 1.1; b.hit = 0.6; audio.zoom && audio.zoom(); W.shake = Math.max(W.shake, 0.22);
    for (let i = 0; i < 26; i++) { const o = (Math.random() - 0.5) * 2.4; sparks.spawn(v.x - d[0] * 2 + d[1] * o, 0.25, v.z - d[1] * 2 - d[0] * o, -d[0] * (6 + Math.random() * 6), 1 + Math.random() * 2, -d[1] * (6 + Math.random() * 6), 0.35, 0.25, 0.45 + Math.random() * 0.3, 1, 0.6, 0.12, 1, 1.2, 4); }
    break; }
}
// the stalk cancels itself once a turn toward the signalled side is done
function blinkTick() { const car = W.car; if (!car) return; if (car.blink) { const st = (inp.steer || 0) * -car.blink; car.blkPeak = Math.max(car.blkPeak || 0, st); if (car.blkPeak > 0.45 && st < 0.08) { car.blink = 0; car.blkPeak = 0; renderBlink(car.spec); } } FX.tickBlink(car, true); }
function blinkPress(side) { const car = W.car; if (!car || mode !== 'drive' || W.spec || !blinkOf(car.spec)) return; car.blink = (car.blink | 0) === side ? 0 : side; car.blkPeak = 0; if (!car.blink) audio.tick(false); renderBlink(car.spec); }
function fxPress() { const car = W.car; if (!car || mode !== 'drive' || W.spec) return; const f = fxOf(car.spec); if (!f) return;
  if (f.t === 'fire') { if (WEAP.fire(car, W.veh)) { renderFxBtn(car.spec); setTimeout(() => W.car === car && renderFxBtn(car.spec), 2300); } return; }
  if (f.t === 'missile') { if (WEAP.launch(car, W.veh)) missileControls(true); return; }
  if (f.t === 'sat') { if ((W.veh.alt || 0) < 40 && !W.map.space) return; if (car.releaseSat && car.releaseSat(W.veh)) { renderFxBtn(car.spec); audio.clack && audio.clack(1); } return; }
  FX.press(car, W.veh, f); renderFxBtn(car.spec); }
const wheelEl = $('wheelUI'), knobEl = document.querySelector('#joyUI i'); let lastWheelRot = 1e9;
function readInput(dt) {
  const k = (c) => keys.has(c);
  if (isJoy()) {
    const kx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0), ky = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    inp.joyX = kx || touch.jx; inp.joyY = ky || touch.jy; inp.up = touch.gas || k('Space') || k('KeyE'); inp.down = touch.brake || k('ShiftLeft') || k('ShiftRight') || k('KeyQ');
    // planes: stick up = climb, stick down = dive (the old 당기면 위 option is gone)
    inp.throttle = inp.up ? 1 : 0; inp.brake = inp.down ? 1 : 0; inp.steer = inp.joyX; inp.horn = false; inp.handbrake = false; return;
  }
  inp.throttle = (k('KeyW') || k('ArrowUp') || touch.gas) ? 1 : 0; inp.brake = (k('KeyS') || k('ArrowDown') || touch.brake) ? 1 : 0;
  const sp = W.car.spec; inp.handbrake = k('Space') || touch.hb; inp.horn = (k('KeyH') || touch.horn) && !BELL(sp) && sp.kind !== 'sub' && sp.id !== 'skate' && !W.spec;
  const kb = (k('KeyD') || k('ArrowRight') || touch.r ? 1 : 0) - (k('KeyA') || k('ArrowLeft') || touch.l ? 1 : 0);
  if (kb !== 0 || S.steerMode === 'buttons') { const tgt = kb; touch.btnSteer += clamp(tgt - touch.btnSteer, -dt * (tgt === 0 ? 5 : 2.6), dt * (tgt === 0 ? 5 : 2.6)); inp.steer = touch.btnSteer; }
  else { touch.btnSteer = 0; if (!touch.wheelOn) touch.wheel *= Math.exp(-dt * 7); inp.steer = clamp(touch.wheel / WHEEL_MAX, -1, 1); }
  const rot = S.steerMode === 'wheel' ? (kb !== 0 ? inp.steer * WHEEL_MAX : touch.wheel) : 0;
  if (Math.abs(rot - lastWheelRot) > 0.004) { lastWheelRot = rot; wheelEl.style.transform = `rotate(${rot.toFixed(3)}rad)`; }
}
const WHEEL_MAX = 2.3;
function holdBtn(el, key, onDown) {
  const on = (e) => { e.preventDefault(); touch[key] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) { } audioOn(); onDown && onDown(); };
  const off = () => { touch[key] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
holdBtn($('gas'), 'gas'); holdBtn($('brake'), 'brake', () => { if (W.veh && W.veh.isWalker) W.veh.jumpReq = performance.now(); }); /* a quick tap on 점프 always jumps, even between frames */ holdBtn($('hbBtn'), 'hb'); holdBtn($('hornBtn'), 'horn', hornPress); $('fxBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); audioOn(); fxPress(); }); $('fxBtn').addEventListener('contextmenu', e => e.preventDefault()); $('fxBtn2').addEventListener('pointerdown', (e) => { e.preventDefault(); audioOn(); fx2Press(); }); $('fxBtn2').addEventListener('contextmenu', e => e.preventDefault()); for (const [id, sd] of [['blkL', 1], ['blkR', -1]]) { $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); audioOn(); blinkPress(sd); }); $(id).addEventListener('contextmenu', e => e.preventDefault()); } holdBtn($('sl'), 'l'); holdBtn($('sr'), 'r');
(() => { const z = $('steerZone'); let id = null, a0 = 0, w0 = 0, joy = false;
  const ang = (e) => { const r = z.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  const joyMove = (e) => { const r = z.getBoundingClientRect(); let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2); const L = Math.hypot(dx, dy); if (L > 1) { dx /= L; dy /= L; }
    knobEl.style.transform = `translate(${(dx * r.width * 0.29).toFixed(1)}px,${(dy * r.height * 0.29).toFixed(1)}px)`; const dz = (x) => (Math.abs(x) < 0.08 ? 0 : (x - Math.sign(x) * 0.08) / 0.92); touch.jx = dz(dx); touch.jy = dz(-dy); };
  z.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { z.setPointerCapture(id); } catch (_) { } audioOn(); joy = isJoy(); if (joy) joyMove(e); else { a0 = ang(e); w0 = touch.wheel; touch.wheelOn = true; } });
  z.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (joy) { joyMove(e); return; } let a = ang(e); let d = a - a0; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; w0 = clamp(w0 + d, -WHEEL_MAX, WHEEL_MAX); a0 = a; touch.wheel = w0; });
  const up = (e) => { if (e.pointerId !== id) return; id = null; touch.wheelOn = false; if (joy) { touch.jx = touch.jy = 0; knobEl.style.transform = ''; } };
  z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up); z.addEventListener('lostpointercapture', up);
})();
// look-around / garage rotate on canvas
(() => { let id = null, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', e => { id = e.pointerId; lx = e.clientX; ly = e.clientY; try { canvas.setPointerCapture(id); } catch (_) { } if (mode === 'garage' || mode === 'mapsel') { garage.drag = true; idlePrebuild(); } else W.look.drag = true; audioOn(); });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    if (garage.drag) { garage.ang += dx * 0.01; garage.vel = dx * 0.5; } else if (W.look.drag) { W.look.yaw = (W.car && W.car.tankParts) || W.ride ? Math.atan2(Math.sin(W.look.yaw - dx * 0.006), Math.cos(W.look.yaw - dx * 0.006)) : clamp(W.look.yaw - dx * 0.006, -2.6, 2.6); W.look.pitch = clamp(W.look.pitch - dy * 0.004, -0.5, 0.6); } });
  const up = (e) => { if (e.pointerId !== id) return; id = null; garage.drag = null; W.look.drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
})();

// ------------------------------------------------------------------ camera
W.camUp = new THREE.Vector3(0, 1, 0); const PF = new THREE.Vector3(), PU = new THREE.Vector3(), PT = new THREE.Vector3();
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), lookE = new THREE.Euler(), tmpE = new THREE.Euler();
function lerpAng(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }
function placeCamera(snap, dt = 0.016) {
  if (W.ride && rideCamera(snap, dt)) return; if (W.spec && specCamera(snap, dt)) return;
  if (WEAP.camera(W.cam, dt, snap)) return; // the guided missile, and the blast it made
  const v = W.veh, car = W.car, cam = W.cam; const d = car.dims; const sp = v.speed; const kind = car.kind; const heli = kind === 'heli', two = kind === 'bike' || kind === 'bicycle';
  if (!W.look.drag) { if (!car.tankParts) W.look.yaw *= Math.exp(-dt * 2.5); W.look.pitch *= Math.exp(-dt * 2.5); }
  const shake = W.shake; W.shake *= Math.exp(-dt * 6);
  if (S.cam === 'first' && car.inter) {
    const e = car.inter.eye; const hx = clamp(-v.ayLat * 0.0045, -0.05, 0.05), hz = clamp(-v.axLong * 0.003, -0.04, 0.04); const vib = heli ? (Math.random() - 0.5) * 0.002 * v.rotor : (Math.random() - 0.5) * 0.0015 * (1 + sp * 0.02);
    tmpV.set(e.x + hx, e.y + vib, e.z + hz); car.root.localToWorld(tmpV); cam.position.copy(tmpV);
    if (two) { const r = car.root.rotation; tmpE.set(r.x, r.y, r.z * 0.45, 'YXZ'); tmpQ.setFromEuler(tmpE); } else car.root.getWorldQuaternion(tmpQ);
    lookE.set((car.inter.lookPitch ?? (heli ? -0.1 : kind === 'plane' ? -0.09 : kind === 'bike' ? -0.12 : kind === 'bicycle' ? -0.2 : -0.07)) + W.look.pitch * 0.8 + clamp(v.axLong * 0.004, -0.04, 0.04), Math.PI + W.look.yaw, 0, 'YXZ'); cam.quaternion.copy(tmpQ).multiply(tmpQ2.setFromEuler(lookE));
    cam.position.x += (Math.random() - 0.5) * shake * 0.05; cam.position.y += (Math.random() - 0.5) * shake * 0.05;
    const fov = (heli ? 72 : kind === 'car' || kind === 'truck' || kind === 'kart' ? 76 : 70) + Math.min(sp * 0.08, 8); if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== 0.02) { cam.fov = fov; cam.near = 0.02; cam.updateProjectionMatrix(); }
    return;
  }
  if (v.loop && !v.loop.fall) { // chase the car around the loop from inside it
    const L = v.loop.L, th = v.loop.th, R = L.R; const tc = th - Math.min(0.62, 7 / R); const pt = (t, o) => { if (t >= 0) v.loopPoint(L, t, o); else { o.x = L.cx - L.Wsh / 2; o.y = L.y0; o.z = L.cz + t * R; } return o; };
    const P = pt(tc, { x: 0, y: 0, z: 0 }); const uy = tc >= 0 ? Math.cos(tc) : 1, uz = tc >= 0 ? -Math.sin(tc) : 0; tmpV.set(P.x, P.y + uy * 2.7, P.z + uz * 2.7);
    const k = 1 - Math.exp(-dt * 12); cam.position.lerp(tmpV, snap ? 1 : k); W.camUp.set(0, Math.cos(th), -Math.sin(th)); cam.up.lerp(W.camUp, snap ? 1 : k).normalize();
    const cp = car.root.position; tmpV2.set(cp.x, cp.y + Math.cos(th) * 1.0, cp.z - Math.sin(th) * 1.0); cam.lookAt(tmpV2);
    const fov = 62; if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); } return;
  }
  if (car.spec.rocket) { rocketCamera(cam, car, v, W.map, W.look, snap, dt); return; }
  if (car.spec.walk) { walkerCamera(cam, car, v, W.map, W.look, snap, dt); return; }
  if (kind === 'plane') {
    const pq = car.root.quaternion; PF.set(0, 0, 1).applyQuaternion(pq); PU.set(0, 1, 0).applyQuaternion(pq); const p = car.root.position; const pc = car.spec.cam, ck = pc ? pc[0] / 13 : 1; const dist = (pc ? pc[0] : 13) + Math.min(sp * 0.04, 4);
    tmpV.copy(p).addScaledVector(PF, -dist).add(PT.set(0, pc ? pc[1] : 3.4, 0)).addScaledVector(PU, 1.0 * ck); const k = snap ? 1 : 1 - Math.exp(-dt * 9); cam.position.lerp(tmpV, k);
    cam.position.y = Math.max(cam.position.y, W.map.height(cam.position.x, cam.position.z) + 0.8); W.camUp.set(0, 1, 0).lerp(PU, 0.35).normalize(); cam.up.lerp(W.camUp, snap ? 1 : 1 - Math.exp(-dt * 3)).normalize();
    tmpV2.copy(p).addScaledVector(PF, 6 * ck).add(PT.set(0, 1.6 * ck, 0)); cam.lookAt(tmpV2); const fov = 62 + Math.min(sp * 0.05, 10); if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); } return;
  }
  if (cam.up.y < 0.999) { cam.up.lerp(W.camUp.set(0, 1, 0), snap ? 1 : 1 - Math.exp(-dt * 5)).normalize(); }
  const rev = v.gear < 0 && v.vLong < -1; const target = v.yaw + (rev || heli ? 0 : clamp(Math.atan2(v.vLat, Math.max(5, Math.abs(v.vLong))) * 0.45, -0.5, 0.5) * (sp > 6 ? 1 : 0));
  W.camYaw = snap ? v.yaw : lerpAng(W.camYaw, target, 1 - Math.exp(-dt * (heli ? 2.6 : 4.2)));
  const cs = car.spec.cam; const floorAt = (x, z) => (kind === 'sub' && W.map.seabed ? W.map.seabed(x, z) : W.map.height(x, z));
  const wsc = car.wScale || 1; /* 고무줄차: giant or tiny */ const dist = wsc * (heli ? (cs ? cs[0] : 13.5) + Math.min(sp * 0.02, 4) : cs ? cs[0] + Math.min(sp * 0.02, 2) : Math.max(two ? 4.3 : 0, d.L * 1.32 + 1.2 + Math.min(sp * 0.018, 1.6))); const hgt = wsc * (heli ? (cs ? cs[1] : 4.6) : cs ? cs[1] : d.H * 0.78 + 0.75) + W.look.pitch * 3 * Math.max(1, d.H / 3);
  const yaw = W.camYaw + W.look.yaw; const cx = v.x - Math.sin(yaw) * dist, cz = v.z - Math.cos(yaw) * dist; const gy = floorAt(cx, cz);
  tmpV.set(cx, Math.max(v.y - v.wr + hgt, gy + 0.6), cz);
  const room = camClip(v.x, v.z, tmpV); if (room < dist) tmpV.y = Math.max(tmpV.y, v.y - v.wr + d.H + 0.5 + (1 - room / dist) * 2.2); // wall behind: come in and look down over the car
  if (snap) cam.position.copy(tmpV); else { const kxz = 1 - Math.exp(-dt * (heli ? 6 : 14)); cam.position.x = lerp(cam.position.x, tmpV.x, kxz); cam.position.z = lerp(cam.position.z, tmpV.z, kxz); cam.position.y = lerp(cam.position.y, tmpV.y, 1 - Math.exp(-dt * (heli ? 4 : 6))); }
  cam.position.y = Math.max(cam.position.y, floorAt(cam.position.x, cam.position.z) + 0.5);
  camClip(v.x, v.z, cam.position);
  const ahead = heli ? (cs ? cs[0] * 0.22 : 3) : two ? 0.8 : 1.2; tmpV2.set(v.x + Math.sin(v.yaw) * ahead, v.y - v.wr + (heli ? (cs ? cs[1] * 0.35 : 1.6) : d.H * 0.62), v.z + Math.cos(v.yaw) * ahead); cam.lookAt(tmpV2);
  if (shake > 0.01) { cam.position.x += (Math.random() - 0.5) * shake * 0.3; cam.position.y += (Math.random() - 0.5) * shake * 0.3; }
  const fov = (heli ? 60 + Math.min(sp * 0.06, 12) : 58 + Math.min(sp * 0.16, 20)); if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); }
}
// keep the chase camera on this side of walls: a camera inside a building shows the street through it
const CAM_H = { building: 40, tree: 10, pole: 8, rock: 2.5, wall: 1.3, concrete: 1.3, metal: 1.2, car: 1.7 }; const camQ = [];
function camClip(px, pz, cp) {
  const dx = cp.x - px, dz = cp.z - pz; const len = Math.hypot(dx, dz); if (len < 0.5) return Infinity; let tHit = 1; const M = 0.35;
  for (const c of W.map.colliders.query(px + dx / 2, pz + dz / 2, len / 2 + 2, camQ)) {
    if (c.noCam) continue; // the brick car's walls fade instead of pulling the camera in
    const top = c.h ?? CAM_H[c.kind] ?? 3; if (top < cp.y - 0.15) continue; let t = 1;
    if (c.t === 'b') { const u0 = (px - c.x) * c.c + (pz - c.z) * c.s, v0 = -(px - c.x) * c.s + (pz - c.z) * c.c, du = dx * c.c + dz * c.s, dv = -dx * c.s + dz * c.c; const ex = c.hx + M, ez = c.hz + M;
      if (Math.abs(u0) < ex && Math.abs(v0) < ez) continue; let t0 = 0, t1 = 1; let ok = true;
      for (let ax = 0; ax < 2; ax++) { const p0 = ax ? v0 : u0, d = ax ? dv : du, e = ax ? ez : ex; if (Math.abs(d) < 1e-9) { if (Math.abs(p0) > e) ok = false; continue; } let a = (-e - p0) / d, b = (e - p0) / d; if (a > b) { const tt = a; a = b; b = tt; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      if (ok && t0 <= t1 && t0 > 0) t = t0; }
    else if (c.t === 'c') { if (c.r < 0.9) continue; const R = c.r + M, fx = px - c.x, fz = pz - c.z; const a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), q = fx * fx + fz * fz - R * R; if (q < 0) continue; const D = b * b - 4 * a * q; if (D >= 0) { const tt = (-b - Math.sqrt(D)) / (2 * a); if (tt > 0 && tt < 1) t = tt; } }
    if (t < tHit) tHit = t;
  }
  if (tHit < 1) { const k = Math.max(0.6 / len, tHit); cp.x = px + dx * k; cp.z = pz + dz * k; return len * k; }
  return Infinity;
}
function setCam(c) { S.cam = c; save(); for (const b of document.querySelectorAll('#camSeg button')) b.setAttribute('aria-pressed', b.dataset.cam === c); if (W.car && mode === 'drive') W.car.glass.opacity = c === 'first' ? 0.13 : 0.42; W.look.yaw = W.look.pitch = 0; }

// ------------------------------------------------------------------ per-frame drive update
const nightK = () => (S.tod === 'night' ? 1 : S.tod === 'sunset' ? 0.5 : 0);
function updateCarLights() {
  const car = W.car, v = W.veh; if (!car || car.root.parent !== W.scene) return; const nk = nightK();
  if (car.kind === 'heli' || car.kind === 'plane') { headL.forEach(L => (L.intensity = nk === 1 ? 1600 : nk ? 500 : 0)); if (car.kind === 'heli') for (const m of car.lamps.tail) m.emissiveIntensity = 3; for (const m of car.lamps.head) if (!m.userData.broken) m.emissiveIntensity = nk ? 2.5 : 0.6; if (car.inter) car.inter.accent.emissiveIntensity = nk ? 1.4 : 0.6; return; }
  if (car.kind === 'sub') { const on = nk || W.under; headL.forEach(L => (L.intensity = on ? 1500 : 0)); for (const m of car.lamps.head) if (!m.userData.broken) m.emissiveIntensity = on ? 3 : 0.6; if (car.inter) car.inter.accent.emissiveIntensity = 1.2; return; }
  const braking = v && v.brk > 0.1 && v.gear >= 0 && v.vLong > -0.5 || (v && v.gear < 0 && v.thr > 0.1 && v.vLong > 0.5);
  for (const m of car.lamps.head) if (!m.userData.broken) m.emissiveIntensity = nk === 1 ? 3.4 : nk ? 2.2 : 1.1;
  for (const m of car.lamps.tail) if (!m.userData.broken) m.emissiveIntensity = braking ? 4 : (nk === 1 ? 1.3 : nk ? 0.9 : 0.25);
  for (const m of car.lamps.rev) if (!m.userData.broken) m.emissiveIntensity = v && v.gear < 0 ? 2.5 : 0;
  const heads = car.lampGroups.filter(l => l.kind === 'head'); const headOk = [0, 1].map(i => heads.length < 2 || !heads[i]?.broken);
  headL.forEach((L, i) => (L.intensity = (nk === 1 ? (car.kind === 'car' ? 1100 : 700) : nk ? 320 : 0) * (headOk[i] ? 1 : 0)));
  if (brakeGlow) brakeGlow.intensity = braking && nk ? 6 * nk : 0;
  if (car.inter) car.inter.accent.emissiveIntensity = nk ? 1.4 : 0.5;
}
let flashT = 0;
function specials(dt) {
  const car = W.car, sp = car.spec, v = W.veh, sx = car.special || {}; const nk = nightK(); W.dist += v.speed * dt;
  if (sx.lightbar) { flashT += dt; const t = flashT % 0.8; const on = W.siren; const r = on && (t < 0.08 || (t > 0.14 && t < 0.22)), b = on && ((t > 0.4 && t < 0.48) || (t > 0.54 && t < 0.62));
    sx.lightbar.r.emissiveIntensity = r ? 7 : 0.2; sx.lightbar.b.emissiveIntensity = b ? 7 : 0.2;
    if (W.sirenLight) { W.sirenLight.intensity = r || b ? (nk ? 40 : 10) : 0; W.sirenLight.color.setHex(r ? 0xff2020 : 0x2050ff); } }
  if (sx.sign) sx.sign.emissiveIntensity = nk ? 1.8 : 0.3;
  if (sx.dest) for (const m of sx.dest) m.emissiveIntensity = nk ? 1.8 : 1.0;
  if (sp.airbrake) { if (v.speed > 3) W.wasMoving = true; else if (W.wasMoving && v.speed < 0.3) { W.wasMoving = false; audio.airbrake(); } }
  const meter = car.inter && car.inter.meter; if (meter && S.cam === 'first' && (clusterTick % 15 === 0)) {
    const fare = 4800 + Math.max(0, Math.floor((W.dist - 1600) / 131)) * 100; const { c, ctx, tex } = meter; ctx.fillStyle = '#060606'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#ff3a2a'; ctx.font = '700 54px Rajdhani,monospace'; ctx.textAlign = 'right'; ctx.fillText(fare.toLocaleString(), c.width - 14, 66); ctx.font = '600 22px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = v.speed > 0.5 ? '#3dff7a' : '#ffb020'; ctx.fillText(v.speed > 0.5 ? '주행' : '정차', 12, 32); ctx.fillStyle = '#888'; ctx.font = '500 16px sans-serif'; ctx.fillText('원', 14, 80); tex.needsUpdate = true; }
}
const SURF_COL = { gravel: [0.62, 0.56, 0.46], dirt: [0.45, 0.36, 0.26], dirtroad: [0.5, 0.4, 0.3], sand: [0.86, 0.74, 0.55], grass: [0.4, 0.42, 0.28], snow: [0.95, 0.97, 1], water: [0.75, 0.85, 0.95], ice: [0.9, 0.95, 1] };
let lastImpact = { lx: 0, lz: 0, t: 0 };
// ---- damage model: slow knocks never dent; harder hits dent more; repeated hits in one area add up gradually
const V0 = 5.2, DMAX = 0.55; // m/s (about 19 km/h) and deepest dent (m)
const depthOf = (E) => DMAX * (1 - Math.exp(-Math.max(0, E - 14) / 170));
function zoneOf(car, P, D) { if (D && D.y < -0.5) return 'top'; const fz = P.z / (car.dims.L / 2), fx = P.x / (car.dims.W / 2); return Math.abs(fz) * 1.15 >= Math.abs(fx) ? (fz > 0 ? 'front' : 'rear') : (fx > 0 ? 'left' : 'right'); }
function applyHit(car, P, D, v) {
  if (v <= V0) return null; const E = (v - V0) ** 2; const z = zoneOf(car, P, D); const dz = car.dmgE || (car.dmgE = { front: 0, rear: 0, left: 0, right: 0, top: 0 }); if (dz.top === undefined) dz.top = 0;
  const before = depthOf(dz[z]); dz[z] += E; const after = depthOf(dz[z]); const inc = after - before; if (after <= 0) return null;
  const R = (z === 'top' ? 0.75 : 0.36) + after * 1.1 + Math.min(0.35, Math.sqrt(E) * 0.025);
  car.deformAt(P, D, inc > 0.002 ? inc : 0, R, after);
  const dm = car.damage; dm[z] = after / DMAX; dm.total = Math.min(1, (dm.front + dm.rear + dm.left + dm.right + (dm.top || 0)) / 2.2);
  return { P: [P.x, P.y, P.z], D: [D.x, D.y, D.z], s: inc > 0.002 ? inc : 0, R, t: after, z, n: dm[z] };
}
function hitStatic(obj, e, v) {
  if (v <= V0) return; const u = obj.userData; const E = (v - V0) ** 2; const before = depthOf(u.E || 0); u.E = (u.E || 0) + E; const after = depthOf(u.E); const inc = after - before; if (inc < 0.002) return;
  deformStatic(obj, new THREE.Vector3(e.x, 0.55, e.z), new THREE.Vector3(-e.nx, 0, -e.nz), inc, 0.36 + after * 1.1 + Math.min(0.35, Math.sqrt(E) * 0.025));
}
function handleEvents() {
  const v = W.veh, car = W.car;
  for (const e of v.events) {
    if (e.t === 'impact') {
      const D = new THREE.Vector3(e.dlx || 0, e.dly ?? -0.05, e.dlz || 0); if (D.lengthSq() < 1e-6) D.set(0, 1, 0); D.normalize();
      const hit = applyHit(car, new THREE.Vector3(e.lx || 0, e.ly ?? (0.42 + Math.random() * 0.2), e.lz || 0), D, e.v);
      if (hit && net.on) net.send('dmg', hit);
      if (e.col && e.col.obj) hitStatic(e.col.obj, e, e.v);
      if (e.v > 2.5) audio.crash(e.v, e.kind); else audio.thud(e.v);
      W.shake = Math.min(1.4, W.shake + e.v / 18); lastImpact = { lx: e.lx || 0, lz: e.lz || 0, t: 0.4 };
      const wet = car.kind === 'boat' || car.kind === 'sub'; const n = wet ? 0 : Math.min(60, e.v * 3 | 0); if (wet) for (let i = 0; i < 24; i++) smoke.spawn(e.x, v.y + 0.4, e.z, (e.nx || 0) * 3 + (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (e.nz || 0) * 3 + (Math.random() - 0.5) * 4, 0.3, 1.8, 1 + Math.random(), 0.95, 0.97, 1, 0.5); for (let i = 0; i < n; i++) sparks.spawn(e.x, v.y - v.wr + 0.45, e.z, (e.nx || 0) * 4 + (Math.random() - 0.5) * 8, Math.random() * 5, (e.nz || 0) * 4 + (Math.random() - 0.5) * 8, 0.08, 0, 0.3 + Math.random() * 0.4, 1, 0.65, 0.25, 1, 0.5, 9.8);
      if (e.v > 3) for (let i = 0; i < 6; i++) smoke.spawn(e.x, v.y - v.wr + 0.5, e.z, (Math.random() - 0.5) * 2, 0.6, (Math.random() - 0.5) * 2, 0.6, 1.6, 1.2, 0.55, 0.55, 0.55, 0.45);
      if (e.v > 14 && !e.quiet) toast('쾅!', 700);
    } else if (e.t === 'splash') { audio.thud(Math.min(8, e.v)); W.shake = Math.min(1, W.shake + e.v / 20); for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, r = 0.5 + Math.random() * 2; smoke.spawn(v.x + Math.cos(a) * r, v.y, v.z + Math.sin(a) * r, Math.cos(a) * 3, 1.5 + Math.random() * 3, Math.sin(a) * 3, 0.3, 2.2, 1.1 + Math.random() * 0.6, 0.96, 0.98, 1, 0.6); } }
    else if (e.t === 'shift') audio.shift(e.up);
    else if (e.t === 'prop') audio.thud(e.v + 3);
    else if (e.t === 'loop' && e.done) { toast('루프 성공!', 1500); addCoins(50); }
    else if (e.t === 'step') audio.step && audio.step(e.s, e.run);
    else if (e.t === 'jump' || e.t === 'stroke') audio.swish && audio.swish(e.t === 'jump' ? 1 : 0.6);
    else if (e.t === 'land') { audio.step && audio.step('asphalt', true); if (e.v > 7) W.shake = Math.max(W.shake, 0.25); }
    else if (e.t === 'toSpace') travel(W.map.planet ? 'space' : 'space');
    else if (e.t === 'toPlanet') { const tid = e.id === 'earth' ? 'spaceport' : e.id; if (MAPS.find(m => m.id === tid)) travel(tid); }
    else if (e.t === 'liftoff') { W.shake = Math.max(W.shake, 0.5); }
    else if (e.t === 'rocketland') { audio.chime && audio.chime(); if (W.map.planet) unlockWorld(W.map.planet); if (W.map.plantFlag && W.map.planet) { const off = (W.car.spec.rocket === 'L' ? 9 : 4); W.map.plantFlag(e.x + off, e.z + off * 0.4); } if (W.map.crowd) crowdCheer(1); }
    else if (e.t === 'rocketboom') { W.shake = 2.2; audio.crash(30, 'metal'); setTimeout(() => audio.crash(26, 'metal'), 140); setTimeout(() => audio.crash(20, 'metal'), 420); $('hReset').classList.add('nudge'); $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
      const big = W.car.spec.rocket === 'L' ? 2.2 : 1; for (let i = 0; i < 140; i++) { const a = Math.random() * 6.283, u = Math.random(), s = (6 + Math.random() * 22) * big; sparks.spawn(e.x, e.y + 2, e.z, Math.cos(a) * s * (1 - u), (4 + Math.random() * 18) * big, Math.sin(a) * s * (1 - u), 2.2 * big, 0, 0.6 + Math.random() * 0.8, 1, 0.55 + Math.random() * 0.3, 0.2, 1, 0.8, 9); }
      for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, s = (2 + Math.random() * 9) * big; smoke.spawn(e.x + Math.cos(a) * 2, e.y + 1 + Math.random() * 4 * big, e.z + Math.sin(a) * 2, Math.cos(a) * s, (2 + Math.random() * 7) * big, Math.sin(a) * s, 3 * big, 4 * big, 4 + Math.random() * 4, e.sea ? 0.85 : 0.2, e.sea ? 0.87 : 0.17, e.sea ? 0.9 : 0.15, 0.7, 0.7, -0.3); } }
    else if (e.t === 'planecrash') toast('추락했어요! 다시하기를 누르면 처음 자리로 돌아가요', 2600);
    else if (e.t === 'planewreck') { W.shake = 1.6; audio.crash(28, 'metal'); setTimeout(() => audio.crash(18, 'metal'), 160); $('hReset').classList.add('nudge');
      if (e.sea) for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, r = Math.random() * 4; smoke.spawn(e.x + Math.cos(a) * r, e.y + 0.3, e.z + Math.sin(a) * r, Math.cos(a) * (2 + Math.random() * 5), 3 + Math.random() * 9, Math.sin(a) * (2 + Math.random() * 5), 0.8, 2.4, 1.6 + Math.random(), 0.95, 0.97, 1, 0.75, 1.2, 9.8); }
      else for (let i = 0; i < 50; i++) { const a = Math.random() * 6.283; smoke.spawn(e.x, e.y + 0.6, e.z, Math.cos(a) * (1 + Math.random() * 6), 1 + Math.random() * 5, Math.sin(a) * (1 + Math.random() * 6), 1.2, 3, 2 + Math.random() * 2, 0.42, 0.36, 0.3, 0.8, 1.4, 2); } }
  }
}
function heliDust(dt) {
  const v = W.veh; if (v.rotor < 0.6) return; const g = v.ground(W.map, v.x, v.z); const alt = v.y - g; if (alt > 18) return;
  const k = (1 - alt / 18) * v.rotor; const st = (W.map.surface && W.map.surface(v.x, v.z)?.type) || 'asphalt'; const c = SURF_COL[st] || [0.66, 0.64, 0.6]; const soft = !!SURF_COL[st];
  let n = dt * (soft ? 70 : 30) * k; while (n > 0) { if (n < 1 && Math.random() > n) break; n--; const a = Math.random() * 6.283, r = 2.5 + Math.random() * 3.5, sp = (7 + Math.random() * 7) * k;
    smoke.spawn(v.x + Math.cos(a) * r, g + 0.35, v.z + Math.sin(a) * r, Math.cos(a) * sp, 0.3 + Math.random() * 0.8, Math.sin(a) * sp, 0.8, 3.6, 1.2 + Math.random() * 0.8, c[0], c[1], c[2], (st === 'water' ? 0.55 : soft ? 0.42 : 0.1) * k); }
}
function particlesAndSkids(dt) {
  const v = W.veh, car = W.car; if (v.isWalker) return;
  if (isHeli()) heliDust(dt);
  else if (isBoat() || isSub()) waterFx(dt);
  else if (!isPlane()) {
    const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw); const two = car.kind === 'bike' || car.kind === 'bicycle'; const nW = two ? 2 : 4; const idx = two ? [0, 2] : [0, 1, 2, 3];
    for (let j = 0; j < 4; j++) {
      if (j >= nW) { skids.cut(j); continue; } const i = idx[j];
      const w = v.wheels[i]; const st = w.surf?.type || 'asphalt'; const hard = st === 'asphalt' || st === 'curb' || st === 'snowroad' || st === 'concrete';
      let wx = w.wx, wz = w.wz; if (nW === 2) { const cx = (v.wheels[i].wx + v.wheels[i + 1].wx) / 2, cz = (v.wheels[i].wz + v.wheels[i + 1].wz) / 2; wx = cx; wz = cz; }
      const mark = w.grounded && v.speed > 1 && (hard ? w.skid > 0.3 : st !== 'water');
      if (mark) skids.add(j, wx, w.gy + 0.025, wz, cy, -sy, nW === 2 ? 0.06 : 0.12, hard ? clamp(w.skid, 0.3, 1) * 0.85 : 0.3, hard ? 0.04 : st === 'snow' ? 0.35 : 0.12); else skids.cut(j);
      if (!w.grounded) continue;
      if (hard && w.skid > 0.35 && car.kind !== 'bicycle' && Math.random() < dt * 40 * w.skid) { const c = st === 'snowroad' ? 0.95 : 0.82; smoke.spawn(wx, w.gy + 0.25, wz, v.vx * 0.15 + (Math.random() - 0.5), 0.5 + Math.random() * 0.6, v.vz * 0.15 + (Math.random() - 0.5), 0.5, 2.6 * w.skid, 1.6 + Math.random(), c, c, c, 0.5 * w.skid); }
      if (!hard && v.speed > 4 && Math.random() < dt * (st === 'water' ? 60 : 22) * clamp(v.speed / 20, 0.2, 1.5) * (0.4 + w.skid)) { const c = SURF_COL[st] || [0.6, 0.55, 0.45]; smoke.spawn(wx, w.gy + 0.2, wz, -v.vx * 0.12 + (Math.random() - 0.5) * 2, 0.8 + Math.random(), -v.vz * 0.12 + (Math.random() - 0.5) * 2, 0.5, nW === 2 ? 1.4 : 2.2, 1.4, c[0], c[1], c[2], st === 'water' ? 0.6 : 0.42); }
    }
    skids.flush();
    if (v.scrape > 0.2 && v.speed > 3 && lastImpact.t > -2) { const L = car.root; tmpV.set(lastImpact.lx, 0.45, lastImpact.lz); L.localToWorld(tmpV); for (let i = 0; i < 3; i++) sparks.spawn(tmpV.x, tmpV.y, tmpV.z, -v.vx * 0.3 + (Math.random() - 0.5) * 4, Math.random() * 3, -v.vz * 0.3 + (Math.random() - 0.5) * 4, 0.07, 0, 0.35, 1, 0.7, 0.3, 1, 0.5, 9.8); }
  }
  lastImpact.t -= dt;
  if (car.kind !== 'bicycle' && car.damage.front > 0.6 && Math.random() < dt * 14 * Math.min(1, car.damage.front - 0.5)) { tmpV.set((Math.random() - 0.5) * 0.6, car.dims.H * 0.62, car.dims.L / 2 - 0.9); car.root.localToWorld(tmpV); smoke.spawn(tmpV.x, tmpV.y, tmpV.z, (Math.random() - 0.5) * 0.5, 1.2, (Math.random() - 0.5) * 0.5, 0.4, 1.4, 2.2, 0.32, 0.32, 0.33, 0.5); }
  smoke.update(dt); sparks.update(dt);
  const sc = innerHeight * pixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(W.cam.fov / 2))); smoke.mat.uniforms.scale.value = sc; sparks.mat.uniforms.scale.value = sc;
}
function waterFx(dt) {
  const v = W.veh, car = W.car, d = car.dims; const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw); const wl = W.map.water ? W.map.water(v.x, v.z) : null; if (wl === null) return;
  if (v instanceof Sub) { // bubbles from the thrusters, a wake when cruising on the surface
    const n = dt * (6 + Math.abs(v.thr) * 40); for (let i = 0; i < n; i++) { if (Math.random() > n - i) break; const back = -d.L * 0.52; const bx = v.x + sy * back + (Math.random() - 0.5) * 0.6, bz = v.z + cy * back + (Math.random() - 0.5) * 0.6, by = v.y + 1.4 + (Math.random() - 0.5) * 0.6;
      if (by < wl - 0.3) smoke.spawn(bx, by, bz, (Math.random() - 0.5) * 0.4 - v.vx * 0.2, 0.8 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4 - v.vz * 0.2, 0.08, 0.26, 2.2 + Math.random() * 1.5, 0.85, 0.95, 1, 0.55); }
    if (v.surfaced && v.speed > 1.5 && Math.random() < dt * 20) smoke.spawn(v.x + sy * d.L * 0.5, wl + 0.1, v.z + cy * d.L * 0.5, (Math.random() - 0.5) * 2, 0.6, (Math.random() - 0.5) * 2, 0.4, 2.2, 1.4, 0.95, 0.97, 1, 0.5);
    return;
  }
  const sp = v.speed; if (sp < 1.2 && Math.abs(v.thr) < 0.1) return; const jet = !!car.spec.jet; const air = v.jump > 0;
  // bow spray (both sides), stern wash and a rooster tail at speed
  const n = air ? 0 : dt * clamp(sp * 4, 0, 90); for (let i = 0; i < n; i++) { if (Math.random() > n - i) break; const s = Math.random() < 0.5 ? 1 : -1; const lz = d.L * (jet ? 0.15 : 0.22), lx = s * d.W * 0.5; const px = v.x + cy * lx + sy * lz, pz = v.z - sy * lx + cy * lz; const out = 1.5 + sp * 0.12;
    smoke.spawn(px, wl + 0.15, pz, cy * s * out + v.vx * 0.35, 0.8 + sp * 0.06 + Math.random(), -sy * s * out + v.vz * 0.35, 0.25, 1.6 + sp * 0.04, 0.7 + Math.random() * 0.5, 0.96, 0.98, 1, 0.55); }
  const m2 = air ? 0 : dt * clamp(4 + sp * 3 + Math.max(0, v.thr) * 30, 0, 90); for (let i = 0; i < m2; i++) { if (Math.random() > m2 - i) break; const lz = -d.L * 0.5 - 0.3, lx = (Math.random() - 0.5) * d.W * 0.6; const px = v.x + cy * lx + sy * lz, pz = v.z - sy * lx + cy * lz; const tail = sp > 10 ? 1 : 0;
    smoke.spawn(px, wl + 0.1, pz, -sy * (1 + sp * 0.25 * tail) + (Math.random() - 0.5) * 1.5, 0.4 + tail * (1.5 + Math.random() * 2.5), -cy * (1 + sp * 0.25 * tail) + (Math.random() - 0.5) * 1.5, 0.4, 2.8 + sp * 0.05, 1.6 + Math.random() * 1.6, 0.93, 0.96, 0.98, 0.42); }
}
audio.onPop = null;
function updateCarVisual(dt) {
  const v = W.veh, car = W.car;
  if (car.kind !== 'car') car.animate(v, dt, S.cam === 'first', S.tod === 'night');
  else {
    car.root.position.set(v.x, v.y - v.wr, v.z); car.root.rotation.set(-v.pitch, v.yaw, v.roll, 'YXZ');
    for (let i = 0; i < 4; i++) { const w = car.wheels[i], pw = v.wheels[i]; w.pivot.position.y = v.wr - clamp(pw.susp, -0.1, 0.2); w.pivot.rotation.y = (w.front ? v.steerAngle : 0) + w.misalign; w.spin.rotation.x = pw.rot * w.flip; }
    if (car.inter) car.inter.steer.rotation.z = v.steer * 2.3;
  }
  if (car.inter && car.inter.driver) car.inter.driver.update(car.inter.steer.rotation.z, S.cam === 'first');
  if (v.loop) { const p = v.loop.pos, q = v.loop.q; car.root.position.set(p.x, p.y, p.z); car.root.quaternion.set(q[0], q[1], q[2], q[3]); }
  specials(dt);
}
function blobUpdate() { const b = W.blob; if (!b) return; if (W.ride) { b.visible = false; return; } const v = W.veh, car = W.car, k = car.kind; if (k === 'boat' || k === 'sub' || W.under) { b.visible = false; return; }
  const p = car.root.position; const gy = W.map.height(p.x, p.z); tmpE.setFromQuaternion(car.root.quaternion, 'YXZ'); placeBlob(b, car, p.x, gy, p.z, tmpE.y, Math.max(0, (v.alt != null && !GROUNDY.has(k) ? v.alt : p.y - gy))); }
let clusterTick = 0;
function drawCluster() {
  const I = W.car.inter; if (!I || !I.cluster) return; const v = W.veh, sp = W.car.spec, kind = W.car.kind; const { c, ctx, tex } = I.cluster; const w = c.width;
  ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, c.height); const acc = '#' + I.accent.emissive.getHexString();
  const dial = (cx, val, max, label, red) => { const R = 78; const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2; ctx.lineCap = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#1b2028'; ctx.beginPath(); ctx.arc(cx, 100, R, a0, a1); ctx.stroke(); const f = clamp(val / max, 0, 1); const col = red && f > red ? '#ff3030' : acc;
    ctx.globalAlpha = 0.25; ctx.lineWidth = 14; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, 100, R, a0, a0 + (a1 - a0) * f); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, 100, R, a0, a0 + (a1 - a0) * f); ctx.stroke();
    ctx.fillStyle = '#8b94a1'; ctx.font = '600 15px Rajdhani,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, cx, 160); };
  const plane = kind === 'plane', sub = kind === 'sub', heli = kind === 'heli' || plane || sub, bic = kind === 'bicycle';
  dial(90, v.kmh, sub ? 40 : heli ? 280 : Math.ceil(sp.top / 20) * 20 + 20, 'km/h');
  if (heli) dial(w - 90, v.alt, sub ? 30 : 300, sub ? '수심 m' : 'ALT m'); else if (bic) dial(w - 90, v.rpm, 140, 'RPM'); else dial(w - 90, v.rpm, sp.ev ? sp.redline : sp.redline * 1.05, sp.ev ? 'kW' : 'x1000 rpm', sp.ev ? 0 : 0.92);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '700 52px Rajdhani,sans-serif'; ctx.fillText(Math.round(v.kmh), 90, 118); ctx.font = '700 40px Rajdhani,sans-serif';
  ctx.fillText(heli ? Math.round(v.alt) : bic ? Math.round(v.rpm) : sp.ev ? Math.round(Math.abs(v.thr) * sp.hp * 0.745) : (v.rpm / 1000).toFixed(1), w - 90, 114);
  if (heli) { ctx.font = '700 44px Rajdhani,sans-serif'; ctx.fillStyle = v.stall ? '#ff3b2f' : acc; ctx.fillText(Math.round((plane ? v.throttle : v.rotor) * 100) + '%', w / 2, 100); ctx.font = '600 15px sans-serif'; ctx.fillStyle = v.stall ? '#ff3b2f' : '#8b94a1'; ctx.fillText(plane ? (v.stall ? 'STALL' : 'THROTTLE') : sub ? 'THRUST' : 'ROTOR', w / 2, 128); }
  else if (bic) { ctx.font = '700 46px Rajdhani,sans-serif'; ctx.fillStyle = acc; ctx.fillText(Math.round(clamp(v.thr, 0, 1) * sp.pedal.P) + 'W', w / 2, 104); }
  else { ctx.font = '700 70px Rajdhani,sans-serif'; ctx.fillStyle = v.gear < 0 ? '#ffb020' : acc; ctx.fillText(v.gear < 0 ? 'R' : sp.ev ? 'D' : v.gear, w / 2, 112); }
  ctx.font = '500 14px sans-serif'; ctx.fillStyle = '#6d7684'; ctx.fillText(new Date().toTimeString().slice(0, 5) + '  ·  ' + (W.map.id === 'snow' ? '-6°C' : W.map.id === 'desert' ? '34°C' : '18°C'), w / 2, 170);
  if (W.car.damage.total > 0.15) { ctx.fillStyle = '#ffb020'; ctx.fillText('점검 필요', w / 2, 40); }
  tex.needsUpdate = true;
}
function drawScreen() {
  const I = W.car.inter; if (!I || W.car.kind !== 'car') return; const { c, ctx, tex } = I.screen; const w = c.width, h = c.height; const v = W.veh; const mm = W.map.mini;
  ctx.fillStyle = '#0b1016'; ctx.fillRect(0, 0, w, h); const sc = 0.32; ctx.save(); ctx.translate(w / 2, h * 0.58); ctx.rotate(v.yaw + Math.PI); ctx.scale(sc, sc);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (mm.kind === 'grid') { ctx.strokeStyle = '#3a4656'; ctx.lineWidth = mm.R || 16; for (let i = 0; i <= mm.N; i++) { const c0 = mm.roadC(i); ctx.beginPath(); ctx.moveTo(c0 - v.x, -mm.half - v.z); ctx.lineTo(c0 - v.x, mm.half - v.z); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-mm.half - v.x, c0 - v.z); ctx.lineTo(mm.half - v.x, c0 - v.z); ctx.stroke(); } }
  else if (mm.kind === 'rects') { mm.rects.forEach(([x0, z0, x1, z1], i) => { ctx.fillStyle = i === 0 && (x1 - x0) > 300 ? '#18202a' : '#3a4656'; ctx.fillRect(x0 - v.x, z0 - v.z, x1 - x0, z1 - z0); }); }
  else { ctx.strokeStyle = '#3a4656'; ctx.lineWidth = 14; ctx.beginPath(); mm.S.forEach((s, i) => { if (i % 4) return; const x = s.x - v.x, z = s.z - v.z; i ? ctx.lineTo(x, z) : ctx.moveTo(x, z); }); if (W.map.track) ctx.closePath(); ctx.stroke(); }
  ctx.restore(); ctx.save(); ctx.translate(w / 2, h * 0.58); ctx.fillStyle = '#29e0ff'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.fillStyle = 'rgba(11,16,22,.85)'; ctx.fillRect(0, 0, w, 44); ctx.fillStyle = '#e8edf3'; ctx.font = '700 22px sans-serif'; ctx.textAlign = 'left'; ctx.fillText((MAPS.find(m => m.id === W.map.id) || W.map).name, 16, 30); ctx.textAlign = 'right'; ctx.fillStyle = '#9aa6b4'; ctx.font = '600 20px Rajdhani,sans-serif'; ctx.fillText('♪ RD Radio', w - 14, 30);
  tex.needsUpdate = true;
}
let lapTxt = '', lapTick = 0;
// a crashed plane keeps burning where it hit, until "다시하기"
let wreckAcc = 0;
function wreckTick(dt) {
  const v = W.veh; if (!v || !v.wreck) { if ($('hReset').classList.contains('nudge') && !(v && v.wreck)) $('hReset').classList.remove('nudge'); return; }
  wreckAcc += dt; if (wreckAcc < 0.06) return; wreckAcc = 0; const f = tmpV.set(0, 0, (W.car.dims.L || 8) * 0.3).applyQuaternion(W.car.root.quaternion); const x = v.x + f.x, z = v.z + f.z, y = v.y + 0.6;
  if (v.wreckSea) { smoke.spawn(x, y + 0.4, z, (Math.random() - 0.5) * 0.6, 1.2, (Math.random() - 0.5) * 0.6, 1.4, 2.2, 3.5, 0.85, 0.87, 0.9, 0.35); return; } // steam from the water
  smoke.spawn(x + (Math.random() - 0.5) * 1.5, y + 0.6, z + (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 0.8, 2.6 + Math.random(), (Math.random() - 0.5) * 0.8, 1.6, 3.2, 4.5, 0.16, 0.15, 0.15, 0.62, 0.6, -0.4);
  for (let i = 0; i < 2; i++) sparks.spawn(x + (Math.random() - 0.5) * 1.6, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 1.2, 0.9, 0.5, 0.55, 1, 0.45 + Math.random() * 0.25, 0.08, 0.95, 1, -1);
}
// flying too high: the pilot calls "비상! 비상!", the screen pulses red, a small note says to go down
const ALT_WARN = 1200; let altOn = false, altT = 0, koVoice = null;
function sayWarn() { if (audio.ctx) { audio.alarmVoice(); return true; }
  const ss = window.speechSynthesis; if (!ss) return false; if (koVoice === null) koVoice = (ss.getVoices() || []).find(v => /^ko/i.test(v.lang)) || false; if (!koVoice) return false;
  try { ss.cancel(); const u = new SpeechSynthesisUtterance('비상! 비상!'); u.voice = koVoice; u.lang = koVoice.lang; u.rate = 1.15; u.pitch = 0.8; u.volume = Math.min(1, S.vol / 80); ss.speak(u); return true; } catch (_) { return false; }
}
// spoken lines (pilot countdown, cabin announcements) in the right language; sound only, nothing on screen
const VOICE = {};
function voiceFor(lang) { const ss = window.speechSynthesis; if (!ss) return null; if (!VOICE[lang]) VOICE[lang] = (ss.getVoices() || []).find(v => v.lang && v.lang.toLowerCase().startsWith(lang)) || null; return VOICE[lang]; }
function say(text, lang, o = {}) { const ss = window.speechSynthesis; if (!ss || S.vol <= 0) return false;
  try { if (o.cut) ss.cancel(); const u = new SpeechSynthesisUtterance(text); const v = voiceFor(lang); if (v) u.voice = v; u.lang = v ? v.lang : lang === 'ko' ? 'ko-KR' : 'en-US'; u.rate = o.rate || 1; u.pitch = o.pitch || 1; u.volume = Math.min(1, S.vol / 80); ss.speak(u); return true; } catch (_) { return false; } }
// rocket on the ground: the first press of the gas starts the pilot's "Three, two, one, Go!"; the rocket lifts off on "Go!"
let rcd = null;
function rocketCountTick(dt) { const v = W.veh; if (!v || !v.isRocket || !W.map || W.map.space || v.wreck) { if (v && v.isRocket) v.holdLaunch = false; rcd = null; return; } audio.voiceLoad(); // decode the pilot's voice before the first press
  const gas = inp.up || inp.throttle > 0.1; if (rcd && rcd.v !== v) rcd = null;
  if (!rcd) { if (v.landed && gas && audio.ctx) { rcd = { v, t: 0, n: 0, done: false }; v.holdLaunch = true; audio.pilot(0); } return; }
  if (!rcd.done) { rcd.t += dt; const k = Math.min(3, Math.floor(rcd.t)); while (rcd.n < k) { rcd.n++; audio.pilot(rcd.n); }
    if (rcd.t >= 3) { rcd.done = true; v.holdLaunch = false; } return; }
  if (v.landed && !gas) rcd = null; // back on the ground with the gas let go: the next launch counts down again
}
// the big white airliner (스카이 점보): cabin announcements in Korean, then English, each after a ding-dong
let cabin = null;
const DEST = [['jeju', '제주'], ['busan', '부산'], ['tokyo', '도쿄'], ['newyork', '뉴욕']];
const pickDest = (not) => { const opts = DEST.filter(d => d[0] !== not); return opts[(Math.random() * opts.length) | 0]; };
function destChip(text) { const el = $('destChip'); if (!text) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; } el.classList.remove('hidden'); const t = $('destTxt'); if (t.textContent !== text) t.textContent = text; }
function cabinTick(dt) { const v = W.veh; if (!v || !W.car || W.car.spec.id !== 'jumbo' || !(v instanceof Plane) || mode !== 'drive') { cabin = null; destChip(null); return; }
  if (!cabin || cabin.v !== v) { cabin = { v, ph: 'gate', t: 0, hi: 0, down: 0, dest: pickDest(), told: false }; audio.voiceLoad(); } const c = cabin; c.t += dt; if (v.crashed || v.wreck) { c.ph = 'gate'; c.t = -1e9; destChip(null); return; }
  destChip((c.ph === 'landed' ? '도착 · ' : '목적지 · ') + c.dest[1]);
  const alt = v.alt || 0; c.hi = Math.max(c.hi, alt); const air = !v.onGround; const to = ['to_' + c.dest[0]];
  if (c.ph === 'gate' && c.t > 2.5 && !air && v.kmh < 5) { c.ph = 'boarded'; c.told = true; audio.cabinCall('boarded', to); }
  else if ((c.ph === 'gate' || c.ph === 'boarded' || c.ph === 'landed') && !air && v.kmh > 60 && (v.throttle || 0) > 0.4) { if (c.ph === 'landed') { c.dest = pickDest(c.dest[0]); c.told = false; } c.ph = 'takeoff'; c.hi = 0; audio.cabinCall('takeoff', c.told ? [] : ['to_' + c.dest[0]]); c.told = true; }
  else if (c.ph === 'takeoff' && air && alt > 350) { c.ph = 'cruise'; audio.cabinCall('cruise'); }
  else if ((c.ph === 'cruise' || c.ph === 'takeoff') && air && c.hi > 300 && alt < 260 && (v.vy || 0) < -2) { c.down += dt; if (c.down > 1.5) { c.ph = 'approach'; audio.cabinCall('approach'); } }
  else if ((c.ph === 'approach' || c.ph === 'cruise' || c.ph === 'takeoff') && !air && v.kmh < 40 && c.hi > 30) { c.ph = 'landed'; c.down = 0; audio.cabinCall('landed', ['wel_' + c.dest[0]]); }
  if (c.ph !== 'cruise' && c.ph !== 'takeoff') c.down = 0;
}
function altWarnTick(dt) {
  const v = W.veh; const air = (v instanceof Plane || v instanceof Heli) && !v.isRocket && !v.wreck && !W.spec && !paused;
  const hi = air && (v.alt || 0) > (altOn ? ALT_WARN - 60 : ALT_WARN);
  if (hi !== altOn) { altOn = hi; $('altWarn').classList.toggle('hidden', !hi); $('redFlash').classList.toggle('on', hi); altT = 0; if (!hi && window.speechSynthesis) window.speechSynthesis.cancel(); }
  if (!hi) return; altT -= dt; if (altT <= 0) { altT = 2.6; audio.warnTone && audio.warnTone(); setTimeout(() => { if (altOn) sayWarn(); }, 380); }
}
let crowdAcc = 0, crowdNext = 6; // crowd loudness by distance to the stands, plus little cheers now and then
function crowdTick(dt) {
  const cr = W.map && W.map.crowd; if (!cr || !audio.ctx) return; crowdAcc += dt; crowdNext -= dt;
  if (crowdAcc > 0.25) { crowdAcc = 0; const lvl = cr.all ? 1 : clamp(1 - (Math.hypot(W.veh.x - cr.x, W.veh.z - cr.z) - 40) / 320, 0.05, 1); audio.crowdLevel(lvl); }
  if (crowdNext <= 0) { crowdNext = 7 + Math.random() * 9; const a = 0.25 + Math.random() * 0.3; audio.clap(a, 1.6 + Math.random() * 1.6); crowdCheer(a); }
}
function crowdBoo(a) { if (!W.map || !W.map.crowd) return; audio.cheer(a); crowdCheer(a); }
function lapUpdate(dt) {
  const L = W.lap; if (!L) return; const P = W.map.track.P; const sfI = W.map.track.sfI; L.t += dt; const nr = P.nearest(W.veh.x, W.veh.z, 1); if (!nr) return; const i = nr.i; const n = P.n;
  if (Math.abs(i - (sfI + n / 2) % n) < 40) L.half = true;
  if (L.idx >= 0 && L.idx < sfI && i >= sfI && i - L.idx < 30) { if (L.started && L.half) { addCoins(100, '한 바퀴'); if (W.map.crowd) { audio.cheer(0.8); crowdCheer(0.9); } L.last = L.t; if (!L.best || L.t < L.best) { L.best = L.t; toast('베스트 랩 ' + fmt(L.t), 2200); } else toast('랩 ' + fmt(L.t), 1800); L.n++; } L.t = 0; L.started = true; L.half = false; }
  L.idx = i;
  if (++lapTick % 6 === 0) { const t = `<span>랩</span>${L.started ? fmt(L.t).slice(0, -2) : '--:--.-'} <span>베스트</span>${L.best ? fmt(L.best) : '--:--.---'}`; if (t !== lapTxt) { lapTxt = t; $('lap').innerHTML = t; } }
}
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };
const dmgEls = { F: $('dF'), B: $('dB'), L: $('dL'), R: $('dR') }; const dmgLast = {};
function dmgCol(x) { x = Math.round(clamp(x, 0, 1) * 20) / 20; return x < 0.05 ? '#3ddc84' : `hsl(${Math.round(128 * (1 - x))} 85% ${x > 0.8 ? 52 : 50}%)`; }
function hud() {
  drawSpeedo(W.veh, W.car.spec, W.car.kind);
  const d = W.car.damage; for (const [k, val] of [['F', d.front], ['B', d.rear], ['L', d.left], ['R', d.right]]) { const c = dmgCol(val); if (dmgLast[k] !== c) { dmgLast[k] = c; dmgEls[k].setAttribute('fill', c); } }
}
// speedometer: static dial cached on an offscreen canvas, dynamic parts redrawn only when values change
const spd = $('speedo'), sctx = spd.getContext('2d'); const spdStatic = document.createElement('canvas'); spdStatic.width = 600; spdStatic.height = 340; let spdKey = '', spdSig = '';
document.fonts?.ready.then(() => { spdKey = ''; spdSig = ''; });
const SPD = { cx: 300, cy: 196, R: 150, a0: Math.PI * 0.85, a1: Math.PI * 2.15 }; const SA = (f) => SPD.a0 + (SPD.a1 - SPD.a0) * f;
function speedoCfg(sp, kind) {
  if (sp.walk) return { max: 30, step: 2, major: 10, band: '#7fd4ff', red: 0, L: 'km/h', Rl: '' };
  if (sp.rocket) return { max: 6000, step: 250, major: 1000, band: '#ff9a40', red: 0, L: 'm/s', Rl: 'ALT m' };
  if (kind === 'heli') return { max: 300, step: 10, major: 50, band: '#40ff90', red: 0, L: 'm/s', Rl: 'ALT m' };
  if (kind === 'plane') return { max: 300, step: 10, major: 50, band: '#40c8ff', red: 0, L: 'm/s', Rl: 'ALT m' };
  if (kind === 'sub') return { max: 40, step: 5, major: 10, band: '#40c8ff', red: 0, L: 'm/s', Rl: '수심 m' };
  if (kind === 'boat') return { max: Math.ceil(sp.top / 40) * 40 + 20, step: 10, major: 40, band: '#40c8ff', red: 0.92 / 1.05, L: 'x1000rpm', Rl: 'GEAR' };
  if (kind === 'bicycle') return { max: 70, step: 5, major: 10, band: '#29e0ff', red: 0, L: 'W', Rl: 'RPM' };
  return { max: Math.ceil(sp.top / 40) * 40 + 20, step: 10, major: 40, band: sp.ev ? '#29e0ff' : null, red: sp.ev ? 0 : 0.92 / 1.05, L: sp.ev ? 'kW' : 'x1000rpm', Rl: 'GEAR' };
}
function drawSpeedoStatic(cfg) {
  const c = spdStatic.getContext('2d'), { cx, cy, R } = SPD; c.clearRect(0, 0, 600, 340); c.lineCap = 'butt';
  c.lineWidth = 12; c.strokeStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.arc(cx, cy, R - 34, SA(0), SA(1)); c.stroke();
  if (cfg.red) { c.strokeStyle = 'rgba(255,59,47,.35)'; c.beginPath(); c.arc(cx, cy, R - 34, SA(cfg.red), SA(1)); c.stroke(); }
  c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let s = 0; s <= cfg.max; s += cfg.step) { const a = SA(s / cfg.max); const major = s % cfg.major === 0; const r0 = major ? R - 16 : R - 9; c.strokeStyle = major ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.4)'; c.lineWidth = major ? 4 : 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.stroke();
    if (major && !SPD.small) { c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '600 20px Rajdhani,sans-serif'; c.fillText(s, cx + Math.cos(a) * (R - 56), cy + Math.sin(a) * (R - 56)); } }
  if (SPD.small) return; c.textBaseline = 'alphabetic'; c.font = '600 20px Rajdhani,sans-serif'; c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText('km/h', cx, cy + 128);
  c.font = '600 16px Rajdhani,sans-serif'; c.fillStyle = 'rgba(255,255,255,.5)'; c.textAlign = 'left'; c.fillText(cfg.Rl, cx + 90, cy + 116); c.textAlign = 'right'; c.fillText(cfg.L, cx - 84, cy + 116);
}
function drawSpeedo(v, sp, kind) {
  const plane = kind === 'plane', heli = kind === 'heli' || plane || kind === 'sub', bic = kind === 'bicycle'; const cfg = speedoCfg(sp, kind);
  const band = plane ? v.throttle : heli ? v.rotor : bic ? clamp(v.rpm / 140, 0, 1) : clamp(v.rpm / (sp.ev ? sp.redline : sp.redline * 1.05), 0, 1);
  const lv = heli ? (v.vy >= 0 ? '+' : '') + Math.max(-99, Math.min(99, v.vy)).toFixed(1) : bic ? String(Math.round(clamp(v.thr, 0, 1) * sp.pedal.P)) : sp.ev ? String(Math.round(clamp(v.thr, 0, 1) * sp.hp * 0.745)) : (v.rpm / 1000).toFixed(1);
  const rv = heli ? String(Math.round(v.alt)) : bic ? String(Math.round(v.rpm)) : v.gear < 0 ? 'R' : sp.ev ? 'D' : String(v.gear);
  const kmh = Math.round(v.kmh); const sig = kmh + '|' + Math.round(band * 150) + '|' + lv + '|' + rv + '|' + S.assist + '|' + Math.round(clamp(v.kmh / cfg.max, 0, 1) * 400);
  if (sig === spdSig) return; spdSig = sig;
  const small = $('speedo').clientWidth < 130; const key = kind + '|' + sp.id + '|' + small; if (key !== spdKey) { spdKey = key; SPD.small = small; drawSpeedoStatic(cfg); }
  const c = sctx, { cx, cy, R } = SPD; c.clearRect(0, 0, 600, 340); c.drawImage(spdStatic, 0, 0);
  c.lineCap = 'butt'; let col = cfg.band; if (!col) { const gr = c.createLinearGradient(cx - R, 0, cx + R, 0); gr.addColorStop(0, '#ffd27a'); gr.addColorStop(0.6, '#ff9a2e'); gr.addColorStop(1, '#ff3b2f'); col = gr; }
  if (band > 0.003) { c.strokeStyle = col; c.globalAlpha = 0.25; c.lineWidth = 22; c.beginPath(); c.arc(cx, cy, R - 34, SA(0), SA(band)); c.stroke(); c.globalAlpha = 1; c.lineWidth = 12; c.beginPath(); c.arc(cx, cy, R - 34, SA(0), SA(band)); c.stroke(); }
  const a = SA(clamp(v.kmh / cfg.max, 0, 1)); c.lineCap = 'round'; c.strokeStyle = 'rgba(255,59,47,.28)'; c.lineWidth = 12; c.beginPath(); c.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20); c.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); c.stroke();
  c.strokeStyle = '#ff3b2f'; c.lineWidth = 5; c.beginPath(); c.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20); c.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); c.stroke();
  c.fillStyle = '#1b1e24'; c.beginPath(); c.arc(cx, cy, 18, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.font = SPD.small ? '700 112px Rajdhani,sans-serif' : '700 74px Rajdhani,sans-serif'; c.fillText(String(kmh), cx, cy + (SPD.small ? 118 : 102));
  c.font = SPD.small ? '700 64px Rajdhani,sans-serif' : '700 40px Rajdhani,sans-serif'; c.fillStyle = rv === 'R' ? '#ffb020' : '#fff'; c.textAlign = 'left'; c.fillText(rv, cx + (SPD.small ? 112 : 92), cy + (SPD.small ? 114 : 96));
  if (!SPD.small) { c.textAlign = 'right'; c.font = '700 26px Rajdhani,sans-serif'; c.fillStyle = 'rgba(255,255,255,.9)'; c.fillText(lv, cx - 92, cy + 96); }
  if (S.assist === 'off' && !heli && !bic) { c.textAlign = 'center'; c.fillStyle = '#ffb020'; c.font = '700 16px Rajdhani,sans-serif'; c.fillText('TCS OFF', cx, cy - 40); }
}
const UWC = [new THREE.Color(0x1d7d8f), new THREE.Color(0x04222e), new THREE.Color(0x02090f)], uwTmp = new THREE.Color(), uwBg = new THREE.Color();
function underwater() {
  const map = W.map, c = W.cam.position, f = W.scene.fog; const wl = map.water ? map.water(c.x, c.z) : null; const u = wl !== null && c.y < wl - 0.06;
  if (u !== !!W.under) { W.under = u; $('uw').classList.toggle('on', u); if (audio.ctx) audio.setUnder(u); const night = S.tod === 'night'; sky.visible = !u && !night; nightDome.visible = stars.visible = moon.visible = !u && night; W.scene.background = u ? uwBg : null; if (f && !u) { f.color.set(map.fog[S.tod]); f.density = map.fogDen * (night ? 1.25 : 1); } }
  if (u && f) { const k = clamp((wl - c.y) / 28, 0, 1); uwTmp.copy(UWC[0]).lerp(UWC[1], k); if (S.tod !== 'day') uwTmp.lerp(UWC[2], S.tod === 'night' ? 0.85 : 0.4); f.color.copy(uwTmp); uwBg.copy(uwTmp); f.density = 0.028 + k * 0.03; $('uw').style.setProperty('--uwk', k.toFixed(2)); }
}
let fpsAcc = 0, fpsN = 0;
function driveUpdate(dt) {
  const v = W.veh, map = W.map; W.time += dt; const heli = isHeli();
  readInput(dt); v.assist = S.assist === 'on' && !v.driftHelp; if (W.finStop && !W.hold) { inp.throttle = 0; inp.brake = Math.max(inp.brake, 0.7); inp.up = false; } if (W.hold) { inp.throttle = 0; inp.brake = 0; inp.handbrake = true; inp.steer = 0; inp.joyX = inp.joyY = 0; inp.up = inp.down = false; }
  if (WEAP.busy()) { if (WEAP.steering()) WEAP.steer(inp.joyX, inp.joyY, inp.up, inp.down); inp.throttle = 0; inp.brake = 0.8; inp.steer = 0; inp.joyX = inp.joyY = 0; inp.up = inp.down = false; inp.handbrake = true; }
  if (W.car.tankParts) W.car.aim = { yaw: W.look.yaw, pitch: 0.012 };
  if (W.car.spec.weird) { const on = FX.isOn(W.car, fxOf(W.car.spec)); if (on !== W.car._wOn) { W.car._wOn = on; renderFxBtn(W.car.spec); } } { const f2 = fx2Of(W.car.spec); if (f2 && f2.t === 'land') { const on = FX.isOn(W.car, f2); if (on !== W.car._landOn) { W.car._landOn = on; renderFx2(W.car.spec); } } } // 착륙 모드 ends by itself after the stop // ghost and spikes switch themselves off
  if (W.car.spec.sat && ((W.time * 2) | 0) !== W.satTick) { W.satTick = (W.time * 2) | 0; renderFxBtn(W.car.spec); } // 위성 분리 becomes available once high enough
  if (map.pads) padTick(v, map, dt); if (map.boosts) boostTick(v, map, dt);
  if (map.setLoad) map.setLoad(v.x, v.z, v.m || 1500, v.speed || 0, dt);
  if (!W.spec && !W.ride) v.update(dt, inp, map, map.props); updateProps(map.props, map, dt); // a watcher's own (hidden) car stays put if (W.hold && v.vx !== undefined) { v.vx *= 0.2; v.vz *= 0.2; if (v.gear < 1 && v.gear !== undefined) v.gear = 1; }
  handleEvents(); map.update && map.update(dt, W.time); if (TUT) TUT.update(dt);
  if (W.map.voidY != null && W.veh && !W.veh.isRocket && (W.veh.y ?? 0) < W.map.voidY) spawnCar(); // fell off the station deck
  updateCarVisual(dt); updateCarLights(); FX.tickCar(W.car, dt, true, fxOf(W.car.spec)); blinkTick(); FX.tick(dt); WEAP.tickCar(W.car, dt); WEAP.update(dt); particlesAndSkids(dt); blobUpdate();
  if (v.isRocket) { const sh = rocketFx(W.car, v, map, smoke, sparks, dt); if (sh) W.shake = Math.max(W.shake, sh); rocketSky(v, map); }
  placeCamera(false, dt); if (map.onCam) map.onCam(W.cam, dt); /* no planet labels or buttons in space */ if (REM.size && audio.ctx) { W.cam.getWorldDirection(lisF); lisU.set(0, 1, 0).applyQuaternion(W.cam.quaternion); audio.setListener(W.cam.position, lisF, lisU); } underwater(); if (map.lifeUpdate) map.lifeUpdate(dt, W.time, W.cam.position, !!W.under);
  const cp = WEAP.focus() || W.car.root.position; sun.position.copy(cp).addScaledVector(sunDir, 180); sun.target.position.copy(cp);
  if (W.beaconMat) { const on = S.tod === 'night' && (W.time % 1.4) < 0.25; W.beaconMat.color.setRGB(on ? 1 : 0.3, on ? 0.1 : 0.02, on ? 0.08 : 0.02); }
  if (snowPts.visible) { const p = snowPts.geometry.attributes.position; const a = p.array; const c = W.cam.position; for (let i = 0; i < a.length; i += 3) { a[i + 1] -= dt * (1.4 + (i % 7) * 0.12); a[i] += dt * 0.6; if (a[i + 1] < c.y - 15) a[i + 1] += 40; let dx = a[i] - c.x, dz = a[i + 2] - c.z; if (dx > 40) a[i] -= 80; else if (dx < -40) a[i] += 80; if (dz > 40) a[i + 2] -= 80; else if (dz < -40) a[i + 2] += 80; if (a[i + 1] > c.y + 25) a[i + 1] -= 40; } p.needsUpdate = true; }
  const surf = v.wheels[3] && v.wheels[3].surf ? v.wheels[3].surf.type : 'asphalt'; const air = heli || v instanceof Plane || v instanceof Sub;
  audio.update({ vac: !!map.vacuum, rpm: v.rpm, thr: v.thr, load: v.load, speed: v.speed, skid: air ? 0 : v.skid, surf: air ? 'asphalt' : surf, boost: v.boost, scrape: v.scrape, fp: S.cam === 'first' && !W.spec, horn: inp.horn, siren: !!W.siren, sirenKind: W.car && W.car.spec.id === 'firetruck' ? 'fire' : 'wail' }, dt);
  lapUpdate(dt); crowdTick(dt); wreckTick(dt); altWarnTick(dt); rocketCountTick(dt); cabinTick(dt); hud(); clusterTick++; updateRemotes(dt); paxTick(dt); if (W.ride) rideCamera(false, 0); /* a passenger's eye follows the friend's car after it moved this frame */ netTick(dt); rideTick(dt); freeRadarTick(dt); raceUpdate(dt); tagUpdate(dt); coinTick(dt);
  if (S.cam === 'first' && W.car.inter) { if (clusterTick % 3 === 0) drawCluster(); if (clusterTick % 20 === 1) drawScreen(); }
  if (W.mirror && S.cam === 'first' && Q().mirror) { W.mirror.n++; if (W.mirror.n % 3 === 0) { const mc = W.mirror.cam; tmpV.copy(W.car.inter.mirrorPos); tmpV.y += 0.02; W.car.root.localToWorld(tmpV); mc.position.copy(tmpV); W.car.root.getWorldQuaternion(tmpQ); mc.quaternion.copy(tmpQ); mc.rotateX(-0.03); W.car.inter.mirrorMesh.visible = false; renderer.setRenderTarget(W.mirror.rt); renderer.render(W.scene, mc); renderer.setRenderTarget(null); W.car.inter.mirrorMesh.visible = true; if (W.car.inter.mirrorMat.map !== W.mirror.rt.texture) { W.car.inter.mirrorMat.map = W.mirror.rt.texture; W.car.inter.mirrorMat.color.set(0xffffff); W.car.inter.mirrorMat.needsUpdate = true; } } }
  if (S.fps === 'on') { fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' FPS · ' + Math.round(v.kmh) + 'km/h' + (air ? ' · ' + Math.round(v.alt) + 'm' : '') + (W.under ? ' · 수중' : ''); fpsAcc = 0; fpsN = 0; } }
}

// ------------------------------------------------------------------ UI
let mode = 'boot';
function show(m) {
  if (m !== 'drive' && WEAP.busy()) { WEAP.clear(); $('minis').classList.remove('hidden'); }
  mode = m; if (m !== 'drive' && W.under) { W.under = false; W.scene.background = null; sky.visible = S.tod !== 'night'; nightDome.visible = stars.visible = moon.visible = S.tod === 'night'; $('uw').classList.remove('on'); if (audio.ctx) audio.setUnder(false); } $('garage').classList.toggle('hidden', m !== 'garage'); $('mapsel').classList.toggle('hidden', m !== 'mapsel'); $('home').classList.toggle('hidden', m !== 'home'); $('lobby').classList.toggle('hidden', m !== 'lobby'); $('loading').classList.toggle('hidden', m !== 'loading'); $('hud').classList.toggle('hidden', m !== 'drive');
  if (m !== 'drive' && m !== 'loading' && audio.ctx) { for (const rm of REM.values()) if (rm.voice) { audio.remoteDrop(rm.voice); rm.voice = null; } W.siren = false; try { audio.update({ rpm: 0, thr: 0, speed: 0, skid: 0, surf: 'asphalt', boost: 0, scrape: 0, fp: false, horn: false, siren: false }, 0.016); } catch (_) { } audio.stopEngine(); }
  if (m !== 'drive' && m !== 'loading' && TUT) TUT.stop();
  if (m !== 'drive' && m !== 'loading' && audio.ctx) { audio.crowdOn(false); audio.jingle(false); audio.pour(false); }
  if (m !== 'drive') { $('altWarn').classList.add('hidden'); $('redFlash').classList.remove('on'); altOn = false; if (window.speechSynthesis) window.speechSynthesis.cancel(); }
  if (m !== 'drive') { for (const id of [...PAX.keys()]) paxDrop(id); if (W.ride) { W.ride = null; document.body.classList.remove('ridemode'); $('rideBar').classList.add('hidden'); } $('rideBtn').classList.add('hidden'); $('destChip').classList.add('hidden'); $('raceHud').classList.add('hidden'); $('rMap').classList.add('hidden'); $('cdown').classList.add('hidden'); $('rWait').classList.add('hidden'); }
  if (SHOWM.has(m)) { frameStage(); idlePrebuild(); renderCoins(); if (m === 'garage') { const sel = $('gPick').querySelector('[aria-pressed=true]'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' }); } }
  checkRotate();
}
function backToShowroom(m) { closeMenu(); detachLights(); show(m); garageCar(); if (m === 'mapsel') renderCards(); }
let toastT = null; function toast() { } // captions are switched off completely
function toastOld(t, ms = 1200) { const el = $('toast'); if (!t) return; el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms); }
const DRIVE_KO = { RWD: '후륜구동', AWD: '사륜구동', FWD: '전륜구동' };
const ICON = {
  coupe: '<path d="M3 25c1-6 7-8 15-10l12-5c7-2 14 0 20 5 5 1 7 4 7 10z"/>', sedan: '<path d="M3 25l1-6c6-2 10-3 14-4l7-6h15l8 6c6 1 9 3 9 10z"/>',
  suv: '<path d="M3 26V16l6-2 5-8h32l6 8 5 2v10z"/>', pickup: '<path d="M3 26V16l5-2 6-7h16l2 8h25v11z"/>', van: '<path d="M3 26V9l5-5h44l5 7v15z"/>',
  bus: '<path d="M2 27V5h54l2 4v18z"/><path d="M6 9h44v7H6z" fill="#0b0c0f" opacity=".55"/>', formula: '<path d="M2 21l16-2 8-5h10l4 5 18 1v3l-56 2z"/>',
  monster: '<path d="M8 17l2-6 8-1 4-6h18l6 6 6 1v6z"/>',
};
const WHEELS = { def: [[15, 26, 5], [45, 26, 5]], bus: [[13, 28, 5], [47, 28, 5]], formula: [[11, 23, 6.5], [49, 23, 6.5]], monster: [[15, 25, 9], [45, 25, 9]] };
const ICON_OF = { mini: 'sedan', minivan: 'van', jeep: 'suv', rally: 'sedan', limo: 'sedan', wagon: 'suv', schoolbus: 'van', icecream: 'van', ambulance: 'van', gt: 'coupe', hyper: 'coupe', muscle: 'coupe', retro: 'coupe', hatch: 'sedan', sedan: 'sedan', taxi: 'sedan', police: 'sedan', ev: 'sedan', suv: 'suv', pickup: 'pickup', van: 'van', bus: 'bus', formula: 'formula', monster: 'monster' };
function iconSvg(sp) {
  const V4I = { 'garbage': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M2 9c0-2 2-3 4-3h28v18H2z"/><path d="M36 10h10l4 6h6v8H36z"/><path d="M40 12h5l3 4h-8z" fill="#0b0c0f" opacity=".6"/><circle cx="11" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="11" cy="27" r="2"/><circle cx="46" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="46" cy="27" r="2"/></svg>', 'tractor': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M24 4h14v12H24z" opacity=".55"/><path d="M20 15h34v7H20z"/><path d="M48 8h2v8h-2z"/><circle cx="18" cy="22" r="10" fill="#0b0c0f"/><circle cx="18" cy="22" r="4.5"/><circle cx="48" cy="26" r="6" fill="#0b0c0f"/><circle cx="48" cy="26" r="2.6"/></svg>', 'atv': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M10 17c3-4 10-5 16-4h12c5 0 9 1 12 4v4H10z"/><circle cx="28" cy="7" r="4"/><path d="M26 11l4 6" stroke="currentColor" stroke-width="3"/><circle cx="14" cy="25" r="6" fill="#0b0c0f"/><circle cx="14" cy="25" r="2.6"/><circle cx="46" cy="25" r="6" fill="#0b0c0f"/><circle cx="46" cy="25" r="2.6"/></svg>','excavator': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M4 24h30a4 4 0 0 1 0 8H4a4 4 0 0 1 0-8z" opacity=".55"/><path d="M8 14h14v-6h8l2 6v8H8z"/><path d="M24 9h5l1 5h-6z" fill="#0b0c0f" opacity=".6"/><path d="M30 13l14-9 3 2-12 10z"/><path d="M44 4l10 8-2 3-9-7z"/><path d="M50 13l6 2-1 6-7-2z"/></svg>', 'mixer': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M42 9h9l5 7v8H42z"/><path d="M45 11h5l3 5h-8z" fill="#0b0c0f" opacity=".6"/><path d="M4 22l3-12c2-4 26-5 32 2v10z"/><path d="M10 10l6 12M18 9l6 13M26 9l6 13" stroke="#0b0c0f" stroke-width="2" opacity=".45"/><circle cx="11" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="11" cy="27" r="2.0"/><circle cx="22" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="22" cy="27" r="2.0"/><circle cx="48" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="48" cy="27" r="2.0"/></svg>', 'semi': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M2 6h38v17H2z"/><path d="M42 8h8l6 7v9H42z"/><path d="M44 10h5l4 5h-9z" fill="#0b0c0f" opacity=".6"/><circle cx="8" cy="27" r="4" fill="#0b0c0f"/><circle cx="8" cy="27" r="1.8"/><circle cx="17" cy="27" r="4" fill="#0b0c0f"/><circle cx="17" cy="27" r="1.8"/><circle cx="36" cy="27" r="4" fill="#0b0c0f"/><circle cx="36" cy="27" r="1.8"/><circle cx="51" cy="27" r="4" fill="#0b0c0f"/><circle cx="51" cy="27" r="1.8"/></svg>', 'forklift': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M14 4h3v16h-3zM40 4h3v20h-3z"/><path d="M14 4h26v2H14z"/><path d="M12 14h30v10H12z"/><path d="M8 16h6v8H8z"/><path d="M43 22h14v2H43zM43 12h3v12h-3z"/><circle cx="16" cy="27" r="4" fill="#0b0c0f"/><circle cx="16" cy="27" r="1.8"/><circle cx="36" cy="27" r="5" fill="#0b0c0f"/><circle cx="36" cy="27" r="2.2"/></svg>', 'firetruck': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M2 10h38v13H2z"/><path d="M40 9h10l6 7v8H40z"/><path d="M42 11h6l4 5h-10z" fill="#0b0c0f" opacity=".6"/><path d="M4 6h34v2H4zM4 3h34v2H4z"/><path d="M8 3v5M14 3v5M20 3v5M26 3v5M32 3v5" stroke="currentColor" stroke-width="1.4"/><path d="M44 6h6v3h-6z" fill="#ff3b2f"/><circle cx="11" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="11" cy="27" r="2.0"/><circle cx="22" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="22" cy="27" r="2.0"/><circle cx="48" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="48" cy="27" r="2.0"/></svg>', 'speedboat': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M2 18h48l8-4-6 10H8z"/><path d="M22 18l6-7h8l-3 7z" opacity=".7"/><path d="M4 14h3v4H4z"/><path d="M2 28c6-2 10 2 16 0s10-2 16 0 10 2 16 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".6"/></svg>', 'jetski': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M6 20h36l12-4-4 8H10z"/><path d="M18 20l4-5h12l4 5z" opacity=".75"/><circle cx="28" cy="6" r="3"/><path d="M26 9l-2 7h6l4-4 6-1" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M2 28c6-2 10 2 16 0s10-2 16 0 10 2 16 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".6"/></svg>', 'submarine': '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M6 18c0-6 8-9 20-9h10c10 0 16 4 16 9s-6 9-16 9H22C12 27 6 24 6 18z"/><path d="M40 10a8 8 0 0 1 0 16" fill="#7fd8ff" opacity=".8"/><path d="M20 9l2-5h8l1 5z"/><path d="M2 14l5 4-5 4z"/><circle cx="16" cy="18" r="2" fill="#0b0c0f" opacity=".5"/><circle cx="24" cy="18" r="2" fill="#0b0c0f" opacity=".5"/></svg>'}; if (sp.icon) return sp.icon; if (V4I[sp.id]) return V4I[sp.id];
  if (sp.kind === 'bike') return '<svg viewBox="0 0 60 34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="24" r="7"/><circle cx="48" cy="24" r="7"/><path d="M12 24l10-9h14l6 4 6 5M22 15l4-6h8l8 7" /><path d="M26 9l10 2 6 8" fill="currentColor"/></svg>';
  if (sp.kind === 'bicycle') return '<svg viewBox="0 0 60 34" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="24" r="8"/><circle cx="48" cy="24" r="8"/><path d="M12 24h13l8-12H21zM25 24l-4-12M33 12l15 12M31 8h5M21 12l-1-3h-3"/></svg>';
  if (sp.id === 'plane') return '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M6 17c0-2 2-3 5-3h30l8 2c2 1 2 3 0 4l-8 2H11c-3 0-5-1-5-3zM4 11l5 6M24 6h10l-3 9h-4zM10 13l-4-5h4l4 5z"/><path d="M50 12v10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  if (sp.id === 'scooter') return '<svg viewBox="0 0 60 34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="25" r="6"/><circle cx="47" cy="25" r="6"/><path d="M13 25h10l4-6h14M44 8l3 17M40 8h8" /><path d="M8 19c2-6 10-7 16-4" fill="currentColor"/></svg>';
  if (sp.id === 'kart') return '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M6 22l6-4h30l10 2v4H6z"/><circle cx="16" cy="12" r="4"/><circle cx="12" cy="25" r="5" fill="#0b0c0f"/><circle cx="12" cy="25" r="2.4"/><circle cx="48" cy="25" r="5" fill="#0b0c0f"/><circle cx="48" cy="25" r="2.4"/></svg>';
  if (sp.id === 'dumptruck') return '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M2 8l30 0 2 16H2z"/><path d="M36 10h10l4 6h6v8H36z"/><path d="M40 12h5l3 4h-8z" fill="#0b0c0f" opacity=".6"/><circle cx="10" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="10" cy="27" r="2"/><circle cx="21" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="21" cy="27" r="2"/><circle cx="48" cy="27" r="4.5" fill="#0b0c0f"/><circle cx="48" cy="27" r="2"/></svg>';
  if (sp.kind === 'heli') return '<svg viewBox="0 0 60 34" fill="currentColor"><path d="M8 18c0-5 6-8 14-8h8c6 0 10 4 10 8s-5 7-12 7H18c-6 0-10-3-10-7zM40 16l15-3v5l-15 2z"/><path d="M4 5h48M28 5v5M12 29h26M16 25v4M32 25v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const k = ICON_OF[sp.id] || 'sedan'; const wh = WHEELS[k] || WHEELS.def;
  return `<svg viewBox="0 0 60 34" fill="currentColor">${ICON[k]}${wh.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#0b0c0f"/><circle cx="${x}" cy="${y}" r="${r * 0.45}"/>`).join('')}</svg>`;
}
// every vehicle is always listed: the ones you own first, locked ones show their price and can be bought on the spot
const ctxList = () => GCTX === 'shop' ? [...ALL].sort((a, b) => price(a) - price(b)) : [...ALL.filter(c => owns(c.id)), ...ALL.filter(c => !owns(c.id)).sort((a, b) => price(a) - price(b))].filter(c => GCTX !== 'lobby' || net.room.mode !== 'race' || raceOK(c));
const visibleList = () => { const l = ctxList(); return S.cat === '전체' ? l : l.filter(c => inCat(c, S.cat)); };
function renderCats() { const l = ctxList(); const cats = CATS.filter(c => c === '전체' || l.some(sp => inCat(sp, c))); if (!cats.includes(S.cat)) S.cat = '전체'; $('gCats').innerHTML = cats.map(c => `<button data-c="${c}" aria-pressed="${c === S.cat}">${c}</button>`).join(''); const b = $('gCats').querySelector('[aria-pressed=true]'); if (b) b.scrollIntoView({ inline: 'center', block: 'nearest' }); }
function renderPick() {
  const vid = viewSpec().id; const shop = GCTX === 'shop';
  $('gPick').innerHTML = visibleList().map(sp => { const own = owns(sp.id); return `<button data-id="${sp.id}" aria-pressed="${sp.id === vid}" title="${sp.name}" class="${!own ? 'locked' : ''}">${iconSvg(sp)}<span>${sp.short || sp.name}</span>${!own ? `<i class="lk">${COIN_SVG}${price(sp).toLocaleString()}</i>` : shop ? '<b class="own">✓</b>' : ''}</button>`; }).join('');
  const sel = $('gPick').querySelector('[aria-pressed=true]'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
}
function selectCar(id) { if (id === viewSpec().id && garage.car) return; if (GCTX === 'shop' || !owns(id)) shopId = id; else { shopId = null; S.carId = id; save(); net.updateMe(myInfo()); } for (const b of $('gPick').children) b.setAttribute('aria-pressed', b.dataset.id === id); const sel = $('gPick').querySelector('[aria-pressed=true]'); if (sel) sel.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }); garageCar(); }
function stepCar(d) { const list = visibleList(); if (!list.length) return; const i = list.findIndex(c => c.id === viewSpec().id); selectCar(list[(i + d + list.length) % list.length].id); }
$('gCats').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.cat = b.dataset.c; save(); for (const x of $('gCats').children) x.setAttribute('aria-pressed', x === b); const list = visibleList(); renderPick(); if (list.length && !list.find(c => c.id === viewSpec().id)) selectCar(list[0].id); });
$('gPick').addEventListener('click', e => { const b = e.target.closest('button'); if (b) selectCar(b.dataset.id); });
function fillGarageUI() {
  const sp = viewSpec(); $('gCls').textContent = '종류 · ' + sp.cls; $('gName').textContent = sp.name; $('gDesc').textContent = '최고 시속 ' + sp.top.toLocaleString() + ' km/h'; gPriceUI(sp); $('gSpecs').classList.add('hidden'); $('gBars').classList.add('hidden');
  const specs = sp.kind === 'boat' ? [['엔진', sp.engine], ['최고속도', sp.top + ' km/h'], ['무게', sp.mass.toLocaleString() + ' kg'], ['추진', sp.drive], ['조작', '전진·후진 · 핸들']] : sp.kind === 'sub' ? [['추진', sp.engine], ['최고속도', sp.top + ' km/h'], ['잠수 깊이', '바다 바닥까지'], ['무게', sp.mass.toLocaleString() + ' kg'], ['조작', '조이스틱 · 상승/잠수']] : sp.kind === 'plane' ? [['엔진', sp.engine], ['최고속도', sp.top + ' km/h'], ['이륙 속도', '약 110 km/h'], ['날개 길이', '11 m'], ['조종', '조이스틱 · 가속/감속']] : sp.kind === 'heli' ? [['엔진', sp.engine], ['최고속도', sp.top + ' km/h'], ['최대이륙중량', sp.mass.toLocaleString() + ' kg'], ['로터', '4엽 메인 + 테일'], ['조종', '조이스틱 · 상승/하강']]
    : sp.kind === 'bicycle' ? [['동력', sp.engine], ['최고속도', '약 ' + sp.top + ' km/h'], ['무게', '자전거 8kg + 라이더'], ['구동', '체인 · 페달'], ['조작', '엑셀 = 페달 밟기']]
      : [['엔진', sp.engine], ['최고출력', sp.hp + ' 마력'], ['최대토크', (sp.torque / 9.807).toFixed(1) + ' kg·m'], [sp.top < 100 ? '구동 방식' : '0→100 km/h', sp.top < 100 ? (sp.tracked ? '무한궤도' : sp.rearSteer ? '뒷바퀴 조향' : sp.drive) : sp.z100 + '초'], ['최고속도', sp.top + ' km/h'], ['구동', DRIVE_KO[sp.drive] || sp.drive], [sp.kind === 'bike' ? '중량' : '공차중량', sp.mass.toLocaleString() + ' kg']];
  $('gSpecs').innerHTML = specs.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  const bars = sp.kind === 'boat' ? [['속도', sp.top / 120], ['가속', sp.jet ? 0.85 : 0.7], ['선회', sp.jet ? 0.92 : 0.68], ['안정성', sp.jet ? 0.5 : 0.82]] : sp.kind === 'sub' ? [['속도', 0.24], ['잠수', 0.95], ['기동성', 0.5], ['안정성', 0.92]] : sp.kind === 'plane' ? [['속도', 0.64], ['상승력', 0.55], ['기동성', 0.62], ['안정성', 0.85]] : sp.kind === 'heli' ? [['속도', 0.72], ['상승력', 0.8], ['기동성', 0.7], ['안정성', 0.75]] : sp.kind === 'bicycle' ? [['속도', 0.16], ['가속', 0.22], ['핸들링', 0.95], ['제동', 0.7]]
    : [['속도', sp.top / 360], ['가속', clamp(1.7 / sp.z100, 0.2, 1)], ['핸들링', clamp(sp.grip / 1.3 * (1.25 - (sp.mass - 1400) / 2400), 0.2, 1)], ['제동', clamp(1.15 - (sp.mass - 1400) / 2200, 0.3, 1)]];
  $('gBars').innerHTML = bars.map(([a, f]) => `<div class="bar-row">${a}<span><i style="width:${Math.round(clamp(f, 0, 1) * 100)}%"></i></span></div>`).join('');
  const pi = S.paints[sp.id] ?? 0; $('gPaint').innerHTML = sp.paints.map((c, i) => `<button style="background:${c}" aria-label="색상 ${i + 1}" aria-pressed="${i === pi}" data-i="${i}"></button>`).join('');
}
$('gPaint').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const sp = viewSpec(); S.paints[sp.id] = +b.dataset.i; save(); net.updateMe(myInfo()); if (garage.car && garage.car.spec === sp) garage.car.setPaint(sp.paints[+b.dataset.i]); for (const x of $('gPaint').children) x.setAttribute('aria-pressed', x === b); });
$('garage').addEventListener('pointerdown', () => idlePrebuild());
$('gHide').onclick = () => { const g = $('garage'); g.classList.toggle('min'); $('gHide').setAttribute('aria-pressed', g.classList.contains('min')); setTimeout(frameStage, 280); };
$('gRev').onclick = () => { audioOn(); audio.setCar(viewSpec()); garage.rev = 3.2; };
$('gGo').onclick = () => {
  audioOn(); audio.stopEngine(); garage.rev = 0; if (garage.car && garage.car.kind === 'heli') neutral(garage.car);
  { const sp = viewSpec(); if (!owns(sp.id) && S.coins < price(sp)) { toast('코인이 ' + (price(sp) - S.coins).toLocaleString() + '개 모자라요 · 달리면 모여요', 2000); return; } if (!owns(sp.id)) { openBuy(sp); return; } }
  if (GCTX === 'shop') { const sp = viewSpec(); if (owns(sp.id)) { S.carId = sp.id; save(); renderPick(); fillGarageUI(); toast(sp.name + ' 골랐어요', 1200); return; } if (S.coins < price(sp)) { toast('코인이 ' + (price(sp) - S.coins).toLocaleString() + '개 모자라요 · 달리면 모여요', 2000); return; } openBuy(sp); return; }
  if (GCTX === 'lobby') { net.updateMe(myInfo()); show('lobby'); garageCar(); renderLobby(); return; }
  show('mapsel'); renderCards();
};
$('gBack').onclick = () => { audio.stopEngine(); garage.rev = 0; shopId = null; if (GCTX === 'lobby') { show('lobby'); garageCar(); renderLobby(); } else goHome(); };
$('msBack').onclick = () => goHome();
$('msGo').onclick = () => startDrive();
const ART = {
  spaceport: `<defs><linearGradient id="asp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1630"/><stop offset=".55" stop-color="#3b5b8c"/><stop offset="1" stop-color="#f0b780"/></linearGradient><linearGradient id="afl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d0"/><stop offset=".4" stop-color="#ffb347"/><stop offset="1" stop-color="#ff6a1a" stop-opacity="0"/></linearGradient></defs><rect width="300" height="150" fill="url(#asp)"/>${Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 53) % 300}" cy="${(i * 37) % 60}" r="${i % 4 ? 0.8 : 1.4}" fill="#fff" opacity=".8"/>`).join('')}<path d="M0 122 H300 V150 H0Z" fill="#4f6b3a"/><path d="M230 122 H300 V150 H210Z" fill="#2e6f8e"/><rect x="40" y="70" width="34" height="52" fill="#c9ccd0"/><rect x="52" y="82" width="10" height="40" fill="#6b737c"/><path d="M118 122 V58 M126 122 V58 M118 66 H126 M118 78 H126 M118 90 H126 M118 102 H126 M118 114 H126" stroke="#c4512a" stroke-width="2.4"/><path d="M152 32 Q158 14 164 32 V88 H152Z" fill="#f2f2ee"/><path d="M152 70 H164 V78 H152Z" fill="#c8102e"/><path d="M148 88 L152 78 V92 Z M168 88 L164 78 V92 Z" fill="#c8102e"/><path d="M152 92 Q158 140 164 92Z" fill="url(#afl)"/><ellipse cx="158" cy="122" rx="40" ry="8" fill="#e9e5dc" opacity=".85"/><ellipse cx="138" cy="118" rx="18" ry="7" fill="#f4f1ea" opacity=".7"/><ellipse cx="182" cy="119" rx="16" ry="6" fill="#f4f1ea" opacity=".7"/><circle cx="262" cy="34" r="11" fill="#d9d6cf"/><circle cx="258" cy="31" r="2.5" fill="#b8b4ac"/>`,
  stadium: `<defs><linearGradient id="ast" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f9fe8"/><stop offset="1" stop-color="#d4ecfc"/></linearGradient></defs><rect width="300" height="150" fill="url(#ast)"/><path d="M-10 70 Q150 30 310 70 V104 H-10Z" fill="#3c424b"/>${Array.from({ length: 6 }, (_, j) => Array.from({ length: 60 }, (_, i) => { const x = i * 5.2 - 4 + (j % 2) * 2.6, t = (x - 150) / 160, y = 70 - 40 * (1 - t * t) * 0.5 + j * 5.2 + 3; return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="3.4" height="3.6" fill="${['#d62828', '#f2f2f2', '#1d4ed8', '#e8c547', '#2f7d4f', '#e07a2e', '#8fb8de'][(i * 7 + j * 3) % 7]}"/>`; }).join('')).join('')}<path d="M-10 66 Q150 22 310 66" fill="none" stroke="#eef0f3" stroke-width="5"/><ellipse cx="150" cy="118" rx="168" ry="36" fill="#9a9da3"/><ellipse cx="150" cy="118" rx="156" ry="30" fill="#34373d"/><ellipse cx="150" cy="118" rx="118" ry="16" fill="#5f9a47"/><path d="M118 106 h64 v-24 h-64z" fill="#0b3d91" stroke="#15181d" stroke-width="3"/><text x="150" y="99" font-size="11" font-weight="800" text-anchor="middle" fill="#ffd200" font-family="sans-serif">ALL DRIVE</text><path d="M60 138 l14 -6 M92 141 l14 -4" stroke="#fff" stroke-width="2"/>`,
  bridges: `<defs><linearGradient id="abr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ec5ea"/><stop offset="1" stop-color="#e2f1fb"/></linearGradient></defs><rect width="300" height="150" fill="url(#abr)"/><path d="M0 70 L60 60 L90 150 H0Z" fill="#6f8a5c"/><path d="M300 66 L230 58 L200 150 H300Z" fill="#6f8a5c"/><path d="M60 60 L105 150 H190 L230 58" fill="#8a7d6a"/><path d="M95 140 Q150 128 205 140 V150 H95Z" fill="#1f5a66"/><path d="M60 62 Q145 92 230 60" fill="none" stroke="#7a4f2c" stroke-width="4"/>${Array.from({ length: 12 }, (_, i) => { const x = 66 + i * 14; const y = 62 + 30 * (4 * ((x - 60) / 170) * (1 - (x - 60) / 170)); return `<path d="M${x} ${y} V${y - 14 + Math.abs(x - 145) * 0.15}" stroke="#2a2724" stroke-width="1"/>`; }).join('')}<path d="M60 26 Q145 62 230 24" fill="none" stroke="#2a2724" stroke-width="2"/><path d="M56 62 V22 M64 62 V22 M226 60 V20 M234 60 V20" stroke="#c23a2b" stroke-width="4"/><path d="M52 24 H68 M222 22 H238" stroke="#c23a2b" stroke-width="3"/>`,
  country: `<defs><linearGradient id="acn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c18a"/><stop offset=".6" stop-color="#fbe2b8"/><stop offset="1" stop-color="#e7d3a8"/></linearGradient></defs><rect width="300" height="150" fill="url(#acn)"/><path d="M0 78 Q60 40 120 66 T240 54 T300 62 V150 H0Z" fill="#6b8a55"/><path d="M0 92 Q80 76 160 88 T300 84 V150 H0Z" fill="#86a65e"/>${[0, 1, 2, 3].map(i => `<path d="M${10 + i * 70} ${112 + (i % 2) * 6} l60 -6 l4 20 l-60 6z" fill="#7fae4a" stroke="#c9b98a" stroke-width="2"/><path d="M${18 + i * 70} ${118 + (i % 2) * 6} l46 -4" stroke="#a8d46a" stroke-width="1.5" stroke-dasharray="2 3"/>`).join('')}<g transform="translate(196 70)"><rect x="-22" y="0" width="44" height="16" fill="#efe9dc"/><rect x="-22" y="0" width="44" height="16" fill="none" stroke="#6b4a2e" stroke-width="2"/><path d="M-34 2 Q-26 -2 -20 -12 H20 Q26 -2 34 2 Q22 -4 0 -4 Q-22 -4 -34 2Z" fill="#3b3f45"/><path d="M-18 -12 H18" stroke="#222" stroke-width="3"/></g><path d="M240 40 V96 M232 46 H248" stroke="#777" stroke-width="2.5"/><path d="M60 98 q60 -10 120 -6" stroke="#333" stroke-width="7" fill="none"/><path d="M60 98 q60 -10 120 -6" stroke="#e8b10e" stroke-width="1" fill="none" stroke-dasharray="5 4"/><circle cx="268" cy="102" r="6" fill="#f4f4f2"/><circle cx="280" cy="104" r="6" fill="#f4f4f2"/>`,
  harbor: `<defs><linearGradient id="ahb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2740"/><stop offset=".6" stop-color="#6d7fa0"/><stop offset="1" stop-color="#f0b48a"/></linearGradient></defs><rect width="300" height="150" fill="url(#ahb)"/><rect y="108" width="300" height="42" fill="#1c4e6a"/><path d="M0 108 H180 V150 H0Z" fill="#9b998f"/>${[0, 1, 2, 3, 4, 5].map(i => [0, 1, 2].map(j => `<rect x="${8 + i * 26}" y="${96 - j * 9}" width="24" height="8" fill="${['#c8432b', '#2b6cb0', '#2f855a', '#d69e2e', '#805ad5', '#dd6b20'][(i + j * 2) % 6]}"/>`).join('')).join('')}<path d="M196 108 V30 M214 108 V30 M186 34 H296 M196 52 L214 34" stroke="#c23a2b" stroke-width="4"/><rect x="200" y="24" width="14" height="10" fill="#eee"/><path d="M190 122 H300 V138 H200Z" fill="#1b2a3a"/><rect x="250" y="108" width="20" height="14" fill="#eee"/><rect x="214" y="113" width="30" height="9" fill="#2b6cb0"/><path d="M290 70 v30" stroke="#f4f4f4" stroke-width="5"/><circle cx="290" cy="68" r="3" fill="#ffe9a8"/>`,
  practice: `<defs><linearGradient id="ap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc4f5"/><stop offset="1" stop-color="#d9efff"/></linearGradient></defs><rect width="300" height="150" fill="url(#ap)"/><path d="M0 100 Q150 92 300 100 V150 H0Z" fill="#6a9a5a"/><rect y="104" width="300" height="46" fill="#7b8088"/><path d="M0 128 H300" stroke="#e9e9e9" stroke-width="1" opacity=".5"/><g transform="translate(205 64)"><circle r="34" fill="none" stroke="#1d5fb4" stroke-width="9"/><circle r="34" fill="none" stroke="#f2f2f2" stroke-width="2" stroke-dasharray="7 6"/><path d="M-44 44 V-40 M44 44 V-40 M-44 -40 H44" stroke="#9aa4ae" stroke-width="4"/><rect x="-30" y="-56" width="60" height="10" fill="#0d1b2e"/><text x="0" y="-48" font-size="8" fill="#29e0ff" text-anchor="middle" font-family="sans-serif" font-weight="700">LOOP</text></g><path d="M30 118 L92 92 L92 118Z" fill="#c8a06a"/><path d="M30 118 L92 92" stroke="#222" stroke-width="2" stroke-dasharray="6 6"/><path d="M60 80 q14 -16 30 -10" stroke="#ff3b2f" stroke-width="2" fill="none" stroke-dasharray="3 3"/><path d="M110 122 l4 -9 l4 9z M124 122 l4 -9 l4 9z M138 122 l4 -9 l4 9z" fill="#ff7a00"/>`,
  city: `<defs><linearGradient id="ac" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2b4a"/><stop offset="1" stop-color="#f28b54"/></linearGradient></defs><rect width="300" height="150" fill="url(#ac)"/>${[[10, 70, 30], [44, 40, 26], [74, 60, 34], [112, 20, 30], [146, 52, 28], [178, 34, 36], [218, 64, 30], [252, 46, 40]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${150 - y}" fill="#141a26"/>` + Array.from({ length: Math.floor((120 - y) / 10) }, (_, j) => Array.from({ length: Math.floor(w / 8) }, (_, i) => `<rect x="${x + 3 + i * 8}" y="${y + 6 + j * 10}" width="4" height="5" fill="${(i * 7 + j * 3 + x) % 5 < 2 ? '#ffd27a' : '#2a3448'}"/>`).join('')).join('')).join('')}<rect y="128" width="300" height="22" fill="#2c2f36"/><path d="M0 139h300" stroke="#e8b10e" stroke-width="2" stroke-dasharray="14 10"/>`,
  circuit: `<rect width="300" height="150" fill="#5d8a46"/><path d="M40 110 C40 60 90 30 150 34 S260 40 262 80 S230 124 190 112 S120 96 98 118 S40 140 40 110Z" fill="none" stroke="#33363c" stroke-width="18"/><path d="M40 110 C40 60 90 30 150 34 S260 40 262 80 S230 124 190 112 S120 96 98 118 S40 140 40 110Z" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="2 0"/><path d="M228 52 l10 -6" stroke="#d61f1f" stroke-width="20" stroke-dasharray="4 4"/><g transform="translate(140 18)">${Array.from({ length: 12 }, (_, i) => `<rect x="${(i % 6) * 5}" y="${Math.floor(i / 6) * 5}" width="5" height="5" fill="${(i + Math.floor(i / 6)) % 2 ? '#fff' : '#111'}"/>`).join('')}</g>`,
  mountain: `<defs><linearGradient id="am" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ec5ff"/><stop offset="1" stop-color="#d9eefc"/></linearGradient></defs><rect width="300" height="150" fill="url(#am)"/><path d="M0 100 L60 40 L110 90 L170 30 L240 95 L300 60 V150 H0Z" fill="#5b7553"/><path d="M0 120 L80 80 L150 115 L230 78 L300 110 V150 H0Z" fill="#3f5c3a"/><ellipse cx="210" cy="128" rx="60" ry="10" fill="#4f86a8"/><path d="M20 150 C80 120 60 110 120 108 S200 120 170 150" fill="none" stroke="#3a3d42" stroke-width="10"/>${Array.from({ length: 14 }, (_, i) => `<path d="M${10 + i * 21} ${118 - (i % 3) * 6} l7 -20 l7 20z" fill="#24402a"/>`).join('')}`,
  desert: `<defs><linearGradient id="ad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7b267"/><stop offset="1" stop-color="#ffe0b0"/></linearGradient></defs><rect width="300" height="150" fill="url(#ad)"/><circle cx="230" cy="44" r="18" fill="#fff3d0"/><path d="M20 98 h46 l6 -34 h40 l6 34 h30 v52 H20Z" fill="#b8573a"/><path d="M190 100 h30 l4 -22 h34 l4 22 h40 v50 H190Z" fill="#c9683f"/><path d="M0 110 Q150 96 300 112 V150 H0Z" fill="#e7c08a"/><path d="M140 150 L150 104 L156 104 L176 150Z" fill="#3b3a3c"/><path d="M152 150 L153 108" stroke="#e8b10e" stroke-width="1.5" stroke-dasharray="5 4"/><path d="M60 134 v-22 m0 8 h-6 v-6 m6 4 h6 v-8" stroke="#3f6b3a" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  snow: `<defs><linearGradient id="as" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb8d6"/><stop offset="1" stop-color="#e8f0f8"/></linearGradient></defs><rect width="300" height="150" fill="url(#as)"/><path d="M0 96 L70 30 L130 88 L190 24 L260 84 L300 56 V150 H0Z" fill="#c9d6e4"/><path d="M58 42 L70 30 L84 44 L74 40 L66 46Z M178 36 L190 24 L204 40 L192 34 L184 42Z" fill="#fff"/><path d="M0 118 Q150 100 300 120 V150 H0Z" fill="#f4f8fc"/>${Array.from({ length: 11 }, (_, i) => `<g transform="translate(${14 + i * 27} ${108 - (i % 2) * 8})"><path d="M0 0 l8 -26 l8 26z" fill="#2f4a3c"/><path d="M3 -10 l5 -16 l5 16z" fill="#f4f8fc" opacity=".8"/></g>`).join('')}${Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 47) % 300}" cy="${(i * 29) % 110}" r="1.4" fill="#fff"/>`).join('')}`,
  coast: `<defs><linearGradient id="ao" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a6a"/><stop offset=".55" stop-color="#ffd3a0"/><stop offset=".56" stop-color="#2f6f9c"/><stop offset="1" stop-color="#174766"/></linearGradient></defs><rect width="300" height="150" fill="url(#ao)"/><circle cx="210" cy="72" r="16" fill="#fff1c9"/><path d="M150 83h120" stroke="#ffe2b0" stroke-width="2" opacity=".7"/><path d="M0 92 Q60 70 120 86 L150 150 H0Z" fill="#e9cf9c"/><path d="M0 120 C50 108 90 108 140 118 L160 150 H0Z" fill="#c69a5c"/><path d="M20 150 C60 120 110 112 300 104" fill="none" stroke="#3a3d42" stroke-width="9"/><path d="M20 150 C60 120 110 112 300 104" fill="none" stroke="#e8b10e" stroke-width="1" stroke-dasharray="6 5"/><path d="M248 86 l4 -36 h6 l4 36z" fill="#f2f2f2"/><path d="M249 74h12M250 62h10" stroke="#d22" stroke-width="5"/><rect x="250" y="44" width="10" height="7" fill="#ffd27a"/>${[30, 66, 98].map((x, i) => `<path d="M${x} 104 q2 -22 ${4 - i} -34" stroke="#5a3d22" stroke-width="3" fill="none"/><path d="M${x + 4 - i} 70 q-14 -2 -20 8 M${x + 4 - i} 70 q14 -2 20 8 M${x + 4 - i} 70 q-8 -10 -18 -8 M${x + 4 - i} 70 q8 -10 18 -8" stroke="#2f6b3a" stroke-width="4" fill="none" stroke-linecap="round"/>`).join('')}`,
  canyon: `<defs><linearGradient id="ay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc7e8"/><stop offset="1" stop-color="#f2e2c4"/></linearGradient></defs><rect width="300" height="150" fill="url(#ay)"/><path d="M0 70 L40 40 L80 58 L130 28 L170 52 L220 34 L260 50 L300 36 V150 H0Z" fill="#9a5a34"/><path d="M0 96 L60 72 L120 92 L190 66 L250 88 L300 74 V150 H0Z" fill="#7a432a"/><path d="M0 52h300" stroke="#b66a3e" stroke-width="3" opacity=".4"/>${Array.from({ length: 16 }, (_, i) => `<circle cx="${8 + i * 19}" cy="${112 - (i % 3) * 5}" r="${9 + (i % 2) * 3}" fill="${['#d9771f', '#e8a520', '#c2411f', '#9fae2f'][i % 4]}"/>`).join('')}<path d="M90 150 C110 128 160 126 150 112 S200 100 230 98" fill="none" stroke="#a77c52" stroke-width="10"/><path d="M90 150 C110 128 160 126 150 112 S200 100 230 98" fill="none" stroke="#c49a6c" stroke-width="3" stroke-dasharray="2 6"/>`,
  airport: `<defs><linearGradient id="aa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16213a"/><stop offset="1" stop-color="#5a6c8e"/></linearGradient></defs><rect width="300" height="150" fill="url(#aa)"/><rect y="98" width="300" height="52" fill="#3a4148"/><path d="M0 150 L120 100 H180 L300 150Z" fill="#26292e"/><path d="M150 104 V150" stroke="#fff" stroke-width="3" stroke-dasharray="10 8"/>${Array.from({ length: 9 }, (_, i) => `<circle cx="${122 - i * 14}" cy="${102 + i * 5.6}" r="1.8" fill="#ffd27a"/><circle cx="${178 + i * 14}" cy="${102 + i * 5.6}" r="1.8" fill="#ffd27a"/>`).join('')}<path d="M40 98 V56 h-8 l4 -12 h14 l4 12 h-8 V98Z" fill="#c8d0dc"/><rect x="34" y="44" width="18" height="8" fill="#7fd0ff"/><path d="M200 50 l40 -6 l18 -8 l6 2 l-12 10 l26 0 l6 -6 l5 0 l-4 10 l-40 6 l-16 14 l-7 0 l6 -14z" fill="#e8edf3"/><rect x="230" y="78" width="70" height="20" fill="#2a3038"/><path d="M230 78 q35 -14 70 0" fill="#3a424c"/>`,
  stunt: `<defs><linearGradient id="at" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ec2ff"/><stop offset="1" stop-color="#d4efff"/></linearGradient></defs><rect width="300" height="150" fill="url(#at)"/><rect y="96" width="300" height="54" fill="#6b7079"/><path d="M0 150 L0 112 Q60 70 120 112 L120 150Z" fill="#e8e8e8" opacity=".9"/><path d="M8 112 Q60 78 112 112" fill="none" stroke="#e33" stroke-width="4" stroke-dasharray="10 8"/><path d="M150 118 L220 82 L220 118Z" fill="#f2b400"/><path d="M150 118 L220 82" stroke="#222" stroke-width="3" stroke-dasharray="8 8"/>${[236, 248, 260, 242, 254, 248].map((x, i) => `<path d="M${x} ${118 - (i > 2 ? 10 : 0) - (i > 4 ? 10 : 0)} q4 -10 0 -14 q-4 4 0 14z" fill="#fff" stroke="#d22" stroke-width="1.5"/>`).join('')}${[60, 80, 170, 190, 280].map(x => `<path d="M${x} 140 l5 -12 l5 12z" fill="#ff7a00"/>`).join('')}<rect x="120" y="126" width="24" height="12" fill="#7b5a44"/><rect x="124" y="114" width="20" height="12" fill="#5a6b7a"/>`,
};
ART.station = `<defs><radialGradient id="aes" cx=".5" cy="1.9" r="1.35"><stop offset=".72" stop-color="#2f78c8"/><stop offset=".8" stop-color="#8fd0ff"/><stop offset=".83" stop-color="#05060a" stop-opacity="0"/></radialGradient></defs><rect width="300" height="150" fill="#05060a"/><circle cx="0" cy="0" r="1.3" fill="#fff" opacity=".85"/><circle cx="61" cy="37" r="0.7" fill="#fff" opacity=".85"/><circle cx="122" cy="74" r="0.7" fill="#fff" opacity=".85"/><circle cx="183" cy="111" r="0.7" fill="#fff" opacity=".85"/><circle cx="244" cy="148" r="0.7" fill="#fff" opacity=".85"/><circle cx="5" cy="35" r="1.3" fill="#fff" opacity=".85"/><circle cx="66" cy="72" r="0.7" fill="#fff" opacity=".85"/><circle cx="127" cy="109" r="0.7" fill="#fff" opacity=".85"/><circle cx="188" cy="146" r="0.7" fill="#fff" opacity=".85"/><circle cx="249" cy="33" r="0.7" fill="#fff" opacity=".85"/><circle cx="10" cy="70" r="1.3" fill="#fff" opacity=".85"/><circle cx="71" cy="107" r="0.7" fill="#fff" opacity=".85"/><circle cx="132" cy="144" r="0.7" fill="#fff" opacity=".85"/><circle cx="193" cy="31" r="0.7" fill="#fff" opacity=".85"/><circle cx="254" cy="68" r="0.7" fill="#fff" opacity=".85"/><circle cx="15" cy="105" r="1.3" fill="#fff" opacity=".85"/><circle cx="76" cy="142" r="0.7" fill="#fff" opacity=".85"/><circle cx="137" cy="29" r="0.7" fill="#fff" opacity=".85"/><circle cx="198" cy="66" r="0.7" fill="#fff" opacity=".85"/><circle cx="259" cy="103" r="0.7" fill="#fff" opacity=".85"/><circle cx="20" cy="140" r="1.3" fill="#fff" opacity=".85"/><circle cx="81" cy="27" r="0.7" fill="#fff" opacity=".85"/><circle cx="142" cy="64" r="0.7" fill="#fff" opacity=".85"/><circle cx="203" cy="101" r="0.7" fill="#fff" opacity=".85"/><circle cx="264" cy="138" r="0.7" fill="#fff" opacity=".85"/><circle cx="25" cy="25" r="1.3" fill="#fff" opacity=".85"/><circle cx="86" cy="62" r="0.7" fill="#fff" opacity=".85"/><circle cx="147" cy="99" r="0.7" fill="#fff" opacity=".85"/><circle cx="208" cy="136" r="0.7" fill="#fff" opacity=".85"/><circle cx="269" cy="23" r="0.7" fill="#fff" opacity=".85"/><circle cx="30" cy="60" r="1.3" fill="#fff" opacity=".85"/><circle cx="91" cy="97" r="0.7" fill="#fff" opacity=".85"/><circle cx="152" cy="134" r="0.7" fill="#fff" opacity=".85"/><circle cx="213" cy="21" r="0.7" fill="#fff" opacity=".85"/><rect width="300" height="150" fill="url(#aes)"/><path d="M20 150 Q150 96 280 150Z" fill="#3a86d6" opacity=".5"/><path d="M60 150 q30 -18 70 -8 q-20 10 -70 8z" fill="#5f9e52" opacity=".7"/><ellipse cx="150" cy="86" rx="98" ry="22" fill="#4e545c"/><ellipse cx="150" cy="86" rx="98" ry="22" fill="none" stroke="#38d8ff" stroke-width="1.6"/><ellipse cx="150" cy="86" rx="76" ry="16" fill="#05060a"/><ellipse cx="150" cy="86" rx="50" ry="11" fill="#7d848c"/><rect x="128" y="62" width="44" height="22" fill="#e4e6ea"/><rect x="134" y="70" width="32" height="14" fill="#2a2e34"/><rect x="138" y="76" width="9" height="6" fill="#d23"/><rect x="152" y="76" width="9" height="6" fill="#2a7"/><rect x="20" y="70" width="30" height="34" fill="#1a3470" stroke="#c9ccd2"/><rect x="250" y="70" width="30" height="34" fill="#1a3470" stroke="#c9ccd2"/><path d="M50 87h28M222 87h28" stroke="#9aa0a8" stroke-width="3"/>`; ART.space = `<defs><radialGradient id="asu" cx="1" cy=".35" r=".75"><stop offset="0" stop-color="#fff6d8"/><stop offset=".35" stop-color="#ffb030"/><stop offset=".42" stop-color="#ff7a10" stop-opacity=".55"/><stop offset=".6" stop-color="#ff7a10" stop-opacity="0"/></radialGradient></defs><rect width="300" height="150" fill="#04050a"/><circle cx="0" cy="0" r="1.3" fill="#fff" opacity=".85"/><circle cx="61" cy="37" r="0.7" fill="#fff" opacity=".85"/><circle cx="122" cy="74" r="0.7" fill="#fff" opacity=".85"/><circle cx="183" cy="111" r="0.7" fill="#fff" opacity=".85"/><circle cx="244" cy="148" r="0.7" fill="#fff" opacity=".85"/><circle cx="5" cy="35" r="1.3" fill="#fff" opacity=".85"/><circle cx="66" cy="72" r="0.7" fill="#fff" opacity=".85"/><circle cx="127" cy="109" r="0.7" fill="#fff" opacity=".85"/><circle cx="188" cy="146" r="0.7" fill="#fff" opacity=".85"/><circle cx="249" cy="33" r="0.7" fill="#fff" opacity=".85"/><circle cx="10" cy="70" r="1.3" fill="#fff" opacity=".85"/><circle cx="71" cy="107" r="0.7" fill="#fff" opacity=".85"/><circle cx="132" cy="144" r="0.7" fill="#fff" opacity=".85"/><circle cx="193" cy="31" r="0.7" fill="#fff" opacity=".85"/><circle cx="254" cy="68" r="0.7" fill="#fff" opacity=".85"/><circle cx="15" cy="105" r="1.3" fill="#fff" opacity=".85"/><circle cx="76" cy="142" r="0.7" fill="#fff" opacity=".85"/><circle cx="137" cy="29" r="0.7" fill="#fff" opacity=".85"/><circle cx="198" cy="66" r="0.7" fill="#fff" opacity=".85"/><circle cx="259" cy="103" r="0.7" fill="#fff" opacity=".85"/><circle cx="20" cy="140" r="1.3" fill="#fff" opacity=".85"/><circle cx="81" cy="27" r="0.7" fill="#fff" opacity=".85"/><circle cx="142" cy="64" r="0.7" fill="#fff" opacity=".85"/><circle cx="203" cy="101" r="0.7" fill="#fff" opacity=".85"/><circle cx="264" cy="138" r="0.7" fill="#fff" opacity=".85"/><circle cx="25" cy="25" r="1.3" fill="#fff" opacity=".85"/><circle cx="86" cy="62" r="0.7" fill="#fff" opacity=".85"/><circle cx="147" cy="99" r="0.7" fill="#fff" opacity=".85"/><circle cx="208" cy="136" r="0.7" fill="#fff" opacity=".85"/><circle cx="269" cy="23" r="0.7" fill="#fff" opacity=".85"/><circle cx="30" cy="60" r="1.3" fill="#fff" opacity=".85"/><circle cx="91" cy="97" r="0.7" fill="#fff" opacity=".85"/><circle cx="152" cy="134" r="0.7" fill="#fff" opacity=".85"/><circle cx="213" cy="21" r="0.7" fill="#fff" opacity=".85"/><rect width="300" height="150" fill="url(#asu)"/><circle cx="72" cy="104" r="26" fill="#c9a074"/><path d="M47 98h50M48 108h48M52 117h40" stroke="#8a6040" stroke-width="3" opacity=".7"/><ellipse cx="72" cy="104" rx="44" ry="9" fill="none" stroke="#e8dcc0" stroke-width="3" transform="rotate(-14 72 104)"/><circle cx="150" cy="40" r="7" fill="#c7744a"/><circle cx="118" cy="62" r="4" fill="#b9b8b4"/><path d="M178 120 l10 -36 l10 36z" fill="#eef1f4"/><path d="M182 120 l6 -24 l6 24z" fill="#d23"/><path d="M183 120 q5 22 10 0z" fill="#ffb040"/>`;
const PART = { moon: ['#05060a', '#1a1c24', '#b9b8b4', '#8e8d89', 0], mars: ['#7a4a38', '#d8a47a', '#c7744a', '#8f4a30', 1], mercury: ['#05060a', '#1b1612', '#a8927e', '#7a6656', 0], venus: ['#b07830', '#e8be6a', '#6e5848', '#3e3230', 2], jupiter: ['#7a5a40', '#e2c8a0', '#8f969e', '#5e646c', 3], saturn: ['#5e5e66', '#e8dfc8', '#e8eef6', '#b6c6d8', 4], asteroid: ['#030305', '#0e0f14', '#6e6b68', '#4a4846', 5], sun: ['#ff7a10', '#ffd27a', '#3a1a10', '#1a0a06', 6] };
function planetArt(id) { const [z, h, g1, g2, k] = PART[id] || PART.moon; const st = Array.from({ length: 22 }, (_, i) => `<circle cx="${(i * 61) % 300}" cy="${(i * 29) % 70}" r="${i % 5 ? 0.7 : 1.3}" fill="#fff" opacity="${k === 0 || k === 5 ? 0.85 : 0}"/>`).join('');
  const extra = k === 0 ? '<circle cx="232" cy="38" r="16" fill="#3d7fd0"/><path d="M220 32 q8 -6 18 2 q-6 8 -16 4z" fill="#6fae5a"/>' : k === 1 ? '<circle cx="240" cy="30" r="7" fill="#fff8e8" opacity=".9"/>' : k === 2 ? '<path d="M180 118 L214 70 L248 118Z" fill="#4a3a32"/><path d="M206 80 L214 70 L222 80Z" fill="#ff7a20"/><path d="M60 128 q40 -6 80 4" stroke="#ff6a10" stroke-width="3" fill="none"/>' : k === 3 ? '<path d="M0 110 q150 -18 300 0" stroke="#fff" stroke-width="2" opacity=".5" fill="none"/><ellipse cx="150" cy="118" rx="120" ry="10" fill="#9aa2aa"/><circle cx="210" cy="96" r="10" fill="#cfe8ff" opacity=".8"/>' : k === 4 ? '<circle cx="225" cy="44" r="22" fill="#e6d2a6"/><ellipse cx="225" cy="44" rx="44" ry="9" fill="none" stroke="#d9c49a" stroke-width="5" opacity=".9" transform="rotate(-18 225 44)"/>' : k === 5 ? '<circle cx="60" cy="40" r="9" fill="#5a5754"/><circle cx="250" cy="24" r="5" fill="#5a5754"/><path d="M200 20 l30 22" stroke="#ffb060" stroke-width="3"/>' : '<path d="M40 120 Q90 20 140 120" stroke="#ffd060" stroke-width="7" fill="none" opacity=".85"/><path d="M180 122 Q230 50 270 122" stroke="#ffb040" stroke-width="5" fill="none" opacity=".8"/>';
  return `<defs><linearGradient id="pg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${z}"/><stop offset="1" stop-color="${h}"/></linearGradient></defs><rect width="300" height="150" fill="url(#pg${id})"/>${st}${extra}<path d="M0 116 Q40 104 80 112 T160 108 T240 114 T300 106 V150 H0Z" fill="${g1}"/><path d="M0 132 Q60 122 120 130 T300 126 V150 H0Z" fill="${g2}"/><ellipse cx="90" cy="128" rx="18" ry="4" fill="#000" opacity=".25"/>`; }
function renderCards() {
  const lock = false; const sp0 = curSpec();
  if (!lock && !mapOK(sp0, S.mapId)) { S.mapId = homeMap(sp0); save(); }
  $('cards').innerHTML = MAPS.map(m => { const lk = m.planet && !unlocked(m.id); return `<button class="card${lk ? ' locked' : ''}" data-id="${m.id}" aria-pressed="${m.id === S.mapId}" aria-disabled="${(!!lock && m.id !== net.room.map) || !mapOK(sp0, m.id)}"><svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice">${ART[m.id] || planetArt(m.id)}</svg>${lk ? '<div class="lockOv"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z" fill="#fff"/></svg><span>잠김 · 로켓으로 착륙하면 열려요</span></div>' : ''}<div class="ct"><b>${m.name}</b><small>${m.desc}</small><div class="tags">${m.tags.map(t => `<i>${t}</i>`).join('')}</div></div></button>`; }).join('');
  for (const b of document.querySelectorAll('#todSeg button')) b.setAttribute('aria-pressed', b.dataset.tod === S.tod);
  const sel = $('cards').querySelector('[aria-pressed=true]'); sel && sel.scrollIntoView({ inline: 'center', block: 'nearest' });
}
$('cards').addEventListener('click', e => { const b = e.target.closest('.card'); if (!b) return; if (!mapOK(curSpec(), b.dataset.id)) { toast(mapMsg(curSpec()), 2000); return; } S.mapId = b.dataset.id; save(); for (const c of $('cards').children) c.setAttribute('aria-pressed', c === b); });
$('cards').addEventListener('dblclick', () => startDrive());
$('todSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.tod = b.dataset.tod; save(); for (const x of $('todSeg').children) x.setAttribute('aria-pressed', x === b); syncSettings(); });
// HUD buttons
// tag: "다시하기" only puts you back on your wheels where you are, so a thief can't use it to jump away from the police
function userReset() { const v = W.veh; if (W.tag && !W.tag.done && !W.hold && v && !v.isRocket && !W.spec) { const m = W.map, h = (v instanceof Heli || v instanceof Plane) ? v.ground(m, v.x, v.z) : m.height(v.x, v.z); v.reset(v.x, h, v.z, v.yaw || 0); if (net.on) net.send('rep'); W.car.repair(); placeCamera(true); return; } spawnCar(); }
$('hReset').onclick = () => { userReset(); toast(W.race ? '트랙으로 돌아왔어요' : '다시 출발!', 900); };
$('hMenu').onclick = openMenu; let paused = false;
function openMenu() { const mp = net.on; paused = !mp; $('mTitle').textContent = mp ? '메뉴' : '일시정지'; $('mHome').textContent = mp ? '방 나가기 (홈으로)' : '홈으로'; $('mGarage').classList.toggle('hidden', mp && net.room.mode !== 'free'); $('mTut').classList.toggle('hidden', !(TUT && TUT.active)); renderQuick(); $('menu').classList.remove('hidden'); if (audio.ctx && !mp) audio.ctx.suspend(); }
function renderQuick() { // 바로 가기: obstacles of this map, inside the pause menu so nothing covers the screen while driving
  const Q = W.map && W.map.quick; const ok = !!Q && mode === 'drive' && !W.spec && !(TUT && TUT.active) && (!net.on || net.room.mode === 'free') && !isAir() && !isBoat() && !isSub() && !(W.veh && W.veh.isRocket);
  $('mQuick').classList.toggle('hidden', !ok); $('menuWrap').classList.toggle('q', ok); $('menu').querySelector('.sheet').classList.toggle('wide', ok); if (!ok) return;
  const gEl = $('mqGrid'); if (gEl.dataset.map !== W.map.id) { gEl.dataset.map = W.map.id; gEl.innerHTML = ''; for (const q of Q) { const b = document.createElement('button'); b.textContent = q.n; b.addEventListener('click', () => { closeMenu(); spawnCar(q); }); gEl.appendChild(b); } } }
function closeMenu() { paused = false; $('menu').classList.add('hidden'); if (audio.ctx) audio.ctx.resume(); }
$('mResume').onclick = closeMenu; $('mTut').onclick = () => { closeMenu(); if (TUT) TUT.stop(); };
$('mHome').onclick = () => { closeMenu(); if (net.on) leaveRoom(); else { detachLights(); goHome(); } };
$('mGarage').onclick = () => { closeMenu(); detachLights(); if (net.on) { openGarage('lobby'); net.updateMe(myInfo()); } else openGarage('single'); }; // pick another car, then back to the maps (or the room)
$('camSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setCam(b.dataset.cam); });
for (const id of ['gSet', 'hSet']) $(id).onclick = () => { syncSettings(); $('settings').classList.remove('hidden'); };
$('sClose').onclick = () => $('settings').classList.add('hidden');
$('settings').addEventListener('click', e => { if (e.target === $('settings')) $('settings').classList.add('hidden'); });
$('menu').addEventListener('click', e => { if (e.target === $('menu')) closeMenu(); });
function syncSettings() {
  for (const seg of document.querySelectorAll('#settings .seg')) { const k = seg.dataset.key; const val = k === 'res' ? String(S.res) : S[k]; for (const b of seg.children) b.setAttribute('aria-pressed', b.dataset.v === String(val)); }
  $('vol').value = S.vol; setupControls(W.car && mode === 'drive' ? W.car.kind : 'car'); $('fps').classList.toggle('hidden', S.fps !== 'on');
}
$('settings').addEventListener('click', e => {
  const b = e.target.closest('.seg button'); if (!b) return; const k = b.parentElement.dataset.key; const val = b.dataset.v; S[k] = val; save(); syncSettings();
  if (k === 'tod') { if (W.map) applyTOD(); for (const x of $('todSeg').children) x.setAttribute('aria-pressed', x.dataset.tod === S.tod); }
  if (k === 'quality') { applyQuality(); if (W.map) applyTOD(); if (W.map && W.mapKey !== S.mapId + '|' + Q().density + '|' + (S.quality === 'high' || S.quality === 'ultra')) toast('나무·풀 밀도는 맵을 다시 불러올 때 적용돼요', 2200); }
  if (k === 'res') resize();
});
$('vol').addEventListener('input', e => { S.vol = +e.target.value; save(); audioOn(); audio.setVolume(S.vol / 100); });
let rotDismissed = false; $('rotOk').onclick = () => { rotDismissed = true; checkRotate(); };
function checkRotate() { $('rotate').classList.toggle('hidden', !(isTouch && mode === 'drive' && innerHeight > innerWidth && !rotDismissed)); }
addEventListener('resize', () => { resize(); frameStage(); }); addEventListener('orientationchange', () => setTimeout(resize, 200));
document.addEventListener('visibilitychange', () => { if (!audio.ctx) return; if (document.hidden) audio.ctx.suspend(); else if (!paused) audio.ctx.resume(); });

// ------------------------------------------------------------------ main loop
let last = performance.now();
// ------------------------------------------------------------------ MULTIPLAYER (remote players)
const REM = new Map(); const DELAY = 110; let netAcc = 0, pingAcc = 0, buildCool = 0;
const NAMES = ['번개', '질주', '드리프트', '터보', '로켓', '썬더', '스피드', '코너'];
if (!S.netName) { S.netName = NAMES[(Math.random() * NAMES.length) | 0] + (10 + ((Math.random() * 90) | 0)); save(); }
const TAGCOL = ['#ff5a3c', '#29e0ff', '#ffd23c', '#3ddc84', '#c07cff', '#ff7ad1'];
let myReady = false; const myInfo = () => ({ name: S.netName, car: S.carId, paint: S.paints[S.carId] ?? 0, ready: myReady, drv: mode === 'drive', ride: W.ride ? W.ride.target : null });
const r3 = (x) => Math.round(x * 1000) / 1000, r2 = (x) => Math.round(x * 100) / 100;
function packState() {
  const v = W.veh, car = W.car, r = car.root; const q = r.quaternion; let f = 0;
  if (v.brk > 0.1) f |= 1; if (v.gear < 0) f |= 2; if (W.siren) f |= 4; if (car.dumpUp) f |= 16; if (inp.horn) f |= 32; if (car.fxOn) f |= 64; if (car.blink === 1) f |= 128; else if (car.blink === -1) f |= 256; if (car.ladderUp) f |= 512;
  const ex = v instanceof Heli ? [r2(v.rotor), r2(v.joyX), r2(v.joyY)] : v instanceof Plane ? [r2(v.throttle), r2(v.joyX), r2(v.joyY)] : [r2(v.steer || 0), 0, 0];
  return [Math.round(performance.now()), r2(r.position.x), r2(r.position.y), r2(r.position.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r2(v.vx || 0), r2(v.vy || 0), r2(v.vz || 0), r2(v.speed || 0), r3(v.steerAngle || 0), Math.round(v.rpm || 0), r2(v.thr || 0), r2(v.ayLat || 0), r2(v.axLong || 0), f, ...ex, W.map ? W.map.id : ''];
}
function remoteFor(p) {
  let rm = REM.get(p.id); if (!rm) { rm = { id: p.id, buf: [], off: null, rot: 0, last: 0, coll: { t: 'b', x: 0, z: 0, hx: 1, hz: 2, a: 0, vx: 0, vz: 0, m: 1500, h: 2, y0: 0, kind: 'car', remote: true }, tag: document.createElement('div'), col: TAGCOL[REM.size % TAGCOL.length] }; REM.set(p.id, rm); $('tags').appendChild(rm.tag); }
  rm.name = p.name || '드라이버'; rm.tag.innerHTML = `<i style="background:${rm.col}"></i>${rm.name.replace(/[<>&]/g, '')}`;
  const spec = ALL.find(c => c.id === p.car) || ALL[0]; const paint = spec.paints[p.paint ?? 0] || spec.paints[0];
  if (!rm.spec || rm.spec.id !== spec.id || rm.paint !== paint) { if (rm.car) { rm.car.root.parent && rm.car.root.parent.remove(rm.car.root); } rm.car = null; rm.spec = spec; rm.paint = paint; rm.want = true; }
  return rm;
}
function dropRemote(id) { const rm = REM.get(id); if (!rm) return; if (rm.car) FX.dropCar(rm.car); if (rm.blob) { W.scene.remove(rm.blob); rm.blob = null; } if (rm.voice) { audio.remoteDrop(rm.voice); rm.voice = null; } if (rm.car && rm.car.root.parent) rm.car.root.parent.remove(rm.car.root); rm.tag.remove(); REM.delete(id); if (W.map && W.map.dyn) W.map.dyn = W.map.dyn.filter(c => c !== rm.coll); }
function syncRemotes(list) { const ids = new Set(); for (const p of list) { if (p.id === net.id) continue; ids.add(p.id); remoteFor(p); } for (const id of [...REM.keys()]) if (!ids.has(id)) dropRemote(id); }
function buildPendingRemote(dt) { // build at most one remote vehicle at a time so joining never stalls more than one frame
  buildCool -= dt; if (buildCool > 0) return; for (const rm of REM.values()) if (rm.want && !rm.car) { rm.car = buildAny(rm.spec, { paint: rm.paint, interior: !!rm.withInt }); rm.car.root.traverse(o => { if (o.isMesh && !(o.material && o.material.transparent)) o.castShadow = true; }); rm.want = false; buildCool = 0.4; return; }
}
const colorOf = (id) => { const ids = [...net.players.keys()]; const i = Math.max(0, ids.indexOf(id)); return TAGCOL[i % TAGCOL.length]; };
net.onPlayers = (list) => { syncRemotes(list); for (const rm of REM.values()) { rm.col = colorOf(rm.id); } renderLobby(); hostEval(); renderNetChip(); };
net.onStatus = () => { const st = net.status || ''; for (const id of ['nmStat', 'jStat']) if ($(id)) $(id).textContent = st; };
net.onClose = (reason) => { for (const id of [...REM.keys()]) dropRemote(id); endRace(); if (mode === 'drive' || mode === 'lobby' || mode === 'loading' || (mode === 'garage' && GCTX === 'lobby')) { closeMenu(); detachLights(); $('resSheet').classList.add('hidden'); goHome(); } toast(reason, 2800); };
net.onMessage = (from, type, d) => {
  if (type === 'st') { const rm = REM.get(from); if (!rm || !Array.isArray(d.s)) return; const s = d.s; const now = performance.now(); const off = now - s[0]; if (rm.off === null || off < rm.off) rm.off = off; else rm.off += (off - rm.off) * 0.01; rm.buf.push(s); if (rm.buf.length > 40) rm.buf.shift(); rm.last = now; return; }
  if (type === 'dmg') { const rm = REM.get(from); if (rm && rm.car && d.P) rm.car.deformAt(new THREE.Vector3(...d.P), new THREE.Vector3(...d.D), d.s, d.R, d.t); return; }
  if (type === 'rep') { const rm = REM.get(from); if (rm && rm.car) { rm.car.repair(); rm.buf.length = 0; } return; }
  if (type === 'info') { remoteFor(d); renderLobby(); hostEval(); return; }
  if (type === 'px') { paxSet(from, d); return; }
  if (type === 'leave') { dropRemote(from); RP.delete(from); paxDrop(from); renderLobby(); return; }
  if (type === 'room' || type === 'welcome') { onRoom(net.room); return; }
  if (type === 'rp') { RP.set(from, { p: +d.p || 0, f: d.f ?? null }); if (net.host) PROG.set(from, +d.p || 0); return; }
  if (type === 'ld') { if (net.host) { LOADED.add(from); hostEval(); } return; }
  if (type === 'fin') { RP.set(from, { p: +d.p || 0, f: +d.ft }); if (net.host) hostFin(from, +d.ft); crowdBoo(0.8); return; }
  if (type === 'ww' || type === 'wt' || type === 'wh') { const rm = REM.get(from); FX.weird.remote(type, d, rm && rm.car); return; } // 벽돌차 walls, 고슴도치차 traps, a friend stuck on spikes
  if (type === 'go') { onGo(+d.in || 3000); return; }
  if (type === 'res') { if (Array.isArray(d.list)) onRes(d.list); return; }
};
// ---- room state machine (whoever created the room keeps the clock; nobody gets special buttons)
const LOADED = new Set(), RES = new Map(), PROG = new Map(), RP = new Map(); let hostStartT = null, hostGoT = null, hostEndT = null, pendingGo = null, lobbyCdT = null;
const setRoom = (o) => { net.setRoom({ ...net.room, ...o }); onRoom(net.room); };
const startDelay = (R) => R.mode === 'tag' ? 5.4 : COMP(R) ? 2 : 0.3; // seconds between "everyone ready" and loading (tag: the police roulette plays first)
function hostEval() {
  if (!net.on || !net.host) return; const R = net.room; const ps = [...net.players.values()];
  if (R.mode === 'free') { if (R.state !== 'race') setRoom({ state: 'race', starting: 0, round: (R.round || 0) + 1 }); return; } // free rooms: no ready, no countdown, just drive
  if (R.state === 'lobby') {
    const need = COMP(R) ? R.size : 1; const ok = ps.length >= need && ps.every(p => p.ready);
    if (ok && !hostStartT) { const tag = R.mode === 'tag'; setRoom({ starting: Date.now(), roll: tag ? rollTeams(ps.map(p => p.id)) : null });
      hostStartT = setTimeout(() => { hostStartT = null; const ps2 = [...net.players.values()]; if (!(ps2.length >= need && ps2.every(p => p.ready))) { setRoom({ starting: 0, roll: null }); return; }
        const roll = net.room.roll; let extra = {};
        if (net.room.mode === 'tag') { const all = roll ? [...roll.cops, ...roll.thieves, ...roll.spec] : []; if (!roll || all.length !== ps2.length || !ps2.every(p => all.includes(p.id))) { setRoom({ starting: 0, roll: null }); hostEval(); return; } // someone changed: roll again
          extra = { it: roll.cops, cops: roll.cops, spec: roll.spec, caught: {}, by: {} }; }
        LOADED.clear(); RES.clear(); PROG.clear(); setRoom({ state: 'loading', starting: 0, grid: ps2.map(p => p.id), round: (R.round || 0) + 1, ...extra }); clearTimeout(hostGoT); hostGoT = setTimeout(hostGo, 25000); }, startDelay(R) * 1000); }
    else if (!ok && hostStartT) { clearTimeout(hostStartT); hostStartT = null; setRoom({ starting: 0, roll: null }); }
  } else if (R.state === 'loading') { if (ps.length && ps.every(p => LOADED.has(p.id))) hostGo(); }
  else if (R.state === 'race' && R.mode === 'race') { if (ps.length && ps.every(p => RES.has(p.id))) hostFinish(); }
}
function hostGo() { clearTimeout(hostGoT); hostGoT = null; if (!net.host || net.room.state !== 'loading') return; const ms = COMP(net.room) ? 3600 : 1000; setRoom({ state: 'race' }); net.send('go', { in: ms }); onGo(ms); }
function hostFin(id, t) { if (!net.host || net.room.state !== 'race') return; if (!RES.has(id)) RES.set(id, t); if (RES.size === 1 && !hostEndT) hostEndT = setTimeout(hostFinish, (W.map && W.map.raceLaps > 1) ? 60000 : 40000); hostEval(); }
function hostFinish() {
  clearTimeout(hostEndT); hostEndT = null; if (!net.host || net.room.state !== 'race') return; if (W.race && !RES.has(net.id)) PROG.set(net.id, W.race.prog);
  const list = [...net.players.values()].map(p => ({ id: p.id, name: p.name, car: p.car, t: RES.has(p.id) ? RES.get(p.id) : null, p: PROG.get(p.id) ?? -1e9 }));
  list.sort((a, b) => (a.t === null) - (b.t === null) || (a.t !== null ? a.t - b.t : b.p - a.p)); for (const r of list) delete r.p;
  net.send('res', { list }); setRoom({ state: 'lobby', starting: 0 }); onRes(list);
}
function onRoom(R) {
  renderLobby(); if (!net.on) return;
  if (R.state === 'loading' && R.mode !== 'free' && Array.isArray(R.grid) && R.grid.includes(net.id) && !building && (mode === 'lobby' || (mode === 'garage' && GCTX === 'lobby')) && W.lastRound !== R.round) { W.lastRound = R.round; startDrive(); }
  if (R.mode === 'tag' && R.state === 'lobby' && R.starting && R.roll && R.roll.id !== rlShown && mode === 'lobby') showRoulette(R.roll); else if (rlShown && R.state === 'lobby' && !R.starting) hideRoulette(); else if (R.state === 'loading' && rlRoll) revealRoulette();
  clearInterval(lobbyCdT); if (R.state === 'lobby' && R.starting) { const t0 = performance.now(); const tick = () => { const n = Math.ceil(startDelay(R) - (performance.now() - t0) / 1000); if (n <= 0 || !net.room.starting) { clearInterval(lobbyCdT); return; } $('lStat').textContent = `${n}초 뒤 출발!`; }; tick(); lobbyCdT = setInterval(tick, 200); }
}
function afterLoad(mp, racing) {
  if (rlRoll) { revealRoulette(); clearTimeout(rlT); rlT = setTimeout(hideRoulette, 1200); } if (!mp) return; renderNetChip(); net.updateMe(myInfo()); if (W.tag && tagSpecs().includes(net.id)) enterSpec('odd'); if (net.room.mode === 'free') { W.hold = false; pendingGo = null; return; } net.send('ld'); if (net.host) { LOADED.add(net.id); hostEval(); }
  if (pendingGo) { const g = pendingGo; pendingGo = null; startCountdown(g); }
  else if (!racing && net.room.state === 'race') { W.hold = false; toast('같이 달려요!', 1400); }
  
}
function onGo(ms) { if (net.room.mode === 'free') return; const at = performance.now() + ms - (net.host ? 0 : Math.min(400, (net.ping || 0) / 2)); if (mode !== 'drive' || building) { pendingGo = at; return; } startCountdown(at); }
function startCountdown(at) {
  $('rWait').classList.add('hidden'); if (W.race) W.race.goAt = at; W.hold = true; const el = $('cdown'), b = el.firstElementChild; el.classList.remove('hidden'); let lastN = null;
  const tick = () => { if (mode !== 'drive') { el.classList.add('hidden'); return; } const left = at - performance.now(); const n = Math.ceil(left / 1000);
    if (left <= 0) { if (lastN !== 0) { lastN = 0; b.textContent = '출발!'; b.className = 'go'; crowdBoo(1); void b.offsetWidth; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; W.hold = false; if (W.race) W.race.t0 = performance.now(); if (W.tag) { W.tag.t0 = performance.now(); if (tagCops().includes(net.id)) { W.hold = true; W.tag.releaseAt = W.tag.t0 + 5000; W.siren = true; } } if (W.spec) W.hold = true; audioBeep(1); } if (left < -1500) { el.classList.add('hidden'); return; } }
    else if (n !== lastN && n <= 3) { lastN = n; b.textContent = n; b.className = ''; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; audioBeep(0); }
    requestAnimationFrame(tick); };
  tick();
}
function audioBeep(hi) { if (!audio.ctx) return; const c = audio.ctx, t = c.currentTime; const o = c.createOscillator(); o.type = 'square'; o.frequency.value = hi ? 1180 : 620; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (hi ? 0.6 : 0.25)); o.connect(g).connect(audio.fx || audio.master); o.start(t); o.stop(t + 0.7); }
const lisF = new THREE.Vector3(), lisU = new THREE.Vector3(); const lerpQ = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eul = new THREE.Euler(), tagV = new THREE.Vector3();
function updateRemotes(dt) {
  if (!REM.size) return; buildPendingRemote(dt); const now = performance.now(); const map = W.map; if (!map.dyn) map.dyn = [];
  for (const rm of REM.values()) {
    const car = rm.car; const fresh = rm.buf.length && now - rm.last < 3000; const s1 = rm.buf[rm.buf.length - 1]; const same = fresh && s1[s1.length - 1] === map.id;
    if (!car || !same || (W.tag && tagOut(rm.id)) || (net.players.get(rm.id) || {}).ride) { if (rm.blob) rm.blob.visible = false; if (rm.voice) audio.remoteUpdate(rm.voice, 0, 0, 0, 0, 0, false); if (car && car.root.parent) car.root.parent.remove(car.root); rm.tag.style.display = 'none'; const i = map.dyn.indexOf(rm.coll); if (i >= 0) map.dyn.splice(i, 1); continue; }
    if (car.root.parent !== W.scene) { W.scene.add(car.root); neutral(car); if (car.stand) car.stand.visible = false; }
    if (map.dyn.indexOf(rm.coll) < 0) map.dyn.push(rm.coll);
    // interpolate between snapshots (render a little in the past so motion stays smooth)
    const rt = now - rm.off - DELAY; const B = rm.buf; let a = B[0], b = B[0];
    for (let i = B.length - 1; i >= 0; i--) if (B[i][0] <= rt) { a = B[i]; b = B[i + 1] || B[i]; break; }
    let k = b[0] > a[0] ? clamp((rt - a[0]) / (b[0] - a[0]), 0, 1) : 0; let ext = b === a ? clamp((rt - a[0]) / 1000, 0, 0.25) : 0;
    const px = lerp(a[1], b[1], k) + a[8] * ext, py = lerp(a[2], b[2], k) + a[9] * ext, pz = lerp(a[3], b[3], k) + a[10] * ext;
    qa.set(a[4], a[5], a[6], a[7]); qb.set(b[4], b[5], b[6], b[7]); lerpQ.slerpQuaternions(qa, qb, k);
    const L = (j) => lerp(a[j], b[j], k); const speed = L(11), steerA = L(12), rpm = L(13), thr = L(14); const f = b[17]; const kind = car.kind;
    rm.rot += speed / (car.dims.wr || 0.33) * dt * (f & 2 ? -1 : 1);
    eul.setFromQuaternion(lerpQ, 'YXZ'); const yaw = eul.y;
    if (kind === 'car') { for (const w of car.wheels) { w.pivot.position.y = car.dims.wr; w.pivot.rotation.y = w.front ? steerA : 0; w.spin.rotation.x = rm.rot * w.flip; } if (car.inter) car.inter.steer.rotation.z = L(18) * 2.3; if (car.inter && car.inter.driver) car.inter.driver.update(car.inter.steer.rotation.z, false); }
    else { const pv = { x: px, y: py + (car.dims.wr || 0), z: pz, yaw, pitch: -eul.x, roll: eul.z, wr: car.dims.wr || 0, speed, kmh: speed * 3.6, vLong: speed, steerAngle: steerA, steer: L(18), thr, rpm, ayLat: L(15), axLong: L(16), rotor: L(18), throttle: L(18), joyX: L(19), joyY: L(20), prop: rm.rot * 0.2 + now * 0.06 * L(18), q: [lerpQ.x, lerpQ.y, lerpQ.z, lerpQ.w], w: [0, 0, 0], wheels: [{ rot: rm.rot, susp: 0 }, { rot: rm.rot, susp: 0 }, { rot: rm.rot, susp: 0 }, { rot: rm.rot, susp: 0 }] };
      if (kind === 'heli') pv.y = py; car.dumpUp = !!(f & 16); car.ladderUp = !!(f & 512); const deck = !!(W.ride && W.ride.target === rm.id && (kind === 'plane' || kind === 'heli')); car.animate(pv, dt, deck, S.tod === 'night');
      if (deck && car._pilot) car._pilot(pv.joyX, pv.joyY); if (deck && car.rider) { car.rider.group.visible = true; for (const k in car.rider.parts) car.rider.parts[k].visible = true; if (car.rider.head) car.rider.head.visible = true; } }
    car.fxOn = !!(f & 64); car.blink = f & 128 ? 1 : f & 256 ? -1 : 0; FX.tickBlink(car, false); if (kind === 'car') car.dumpUp = !!(f & 16); FX.tickCar(car, dt, false, fxOf(rm.spec));
    car.root.position.set(px, py, pz); car.root.quaternion.copy(lerpQ);
    if (!rm.blob || rm.blobCar !== car) { if (rm.blob) W.scene.remove(rm.blob); rm.blob = makeBlob(car); rm.blobCar = car; W.scene.add(rm.blob); }
    if (kind === 'boat' || kind === 'sub') rm.blob.visible = false; else { const gy = map.height(px, pz); placeBlob(rm.blob, car, px, gy, pz, yaw, Math.max(0, py - gy)); }
    // friend's engine, heard from where their car is (fades with distance)
    if (audio.ctx) { if (!rm.voice || rm.voiceId !== rm.spec.id) { if (rm.voice) audio.remoteDrop(rm.voice); rm.voice = audio.remoteVoice(rm.spec); rm.voiceId = rm.spec.id; }
      const far = Math.hypot(px - W.cam.position.x, pz - W.cam.position.z) > 300; audio.remoteUpdate(rm.voice, px, py + 0.6, pz, rpm, thr, !far); }
    // lights
    const nk = nightK(); for (const m of car.lamps.head) if (!m.userData.broken) m.emissiveIntensity = nk === 1 ? 3.4 : nk ? 2.2 : 1.1; for (const m of car.lamps.tail) if (!m.userData.broken) m.emissiveIntensity = f & 1 ? 4 : nk ? 1.2 : 0.25;
    const lb = car.special && car.special.lightbar; if (lb) { const t = now / 1000 % 0.8; const on = !!(f & 4); lb.r.emissiveIntensity = on && (t < 0.08 || (t > 0.14 && t < 0.22)) ? 7 : 0.2; lb.b.emissiveIntensity = on && ((t > 0.4 && t < 0.48) || (t > 0.54 && t < 0.62)) ? 7 : 0.2; }
    // collider so we can actually hit each other
    const c = rm.coll; c.x = px; c.z = pz; c.a = -yaw; c.hx = car.dims.W / 2 * 0.95; c.hz = car.dims.L / 2 * 0.97; c.vx = L(8); c.vz = L(10); c.m = rm.spec.mass || 1500; c.y0 = py; c.h = py + (car.dims.H || 1.5); c.air = kind === 'heli' || kind === 'plane';
    if (c.air && py - map.height(px, pz) > 1.5) { const i = map.dyn.indexOf(c); if (i >= 0) map.dyn.splice(i, 1); }
    // name tag
    tagV.set(px, py + (car.dims.H || 1.5) + 0.7, pz); const dist = tagV.distanceTo(W.cam.position); tagV.project(W.cam);
    if (tagV.z < 1 && dist < 180 && Math.abs(tagV.x) < 1.1 && Math.abs(tagV.y) < 1.1) { rm.tag.style.display = ''; rm.tag.style.transform = `translate(${((tagV.x + 1) / 2 * innerWidth).toFixed(0)}px,${((1 - tagV.y) / 2 * innerHeight).toFixed(0)}px) translate(-50%,-100%) scale(${clamp(28 / dist, 0.7, 1.15).toFixed(2)})`; } else rm.tag.style.display = 'none';
  }
}
// ---- riding along (free rooms): stop next to a friend's bus, plane or car and hop in as a passenger; the friend drives, you get off when it stops
const seatsOf = (sp) => { if (!sp || sp.rocket || sp.vS || sp.walk || sp.tank) return 1; const k = sp.kind, id = sp.id; if (k === 'bike' || k === 'bicycle' || k === 'kart') return 1;
  if (['skate', 'kickboard', 'drone', 'formula', 'kayak', 'airshow'].includes(id)) return 1;
  if (/bus|jumbo|cruise|cargo|double|camper|limo|minivan|van|ambulance|academy|icecream/.test(id) || (sp.inter && sp.inter.kind === 'bus')) return 8; if (sp.inter && sp.inter.seats >= 2) return sp.inter.seats; return 4; };
const ridersOf = (id) => [...net.players.values()].filter(p => p.ride === id).length;
const remSpeed = (rm) => { const s1 = rm.buf[rm.buf.length - 1]; return s1 ? Math.abs(s1[11] || 0) : 0; };
let rideAcc = 0, rideNear = null;
function rideTick(dt) {
  const btn = $('rideBtn'); rideAcc += dt; if (rideAcc < 0.2) return; rideAcc = 0;
  if (W.ride) { const rm = REM.get(W.ride.target); const ok = rm && rm.car && rm.car.root.parent && net.players.has(W.ride.target);
    if (!ok) { W.ride.lost = (W.ride.lost || 0) + 0.2; if (W.ride.lost > 2.5) exitRide(); return; } W.ride.lost = 0; W.ride.last = rm.car.root.position.clone();
    const p = rm.car.root.position; const low = p.y - W.map.height(p.x, p.z) < 3; $('rideOff').disabled = !(remSpeed(rm) < 2 && low);
    const who = paxTaken(W.ride.target).get(W.ride.si); if (who && who < net.id) { const si = freeSeat(W.ride.target, rm.car); if (si !== W.ride.si) { W.ride.si = si; W.ride.seat = rideSeat(rm.car, si); W.ride.seatCar = rm.car; } } /* two took the same seat at once: the later id moves on */
    const S0 = W.ride.seat; if (S0) net.send('px', { g: W.ride.target, s: W.ride.si || 0, x: +S0.p.x.toFixed(2), y: +S0.p.y.toFixed(2), z: +S0.p.z.toFixed(2), a: Math.hypot(S0.p.x - S0.home.x, S0.p.z - S0.home.z) < 0.2 ? 1 : 0 }); return; }
  const free = net.on && net.room.mode === 'free' && mode === 'drive' && !W.spec && !W.tag && !W.race && W.veh && !W.veh.isRocket;
  rideNear = null; if (free && (W.veh.speed || 0) < 2) { let best = 1e9; const me = W.car.root.position;
    for (const rm of REM.values()) { if (!rm.car || !rm.car.root.parent || !rm.spec) continue; const info = net.players.get(rm.id) || {}; if (info.ride) continue; const cap = rideCap(rm); if (cap < 1 || ridersOf(rm.id) >= cap || remSpeed(rm) > 2) continue;
      const p = rm.car.root.position, d = Math.hypot(p.x - me.x, p.z - me.z); const reach = Math.max(9, rm.car.dims.L / 2 + 7); if (d < reach && d < best) { best = d; rideNear = rm; } } }
  if (!rideNear) { if (!btn.classList.contains('hidden')) btn.classList.add('hidden'); return; }
  btn.classList.remove('hidden'); const t = `${rideNear.name} ${rideNear.spec.short || rideNear.spec.name}에 타기`; if ($('rideTxt').textContent !== t) $('rideTxt').textContent = t; }
function rideInterior(rm) { // friends' cars are built without a cabin to save work; a passenger needs the seats and the driver, so rebuild that one car with its cabin
  rm.withInt = true; const old = rm.car; if (!old || old.inter || old.kind !== 'car') return; const nc = buildAny(rm.spec, { paint: rm.paint }); nc.root.traverse(o => { if (o.isMesh && !(o.material && o.material.transparent)) o.castShadow = true; });
  nc.root.position.copy(old.root.position); nc.root.quaternion.copy(old.root.quaternion); if (old.root.parent) { old.root.parent.add(nc.root); old.root.parent.remove(old.root); } rm.car = nc; }
function ridePilot(car) { // a big airliner has no one at the controls from inside; seat a captain whose hands follow the friend's stick
  if (!car || car.kind !== 'plane' || car.rider || car._pilot || !car.inter || car.inter.driver) return; const E = car.inter.eye, V3 = (x, y, z) => new THREE.Vector3(E.x + x, E.y + y, E.z + z);
  const r = buildRider({ kind: 'driver', suit: 0xf2f2f2, suit2: 0x1d2433, skin: 0xd9a27c, hair: 0x1b1410 }); r.group.traverse(o => { if (o.isMesh) o.castShadow = false; }); car.root.add(r.group);
  const hands = [new THREE.Vector3(), new THREE.Vector3()], q = { hip: V3(0, -0.7, -0.08), neck: V3(0, -0.2, -0.2), hands, feet: [V3(0.1, -0.94, 0.62), V3(-0.1, -0.94, 0.62)], kneeOut: 0.1, headPitch: 0 };
  car._pilot = (jx, jy) => { const a = -(jx || 0) * 0.7, c = Math.cos(a) * 0.14, sn = Math.sin(a) * 0.14, z = 0.52 - (jy || 0) * 0.06; hands[0].copy(V3(c, -0.45 + sn, z)); hands[1].copy(V3(-c, -0.45 - sn, z)); r.pose(q); }; car._pilot(0, 0); }
function enterRide(id) { if (W.ride || !REM.get(id)) return; rideInterior(REM.get(id)); ridePilot(REM.get(id).car); const si = freeSeat(id, REM.get(id).car); W.ride = { target: id, fresh: true, si, seat: rideSeat(REM.get(id).car, si), seatCar: REM.get(id).car }; rideAcc = 1; W.look.yaw = 0; W.look.pitch = 0; $('joyUI').classList.remove('hidden'); $('wheelUI').classList.add('hidden'); $('steerZone').classList.remove('hidden'); $('btnSteer').classList.add('hidden'); touch.jx = touch.jy = 0; W.car.root.visible = false; if (W.blob) W.blob.visible = false; $('rideBtn').classList.add('hidden');
  if (audio.ctx && audio.engBus) audio.engBus.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.15); document.body.classList.add('ridemode'); $('rideBar').classList.remove('hidden');
  const rm = REM.get(id); $('rideWho').textContent = (rm.name || '친구') + ' · ' + (rm.spec.short || rm.spec.name); $('rideOff').disabled = true; net.updateMe(myInfo()); placeCamera(true); }
function exitRide() { const R = W.ride; if (!R) return; const rm = REM.get(R.target); W.ride = null; const v = W.veh, m = W.map;
  let x = v.x, z = v.z, yaw = v.yaw || 0; if (rm && rm.car && rm.car.root.parent) { const r = rm.car.root; specF.set(0, 0, 1).applyQuaternion(r.quaternion); yaw = Math.atan2(specF.x, specF.z); const side = rm.car.dims.W / 2 + W.car.dims.W / 2 + 2.5; x = r.position.x + Math.cos(yaw) * side; z = r.position.z - Math.sin(yaw) * side; }
  else if (R.last) { x = R.last.x + 4; z = R.last.z; }
  const h = (v instanceof Heli || v instanceof Plane) ? v.ground(m, x, z) : m.height(x, z); v.reset(x, h, z, yaw); W.camYaw = yaw; W.car.root.visible = true;
  if (audio.ctx && audio.engBus) audio.engBus.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.15); document.body.classList.remove('ridemode'); $('rideBar').classList.add('hidden'); W.look.yaw = W.look.pitch = 0; touch.jx = touch.jy = 0; setupControls(W.car.spec.kind); net.updateMe(myInfo()); if (net.on) net.send('rep'); placeCamera(true); }
$('rideBtn').onclick = () => { if (rideNear) enterRide(rideNear.id); }; $('rideOff').onclick = () => exitRide();
// where a passenger sits: the seat beside the driver (the driver's eye mirrored across the car), and how far they can walk inside
function rideSeats(car) { // every passenger gets a seat of their own: beside the driver first, then row by row towards the back
  if (car._seats) return car._seats; const d = car.dims, e = car.inter && car.inter.eye, air = car.kind === 'plane' || car.kind === 'heli';
  const bus = !!(car.spec && car.spec.inter && car.spec.inter.kind === 'bus') || d.L > 8, many = seatsOf(car.spec) >= 6;
  const E = e ? e.clone() : new THREE.Vector3(d.W * 0.22, d.H * 0.55, d.L * 0.1); const front = new THREE.Vector3(Math.abs(E.x) > 0.15 ? -E.x : E.x - 0.55, E.y, E.z);
  const zMin = bus || (many && !air) ? -d.L / 2 + 0.7 : Math.max(-d.L / 2 + 0.7, E.z - 1.25); const gap = bus ? 1.0 : 0.9;
  const rx = air || bus ? Math.abs(front.x) : Math.max(Math.abs(front.x), Math.min(d.W / 2 - 0.45, 0.62)), sg = Math.sign(front.x) || 1; const list = [front];
  for (let z = E.z - gap; z >= zMin - 1e-3; z -= gap) { list.push(new THREE.Vector3(sg * rx, E.y, z), new THREE.Vector3(-sg * rx, E.y, z)); if (!bus && d.W > 1.6) list.push(new THREE.Vector3(0, E.y, z)); }
  const box = air ? { x0: Math.max(front.x - 1.2, -1.25), x1: Math.min(front.x + 1.2, 1.25), z0: front.z - 1.2, z1: front.z + 0.15 } : { x0: -(d.W / 2 - 0.35), x1: d.W / 2 - 0.35, z0: Math.min(front.z, zMin - 0.1), z1: front.z + 0.15 };
  car._seats = list; car._seatBox = box; return list; }
const rideCap = (rm) => Math.min(seatsOf(rm.spec) - 1, rm.car ? rideSeats(rm.car).length : 0);
function rideSeat(car, si = 0) { const list = rideSeats(car), seat = (list[si] || list[0]).clone(), e = car.inter && car.inter.eye;
  return { p: seat, home: seat.clone(), box: car._seatBox, drv: e ? e.clone() : null }; }
// the other passengers: where each sits or walks (sent by them a few times a second), drawn as a person inside the car
const PAX = new Map();
function paxTaken(target) { const m = new Map(); for (const [id, p] of PAX) if (p.g === target && (net.players.get(id) || {}).ride === target) m.set(p.s, id); return m; }
function freeSeat(target, car) { const t = paxTaken(target), n = rideSeats(car).length; for (let i = 0; i < n; i++) if (!t.has(i)) return i; return 0; }
function paxSet(id, d) { let p = PAX.get(id); if (!p) { p = { cx: +d.x || 0, cz: +d.z || 0, face: 0 }; PAX.set(id, p); } p.g = d.g; p.s = d.s | 0; p.x = +d.x || 0; p.y = +d.y || 0; p.z = +d.z || 0; p.a = !!d.a; p.t = performance.now(); }
function paxDrop(id) { const p = PAX.get(id); if (p && p.fig && p.fig.parent) p.fig.parent.remove(p.fig); PAX.delete(id); }
function paxFigure(id) { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const pick = (a, k) => a[(h >>> k) % a.length], V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const r = buildRider({ kind: 'driver', suit: pick([0x2d6cdf, 0xe0443e, 0x2fa36b, 0xf0a020, 0x8a4fd0, 0x20a8c0, 0xf2f2f2, 0xe86aa6], 0), suit2: pick([0x1d2433, 0x3b3f46, 0x2a3f66, 0x5a4632], 5), skin: pick([0xf1c7a5, 0xe2b394, 0xd9a27c, 0xb8835e], 9), hair: pick([0x1b1410, 0x2e2118, 0x4a3020, 0x111111], 13) });
  r.group.traverse(o => { if (o.isMesh) o.castShadow = false; });
  r.pose({ hip: V3(0, -0.68, -0.12), neck: V3(0, -0.2, -0.12), hands: [V3(0.17, -0.6, 0.2), V3(-0.17, -0.6, 0.2)], feet: [V3(0.12, -1.06, 0.42), V3(-0.12, -1.06, 0.42)], kneeOut: 0.06, headPitch: 0 });
  const g = new THREE.Group(); g.add(r.group); return g; }
function paxTick(dt) { if (!PAX.size) return; const now = performance.now();
  for (const [id, p] of PAX) { const info = net.players.get(id);
    if (!net.on || mode !== 'drive' || !info || info.ride !== p.g || now - p.t > 4000) { paxDrop(id); continue; }
    const car = p.g === net.id ? W.car : (REM.get(p.g) || {}).car; if (!car || !car.root.parent) { if (p.fig) p.fig.visible = false; continue; }
    if (!p.fig) p.fig = paxFigure(id); if (p.fig.parent !== car.root) car.root.add(p.fig);
    const k = 1 - Math.exp(-dt * 8), ox = p.cx, oz = p.cz; p.cx += (p.x - p.cx) * k; p.cz += (p.z - p.cz) * k; const mv = Math.hypot(p.cx - ox, p.cz - oz);
    const want = p.a ? 0 : mv > dt * 0.15 ? Math.atan2(p.cx - ox, p.cz - oz) : p.face; let df = want - p.face; df = Math.atan2(Math.sin(df), Math.cos(df)); p.face += df * Math.min(1, dt * 8);
    p.fig.visible = true; p.fig.position.set(p.cx, p.y, p.cz); p.fig.rotation.y = p.face; } }
function rideCamera(snap, dt) { // passengers see from inside the vehicle: a seat beside the driver, free to look round and walk about the cabin
  const rm = REM.get(W.ride.target); if (!rm || !rm.car || !rm.car.root.parent) return false; const car = rm.car, cam = W.cam; if (!W.ride.seat || W.ride.seatCar !== car) { W.ride.seat = rideSeat(car, W.ride.si || 0); W.ride.seatCar = car; }
  const S0 = W.ride.seat, kb = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0), jx = touch.jx || kb('KeyD', 'KeyA') || kb('ArrowRight', 'ArrowLeft'), jy = touch.jy || kb('KeyW', 'KeyS') || kb('ArrowUp', 'ArrowDown'); if (Math.abs(jx) + Math.abs(jy) > 0.05) { const ly = W.look.yaw; const fx = Math.sin(ly), fz = Math.cos(ly), rx = -Math.cos(ly), rz = Math.sin(ly); const sp = 1.5 * dt;
    S0.p.x = clamp(S0.p.x + (fx * jy + rx * jx) * sp, S0.box.x0, S0.box.x1); S0.p.z = clamp(S0.p.z + (fz * jy + rz * jx) * sp, S0.box.z0, S0.box.z1);
    const D = S0.drv; if (D && Math.abs(S0.p.x - D.x) < 0.5 && S0.p.z > D.z - 0.55) S0.p.x = D.x + Math.sign(S0.home.x - D.x || -1) * 0.5; /* the driver's seat is taken */
    for (const q of PAX.values()) { if (q.g !== W.ride.target || !q.fig) continue; const dx = S0.p.x - q.cx, dz = S0.p.z - q.cz, dd = Math.hypot(dx, dz); if (dd < 0.5) { const k = 0.5 - dd; if (dd > 1e-3) { S0.p.x += dx / dd * k; S0.p.z += dz / dd * k; } else S0.p.x += k; } } /* nobody walks through another passenger */
    S0.p.x = clamp(S0.p.x, S0.box.x0, S0.box.x1); S0.p.z = clamp(S0.p.z, S0.box.z0, S0.box.z1); }
  tmpV.copy(S0.p); car.root.localToWorld(tmpV); cam.position.copy(tmpV); car.root.getWorldQuaternion(tmpQ); if (cam.up.y < 0.999) cam.up.set(0, 1, 0);
  lookE.set(-0.07 + W.look.pitch * 0.8, Math.PI + W.look.yaw, 0, 'YXZ'); cam.quaternion.copy(tmpQ).multiply(tmpQ2.setFromEuler(lookE));
  if (Math.abs(cam.fov - 74) > 0.05 || cam.near !== 0.02) { cam.fov = 74; cam.near = 0.02; cam.updateProjectionMatrix(); } return true; }
let freeRadarAcc = 0, freeRadarOn = false;
function freeRadarTick(dt) { // free rooms get the same side radar as tag: where every friend is around me
  const want = net.on && !W.race && !W.tag && !W.spec && mode === 'drive'; const el = $('rMap');
  if (!want) { if (freeRadarOn) { freeRadarOn = false; if (!W.race && !W.tag) el.classList.add('hidden'); } return; }
  if (!freeRadarOn) { freeRadarOn = true; el.classList.remove('hidden'); freeRadarAcc = 1; }
  freeRadarAcc += dt; if (freeRadarAcc > 0.1) { freeRadarAcc = 0; drawRadar(); } }
function netTick(dt) {
  if (!net.on || W.spec || W.ride) return; /* a passenger's own car is parked and hidden */ netAcc += dt; if (netAcc >= 1 / 15) { netAcc = 0; net.send('st', { s: packState() }); }
  pingAcc += dt; if (pingAcc > 2) { pingAcc = 0; net.pingHost(); renderNetChip(); }
}
function renderNetChip() { const el = $('netChip'); if (!net.on || mode !== 'drive' || W.race || W.tag) { el.classList.add('hidden'); return; } el.classList.remove('hidden'); el.innerHTML = `${ICO.people} ${net.players.size}명 · 방 ${net.code}`; }
// ------------------------------------------------------------------ coins
const COIN_SVG = '<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#f2a516"/><circle cx="12" cy="12" r="9" fill="#ffc83d"/><circle cx="12" cy="12" r="6.6" fill="none" stroke="#d98e0c" stroke-width="1.4"/><path d="M12 7.6l1.3 2.7 3 .4-2.2 2 .6 3-2.7-1.5-2.7 1.5.6-3-2.2-2 3-.4z" fill="#fff4c9"/></svg>';
let coinSaveT = 0;
function renderCoins(pop) { const t = Math.floor(S.coins).toLocaleString(); for (const id of ['hmCoin', 'gCoin', 'lCoin', 'hCoin']) { const el = $(id); if (!el) continue; const sp = el.querySelector('span'); if (sp.textContent !== t) sp.textContent = t; if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } } }
function addCoins() { }
function addCoinsOld(n, why) { if (!n) return; S.coins = Math.max(0, Math.floor(S.coins + n)); renderCoins(n >= 20); if (why) toast(`+${n} 코인 · ${why}`, 1500); if (n >= 20 || performance.now() - coinSaveT > 8000) { coinSaveT = performance.now(); save(); } }
function coinTick() { }
function coinTickOld(dt) { if (W.hold) return; const v = W.veh; W.coinAcc = (W.coinAcc || 0) + Math.min(v.speed || 0, 120) * dt; if (W.coinAcc >= 10) { const n = Math.floor(W.coinAcc / 10); W.coinAcc -= n * 10; addCoins(n); } }
addEventListener('visibilitychange', () => { if (document.hidden) save(); });
// ------------------------------------------------------------------ home / garage / shop
function renderHome() { $('hmNameT').textContent = S.netName; $('hmCar').textContent = curSpec().name; renderCoins(); }
function goHome() { GCTX = 'single'; shopId = null; $('resSheet').classList.add('hidden'); show('home'); garageCar(); renderHome(); }
function openGarage(ctx) {
  GCTX = ctx; if (ctx === 'shop') shopId = (ALL.slice().sort((a, b) => price(a) - price(b)).find(c => !owns(c.id)) || curSpec()).id; else shopId = null;
  if (ctx === 'lobby' && COMP(net.room) && !raceOK(curSpec())) { S.carId = ALL.find(c => owns(c.id) && raceOK(c)).id; save(); }
  $('gTitle').textContent = ctx === 'shop' ? '상점' : ctx === 'lobby' ? '대결할 차 고르기' : '차고'; $('garage').classList.toggle('shop', ctx === 'shop');
  renderCats(); renderPick(); show('garage'); garageCar(); gGoUI();
}
function gGoUI() {
  const b = $('gGo'); const sp = viewSpec(); b.className = 'primary';
  if (!owns(sp.id)) { b.innerHTML = COIN_SVG + price(sp).toLocaleString() + ' 구매'; b.classList.add(S.coins >= price(sp) ? 'buy' : 'poor'); }
  else if (GCTX === 'shop') b.innerHTML = sp.id === S.carId ? '내 차 ✓' : '이 차 타기';
  else b.textContent = GCTX === 'lobby' ? '대기실로' : '맵 선택';
}
function gPriceUI(sp) { const el = $('gPrice'); if (GCTX !== 'shop' && owns(sp.id)) { el.classList.add('hidden'); gGoUI(); return; } el.classList.remove('hidden'); el.innerHTML = owns(sp.id) ? '<span style="color:#3ddc84">보유 중</span>' : COIN_SVG + price(sp).toLocaleString(); gGoUI(); }
let buySpec = null;
function openBuy(sp) { buySpec = sp; $('buyArt').innerHTML = `${iconSvg(sp).replace('<svg ', '<svg class="v" ')}<div><b>${sp.name}</b><span class="price">${COIN_SVG}${price(sp).toLocaleString()}</span></div>`; $('buyLeft').textContent = `사고 나면 코인 ${(S.coins - price(sp)).toLocaleString()}개가 남아요`; $('buySheet').classList.remove('hidden'); }
$('buyGo').onclick = () => { const sp = buySpec; if (!sp) return; $('buySheet').classList.add('hidden'); if (owns(sp.id) || S.coins < price(sp)) return; S.coins -= price(sp); S.owned.push(sp.id); S.carId = sp.id; if (GCTX !== 'shop') shopId = null; save(); net.updateMe(myInfo()); renderCoins(true); renderPick(); fillGarageUI(); toast(sp.name + ' 구매 완료!', 1800); if (audio.ctx) audio.bell && audio.bell(); };
for (const el of document.querySelectorAll('[data-close]')) el.addEventListener('click', () => el.closest('.modal').classList.add('hidden'));
for (const id of ['playSheet', 'mpSheet', 'nameSheet', 'buySheet']) $(id).addEventListener('click', e => { if (e.target === $(id)) $(id).classList.add('hidden'); });
$('hmPlay').onclick = () => { audioOn(); $('playSheet').classList.remove('hidden'); };
$('hmGarage').onclick = () => { audioOn(); openGarage('single'); };
$('hmSet').onclick = () => { syncSettings(); $('settings').classList.remove('hidden'); };
$('hmName').onclick = () => { $('nmName').value = S.netName; $('nameSheet').classList.remove('hidden'); setTimeout(() => $('nmName').focus(), 50); };
$('nmSave').onclick = () => { S.netName = ($('nmName').value.trim() || S.netName).slice(0, 12); save(); renderHome(); $('nameSheet').classList.add('hidden'); };
$('pSingle').onclick = () => { $('playSheet').classList.add('hidden'); GCTX = 'single'; shopId = null; show('mapsel'); garageCar(); renderCards(); }; // straight to the maps with the garage car
$('pMulti').onclick = () => { net.warm(); $('playSheet').classList.add('hidden'); mpView('mpMenu'); $('mpName').value = S.netName; $('mpSheet').classList.remove('hidden'); };
// ------------------------------------------------------------------ multi: create / join
const RACE_MAPS = MAPS.filter(m => m.race).map(m => m.id);
const NM = { mode: 'free', size: 2, time: 180, tod: 'day', map: null };
function mpView(v) { for (const id of ['mpMenu', 'mpNew', 'mpIn']) $(id).classList.toggle('hidden', id !== v); for (const id of ['nmStat', 'jStat']) $(id).textContent = ''; }
const mpName = () => { S.netName = ($('mpName').value.trim() || S.netName).slice(0, 12); save(); renderHome(); };
for (const el of document.querySelectorAll('[data-mpback]')) el.onclick = () => mpView('mpMenu');
$('mpCreate').onclick = () => { mpName(); mpView('mpNew'); renderNew(); };
$('mpJoin').onclick = () => { mpName(); mpView('mpIn'); $('jCode').value = ''; setTimeout(() => $('jCode').focus(), 60); };
function renderNew() {
  const maps = MAPS.filter(m => NM.mode === 'free' || !m.solo); /* free rooms may go to space; races and tag stay on the ground */ if (!NM.map || !maps.find(m => m.id === NM.map)) NM.map = maps[0].id; $('nmMaps').parentElement.classList.toggle('hidden', NM.mode === 'race');
  for (const [id, key] of [['nmMode', 'mode'], ['nmSize', 'size'], ['nmTime', 'time'], ['nmTod', 'tod']]) for (const b of $(id).children) b.setAttribute('aria-pressed', String(NM[key]) === b.dataset.v);
  $('nmTimeRow').classList.toggle('hidden', NM.mode !== 'tag'); $('nmSizeHint').textContent = NM.mode === 'race' ? '경기장에서 2바퀴 · 모두 들어오고 준비하면 출발해요' : NM.mode === 'tag' ? '룰렛으로 경찰 반, 도둑 반 · 홀수면 1명 관전' : '최대 인원 · 언제 들어와도 바로 같이 달려요';
  $('nmMaps').innerHTML = maps.map(m => `<button data-id="${m.id}" aria-pressed="${m.id === NM.map}"><svg viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice">${ART[m.id]}</svg><span>${m.name}</span></button>`).join('');
}
for (const [id, key] of [['nmMode', 'mode'], ['nmSize', 'size'], ['nmTime', 'time'], ['nmTod', 'tod']]) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; NM[key] = key === 'size' || key === 'time' ? +b.dataset.v : b.dataset.v; renderNew(); });
$('nmMaps').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; NM.map = b.dataset.id; renderNew(); });
$('jCode').addEventListener('input', () => { $('jCode').value = $('jCode').value.replace(/\D/g, '').slice(0, 4); });
$('jCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('jGo').click(); });
const busyMp = (on) => { for (const id of ['nmGo', 'jGo']) $(id).disabled = on; };
$('nmGo').onclick = async () => {
  busyMp(true); $('nmStat').textContent = '방을 만드는 중…';
  try { myReady = false; await net.create(myInfo()); const free = NM.mode === 'free'; net.setRoom({ mode: NM.mode, size: NM.size, laps: 1, time: NM.time, tod: NM.tod, map: NM.mode === 'race' ? 'stadium' : NM.map, state: free ? 'race' : 'lobby', starting: 0, round: free ? 1 : 0 }); enterLobby(); }
  catch (e) { $('nmStat').textContent = e.message; } busyMp(false);
};
$('jGo').onclick = async () => {
  busyMp(true); $('jStat').textContent = '방을 찾는 중…';
  try { myReady = false; await net.join($('jCode').value, myInfo()); const t0 = performance.now(); while (!net.room.state && net.on && performance.now() - t0 < 6000) await new Promise(r => setTimeout(r, 60)); if (!net.on) throw new Error(net.status || '방에 들어가지 못했어요'); enterLobby(); }
  catch (e) { $('jStat').textContent = e.message; } busyMp(false);
};
function enterLobby() {
  $('mpSheet').classList.add('hidden'); $('playSheet').classList.add('hidden'); GCTX = 'lobby'; shopId = null; W.lastRound = net.room.round;
  if (COMP(net.room) && !raceOK(curSpec())) { S.carId = ALL.find(c => owns(c.id) && raceOK(c)).id; save(); net.updateMe(myInfo()); toast('대결은 땅에서 달리는 차만 탈 수 있어서 ' + curSpec().name + '(으)로 골랐어요', 2600); }
  show('lobby'); garageCar(); renderLobby(); onRoom(net.room);
}
function leaveRoom() { net.leave(); for (const id of [...REM.keys()]) dropRemote(id); endRace(); myReady = false; clearInterval(lobbyCdT); clearTimeout(hostStartT); clearTimeout(hostGoT); clearTimeout(hostEndT); hostStartT = hostGoT = hostEndT = null; pendingGo = null; closeMenu(); detachLights(); $('resSheet').classList.add('hidden'); goHome(); }
// ------------------------------------------------------------------ lobby
const esc = (t) => String(t ?? '').replace(/[<>&"]/g, '');
function renderLobby() {
  if (!net.on) return; const R = net.room; const ps = [...net.players.values()]; const size = COMP(R) ? R.size || 2 : Math.max(R.size || 2, ps.length); const m = MAPS.find(x => x.id === R.map);
  $('lCode').textContent = net.code; $('lMeta').innerHTML = `<i class="hot">${MODE_NAME[R.mode] || '자유'}</i><i>${m ? m.name : ''}</i>${R.mode === 'tag' ? `<i>${Math.round((R.time || 180) / 60)}분</i>` : ''}<i>${{ day: '낮', sunset: '노을', night: '밤' }[R.tod] || '낮'}</i><i>${ps.length}/${R.size}명</i>`;
  let html = ''; for (let i = 0; i < size; i++) { const p = ps[i]; if (!p) { html += '<div class="slot empty"><span>친구를 기다리는 중…</span></div>'; continue; } const sp = ALL.find(c => c.id === p.car) || ALL[0]; const me = p.id === net.id;
    html += `<div class="slot${me ? ' me' : ''}"><div class="av" style="background:${TAGCOL[i % TAGCOL.length]}">${esc(p.name).slice(0, 1)}</div><div><b>${esc(p.name)}${me ? ' (나)' : ''}</b><small>${iconSvg(sp)}${esc(sp.name)}</small></div>${R.mode === 'free' ? `<span class="st${p.drv ? ' ok' : ''}">${p.drv ? '달리는 중' : '대기 중'}</span>` : `<span class="st${p.ready ? ' ok' : ''}">${p.ready ? '준비 완료' : '고르는 중'}</span>`}</div>`; }
  $('lSlots').innerHTML = html; $('lCarName').textContent = '차 바꾸기';
  const running = R.state === 'race' || R.state === 'loading'; const rb = $('lReady');
  if (R.mode === 'free') { rb.textContent = '출발하기'; rb.classList.add('on'); }
  else if (running) { rb.textContent = '진행 중… 잠시만'; rb.classList.remove('on'); }
  else { rb.textContent = myReady ? '준비 완료 ✓' : '준비하기'; rb.classList.toggle('on', myReady); }
  const st = $('lStat'); if (R.starting && R.state === 'lobby') return;
  st.textContent = R.mode === 'free' ? '누르면 바로 출발해요 · 친구는 언제든 들어와서 같이 달려요' : running ? ( R.mode === 'tag' ? '친구들이 술래잡기 중이에요 · 끝나면 다음 판에 같이 해요' : '친구들이 대결 중이에요 · 끝나면 다음 판에 같이 해요')
    : COMP(R) && ps.length < R.size ? `${R.size - ps.length}명 더 들어와야 해요 · 방 번호 ${net.code}를 알려 주세요` : ps.every(p => p.ready) ? '곧 출발해요!' : '모두 준비하면 출발해요';
}
$('lReady').onclick = () => { const R = net.room; if (R.mode === 'free') { if (building) return; W.lastRound = R.round; startDrive(); return; } if (R.state !== 'lobby') return; myReady = !myReady; net.updateMe(myInfo()); renderLobby(); hostEval(); };
$('lCar').onclick = () => { if (myReady) { myReady = false; net.updateMe(myInfo()); } openGarage('lobby'); };
$('lBack').onclick = () => leaveRoom();
// ------------------------------------------------------------------ race
const COMP = (R) => !!R && (R.mode === 'race' || R.mode === 'tag');
const MODE_NAME = { free: '자유', race: '대결', tag: '술래잡기' };
const RACE_LEN = 1600; // medium course: about a minute or two of driving
const fmtKo = (t) => { if (t == null || !isFinite(t)) return '-'; if (t < 60) return t.toFixed(2) + '초'; if (t < 3600) { const m = Math.floor(t / 60); return `${m}분 ${(t - m * 60).toFixed(2).padStart(5, '0')}초`; } const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60); return `${h}시간 ${m}분 ${Math.floor(t % 60)}초`; };
const fmtDist = (m) => m >= 1000 ? (m / 1000).toFixed(1) + 'km' : Math.max(0, Math.round(m)) + 'm';
function showBig(text, cls, ms) { const el = $('cdown'), b = el.firstElementChild; clearTimeout(showBig.t); el.classList.remove('hidden'); b.textContent = text; b.className = cls || ''; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; showBig.t = setTimeout(() => el.classList.add('hidden'), ms || 1300); }
async function prebuildRemotes() { for (const rm of REM.values()) if (rm.want && !rm.car) { rm.car = buildAny(rm.spec, { paint: rm.paint, interior: !!rm.withInt }); rm.car.root.traverse(o => { if (o.isMesh && !(o.material && o.material.transparent)) o.castShadow = true; }); rm.want = false; rm.car.root.position.set(0, -500, 0); W.scene.add(rm.car.root); await nextFrame(); } }
function newRace(R) {
  const T = W_TRACK(); const rc = { laps: 1, T, prog: 0, lastA: null, best: 0, fin: false, ftime: null, t0: 0, goAt: 0, placed: false, lastI: 0, sendAcc: 0, hudAcc: 0, mapAcc: 0, mm: null, done: false };
  if (T) { const n = T.S.length; const laps = W.map.raceLaps || 1; if (laps > 1) { rc.laps = laps; rc.goal = laps * T.len; rc.fI = T.sfI; } else { rc.goal = Math.min(RACE_LEN, T.len - 200); rc.fI = (T.sfI + Math.round(rc.goal / (T.len / n))) % n; } rc.deco = raceDeco(T, rc.fI, rc.laps); W.scene.add(rc.deco); }
  return rc;
}
// a strip lying across the road at sample i, draped over the ground
function roadStrip(T, i, depth, mat, extra) {
  const s = T.S[i], m = W.map, half = T.hw + (extra || 0.6); const g = new THREE.PlaneGeometry(1, 1, 14, 2); const pos = g.attributes.position;
  for (let k = 0; k < pos.count; k++) { const lat = pos.getX(k) * 2 * half, lon = pos.getY(k) * depth; const x = s.x + s.nx * lat + s.tx * lon, z = s.z + s.nz * lat + s.tz * lon; pos.setXYZ(k, x, m.height(x, z) + 0.07, z); }
  g.computeVertexNormals(); const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 2; return mesh;
}
function checkerTex(c1, c2) { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 16; const g = cv.getContext('2d'); for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? c2 : c1; g.fillRect(x * 8, y * 8, 8, 8); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; }
function raceDeco(T, fI, laps = 1) {
  const grp = new THREE.Group(); grp.name = 'raceDeco'; grp.userData.flags = []; if (laps > 1) return grp; // lapped tracks have their own start/finish gantry
  const lineMat = (o) => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...o });
  grp.add(roadStrip(T, fI, 3.2, lineMat({ color: 0x1fe06a }))); // green finish line
  grp.add(roadStrip(T, T.sfI, 1.2, lineMat({ map: checkerTex('#ffffff', '#16181c') }))); // start line
  // flags beside the finish line, well off the road so nobody hits them
  const s = T.S[fI], pole = new THREE.CylinderGeometry(0.07, 0.07, 4.4, 8), poleMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 0.6, roughness: 0.35 });
  const flagMat = new THREE.MeshBasicMaterial({ map: checkerTex('#1fe06a', '#ffffff'), side: THREE.DoubleSide }); const flagGeo = new THREE.PlaneGeometry(1.5, 0.95, 6, 1); flagGeo.translate(0.75, 0, 0);
  for (const side of [-1, 1]) for (const along of [-1.6, 1.6]) {
    const lat = side * (T.hw + 3.2); const x = s.x + s.nx * lat + s.tx * along, z = s.z + s.nz * lat + s.tz * along; const y = W.map.height(x, z);
    const p = new THREE.Mesh(pole, poleMat); p.position.set(x, y + 2.2, z); p.castShadow = true; grp.add(p);
    const f = new THREE.Mesh(flagGeo, flagMat); f.position.set(x, y + 3.9, z); f.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI / 2 * side; grp.add(f); grp.userData.flags.push({ f, base: f.rotation.y, ph: Math.random() * 6 });
  }
  return grp;
}
function W_TRACK() { const tr = W.map.track || W.map.race; if (!tr) return null; const P = tr.P; const S0 = P.S; return { P, S: S0, sfI: tr.sfI || 0, len: P.len, hw: tr.hw || 5 }; }
function racePlace() {
  const rc = W.race, T = rc.T, v = W.veh, m = W.map; const n = T.S.length; let i, lat = 0;
  if (!rc.placed) { rc.placed = true; const k = Math.max(0, (net.room.grid || []).indexOf(net.id)); const row = Math.floor(k / 2), col = k % 2; const back = 10 + row * 10; i = (T.sfI - Math.round(back / (T.len / n)) + n * 4) % n; lat = (col ? -1 : 1) * Math.min(T.hw * 0.48, 3); rc.prog = -back; rc.lastI = i; }
  else { i = rc.lastI; }
  const s = T.S[i]; const x = s.x + s.nx * lat, z = s.z + s.nz * lat, yaw = Math.atan2(s.tx, s.tz);
  v.reset(x, m.height(x, z), z, yaw); if (net.on) net.send('rep'); W.camYaw = yaw; W.car.repair(); skids.clear(); smoke.clear(); sparks.clear(); W.lap = null; $('lap').classList.add('hidden'); placeCamera(true); return true;
}
function raceUpdate(dt) {
  const rc = W.race; if (!rc || !rc.T) return; const T = rc.T, v = W.veh; const n = T.S.length;
  // progress along the closed track, unwrapped so laps count only when driven the right way round
  const nr = T.P.nearest(v.x, v.z, 2); if (nr && nr.dist < T.hw + 14) { const i = nr.i; const a = ((T.S[i].d - T.S[T.sfI].d) % T.len + T.len) % T.len; if (rc.lastA !== null) { let d = a - rc.lastA; if (d > T.len / 2) d -= T.len; if (d < -T.len / 2) d += T.len; if (Math.abs(d) < 40) rc.prog += d; } rc.lastA = a; if (nr.dist < T.hw + 2) rc.lastI = i; }
  const lapNow = 1;
  if (!rc.fin && rc.t0 && rc.prog >= rc.goal) { rc.fin = true; rc.ftime = (performance.now() - rc.t0) / 1000; net.send('fin', { ft: rc.ftime, p: rc.prog }); RP.set(net.id, { p: rc.prog, f: rc.ftime }); if (net.host) hostFin(net.id, rc.ftime); W.finStop = true; showBig('끝!', 'go', 1300); crowdBoo(1); clearTimeout(rc.liveT0); rc.liveT0 = setTimeout(showLiveRes, 1300); }
  if (rc.deco) { const tt = W.time; for (const fl of rc.deco.userData.flags) fl.f.rotation.y = fl.base + Math.sin(tt * 3.1 + fl.ph) * 0.18; }
  rc.sendAcc += dt; if (rc.sendAcc > 0.25) { rc.sendAcc = 0; net.send('rp', { p: Math.round(rc.prog * 10) / 10, f: rc.ftime }); if (net.host) PROG.set(net.id, rc.prog); }
  rc.hudAcc += dt; if (rc.hudAcc > 0.15) { rc.hudAcc = 0; raceHud(rc, lapNow); }
  rc.mapAcc += dt; if (rc.mapAcc > 0.1) { rc.mapAcc = 0; drawRaceMap(rc); }
}
function standings(rc) {
  const rows = [...net.players.values()].map(p => { const me = p.id === net.id; const r = me ? { p: rc.prog, f: rc.ftime } : RP.get(p.id) || { p: -1e9, f: null }; return { id: p.id, name: p.name, me, p: r.p, f: r.f ?? null }; });
  rows.sort((a, b) => (a.f === null) - (b.f === null) || (a.f !== null ? a.f - b.f : b.p - a.p)); return rows;
}
function raceHud(rc, lapNow) {
  const hudEl = $('raceHud'); if (hudEl.classList.contains('hidden')) { hudEl.classList.remove('hidden'); $('rMap').classList.remove('hidden'); renderNetChip(); }
  const rows = standings(rc); const pos = rows.findIndex(r => r.me) + 1; if (rc.t0 && !rc.fin && rc.lastPos && pos && pos < rc.lastPos) crowdBoo(0.45); rc.lastPos = pos; $('rPos').textContent = pos || '-'; $('rOf').textContent = '/' + rows.length + '등';
  $('rLap').textContent = rc.fin ? '완주!' : rc.laps > 1 ? `${clamp(Math.floor(Math.max(0, rc.prog) / rc.T.len) + 1, 1, rc.laps)}/${rc.laps}바퀴 · 남은 ${fmtDist(rc.goal - Math.max(0, rc.prog))}` : `결승까지 ${fmtDist(rc.goal - Math.max(0, rc.prog))}`; const t = rc.fin ? rc.ftime : rc.t0 ? (performance.now() - rc.t0) / 1000 : 0; $('rTime').textContent = fmt(t).slice(0, -2);
  const html = rows.map((r, i) => `<li class="${r.me ? 'me' : ''}${r.f !== null ? ' fin' : ''}"><b>${i + 1}</b><i style="background:${colorOf(r.id)}"></i>${esc(r.name)}</li>`).join(''); if (html !== rc.lh) { rc.lh = html; $('rList').innerHTML = html; }
}
function drawRaceMap(rc) {
  const c = $('rMap'), g = c.getContext('2d'); const T = rc.T; const W2 = c.width;
  if (!rc.mm) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of T.S) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); } const k = (W2 - 36) / Math.max(x1 - x0, z1 - z0); const ox = (W2 - (x1 - x0) * k) / 2 - x0 * k, oz = (W2 - (z1 - z0) * k) / 2 - z0 * k; const path = new Path2D(); T.S.forEach((s, i) => { const X = s.x * k + ox, Y = s.z * k + oz; i ? path.lineTo(X, Y) : path.moveTo(X, Y); }); path.closePath(); const seg = new Path2D(); const n = T.S.length, cnt = rc.laps > 1 ? n : ((rc.fI - T.sfI) % n + n) % n; for (let j = 0; j <= cnt; j++) { const s = T.S[(T.sfI + j) % n]; const X = s.x * k + ox, Y = s.z * k + oz; j ? seg.lineTo(X, Y) : seg.moveTo(X, Y); } rc.mm = { k, ox, oz, path, seg }; }
  const M = rc.mm; g.clearRect(0, 0, W2, W2); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 6; g.stroke(M.path); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 12; g.stroke(M.seg); g.strokeStyle = '#3a3f48'; g.lineWidth = 7; g.stroke(M.seg);
  const mark = (s, col) => { g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(s.x * M.k + M.ox - s.nx * 9, s.z * M.k + M.oz - s.nz * 9); g.lineTo(s.x * M.k + M.ox + s.nx * 9, s.z * M.k + M.oz + s.nz * 9); g.stroke(); };
  mark(T.S[T.sfI], '#fff'); if (rc.fI != null) mark(T.S[rc.fI], '#1fe06a');
  for (const rm of REM.values()) { if (!rm.car || !rm.car.root.parent) continue; const p = rm.car.root.position; g.fillStyle = colorOf(rm.id); g.beginPath(); g.arc(p.x * M.k + M.ox, p.z * M.k + M.oz, 7, 0, 6.283); g.fill(); g.strokeStyle = '#0b0c0f'; g.lineWidth = 2; g.stroke(); }
  const v = W.veh; const X = v.x * M.k + M.ox, Y = v.z * M.k + M.oz; g.save(); g.translate(X, Y); g.rotate(-v.yaw + Math.PI); g.fillStyle = '#fff'; g.strokeStyle = colorOf(net.id); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 11); g.lineTo(8, -8); g.lineTo(0, -4); g.lineTo(-8, -8); g.closePath(); g.fill(); g.stroke(); g.restore();
}
const REWARD = [800, 500, 350, 250, 200, 150];
function resRow(r, i, me, tm, sub) { const sp = ALL.find(c => c.id === r.car); return `<li class="${me ? 'me' : ''}"><span class="rk">${i}</span><div>${esc(r.name)}${me ? ' (나)' : ''}<small>${sub || (sp ? esc(sp.name) : '')}</small></div><span class="tm">${tm}</span></li>`; }
function showLiveRes() { // after crossing the line: standings so far, refreshed until everyone is in
  const rc = W.race; if (!rc || rc.done || mode !== 'drive') return; const rows = standings(rc); const me = rows.findIndex(r => r.me);
  $('resTitle').innerHTML = me === 0 ? ICO.trophy + ' 1등!' : `${me + 1}등!`;
  $('resList').innerHTML = rows.map((r, i) => { const p = net.players.get(r.id); return resRow({ name: r.name, car: p && p.car }, r.f !== null ? i + 1 : '-', r.me, r.f !== null ? fmtKo(r.f) : '달리는 중…'); }).join('');
  $('resCoin').innerHTML = ''; $('resSheet').classList.remove('hidden'); clearTimeout(rc.liveT); rc.liveT = setTimeout(showLiveRes, 500);
}
function onRes(list) {
  const rc = W.race; const sawEnd = !!(rc && rc.fin); if (rc) { rc.done = true; clearTimeout(rc.liveT); clearTimeout(rc.liveT0); } if (W.tag) W.tag.done = true;
  W.finStop = true; W.siren = false; $('rWait').classList.add('hidden'); exitSpec(); if (W.car) W.car.root.visible = true; restoreTagCar(); myReady = false; net.updateMe(myInfo());
  const me = list.findIndex(r => r.id === net.id); const tag = list.some(r => r.role);
  if (tag) {
    const mine = me >= 0 ? list[me] : null; const w = (list[0] && list[0].w) || 'thieves'; const team = (r) => r.role === 'cop' ? 'cops' : r.role === 'spec' ? null : 'thieves';
    $('resTitle').innerHTML = !mine || mine.role === 'spec' ? (w === 'cops' ? '경찰 팀 승리!' : '도둑 팀 승리!') : team(mine) === w ? (w === 'cops' ? ICO.trophy + ' 경찰 팀이 이겼어요!' : ICO.trophy + ' 도둑 팀이 이겼어요!') : (w === 'cops' ? '다 잡혔어요' : '시간 안에 못 잡았어요');
    $('resList').innerHTML = list.map((r, i) => { const n = r.n ? ` · ${r.n}명 잡음` : ''; const sub = r.role === 'cop' ? '경찰' + n : r.role === 'alive' ? '도둑 · 끝까지 도망침' : r.role === 'caught' ? '도둑 · 잡힘' : '관전'; const win = team(r) === w; return resRow(r, i + 1, r.id === net.id, r.role === 'cop' ? (win ? ICO.trophy + ICO.cop : ICO.cop) : r.role === 'alive' ? (win ? ICO.trophy + ICO.thief : ICO.thief) : r.role === 'caught' ? fmtKo(r.t) : ICO.spec, sub); }).join('');
  } else {
    const fin = me >= 0 && list[me].t !== null;
    $('resTitle').innerHTML = me < 0 ? '대결 끝!' : !fin ? '완주하지 못했어요' : me === 0 ? ICO.trophy + ' 1등!' : `${me + 1}등!`;
    $('resList').innerHTML = list.map((r, i) => resRow(r, i + 1, r.id === net.id, r.t !== null ? fmtKo(r.t) : '완주 못함')).join('');
  }
  $('resCoin').innerHTML = '';
  if (mode === 'drive') { if (!sawEnd) showBig('끝!', 'go', 1300); setTimeout(() => { if (mode === 'drive') $('resSheet').classList.remove('hidden'); }, sawEnd ? 0 : 1300); if (audio.ctx && me === 0) audio.bell && audio.bell(); } else renderLobby();
}
function restoreTagCar() { if (W.tagPrev) { S.carId = W.tagPrev; W.tagPrev = null; save(); } }
$('resLobby').onclick = () => { $('resSheet').classList.add('hidden'); endRace(); closeMenu(); detachLights(); GCTX = 'lobby'; show('lobby'); garageCar(); renderLobby(); };
$('resHome').onclick = () => leaveRoom();
function endRace() {
  const rc = W.race; if (rc) { clearTimeout(rc.liveT); clearTimeout(rc.liveT0); if (rc.deco) { W.scene.remove(rc.deco); rc.deco.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); } }
  if (W.tag) clearTagFx(); exitSpec(); hideRoulette(); W.race = null; W.tag = null; W.hold = false; W.finStop = false; restoreTagCar(); for (const id of ['raceHud', 'rMap', 'cdown', 'rWait']) $(id).classList.add('hidden'); RP.clear();
}
// ------------------------------------------------------------------ tag (술래잡기): the first tagger drives the police car; whoever is caught becomes a tagger too
function newTag(R) { return { specN: 0, t0: 0, gt: 0, end: R.time || 180, releaseAt: 0, hudAcc: 0, mapAcc: 0, caughtShown: false, done: false, endSent: false, fx: new Map(), lh: '' }; }
// teams: half the players are police, the same number are thieves; with an odd count one player watches
const tagCops = () => net.room.cops || net.room.it || [];
const tagSpecs = () => net.room.spec || [];
const tagCaught = () => net.room.caught || {};
const tagOut = (id) => tagSpecs().includes(id) || tagCaught()[id] != null; // watching (not driving)
const tagIt = tagCops;
const carRadius = (d) => d ? (d.L / 2 + d.W / 2) / 2 + 0.7 : 2.4;
function rollTeams(ids) {
  const a = [...ids]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const nc = Math.floor(a.length / 2); return { id: Math.random().toString(36).slice(2, 8), cops: a.slice(0, nc), thieves: a.slice(nc, nc * 2), spec: a.slice(nc * 2) };
}
function remoteNow(rm) { const B = rm.buf; if (!B.length || rm.off === null) return null; const s = B[B.length - 1]; const age = clamp((performance.now() - rm.off - s[0]) / 1000, 0, 0.3); return { x: s[1] + s[8] * age, z: s[3] + s[10] * age }; }
function tagUpdate(dt) {
  const tg = W.tag; if (!tg || tg.done) return; const R = net.room, now = performance.now(), cops = tagCops(), caught = tagCaught(); if (tg.t0) tg.gt += dt;
  if (tg.releaseAt) { if (tg.gt >= 5) { tg.releaseAt = 0; if (!W.spec) W.hold = false; $('rWait').classList.add('hidden'); } else { const el = $('rWait'), t = `${ICO.cop} 경찰은 ${Math.max(1, Math.ceil(5 - tg.gt))}초 뒤에 출발해요`; el.classList.remove('hidden'); if (el.dataset.h !== t) { el.dataset.h = t; el.innerHTML = t; } } }
  if (caught[net.id] != null && !tg.caughtShown) { tg.caughtShown = true; showBig('잡혔다!', 'caught', 1200); W.siren = false; W.hold = true; crowdBoo(0.7); setTimeout(() => { if (W.tag && !W.tag.done) enterSpec('caught'); }, 1300); }
  if (net.host && tg.t0 && R.state === 'race' && !tg.endSent) { // the room's creator referees catches and the clock
    const el = (now - tg.t0) / 1000; const ids = [...net.players.keys()]; const copsIn = cops.filter(x => ids.includes(x)); const runners = ids.filter(x => !cops.includes(x) && !tagOut(x));
    if (!copsIn.length || !runners.length || el >= tg.end) { hostTagFinish(el); return; }
    if (tg.gt > 5) {
      const pos = new Map(); if (!tagOut(net.id)) pos.set(net.id, { x: W.veh.x, z: W.veh.z, r: carRadius(W.car.dims) });
      for (const rm of REM.values()) { if (!rm.car || tagOut(rm.id)) continue; const p = remoteNow(rm); if (p) pos.set(rm.id, { x: p.x, z: p.z, r: carRadius(rm.car.dims) }); }
      let hit = null;
      for (const a of copsIn) { const A = pos.get(a); if (!A) continue; for (const b of runners) { const B = pos.get(b); if (B && Math.hypot(A.x - B.x, A.z - B.z) < A.r + B.r) { hit = [b, a]; break; } } if (hit) break; }
      if (hit) setRoom({ caught: { ...(R.caught || {}), [hit[0]]: +el.toFixed(2) }, by: { ...(R.by || {}), [hit[0]]: hit[1] } });
    }
  }
  if (tg.nCaught !== Object.keys(caught).length) { if (tg.nCaught != null && caught[net.id] == null) crowdBoo(0.6); tg.nCaught = Object.keys(caught).length; tg.lh = ''; }
  tagFx(); tg.hudAcc += dt; if (tg.hudAcc > 0.2) { tg.hudAcc = 0; tagHud(); } tg.mapAcc += dt; if (tg.mapAcc > 0.1) { tg.mapAcc = 0; drawRadar(); }
}
function hostTagFinish(el) {
  const tg = W.tag; if (!net.host || !tg || tg.endSent) return; tg.endSent = true; const R = net.room; const lim = Math.min(el, R.time || 180); const by = R.by || {}, caught = R.caught || {}, cops = tagCops(), specs = tagSpecs();
  const cnt = (id) => Object.values(by).filter(x => x === id).length; const ids = [...net.players.keys()];
  const w = ids.some(id => !cops.includes(id) && !specs.includes(id) && caught[id] == null) ? 'thieves' : 'cops';
  const list = [...net.players.values()].map(p => { const role = cops.includes(p.id) ? 'cop' : specs.includes(p.id) ? 'spec' : caught[p.id] != null ? 'caught' : 'alive'; return { id: p.id, name: p.name, car: p.car, role, w, t: role === 'caught' ? caught[p.id] : role === 'alive' ? +lim.toFixed(2) : 0, n: cnt(p.id) }; });
  const rk = w === 'thieves' ? { alive: 0, caught: 1, cop: 2, spec: 3 } : { cop: 0, alive: 1, caught: 2, spec: 3 }; list.sort((a, b) => rk[a.role] - rk[b.role] || b.n - a.n || b.t - a.t);
  net.send('res', { list }); setRoom({ state: 'lobby', starting: 0, roll: null }); onRes(list);
}
function tagHud() {
  const hudEl = $('raceHud'); if (hudEl.classList.contains('hidden')) { hudEl.classList.remove('hidden'); $('rMap').classList.remove('hidden'); renderNetChip(); }
  const tg = W.tag, cops = tagCops(), caught = tagCaught(), specs = tagSpecs(); const ps = [...net.players.values()]; const alive = ps.filter(p => !cops.includes(p.id) && !specs.includes(p.id) && caught[p.id] == null).length;
  if (W.spec && ++tg.specN % 5 === 0) renderSpec(); $('rPos').textContent = alive; $('rOf').textContent = '명 남음'; { const lh = W.spec ? ICO.spec + ' 관전 중' : cops.includes(net.id) ? ICO.cop + ' 경찰! 도둑을 잡아요' : ICO.thief + ' 도둑! 도망가요'; const le = $('rLap'); if (le.dataset.h !== lh || !le.firstElementChild) { le.dataset.h = lh; le.innerHTML = lh; } }
  const left = tg.t0 ? Math.max(0, tg.end - (performance.now() - tg.t0) / 1000) : tg.end; $('rTime').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const html = ps.map(p => { const c = cops.includes(p.id), sp = specs.includes(p.id), out = caught[p.id] != null; return `<li class="${p.id === net.id ? 'me' : ''}${c ? ' it' : ''}${out ? ' out' : ''}">${c ? ICO.cop : sp ? ICO.spec : out ? ICO.lock : ICO.thief}<i style="background:${colorOf(p.id)}"></i>${esc(p.name)}</li>`; }).join(''); if (html !== tg.lh) { tg.lh = html; $('rList').innerHTML = html; }
}
function makeBeacon() { const g = new THREE.Group(); const box = new THREE.BoxGeometry(0.42, 0.16, 0.26); const r = new THREE.MeshBasicMaterial({ color: 0xff2020 }), b = new THREE.MeshBasicMaterial({ color: 0x2a6bff }); const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.3), new THREE.MeshBasicMaterial({ color: 0x111111 })); const mr = new THREE.Mesh(box, r), mb = new THREE.Mesh(box, b); mr.position.set(-0.26, 0.11, 0); mb.position.set(0.26, 0.11, 0); g.add(base, mr, mb); g.userData = { r, b }; return g; }
function dropBeacon(fx) { if (fx.g.parent) fx.g.parent.remove(fx.g); fx.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
function tagFx() { // flashing roof lights on any police player whose car has no light bar of its own
  const tg = W.tag; const want = new Map(); for (const id of tagCops()) { const car = id === net.id ? W.car : (REM.get(id) || {}).car; if (car && !(car.special && car.special.lightbar)) want.set(id, car); }
  for (const [id, fx] of tg.fx) if (want.get(id) !== fx.car) { dropBeacon(fx); tg.fx.delete(id); }
  for (const [id, car] of want) if (!tg.fx.has(id)) { const g = makeBeacon(); g.position.set(0, (car.dims.H || 1.4) + 0.02, 0); car.root.add(g); tg.fx.set(id, { car, g }); }
  const ph = (performance.now() / 1000) % 0.6 < 0.3; for (const fx of tg.fx.values()) { fx.g.userData.r.color.setHex(ph ? 0xff2020 : 0x3a0000); fx.g.userData.b.color.setHex(ph ? 0x001033 : 0x2a6bff); }
}
function clearTagFx() { const tg = W.tag; if (!tg) return; for (const fx of tg.fx.values()) dropBeacon(fx); tg.fx.clear(); }
// ---- roulette: who is police (shown in the lobby to everyone before the round loads)
let rlT = null, rlShown = null, rlRoll = null, rlDone = false;
function showRoulette(roll) {
  clearTimeout(rlT); rlShown = roll.id; rlRoll = roll; rlDone = false; const ids = [...roll.cops, ...roll.thieves, ...roll.spec]; const nameOf = (id) => esc((net.players.get(id) || {}).name || '친구');
  const el = $('roulette'), box = $('rlChips'); $('rlTitle').textContent = '경찰 뽑는 중…'; $('rlRes').textContent = ''; el.classList.remove('done');
  box.innerHTML = ids.map(id => `<span class="rl-chip${id === net.id ? ' me' : ''}" data-id="${id}"><i style="background:${colorOf(id)}"></i>${nameOf(id)}</span>`).join(''); el.classList.remove('hidden');
  const chips = [...box.children]; let step = 0, delay = 60; const nc = roll.cops.length;
  const tick = () => {
    if (rlShown !== roll.id) return; step++;
    if (step < 18) { const pick = new Set(); while (pick.size < Math.min(nc, chips.length)) pick.add((Math.random() * chips.length) | 0); chips.forEach((c, i) => c.classList.toggle('hot', pick.has(i))); rlBeep(620 + step * 18, 0.05); delay *= 1.12; rlT = setTimeout(tick, delay); return; }
    revealRoulette();
  };
  rlT = setTimeout(tick, delay);
}
function revealRoulette() { // also called when the round starts loading, so the result is always shown
  if (!rlRoll || rlDone) return; clearTimeout(rlT); rlDone = true; const roll = rlRoll, el = $('roulette'); const chips = [...$('rlChips').children];
    for (const c of chips) { const id = c.dataset.id; c.classList.remove('hot'); const cop = roll.cops.includes(id), sp = roll.spec.includes(id); c.classList.add(cop ? 'cop' : sp ? 'spec' : 'thief'); c.insertAdjacentHTML('afterbegin', (cop ? ICO.cop : sp ? ICO.spec : ICO.thief) + ' '); }
    el.classList.add('done'); $('rlTitle').textContent = '결과!'; const me = roll.cops.includes(net.id) ? '나는 경찰이에요! 도둑을 잡아요' : roll.spec.includes(net.id) ? '나는 관전이에요 · 경찰이나 도둑 시점으로 볼 수 있어요' : '나는 도둑이에요! 도망가요';
    $('rlRes').textContent = me; rlBeep(1180, 0.5); rlT = setTimeout(hideRoulette, 6000);
}
function hideRoulette() { clearTimeout(rlT); rlShown = null; rlRoll = null; $('roulette').classList.add('hidden'); }
function rlBeep(f, len) { if (!audio.ctx) return; const c = audio.ctx, t = c.currentTime; const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(audio.fx || audio.master); o.start(t); o.stop(t + len + 0.05); }
// ---- watching: an odd player out, or a caught thief, follows a friend's car in 1st or 3rd person
function enterSpec(why) {
  if (W.spec || !W.tag) return; W.spec = { target: null, team: null, why, yaw: 0, fresh: true }; W.hold = true; W.siren = false; if (W.car) W.car.root.visible = false;
  if (audio.ctx && audio.engBus) audio.engBus.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.15);
  document.body.classList.add('specmode'); $('specBar').classList.remove('hidden'); if (!specPick('thief')) specPick('cop'); renderSpec();
}
function exitSpec() {
  if (!W.spec) return; W.spec = null; document.body.classList.remove('specmode'); $('specBar').classList.add('hidden'); if (W.car) W.car.root.visible = true;
  if (audio.ctx && audio.engBus) audio.engBus.gain.setTargetAtTime(1, audio.ctx.currentTime, 0.15);
}
function specList(team) { const cops = tagCops(); return [...net.players.keys()].filter(id => id !== net.id && !tagOut(id) && (team === 'cop') === cops.includes(id) && (REM.get(id) || {}).car); }
function specPick(team) { const sp = W.spec; if (!sp) return false; const L = specList(team); if (!L.length) return false; const i = sp.team === team ? L.indexOf(sp.target) : -1; sp.target = L[(i + 1) % L.length]; sp.team = team; sp.fresh = true; renderSpec(); return true; }
function renderSpec() {
  const sp = W.spec; if (!sp) return; const p = net.players.get(sp.target); $('specWho').textContent = p ? p.name : '…'; $('specRole').textContent = !p ? '볼 사람이 없어요' : sp.team === 'cop' ? '경찰 시점' : '도둑 시점';
  $('specCop').classList.toggle('on', sp.team === 'cop'); $('specThief').classList.toggle('on', sp.team === 'thief'); $('specCam').textContent = S.cam === 'first' ? '3인칭으로' : '1인칭으로';
  $('specCop').disabled = !specList('cop').length; $('specThief').disabled = !specList('thief').length;
}
$('specCop').onclick = () => specPick('cop'); $('specThief').onclick = () => specPick('thief'); $('specCam').onclick = () => { setCam(S.cam === 'first' ? 'third' : 'first'); if (W.spec) W.spec.fresh = true; renderSpec(); };
const specF = new THREE.Vector3();
function specCamera(snap, dt) {
  const sp = W.spec; let rm = sp.target && REM.get(sp.target); const ok = (r) => r && r.car && r.car.root.parent && !tagOut(r.id);
  if (!ok(rm)) { if (!(specPick(sp.team || 'thief') || specPick(sp.team === 'cop' ? 'thief' : 'cop'))) { renderSpec(); return false; } rm = REM.get(sp.target); if (!ok(rm)) return false; }
  if (sp.fresh) { snap = true; sp.fresh = false; }
  const root = rm.car.root, d = rm.car.dims, cam = W.cam, p = root.position; specF.set(0, 0, 1).applyQuaternion(root.quaternion); const yaw = Math.atan2(specF.x, specF.z);
  if (cam.up.y < 0.999) cam.up.set(0, 1, 0);
  if (S.cam === 'first') {
    tmpV.set(0, d.H * 0.86, d.L * 0.08); root.localToWorld(tmpV); cam.position.copy(tmpV); lookE.set(-0.07, Math.PI, 0, 'YXZ'); cam.quaternion.copy(root.quaternion).multiply(tmpQ2.setFromEuler(lookE));
    if (Math.abs(cam.fov - 72) > 0.05 || cam.near !== 0.05) { cam.fov = 72; cam.near = 0.05; cam.updateProjectionMatrix(); } return true;
  }
  sp.yaw = snap ? yaw : lerpAng(sp.yaw, yaw, 1 - Math.exp(-dt * 4)); const dist = Math.max(4.3, d.L * 1.32 + 2.2), hgt = d.H * 0.78 + 1.1;
  tmpV.set(p.x - Math.sin(sp.yaw) * dist, p.y + hgt, p.z - Math.cos(sp.yaw) * dist); tmpV.y = Math.max(tmpV.y, W.map.height(tmpV.x, tmpV.z) + 0.6); camClip(p.x, p.z, tmpV);
  if (snap) cam.position.copy(tmpV); else cam.position.lerp(tmpV, 1 - Math.exp(-dt * 8));
  tmpV2.set(p.x, p.y + d.H * 0.62, p.z); cam.lookAt(tmpV2); if (Math.abs(cam.fov - 62) > 0.05 || cam.near !== 0.1) { cam.fov = 62; cam.near = 0.1; cam.updateProjectionMatrix(); } return true;
}
function radarCenter() { const sp = W.spec || W.ride, rm = sp && sp.target && REM.get(sp.target); if (!rm || !rm.car || !rm.car.root.parent) return null; const r = rm.car.root; specF.set(0, 0, 1).applyQuaternion(r.quaternion); return { x: r.position.x, z: r.position.z, yaw: Math.atan2(specF.x, specF.z), id: rm.id }; }
function drawRadar() { // heading-up radar: where everyone is around me
  const sc = W.spec || W.ride ? radarCenter() : null; const meId = sc ? sc.id : net.id;
  const c = $('rMap'), g = c.getContext('2d'), W2 = c.width, R0 = W2 / 2 - 12, range = 220, v = sc || W.veh, cy = Math.cos(v.yaw ?? v.hdg ?? 0), sy = Math.sin(v.yaw ?? v.hdg ?? 0), it = W.tag ? tagIt() : [];
  g.clearRect(0, 0, W2, W2); g.fillStyle = 'rgba(10,12,16,.35)'; g.beginPath(); g.arc(W2 / 2, W2 / 2, R0 + 8, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; for (const k of [0.5, 1]) { g.beginPath(); g.arc(W2 / 2, W2 / 2, R0 * k, 0, 6.283); g.stroke(); }
  const blink = (performance.now() / 1000) % 0.6 < 0.3;
  for (const rm of REM.values()) { if (!rm.car || !rm.car.root.parent || rm.id === meId) continue; const p = rm.car.root.position; const dx = p.x - v.x, dz = p.z - v.z; let X = (-dx * cy + dz * sy) / range * R0, Y = -(dx * sy + dz * cy) / range * R0; const d = Math.hypot(X, Y); if (d > R0) { X *= R0 / d; Y *= R0 / d; }
    const isIt = it.includes(rm.id); g.fillStyle = isIt ? (blink ? '#ff3b2f' : '#2a6bff') : colorOf(rm.id); g.beginPath(); g.arc(W2 / 2 + X, W2 / 2 + Y, isIt ? 10 : 8, 0, 6.283); g.fill(); g.strokeStyle = '#0b0c0f'; g.lineWidth = 2; g.stroke(); }
  g.save(); g.translate(W2 / 2, W2 / 2); g.fillStyle = it.includes(meId) ? '#ff3b2f' : '#fff'; g.strokeStyle = colorOf(meId); g.lineWidth = 3; g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
}
addEventListener('pagehide', () => { save(); net.leave(true); });


function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); last = t;
  if (SHOWM.has(mode)) { renderer.toneMappingExposure = 0.95; garageUpdate(dt); render(garage.scene, garage.cam); }
  else if (mode === 'drive') { if (!paused || net.on) driveUpdate(dt); clouds.position.copy(W.cam.position); clouds.visible = !W.under && !(W.map && W.map.skyMode); clouds.material.uniforms.uT.value = W.time; autoRes(dt); render(W.scene, W.cam); } // resize before drawing: a resize after the draw clears the canvas for a frame (black flash)
}
// boot
(async () => {
  await nextFrame(); setupPost(); resize(); renderCats(); renderPick(); mode = 'home'; garageCar(); syncSettings(); setCam(S.cam);
  show('home'); renderHome(); garageUpdate(0.016); render(garage.scene, garage.cam); setTimeout(preloadNet, 2500); $('boot').style.opacity = 0; setTimeout(() => $('boot').remove(), 600);
  requestAnimationFrame(loop);
  TUT = makeTutorial({ W, S, $, net, audio, save, toast, resetProps: () => W.map && resetProps(W.map),
    teleport: (x, z, yaw) => { const v = W.veh, m = W.map; if (!v || !m) return; v.reset(x, m.height(x, z), z, yaw); W.camYaw = yaw; W.look.yaw = W.look.pitch = 0; if (W.car.repair) W.car.repair(); skids.clear(); smoke.clear(); sparks.clear(); placeCamera(true); } });
  window.__game = { PAX, WEAP, missileControls, get tut() { return TUT; }, THREE, travel, net, REM, W, S, ALL, audio, startDrive, show, setCam, spawnCar, inp, touch, applyTOD, renderer, selectCar, carCache, garage, backToShowroom, keys, hornPress, RP, RES, PROG, LOADED, renderLobby, openGarage, renderNew, mpView, renderCards, get myReady() { return myReady; }, get mode() { return mode; }, FX, fxPress, fxOf };
})();
