import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, Perlin, rng, clamp, lerp, smooth, tex, cv } from './util.js';
import { Colliders } from './physics.js';
import { CARS, buildCar, bakeStatic } from './cars.js';

export const SURF = {
  asphalt: { grip: 1, roll: 0.012, type: 'asphalt', rough: 0 },
  curb: { grip: 0.96, roll: 0.015, type: 'curb', rough: 0.012 },
  grass: { grip: 0.62, roll: 0.06, type: 'grass', rough: 0.02 },
  gravel: { grip: 0.5, roll: 0.14, type: 'gravel', rough: 0.03 },
  sand: { grip: 0.56, roll: 0.12, type: 'sand', rough: 0.025 },
  dirt: { grip: 0.6, roll: 0.06, type: 'dirt', rough: 0.025 },
  wood: { grip: 0.86, roll: 0.02, type: 'wood', rough: 0.012 },
  snow: { grip: 0.42, roll: 0.07, type: 'snow', rough: 0.015 },
  snowroad: { grip: 0.66, roll: 0.02, type: 'snowroad', rough: 0 },
  dirtroad: { grip: 0.76, roll: 0.03, type: 'dirt', rough: 0.016 },
  concrete: { grip: 0.98, roll: 0.012, type: 'asphalt', rough: 0 },
  ice: { grip: 0.17, roll: 0.01, type: 'ice', rough: 0 },
  water: { grip: 0.3, roll: 0.6, type: 'water', rough: 0.01 },
};

export const MAPS = [
  { id: 'practice', name: '연습장', desc: '끝없이 넓은 평지에 점프대 7개와 360° 루프', tags: ['루프', '점프', '평지'] },
  { id: 'city', name: '메트로 시티', desc: '고층 빌딩 숲, 신호등과 교차로가 있는 도심', tags: ['아스팔트', '건물 충돌', '야경 추천'] },
  { id: 'stadium', race: true, ground: true, name: '경기장', desc: '관중이 가득한 2km 오벌 트랙 · 급커브 없이 완만한 곡선', tags: ['대결', '관중', '2바퀴'] },
  { id: 'circuit', race: true, name: '그랑프리 서킷', desc: '연석과 그래블, 관중석이 있는 2.6km 레이스 트랙', tags: ['랩 타임', '고속', '연석'] },
  { id: 'mountain', water: true, race: true, name: '숲속 산악도로', desc: '호수를 끼고 도는 와인딩 로드와 가드레일', tags: ['고저차', '숲', '와인딩'] },
  { id: 'desert', race: true, name: '사막 하이웨이', desc: '붉은 메사와 선인장 사이로 뻗은 직선 도로', tags: ['초고속', '모래', '노을 추천'] },
  { id: 'snow', race: true, name: '설원 고개', desc: '눈 덮인 침엽수림과 얼어붙은 호수, 미끄러운 노면', tags: ['저접지력', '드리프트', '눈'] },
  { id: 'coast', water: true, race: true, name: '해안 도로', desc: '야자수 해변과 등대, 바다 위 방파제 도로', tags: ['바다', '해변', '보트·잠수정'] },
  { id: 'canyon', water: true, race: true, name: '가을 협곡 랠리', desc: '단풍 숲 사이 비포장 랠리 코스와 계곡', tags: ['비포장', '랠리', '점프'] },
  { id: 'airport', name: '국제공항', desc: '2.4km 활주로와 여객기, 관제탑과 격납고', tags: ['최고속도', '헬기 추천', '야간 조명'] },
  { id: 'country', race: true, name: '시골 마을', desc: '논밭과 기와집, 정자와 전봇대가 있는 한적한 시골길', tags: ['한국 풍경', '좁은 길', '노을 추천'] },
  { id: 'harbor', water: true, name: '컨테이너 항구', desc: '거대한 크레인과 컨테이너 미로, 화물선과 등대 방파제', tags: ['미로', '대형 구조물', '보트·잠수정'] },
  { id: 'bridges', water: true, name: '다리 계곡', desc: '흔들리는 출렁다리, 철골 아치교, 나무다리가 있는 깊은 계곡', tags: ['다리 3개', '계곡', '보트 추천'] },
  { id: 'stunt', name: '스턴트 파크', desc: '점프대, 뱅크 벽, 볼링핀과 폐차 더미', tags: ['점프', '파괴', '놀이'] },
  { id: 'spaceport', solo: true, water: true, name: '우주 기지', desc: '로켓 발사대와 거대한 조립동, 활주로가 있는 바닷가 우주 기지. 로켓을 타고 우주로!', tags: ['로켓', '우주', '바다'] },
  { id: 'station', orbit: true, solo: true, name: '우주 정거장', desc: '지구 위 궤도의 정거장 · 차들이 쉬는 큰 차고와 고리 도로, 낮은 중력', tags: ['우주', '차고', '낮은 중력'] },
  { id: 'space', rocketOnly: true, solo: true, name: '우주', desc: '로켓을 타고 우주에서 출발! 진짜 크기의 태양과 행성들 사이를 날아요', tags: ['로켓 전용', '태양', '행성'] },
  { id: 'moon', planet: true, solo: true, name: '달', desc: '중력이 1/6! 크레이터 들판, 하늘에 떠 있는 지구, 가끔 떨어지는 운석', tags: ['행성', '낮은 중력', '운석'] },
  { id: 'mars', planet: true, solo: true, name: '화성', desc: '붉은 모래와 바위 언덕, 기지 돔과 탐사 로버', tags: ['행성', '붉은 사막'] },
  { id: 'mercury', planet: true, solo: true, name: '수성', desc: '태양이 엄청 크게 보이는 울퉁불퉁 크레이터 행성', tags: ['행성', '운석'] },
  { id: 'venus', planet: true, solo: true, name: '금성', desc: '노란 안개 속 화산과 빛나는 용암 틈', tags: ['행성', '화산'] },
  { id: 'jupiter', planet: true, solo: true, name: '목성', desc: '끝없는 구름 위에 떠 있는 거대한 우주 기지', tags: ['행성', '구름 위'] },
  { id: 'saturn', planet: true, solo: true, name: '토성', desc: '얼음 들판 위로 고리 달린 토성이 떠 있어요', tags: ['행성', '얼음'] },
  { id: 'asteroid', planet: true, solo: true, name: '소행성', desc: '떠다니는 바위와 쏟아지는 운석, 몸이 둥실 뜨는 중력', tags: ['운석', '초저중력'] },
  { id: 'sun', planet: true, solo: true, name: '태양', desc: '용암 바다 위 검은 땅과 하늘로 솟는 불기둥', tags: ['태양', '용암'] },
];

// ------------------------------------------------------------------ shared helpers
function std(o) { return new THREE.MeshStandardMaterial(o); }
let TREE_SHADOW = true;
function instanced(geo, mat, mats4, shadow = true) { const m = new THREE.InstancedMesh(geo, mat, mats4.length); mats4.forEach((M, i) => m.setMatrixAt(i, M)); m.castShadow = shadow; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  const cd = geo.userData.cards; if (!cd || DENS < 0.6 || !mats4.length) return m;
  const g = new THREE.Group(); g.add(m); const c = new THREE.InstancedMesh(cd.geo, foliageMat(cd.kind), mats4.length); c.onBeforeRender = () => { GRASS_T.value = performance.now() / 1000; }; c.instanceMatrix = m.instanceMatrix; c.castShadow = shadow; c.receiveShadow = true; c.computeBoundingSphere(); g.add(c); return g; }
// ---- foliage cards: leaf clusters / pine branches painted on transparent quads
const FOL = {}; const GRASS_T = { value: 0 }; // shared wind clock for grass and leaves
function foliageTex(kind) {
  if (FOL['t' + kind]) return FOL['t' + kind]; const N = 512, c = cv(N, N), g = c.getContext('2d'); g.clearRect(0, 0, N, N); const r = rng(kind.length * 31 + 7);
  if (kind === 'pine') { // branches: a woody twig, dense needle sprays fanning out and thinning toward the tip, a few lighter new shoots
    for (let b = 0; b < 3; b++) { const y0 = 80 + b * 140; g.strokeStyle = 'rgb(74,54,36)'; g.lineWidth = 5; g.beginPath(); g.moveTo(16, y0 + 40); g.quadraticCurveTo(260, y0 + 26, 496, y0); g.stroke();
      for (let i = 0; i < 150; i++) { const t = i / 150, x = 18 + t * 476, y = y0 + 40 - t * 40; const L = 52 * (1 - t * 0.55) * (0.7 + r() * 0.5);
        for (const s of [-1, 1]) for (let q = 0; q < 2; q++) { const a = s * (0.85 + r() * 0.5) + 0.3; const v = 34 + r() * 46 + (s < 0 ? 12 : 0); const tip = t > 0.85 && r() < 0.5; g.strokeStyle = tip ? `rgb(${92 + r() * 30 | 0},${150 + r() * 30 | 0},${60 + r() * 20 | 0})` : `rgb(${18 + v * 0.25 | 0},${52 + v | 0},${28 + v * 0.42 | 0})`; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L * 0.42 + (r() - 0.5) * 6, y + Math.sin(a) * L); g.stroke(); } } } }
  else { // a leafy spray: twigs, then pointed leaves with a lighter midrib, lit from the top left, darker in the heart of the cluster
    const base = kind === 'yellow' ? [222, 176, 44] : kind === 'autumn' ? [196, 84, 26] : [62, 122, 40]; const alt = kind === 'autumn' ? [214, 140, 40] : kind === 'yellow' ? [196, 150, 30] : [92, 140, 46];
    g.strokeStyle = 'rgb(70,52,36)'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { const a = r() * 6.283; g.beginPath(); g.moveTo(256, 256); g.quadraticCurveTo(256 + Math.cos(a + 0.4) * 90, 256 + Math.sin(a + 0.4) * 90, 256 + Math.cos(a) * 190, 256 + Math.sin(a) * 175); g.stroke(); }
    const leaves = []; for (let i = 0; i < 950; i++) { const a = r() * Math.PI * 2, d = Math.pow(r(), 0.55) * 232; leaves.push([256 + Math.cos(a) * d, 256 + Math.sin(a) * d * 0.9, d / 232, r()]); }
    leaves.sort((p, q) => p[2] - q[2]); // the shadowed heart of the cluster first, the bright outer leaves on top
    for (const [x, y, k, rr] of leaves) { const len = 15 + r() * 9, wid = 6 + r() * 3.5, rot = r() * 6.28; const lightK = 0.62 + 0.38 * clamp(1 - ((x - 140) * 0.6 + (y - 120)) / 520, 0, 1); const sh = (0.72 + k * 0.4) * lightK * (0.85 + rr * 0.3);
      const col = rr < 0.3 ? alt : base; g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = `rgb(${Math.min(255, col[0] * sh) | 0},${Math.min(255, col[1] * sh) | 0},${Math.min(255, col[2] * sh) | 0})`;
      g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(-len * 0.2, -wid, len, 0); g.quadraticCurveTo(-len * 0.2, wid, -len, 0); g.fill();
      g.strokeStyle = `rgba(255,255,220,${0.12 + 0.12 * lightK})`; g.lineWidth = 1; g.beginPath(); g.moveTo(-len * 0.9, 0); g.lineTo(len * 0.85, 0); g.stroke(); g.restore(); } }
  // mipmaps of a canvas average in black from the empty pixels (dark fringes): give empty pixels the leaf colour
  const im = g.getImageData(0, 0, N, N).data; let sr = 0, sg = 0, sb = 0, sn = 0; for (let i = 0; i < im.length; i += 4) if (im[i + 3] > 128) { sr += im[i]; sg += im[i + 1]; sb += im[i + 2]; sn++; } sn = sn || 1;
  const d = new Uint8Array(N * N * 4); for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) { const i = (yy * N + xx) * 4, o = ((N - 1 - yy) * N + xx) * 4; const a = im[i + 3]; d[o] = a > 8 ? im[i] : sr / sn; d[o + 1] = a > 8 ? im[i + 1] : sg / sn; d[o + 2] = a > 8 ? im[i + 2] : sb / sn; d[o + 3] = a; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true; return (FOL['t' + kind] = t);
}
function foliageMat(kind) { if (FOL['m' + kind]) return FOL['m' + kind];
  const m = new THREE.MeshStandardMaterial({ map: foliageTex(kind), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 });
  m.onBeforeCompile = (sh) => { sh.uniforms.uGT = GRASS_T; sh.vertexShader = 'uniform float uGT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  { float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17; float h = max(position.y - 2.0, 0.0); /* leaves rustle, the crown sways a little more near the top */
    float sw = sin(uGT * 1.3 + ph) * 0.022 * h + sin(uGT * 4.1 + ph * 2.3 + position.x * 2.0 + position.z * 1.7) * 0.035; transformed.x += sw; transformed.z += sw * 0.7; transformed.y += sin(uGT * 3.3 + ph + position.x * 3.0) * 0.02; }
  #endif`); };
  m.customProgramCacheKey = () => 'fol'; return (FOL['m' + kind] = m); }
function cardQuad(parts, cx, cy, cz, w, h, ry, rx, shade) { const q = new THREE.PlaneGeometry(w, h); q.rotateX(rx); q.rotateY(ry); q.translate(cx, cy, cz); colorGeo(q, (x, y) => shade(x, y)); parts.push(q); }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
function mat4(x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) { _e.set(rx, ry, rz); _q.setFromEuler(_e); return new THREE.Matrix4().compose(_p.set(x, y, z), _q.clone(), _s.set(sx, sy, sz)); }
function colorGeo(g, fn) { const p = g.attributes.position; const c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const col = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
// ------------------------------------------------------------------ 3D grandstand crowd (instanced people, gently swaying, some cheering)
let DENS = 1; const CROWD_T = { value: 0 }, CROWD_X = { value: 0.2 }; let crowdPeak = 0;
export function crowdCheer(a = 1) { crowdPeak = Math.max(crowdPeak, Math.min(1, a)); }
const SHIRTS = [0xd62828, 0x1d4ed8, 0xe8c547, 0xf2f2f2, 0xeeeeee, 0x1b1b1d, 0x2b2d31, 0x2f7d4f, 0xe07a2e, 0x6c757d, 0x23395b, 0x9a2a2a, 0x8fb8de, 0xc9c3b6, 0xd98aa6];
const PANTS = [0x232a3d, 0x1b1c1f, 0x4a4f57, 0x6b5a45, 0x2f4a6d, 0x3a3a3a];
const SKINS = [0xe2b394, 0xd9a27c, 0xc68d68, 0xeac2a4, 0xb97f5c, 0x8d5a3b];
let CROWD_GEO = null;
function crowdGeo() { // ~100 triangles per person
  if (CROWD_GEO) return CROWD_GEO; const cyl = (r0, r1, h, seg, x, y, z, rz = 0, sz = 1) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1, true); g.scale(1, 1, sz); g.rotateZ(rz); g.translate(x, y, z); return g; };
  const legs = mergeAll([cyl(0.08, 0.06, 0.9, 5, 0.09, 0.45, 0), cyl(0.08, 0.06, 0.9, 5, -0.09, 0.45, 0)]);
  const torso = () => { const g = new THREE.CylinderGeometry(0.2, 0.16, 0.66, 8, 1, false); g.scale(1, 1, 0.6); g.translate(0, 1.22, 0); return g; };
  const down = mergeAll([torso(), cyl(0.055, 0.045, 0.66, 4, 0.235, 1.2, 0, 0.12), cyl(0.055, 0.045, 0.66, 4, -0.235, 1.2, 0, -0.12)]);
  const up = mergeAll([torso(), cyl(0.045, 0.055, 0.66, 4, 0.3, 1.8, 0, -0.32), cyl(0.045, 0.055, 0.66, 4, -0.3, 1.8, 0, 0.32)]);
  const hd = new THREE.SphereGeometry(0.118, 7, 5); hd.scale(0.9, 1.1, 1); hd.translate(0, 1.68, 0); colorGeo(hd, (x, y, z) => (y > 1.72 || z < -0.05) ? [0.13, 0.1, 0.09] : [1, 1, 1]);
  return (CROWD_GEO = { legs, down, up, head: hd });
}
function crowdMat(vc, jump) {
  const m = std({ color: 0xffffff, roughness: 0.82, vertexColors: !!vc });
  m.onBeforeCompile = (sh) => { sh.uniforms.uT = CROWD_T; sh.uniforms.uX = CROWD_X; sh.vertexShader = 'uniform float uT; uniform float uX;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = float(gl_InstanceID) * 1.37; float hy = max(transformed.y - 0.85, 0.0);
      transformed.x += sin(uT * 1.6 + ph) * (0.03 + 0.05 * uX) * hy;
      transformed.y += max(0.0, sin(uT * 6.0 + ph * 1.7)) * 0.07 * max(0.0, uX - 0.3);${jump ? `
      transformed.y += max(0.0, sin(uT * 7.0 + ph * 2.3)) * (0.08 + 0.12 * uX) * step(0.3 - uX * 0.9, sin(uT * 0.5 + ph));` : ''}`); };
  m.customProgramCacheKey = () => 'crowd' + (vc ? 1 : 0) + (jump ? 1 : 0); return m;
}
// rows: [{ x, y, z, ax, az, len, face }] (centre of a row, along-row unit vector, facing yaw)
function addCrowd(parent, rows, seed = 3) {
  if (DENS < 0.5) rows = rows.filter((_, i) => i % 2 === 0); // low quality: front row of each tier only
  const r = rng(seed), P = []; const spacing = 0.8;
  for (const row of rows) { const n = Math.floor(row.len / spacing); for (let i = 0; i < n; i++) { if (r() > 0.74 * Math.min(1, DENS * 1.1)) continue; const t = (i + 0.5) / n - 0.5; P.push({ x: row.x + row.ax * t * row.len + (r() - 0.5) * 0.18, y: row.y, z: row.z + row.az * t * row.len + (r() - 0.5) * 0.18, yaw: row.face + (r() - 0.5) * 0.5, s: 0.9 + r() * 0.16, cheer: r() < 0.16 }); } }
  if (!P.length) return; const G = crowdGeo(); const grp = new THREE.Group(); grp.name = "crowd";
  let cx = 0, cy = 0, cz = 0; for (const p of P) { cx += p.x; cy += p.y; cz += p.z; } cx /= P.length; cy /= P.length; cz /= P.length;
  const lod = new THREE.LOD(); lod.position.set(cx, cy, cz); grp.position.set(-cx, -cy, -cz); lod.addLevel(grp, 0); lod.addLevel(new THREE.Object3D(), 240 + Math.max(...rows.map(w => w.len)) * 0.5); parent.add(lod);
  const mk = (geo, mat, list, colFn) => { const m = new THREE.InstancedMesh(geo, mat, list.length); const c = new THREE.Color(); list.forEach((p, i) => { m.setMatrixAt(i, mat4(p.x, p.y, p.z, p.yaw, p.s)); m.setColorAt(i, c.setHex(colFn(p))); }); m.castShadow = false; m.receiveShadow = false; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.onBeforeRender = () => { CROWD_T.value = performance.now() / 1000; }; grp.add(m); };
  for (const p of P) { p.shirt = SHIRTS[(r() * SHIRTS.length) | 0]; p.pants = PANTS[(r() * PANTS.length) | 0]; p.skin = SKINS[(r() * SKINS.length) | 0]; }
  const sit = P.filter(p => !p.cheer), ch = P.filter(p => p.cheer);
  const mStill = crowdMat(false, false), mJump = crowdMat(false, true), vStill = crowdMat(true, false), vJump = crowdMat(true, true);
  if (sit.length) { mk(G.legs, mStill, sit, p => p.pants); mk(G.down, mStill, sit, p => p.shirt); mk(G.head, vStill, sit, p => p.skin); }
  if (ch.length) { mk(G.legs, mJump, ch, p => p.pants); mk(G.up, mJump, ch, p => p.shirt); mk(G.head, vJump, ch, p => p.skin); }
  return grp;
}

function nonIdx(g) { return g.index ? g.toNonIndexed() : g; }
function mergeAll(geos) { const gs = geos.map(g => { g = nonIdx(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); return g; }); const hasUv = gs.some(g => g.attributes.uv), hasCol = gs.some(g => g.attributes.color); for (const g of gs) { const n = g.attributes.position.count; if (hasUv && !g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); if (hasCol && !g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); } return mergeGeometries(gs); }

const KIT = {};
function pineGeo(snowy) { // six drooping, star-edged branch tiers; darker towards the trunk and underside
  const k = 'pine' + snowy; if (KIT[k]) return KIT[k];
  // bare lower trunk like a real forest pine: the lowest branches start above a car roof, so a car that hits the trunk isn't buried in needles
  const parts = []; const trunk = new THREE.CylinderGeometry(0.16, 0.3, 3.6, 7); trunk.translate(0, 1.8, 0); colorGeo(trunk, (x, y) => { const v = 0.75 + y * 0.06; return [0.3 * v, 0.2 * v, 0.13 * v]; }); parts.push(trunk);
  const layers = [[2.7, 2.5, 2.5], [2.25, 2.3, 3.75], [1.8, 2.1, 4.85], [1.3, 1.9, 5.85], [0.8, 1.6, 6.8]]; const seg = 12;
  layers.forEach(([R, h, y], li) => { const c = new THREE.ConeGeometry(R, h, seg, 1); const p = c.attributes.position;
    for (let i = 0; i < p.count; i++) { const yy = p.getY(i); const t = (yy + h / 2) / h; if (t < 0.55) { const ang = Math.atan2(p.getZ(i), p.getX(i)); const tip = Math.pow(0.5 + 0.5 * Math.cos(ang * seg / 2), 2); const k2 = (1 - t / 0.55); p.setX(i, p.getX(i) * (1 - 0.34 * (1 - tip) * k2)); p.setZ(i, p.getZ(i) * (1 - 0.34 * (1 - tip) * k2)); p.setY(i, yy - 0.45 * tip * k2 * k2); } }
    c.rotateY(li * 0.9); c.translate(0, y + h / 2 - 0.4, 0); c.computeVertexNormals();
    colorGeo(c, (x, yy, z) => { const t = clamp((yy - y + 0.4) / h, 0, 1); const rad = Math.hypot(x, z) / R; const v = (0.45 + 0.3 * t + 0.4 * rad * rad) * (0.85 + li * 0.04); const sn = snowy ? smooth(0.2, 0.75, t) * 0.85 * (0.4 + 0.6 * rad) : 0; const g = [0.075 * v, 0.2 * v, 0.1 * v]; return [lerp(g[0], 0.93, sn), lerp(g[1], 0.95, sn), lerp(g[2], 0.98, sn)]; }); parts.push(c); });
  const geo = mergeAll(parts); const cp = []; const rr = rng(snowy ? 21 : 11);
  layers.forEach(([R, h, y], li) => { for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + li * 0.6 + rr() * 0.3; const L = R * 1.15; const cx = Math.cos(a) * L * 0.5, cz = Math.sin(a) * L * 0.5;
    const q = new THREE.PlaneGeometry(L, L * 0.55); q.rotateX(-Math.PI / 2); q.rotateZ(0.0); q.rotateY(-a); const p = q.attributes.position; const ca = Math.cos(a), sa = Math.sin(a); for (let j = 0; j < p.count; j++) { const o = p.getX(j) * ca + p.getZ(j) * sa + L / 2; p.setY(j, -o * 0.42); } /* droops more toward the tip */
    q.translate(cx, y + h * 0.35, cz); colorGeo(q, (x, yy, z) => { const v = 0.55 + 0.35 * clamp((yy - 2) / 6, 0, 1); return snowy ? [0.62 * v + 0.2, 0.75 * v + 0.15, 0.7 * v + 0.2] : [0.55 * v, 0.75 * v, 0.55 * v]; }); cp.push(q); } });
  geo.userData.cards = { geo: mergeAll(cp), kind: 'pine' }; return (KIT[k] = geo);
}
function leafyGeo(autumn) { // trunk with two limbs and seven lumpy leaf clusters, ambient-occluded underneath
  const k = 'leafy' + autumn; if (KIT[k]) return KIT[k]; const r = rng(7); const parts = [];
  const bark = (g) => colorGeo(g, (x, y) => { const v = 0.8 + y * 0.04; return [0.3 * v, 0.22 * v, 0.15 * v]; });
  const trunk = new THREE.CylinderGeometry(0.15, 0.27, 3.4, 7); trunk.translate(0, 1.7, 0); bark(trunk); parts.push(trunk);
  for (const [ax, az] of [[0.9, 0.3], [-0.7, -0.5]]) { const l = new THREE.CylinderGeometry(0.06, 0.11, 1.6, 5); l.translate(0, 0.8, 0); l.rotateZ(-ax * 0.7); l.rotateX(az * 0.7); l.translate(0, 2.7, 0); bark(l); parts.push(l); }
  const blobs = [[0, 5.0, 0, 1.8], [1.2, 4.3, 0.4, 1.4], [-1.15, 4.4, -0.5, 1.45], [0.3, 4.1, -1.15, 1.35], [-0.4, 4.25, 1.15, 1.35]];
  for (const [bx, by, bz, br] of blobs) { let s = new THREE.IcosahedronGeometry(br * (0.74 + r() * 0.16), 1); /* a dense core; the leaf sprays around it make the outline */ s.deleteAttribute('uv'); s.deleteAttribute('normal'); s = mergeVertices(s); const p = s.attributes.position; const ph = r() * 10;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.2 * (Math.sin(x * 4.1 + ph) + Math.sin(y * 3.7 + ph * 1.3) + Math.sin(z * 4.9 + ph * 0.7)) / 3 + 0.07 * Math.sin(x * 11 + y * 9 + z * 13 + ph); p.setXYZ(i, x * n, y * n * 0.92, z * n); }
    s.translate(bx, by, bz); s.computeVertexNormals();
    const base = autumn === 'yellow' ? [0.85 + r() * 0.1, 0.66 + r() * 0.12, 0.12] : autumn ? [0.62 + r() * 0.3, 0.2 + r() * 0.22, 0.06] : [0.15 + r() * 0.07, 0.34 + r() * 0.12, 0.11];
    colorGeo(s, (x, y, z) => { const up = clamp((y - 3.4) / 3, 0, 1); const out = clamp(Math.hypot(x, z) / 2.2, 0, 1); const v = 0.62 + 0.32 * up + 0.2 * out; return [base[0] * v, base[1] * v, base[2] * v]; }); parts.push(s); }
  const geo = mergeAll(parts); const cp = []; const sh = (x, y) => { const v = 0.6 + 0.45 * clamp((y - 3.4) / 3, 0, 1); return [v, v, v]; };
  for (const [bx, by, bz, br] of blobs) for (let i = 0; i < 8; i++) { const a = r() * 6.283, e = (r() - 0.25) * 1.3; const ox = Math.cos(a) * Math.cos(e) * br * 0.55, oy = Math.sin(e) * br * 0.55, oz = Math.sin(a) * Math.cos(e) * br * 0.55; // leaf sprays all round the cluster, facing outward
    cardQuad(cp, bx + ox, by + oy, bz + oz, br * 2.3, br * 2.0, Math.PI / 2 - a + (r() - 0.5) * 0.7, -e * 0.8 + (r() - 0.5) * 0.4, sh); }
  geo.userData.cards = { geo: mergeAll(cp), kind: autumn === 'yellow' ? 'yellow' : autumn ? 'autumn' : 'leaf' }; return (KIT[k] = geo);
}
function cactusGeo() {
  if (KIT.cactus) return KIT.cactus; const parts = []; const col = () => [0.25, 0.42, 0.2];
  const t = new THREE.CylinderGeometry(0.32, 0.38, 5, 10); t.translate(0, 2.5, 0); parts.push(t);
  const top = new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); top.translate(0, 5, 0); parts.push(top);
  for (const [s, y, h] of [[1, 1.8, 1.8], [-1, 2.6, 1.4]]) { const a = new THREE.CylinderGeometry(0.22, 0.22, 0.9, 8); a.rotateZ(Math.PI / 2); a.translate(s * 0.75, y, 0); parts.push(a); const u = new THREE.CylinderGeometry(0.22, 0.24, h, 8); u.translate(s * 1.15, y + h / 2, 0); parts.push(u); const c = new THREE.SphereGeometry(0.22, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2); c.translate(s * 1.15, y + h, 0); parts.push(c); }
  parts.forEach(p => colorGeo(p, (x, y, z) => { const r = Math.atan2(z, x); const rib = 0.85 + 0.15 * Math.cos(r * 10); const c = col(); return [c[0] * rib, c[1] * rib, c[2] * rib]; }));
  return (KIT.cactus = mergeAll(parts));
}
function rockGeo(seed) {
  const k = 'rock' + seed; if (KIT[k]) return KIT[k]; const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; const pn = new Perlin(seed);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + pn.fbm(x * 1.3 + seed, z * 1.3 + y, 3) * 0.55; p.setXYZ(i, x * n * 1.2, Math.max(-0.3, y * n * 0.75), z * n); }
  g.computeVertexNormals(); return (KIT[k] = g);
}

// lamp post (pole + arm) and head
function lampKit() {
  if (KIT.lamp) return KIT.lamp;
  const pole = new THREE.CylinderGeometry(0.09, 0.14, 8, 8); pole.translate(0, 4, 0);
  const arm = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6); arm.rotateZ(Math.PI / 2); arm.translate(1.0, 7.85, 0);
  const base = new THREE.CylinderGeometry(0.22, 0.26, 0.5, 8); base.translate(0, 0.25, 0);
  const head = new THREE.BoxGeometry(0.75, 0.16, 0.36); head.translate(2.0, 7.8, 0);
  const lens = new THREE.BoxGeometry(0.6, 0.04, 0.26); lens.translate(2.0, 7.7, 0);
  return (KIT.lamp = { pole: mergeAll([pole, arm, base, head]), lens });
}

// ------------------------------------------------------------------ path utilities (roads & tracks)
function buildPath(ctrl, step, closed = true) {
  const curve = new THREE.CatmullRomCurve3(ctrl.map(p => new THREE.Vector3(p[0], 0, p[1])), closed, 'centripetal', 0.5);
  const len = curve.getLength(); const n = Math.round(len / step); const S = [];
  for (let i = 0; i < n; i++) { const u = i / n; const p = curve.getPointAt(u); const t = curve.getTangentAt(u); S.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, nx: -t.z, nz: t.x, d: i * len / n, h: 0, k: 0 }); }
  for (let i = 0; i < n; i++) { const a = S[(i - 3 + n) % n], b = S[(i + 3) % n]; const cross = a.tx * b.tz - a.tz * b.tx; S[i].k = Math.asin(clamp(cross, -1, 1)) / (6 * len / n); }
  const grid = new Map(); const cs = 16; const key = (ix, iz) => ix * 100000 + iz;
  S.forEach((s, i) => { const k = key(Math.floor(s.x / cs), Math.floor(s.z / cs)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  function nearest(x, z, rad = 2) {
    const ix = Math.floor(x / cs), iz = Math.floor(z / cs); let bi = -1, bd = 1e18;
    for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) { const arr = grid.get(key(ix + a, iz + b)); if (!arr) continue; for (const i of arr) { const s = S[i]; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; bi = i; } } }
    if (bi < 0) return null;
    const s = S[bi]; const s2 = S[(bi + 1) % n]; const sp = S[(bi - 1 + n) % n];
    const fwd = (x - s.x) * s.tx + (z - s.z) * s.tz; const o = fwd >= 0 ? s2 : sp; const segL = Math.hypot(o.x - s.x, o.z - s.z) || 1; const f = clamp(Math.abs(fwd) / segL, 0, 1);
    const lat = (x - s.x) * s.nx + (z - s.z) * s.nz; const h = lerp(s.h, o.h, f);
    return { i: bi, lat, dist: Math.abs(lat), along: Math.sqrt(Math.max(0, bd - lat * lat)), h, f };
  }
  return { S, len, n, nearest, closed };
}
function ribbon(P, o0, o1, yOff, vLen, uRange = [0, 1], every = 1) {
  const S = P.S, n = S.length; const pos = [], uv = [], idx = []; let k = 0;
  for (let i = 0; i <= n; i += every) { const s = S[i % n]; const a = typeof o0 === 'function' ? o0(s, i % n) : o0, b = typeof o1 === 'function' ? o1(s, i % n) : o1; const d = i === n ? P.len : s.d;
    pos.push(s.x + s.nx * a, s.h + yOff, s.z + s.nz * a, s.x + s.nx * b, s.h + yOff, s.z + s.nz * b); uv.push(uRange[0], d / vLen, uRange[1], d / vLen);
    if (k) { const q = (k - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } k++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // ensure upward normals
  const nn = g.attributes.normal; if (nn.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}
function wallStrip(P, off, y0, y1, vLen, every = 1, faceIn = 1) {
  const S = P.S, n = S.length; const pos = [], uv = [], idx = []; let k = 0;
  for (let i = 0; i <= n; i += every) { const s = S[i % n]; const o = typeof off === 'function' ? off(s, i % n) : off; const x = s.x + s.nx * o, z = s.z + s.nz * o; const d = i === n ? P.len : s.d; pos.push(x, s.h + y0, z, x, s.h + y1, z); uv.push(d / vLen, 0, d / vLen, 1); if (k) { const q = (k - 1) * 2; if (faceIn > 0) idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); else idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } k++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function barrierTex() {
  if (KIT.barrierTex) return KIT.barrierTex; const c = cv(256, 64); const x = c.getContext('2d'); x.fillStyle = '#c9c6bf'; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#d61f1f' : '#f2f2f2'; x.fillRect(i * 32, 0, 32, 14); }
  x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 300; i++) x.fillRect(Math.random() * 256, 14 + Math.random() * 50, 2, 2); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 62, 256, 2);
  return (KIT.barrierTex = tex(c));
}
function railTex() {
  if (KIT.railTex) return KIT.railTex; const c = cv(64, 64); const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#9aa1a8'); g.addColorStop(0.3, '#e6eaee'); g.addColorStop(0.5, '#7c838a'); g.addColorStop(0.7, '#e1e5ea'); g.addColorStop(1, '#8b9299'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (KIT.railTex = tex(c));
}

// common props: cones
function addCones(map, list, kind = 'cone') {
  const cone = new THREE.ConeGeometry(0.18, 0.7, 14); cone.translate(0, 0.35, 0); const base = new THREE.BoxGeometry(0.42, 0.04, 0.42); base.translate(0, 0.02, 0);
  const c2 = new THREE.CylinderGeometry(0.1, 0.13, 0.12, 14, 1, true); c2.translate(0, 0.42, 0);
  const coneMat = std({ color: 0xff5a14, roughness: 0.5 }), stripe = std({ color: 0xf4f4f4, roughness: 0.4, emissive: 0x666666, emissiveIntensity: 0 }); map.nightMats.push({ m: stripe, day: 0, night: 0.6 });
  const barrel = new THREE.CylinderGeometry(0.3, 0.3, 0.95, 16); barrel.translate(0, 0.475, 0);
  const barrelMat = std({ color: 0xff6a00, roughness: 0.45 }); const pinMat = std({ color: 0xf6f6f2, roughness: 0.25 }); const stripeRed = std({ color: 0xc8102e, roughness: 0.3 }); const hayMat = std({ map: TEX.sand().map, color: 0xd9b45a, roughness: 1 });
  for (const p of list) {
    const g = new THREE.Group(); if (p.kind === 'pin') { const pr = []; for (let i = 0; i <= 14; i++) { const t = i / 14; const y = t * 1.15; const rr = 0.12 + 0.07 * Math.sin(t * Math.PI * 0.9) - (t > 0.6 ? (t - 0.6) * 0.25 : 0) + (t > 0.82 ? Math.sin((t - 0.82) / 0.18 * Math.PI) * 0.03 : 0); pr.push(new THREE.Vector2(Math.max(0.01, t > 0.97 ? 0.03 : rr), y)); } const pm = new THREE.Mesh(new THREE.LatheGeometry(pr, 16), pinMat); pm.castShadow = true; g.add(pm); const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.105, 0.05, 16), stripeRed); band.position.y = 0.82; g.add(band); }
    else if (p.kind === 'hay') { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 18), hayMat); h.rotation.z = Math.PI / 2; h.position.y = 0.62; h.castShadow = true; g.add(h); }
    else if (p.kind === 'barrel') { const b = new THREE.Mesh(barrel, barrelMat); b.castShadow = true; g.add(b); for (const y of [0.3, 0.65]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.1, 16, 1, true), stripe); s.position.y = y; g.add(s); } }
    else { const c = new THREE.Mesh(cone, coneMat); c.castShadow = true; g.add(c, new THREE.Mesh(base, coneMat), new THREE.Mesh(c2, stripe)); }
    g.position.set(p.x, p.y || 0, p.z); map.group.add(g);
    map.props.push({ x: p.x, z: p.z, y: p.y || 0, vx: 0, vz: 0, vy: 0, r: p.kind === 'barrel' ? 0.32 : p.kind === 'hay' ? 0.62 : p.kind === 'pin' ? 0.18 : 0.22, mass: p.kind === 'barrel' ? 40 : p.kind === 'hay' ? 90 : p.kind === 'pin' ? 12 : 4, kind: p.kind || 'cone', mesh: g, live: false, ax2: 0, av: 0, tip: 0, home: [p.x, p.y || 0, p.z] });
  }
}
export function resetProps(map) { for (const p of map.props) { [p.x, p.y, p.z] = p.home; p.vx = p.vy = p.vz = 0; p.live = false; p.tip = 0; p.ax2 = 0; p.mesh.position.set(p.x, p.y, p.z); p.mesh.rotation.set(0, 0, 0); } }

function baseMap(id) {
  return { id, group: new THREE.Group(), colliders: new Colliders(16), props: [], nightMats: [], nightObjs: [], dayObjs: [], update: null, height: () => 0, surface: () => SURF.asphalt, spawn: { x: 0, z: 0, yaw: 0 }, fog: { day: 0xb9cbe0, sunset: 0xe2a77c, night: 0x0a0f1c }, fogDen: 0.0016 };
}
export function parked(map, cars, rnd, skip = []) {
  const specs = CARS; const cache = new Map();
  for (const c of cars) {
    const pool = specs.filter(x => ['sedan', 'suv', 'hatch', 'taxi', 'van', 'ev', 'gt', 'retro', 'pickup', 'muscle'].includes(x.id) && !skip.includes(x.id)); const spec = pool[(rnd() * pool.length) | 0]; const col = spec.paints[(rnd() * spec.paints.length) | 0];
    const key = spec.id + col; let proto = cache.get(key);
    if (!proto) { const car = buildCar(spec, { lod: true, paint: col, interior: false }); for (const m of car.lamps.head) m.emissiveIntensity = 0; for (const m of car.lamps.tail) m.emissiveIntensity = 0.0; proto = bakeStatic(car); cache.set(key, proto); }
    const g = proto.clone(); g.position.set(c.x, c.y || 0, c.z); g.rotation.y = c.yaw; map.group.add(g);
    map.colliders.add({ t: 'b', x: c.x, z: c.z, hx: spec.shape.W / 2, hz: spec.shape.L / 2, a: -c.yaw, kind: 'car', e: 0.25, h: (c.y || 0) + 1.5, obj: g });
  }
}

// ================================================================== CITY
function buildCity(Q) {
  const map = baseMap('city'); const G = map.group; const r = rng(2024);
  const N = 10, B = 64, R = 16, P = B + R; /* 100 blocks (was 36) */ const half = (N * P + R) / 2; const roadC = (i) => -half + R / 2 + i * P;
  map.fogDen = 0.0022;
  // base asphalt
  const asp = TEX.asphalt(); const am = std({ map: asp.map.clone(), normalMap: asp.normalMap.clone(), roughness: 0.85, color: 0x9a9a9a });
  am.map.repeat.set(160, 160); am.normalMap.repeat.set(160, 160); am.map.needsUpdate = am.normalMap.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 400, half * 2 + 400), am); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground);
  // road strips with markings
  const rt = TEX.road('city'); const roadMat = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const strips = []; const cw = []; const stop = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) {
    const c = roadC(i), a = roadC(j) + R / 2, b = roadC(j + 1) - R / 2; const L = b - a;
    // road along z at x=c
    let g = new THREE.PlaneGeometry(R, L); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * L / rt.len); g.translate(c, 0.005, (a + b) / 2); strips.push(g);
    // road along x at z=c
    g = new THREE.PlaneGeometry(R, L); g.rotateX(-Math.PI / 2); const uv2 = g.attributes.uv; for (let k = 0; k < uv2.count; k++) uv2.setY(k, uv2.getY(k) * L / rt.len); g.rotateY(Math.PI / 2); g.translate((a + b) / 2, 0.005, c); strips.push(g);
  }
  const roads = new THREE.Mesh(mergeAll(strips), roadMat); roads.receiveShadow = true; G.add(roads);
  // crosswalks
  const cwMat = std({ map: TEX.crosswalk(), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = roadC(i), z = roadC(j);
    for (const [dx, dz, rot] of [[0, R / 2 + 2.2, 0], [0, -R / 2 - 2.2, 0], [R / 2 + 2.2, 0, 1], [-R / 2 - 2.2, 0, 1]]) { if ((z + dz) < -half + 2 || (z + dz) > half - 2 || (x + dx) < -half + 2 || (x + dx) > half - 2) continue; const g = new THREE.PlaneGeometry(R - 1, 3.2); g.rotateX(-Math.PI / 2); if (rot) g.rotateY(Math.PI / 2); g.translate(x + dx, 0.01, z + dz); cw.push(g); } }
  G.add(new THREE.Mesh(mergeAll(cw), cwMat));
  // blocks (sidewalks)
  const sw = TEX.sidewalk(); const swMat = std({ map: sw.map.clone(), normalMap: sw.normalMap.clone(), roughness: 0.9 }); swMat.map.repeat.set(1, 1);
  const curbMat = std({ map: TEX.concrete().map, roughness: 0.9, color: 0xbbbbbb });
  const tops = [], sides = []; const blocks = [];
  const PARKS = [[2, 3], [7, 6], [4, 8]], PLAZAS = [[4, 1], [8, 2]]; const isA = (L, i, j) => L.some(([a, b]) => a === i && b === j);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = roadC(i) + R / 2, x1 = roadC(i + 1) - R / 2, z0 = roadC(j) + R / 2, z1 = roadC(j + 1) - R / 2; const blk = { x0, x1, z0, z1, i, j, park: isA(PARKS, i, j), plaza: isA(PLAZAS, i, j) }; blocks.push(blk);
    const t = new THREE.PlaneGeometry(x1 - x0, z1 - z0); t.rotateX(-Math.PI / 2); const uv = t.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (x1 - x0) / 8, uv.getY(k) * (z1 - z0) / 8); t.translate((x0 + x1) / 2, 0.15, (z0 + z1) / 2); tops.push(t);
    const bx = new THREE.BoxGeometry(x1 - x0, 0.15, z1 - z0); bx.translate((x0 + x1) / 2, 0.075, (z0 + z1) / 2); sides.push(bx);
  }
  const topMesh = new THREE.Mesh(mergeAll(tops), swMat); topMesh.receiveShadow = true; G.add(topMesh); G.add(new THREE.Mesh(mergeAll(sides), curbMat));
  const inBlock = (x, z) => { const fx = (x + half - R) / P, fz = (z + half - R) / P; if (fx < 0 || fz < 0) return null; const i = Math.floor(fx), j = Math.floor(fz); if (i >= N || j >= N) return null; if ((x + half - R) - i * P > B || (z + half - R) - j * P > B) return null; return blocks[i * N + j]; };
  map.height = (x, z) => (inBlock(x, z) ? 0.15 : 0);
  map.surface = (x, z) => { const b = inBlock(x, z); if (b && b.park) { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; if (Math.abs(x - cx) < 26 && Math.abs(z - cz) < 26 && Math.abs(x - cx) > 3 && Math.abs(z - cz) > 3) return SURF.grass; } return SURF.asphalt; };
  // buildings
  const styles = ['glass', 'concrete', 'brick', 'modern', 'apart'];
  const facMats = {}; for (const s of styles) { const f = TEX.facade(s); facMats[s] = std({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: s === 'glass' ? 0.12 : 0.75, metalness: s === 'glass' ? 0.6 : 0.05 }); map.nightMats.push({ m: facMats[s], day: 0, sunset: 0.12, night: 0.5 }); }
  const st = TEX.storefront(); const storeMat = std({ map: st.map, emissiveMap: st.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4 }); map.nightMats.push({ m: storeMat, day: 0.0, sunset: 0.25, night: 0.62 });
  const rf = TEX.roofTop(); const roofMat = std({ map: rf.map, roughness: 0.95 });
  const geo = Object.fromEntries(styles.map(s => [s, []])); const storeG = [], roofG = [], detailG = [];
  function boxUV(w, h, d, uw, uh, ou, ov, yBase) {
    // 4 side faces with uv in meters / tile size, open top/bottom
    const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; const pos = g.attributes.position; const nrm = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) { const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i); const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (Math.abs(ny) > 0.5) { uv.setXY(i, 0, 0); continue; }
      const hor = Math.abs(nx) > 0.5 ? z * Math.sign(nx) * -1 : x * Math.sign(nz); uv.setXY(i, (hor + w) / uw + ou, (y + h / 2 + yBase) / uh + ov); }
    return g;
  }
  const center = new THREE.Vector2();
  for (const b of blocks) {
    if (b.park || b.plaza) continue;
    const ix0 = b.x0 + 4, ix1 = b.x1 - 4, iz0 = b.z0 + 4, iz1 = b.z1 - 4; const W = ix1 - ix0, D = iz1 - iz0;
    const lots = []; const split = r();
    if (split < 0.3) lots.push([ix0, ix1, iz0, iz1]);
    else if (split < 0.6) { const m = lerp(ix0, ix1, 0.4 + r() * 0.2); lots.push([ix0, m, iz0, iz1], [m, ix1, iz0, iz1]); }
    else { const mx = lerp(ix0, ix1, 0.45 + r() * 0.1), mz = lerp(iz0, iz1, 0.45 + r() * 0.1); lots.push([ix0, mx, iz0, mz], [mx, ix1, iz0, mz], [ix0, mx, mz, iz1], [mx, ix1, mz, iz1]); }
    for (const [x0, x1, z0, z1] of lots) {
      const gap = 1.2; const w = x1 - x0 - gap * 2, d = z1 - z0 - gap * 2; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const dc = center.set(cx, cz).length() / half; const tall = Math.pow(1 - clamp(dc, 0, 1), 1.6);
      let h = 14 + r() * 30 + tall * (60 + r() * 110); const style = h > 70 ? (r() < 0.6 ? 'glass' : 'modern') : styles[(r() * styles.length) | 0];
      const tu = 12, tv = 14.4; const ou = (r() * 4 | 0) * 0.25, ov = (r() * 4 | 0) * 0.25;
      const s1 = boxUV(w + 0.3, 4.6, d + 0.3, 12, 4.6, ou, 0, 0); s1.translate(cx, 0.15 + 2.3, cz); storeG.push(s1);
      const body = boxUV(w, h, d, tu, tv, ou, ov, 4.6); body.translate(cx, 0.15 + 4.6 + h / 2, cz); geo[style].push(body);
      const top = new THREE.PlaneGeometry(w, d); top.rotateX(-Math.PI / 2); top.translate(cx, 0.15 + 4.6 + h + 0.01, cz); roofG.push(top);
      let topY = 0.15 + 4.6 + h;
      if (h > 60 && r() < 0.7) { const w2 = w * (0.55 + r() * 0.25), d2 = d * (0.55 + r() * 0.25), h2 = 10 + r() * 30; const b2 = boxUV(w2, h2, d2, tu, tv, ou, ov, h + 4.6); b2.translate(cx, topY + h2 / 2, cz); geo[style].push(b2); const t2 = new THREE.PlaneGeometry(w2, d2); t2.rotateX(-Math.PI / 2); t2.translate(cx, topY + h2 + 0.01, cz); roofG.push(t2); topY += h2; }
      for (let k = 0; k < 3; k++) { const ac = new THREE.BoxGeometry(2 + r() * 3, 1.2 + r() * 1.5, 2 + r() * 3); ac.translate(cx + (r() - 0.5) * w * 0.5, topY + 0.8, cz + (r() - 0.5) * d * 0.5); detailG.push(ac); }
      if (h > 120) { const ant = new THREE.CylinderGeometry(0.15, 0.3, 18, 6); ant.translate(cx, topY + 9, cz); detailG.push(ant); map.nightObjs.push({ beacon: true, x: cx, y: topY + 18.3, z: cz }); }
      map.colliders.add({ t: 'b', x: cx, z: cz, hx: (w + 0.3) / 2, hz: (d + 0.3) / 2, a: 0, kind: 'building', e: 0.15, h: topY });
    }
  }
  for (const s of styles) if (geo[s].length) { const m = new THREE.Mesh(mergeAll(geo[s]), facMats[s]); m.castShadow = true; m.receiveShadow = true; G.add(m); }
  const sm = new THREE.Mesh(mergeAll(storeG), storeMat); sm.castShadow = true; sm.receiveShadow = true; G.add(sm);
  G.add(new THREE.Mesh(mergeAll(roofG), roofMat)); const dm = new THREE.Mesh(mergeAll(detailG), std({ color: 0x8a8d91, roughness: 0.7, metalness: 0.3 })); dm.castShadow = true; G.add(dm);
  // street furniture
  const lk = lampKit(); const lampM = [], lensM = [], treeM = [], poolM = [], tlM = [];
  for (const b of blocks) {
    const edges = [[b.x0 + 1.2, b.z0, b.x0 + 1.2, b.z1, 0], [b.x1 - 1.2, b.z0, b.x1 - 1.2, b.z1, Math.PI], [b.x0, b.z0 + 1.2, b.x1, b.z0 + 1.2, -Math.PI / 2], [b.x0, b.z1 - 1.2, b.x1, b.z1 - 1.2, Math.PI / 2]];
    for (const [ax, az, bx, bz, ry] of edges) {
      const L = Math.hypot(bx - ax, bz - az); const n = 2;
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; const x = lerp(ax, bx, t), z = lerp(az, bz, t); lampM.push(mat4(x, 0.15, z, ry + Math.PI)); lensM.push(mat4(x, 0.15, z, ry + Math.PI)); map.colliders.add({ t: 'c', x, z, r: 0.22, kind: 'pole', e: 0.1 });
        const px = x - Math.cos(ry) * 2.0, pz = z + Math.sin(ry) * 2.0; poolM.push(mat4(px, 0.03, pz, 0, 14, 1, 14)); }
      if (!b.park) for (let k = 0; k < 3; k++) { const t = (k + 1) / 4 + 0.06; const x = lerp(ax, bx, t), z = lerp(az, bz, t); treeM.push(mat4(x, 0.15, z, r() * 6, 0.75 + r() * 0.3)); map.colliders.add({ t: 'c', x, z, r: 0.3, kind: 'tree', e: 0.15 }); }
    }
    if (b.park) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), normalMap: gt.normalMap.clone(), roughness: 0.95 }); gm.map.repeat.set(6, 6); gm.normalMap.repeat.set(6, 6); gm.map.needsUpdate = true;
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(23, 23), gm); g.rotation.x = -Math.PI / 2; g.position.set(cx + sx * 14.5, 0.16, cz + sz * 14.5); g.receiveShadow = true; G.add(g); }
      for (let k = 0; k < 26; k++) { const x = cx + (r() - 0.5) * 50, z = cz + (r() - 0.5) * 50; if (Math.abs(x - cx) < 6 || Math.abs(z - cz) < 6) continue; treeM.push(mat4(x, 0.15, z, r() * 6, 0.9 + r() * 0.5)); map.colliders.add({ t: 'c', x, z, r: 0.35, kind: 'tree', e: 0.15 }); }
      const fbase = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.7, 32), std({ map: TEX.concrete().map, roughness: 0.8 })); fbase.position.set(cx, 0.5, cz); fbase.castShadow = true; G.add(fbase);
      const water = new THREE.Mesh(new THREE.CircleGeometry(4.1, 32), std({ color: 0x2f5f7a, roughness: 0.05, metalness: 0.3, normalMap: TEX.water() })); water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.82, cz); G.add(water);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 3, 16), std({ map: TEX.concrete().map })); col.position.set(cx, 1.5, cz); G.add(col);
      map.colliders.add({ t: 'c', x: cx, z: cz, r: 4.8, kind: 'concrete', e: 0.2 });
    }
    if (b.plaza) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; const lines = [];
      for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(0.12, 5); g.rotateX(-Math.PI / 2); g.translate(cx + k * 2.8, 0.16, cz + s * 9); lines.push(g); }
      G.add(new THREE.Mesh(mergeAll(lines), std({ color: 0xeeeeee, roughness: 0.6 })));
      const slots = []; for (let k = -4; k < 4; k++) for (const s of [-1, 1]) if (r() < 0.55) slots.push({ x: cx + (k + 0.5) * 2.8, z: cz + s * 9, yaw: s > 0 ? 0 : Math.PI, y: 0.15 });
      parked(map, slots, r, ['retro']);
      const cones = []; for (let k = 0; k < 9; k++) cones.push({ x: cx - 20 + k * 5, z: cz, y: 0.15, kind: k % 4 === 3 ? 'barrel' : 'cone' }); for (let k = 0; k < 6; k++) cones.push({ x: cx + 20, z: cz - 12 + k * 5, y: 0.15 }); addCones(map, cones);
    }
  }
  G.add(instanced(lk.pole, std({ color: 0x3b3f45, roughness: 0.5, metalness: 0.6 }), lampM));
  const lensMat = std({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensMat, day: 0, sunset: 0.8, night: 2.6 }); G.add(instanced(lk.lens, lensMat, lensM, false));
  const treeMat = std({ vertexColors: true, roughness: 0.9 }); G.add(instanced(leafyGeo(false), treeMat, treeM));
  const poolMat = new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.32, polygonOffset: true, polygonOffsetFactor: -4 });
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pools = instanced(pg, poolMat, poolM, false); pools.receiveShadow = false; map.nightObjs.push({ obj: pools }); G.add(pools);
  // traffic lights at intersections (state cycles)
  const tlPole = mergeAll([(() => { const g = new THREE.CylinderGeometry(0.12, 0.14, 6, 8); g.translate(0, 3, 0); return g; })(), (() => { const g = new THREE.CylinderGeometry(0.08, 0.08, 5, 6); g.rotateZ(Math.PI / 2); g.translate(2.5, 5.8, 0); return g; })(), (() => { const g = new THREE.BoxGeometry(1.25, 0.42, 0.36); g.translate(4.4, 5.3, 0); return g; })()]);
  const lampGeo = new THREE.CircleGeometry(0.13, 14); lampGeo.rotateY(Math.PI / 2);
  const tlMats = { ns: ['r', 'y', 'g'].map(c => std({ color: 0x111111, emissive: c === 'r' ? 0xff2a1a : c === 'y' ? 0xffb000 : 0x18ff6a, emissiveIntensity: 0 })), ew: ['r', 'y', 'g'].map(c => std({ color: 0x111111, emissive: c === 'r' ? 0xff2a1a : c === 'y' ? 0xffb000 : 0x18ff6a, emissiveIntensity: 0 })) };
  const tlLamps = { ns: [[], [], []], ew: [[], [], []] };
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) { const x = roadC(i), z = roadC(j);
    const corners = [[x + R / 2 + 1, z - R / 2 - 1, Math.PI, 'ns'], [x - R / 2 - 1, z + R / 2 + 1, 0, 'ns'], [x - R / 2 - 1, z - R / 2 - 1, -Math.PI / 2, 'ew'], [x + R / 2 + 1, z + R / 2 + 1, Math.PI / 2, 'ew']];
    for (const [px, pz, ry, grp] of corners) { tlM.push(mat4(px, 0.15, pz, ry)); map.colliders.add({ t: 'c', x: px, z: pz, r: 0.2, kind: 'pole', e: 0.1 }); const ca = Math.cos(ry), sa = Math.sin(ry);
      for (let k = 0; k < 3; k++) { const lx = 4.0 + k * 0.4; for (const f of [1, -1]) { const lz = 0.19 * f; const wx = px + ca * lx + sa * lz, wz = pz - sa * lx + ca * lz; tlLamps[grp][k].push(mat4(wx, 0.15 + 5.3, wz, ry + (f < 0 ? Math.PI : 0))); } } } }
  G.add(instanced(tlPole, std({ color: 0x2a2d31, roughness: 0.5, metalness: 0.5 }), tlM));
  for (const grp of ['ns', 'ew']) for (let k = 0; k < 3; k++) G.add(instanced(lampGeo, tlMats[grp][k], tlLamps[grp][k], false));
  let tlT = 0; map.update = (dt) => { tlT = (tlT + dt) % 24; const ph = tlT < 10 ? 0 : tlT < 12 ? 1 : tlT < 22 ? 2 : 3; const set = (g, r, y, gr) => { tlMats[g][0].emissiveIntensity = r; tlMats[g][1].emissiveIntensity = y; tlMats[g][2].emissiveIntensity = gr; };
    if (ph === 0) { set('ns', 0, 0, 2.5); set('ew', 2.5, 0, 0); } else if (ph === 1) { set('ns', 0, 2.5, 0); set('ew', 2.5, 0, 0); } else if (ph === 2) { set('ns', 2.5, 0, 0); set('ew', 0, 0, 2.5); } else { set('ns', 2.5, 0, 0); set('ew', 0, 2.5, 0); } };
  // parked cars along curbs
  const slots = []; for (let k = 0; k < 10; k++) { const i = 1 + (r() * (N - 1) | 0), j = (r() * N) | 0; const along = roadC(j) + R / 2 + 8 + r() * (B - 16); const side = r() < 0.5 ? 1 : -1; if (r() < 0.5) slots.push({ x: roadC(i) + side * 6.4, z: along, yaw: side > 0 ? Math.PI : 0 }); else slots.push({ x: along, z: roadC(i) + side * 6.4, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2 }); }
  parked(map, slots, r, ['retro']);
  // construction zone cones
  const cz = roadC(3), cx0 = roadC(1) + R / 2 + 10; const cones = []; for (let k = 0; k < 8; k++) cones.push({ x: cx0 + k * 5, z: cz - 5.2 + (k === 0 || k === 7 ? 1.2 : 0) }); cones.push({ x: cx0 + 2.5, z: cz - 6.8, kind: 'barrel' }, { x: cx0 + 30, z: cz - 6.8, kind: 'barrel' }); addCones(map, cones);
  // perimeter walls + skyline
  const wallMat = std({ map: barrierTex(), roughness: 0.8 }); wallMat.map.repeat.set(1, 1);
  for (const [ax, az, bx, bz] of [[-half, -half, half, -half], [half, -half, half, half], [half, half, -half, half], [-half, half, -half, -half]]) {
    const L = Math.hypot(bx - ax, bz - az); const g = new THREE.BoxGeometry(L, 1.1, 0.6); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * L / 8); const m = new THREE.Mesh(g, wallMat); m.position.set((ax + bx) / 2, 0.55, (az + bz) / 2); m.rotation.y = -Math.atan2(bz - az, bx - ax); m.castShadow = true; G.add(m);
    map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.35, kind: 'concrete', e: 0.2 });
  }
  const sky = []; for (let k = 0; k < 90; k++) { const a = k / 90 * Math.PI * 2; const rr = half + 70 + r() * 160; const w = 20 + r() * 40, h = 30 + r() * 160; const g = boxUV(w, h, w, 12, 14.4, (r() * 4 | 0) * 0.25, 0, 0); g.translate(Math.cos(a) * rr, h / 2, Math.sin(a) * rr); sky.push(g); }
  const skyM = new THREE.Mesh(mergeAll(sky), facMats.modern); G.add(skyM);
  map.spawn = { x: roadC(3) - 3.5, z: roadC(2) + 20, yaw: 0 }; map.heliSpawn = { x: roadC(3), z: roadC(3), yaw: 0 };
  map.mini = { kind: 'grid', half, roadC, N };
  return map;
}

// ================================================================== CIRCUIT
function buildCircuit(Q) {
  const map = baseMap('circuit'); const G = map.group; const r = rng(77); map.fogDen = 0.0011;
  const ctrl = [[0, 0], [300, 0], [420, 30], [470, 120], [430, 200], [330, 220], [260, 280], [280, 380], [380, 420], [460, 500], [420, 600], [280, 620], [150, 560], [60, 600], [-80, 580], [-160, 480], [-120, 380], [-200, 300], [-260, 180], [-200, 60], [-100, 8]].map(p => [(p[0] - 100) * 1.6, (p[1] - 300) * 1.6]); // a longer grand-prix lap (x1.6)
  const P = buildPath(ctrl, 2, true); const S = P.S; const w = 14, hw = 7;
  // grass ground
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), normalMap: gt.normalMap.clone(), roughness: 0.95 }); gm.map.repeat.set(550, 550); gm.normalMap.repeat.set(550, 550); gm.map.needsUpdate = gm.normalMap.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground);
  const rt = TEX.road('track'); const tm = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const road = new THREE.Mesh(ribbon(P, -hw, hw, 0.02, rt.len), tm); road.receiveShadow = true; G.add(road);
  // curbs + gravel by curvature
  const kAbs = S.map(s => Math.abs(s.k)); const curbOn = kAbs.map((k, i) => { let m = 0; for (let j = -12; j <= 12; j++) m = Math.max(m, kAbs[(i + j + S.length) % S.length]); return m > 1 / 160; });
  const gravOn = kAbs.map((k, i) => { let m = 0; for (let j = -25; j <= 25; j++) m = Math.max(m, kAbs[(i + j + S.length) % S.length]); return m > 1 / 110; });
  const curbMat = std({ map: TEX.curb(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const gv = TEX.gravel(); const gravMat = std({ map: gv.map, normalMap: gv.normalMap, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const side of [1, -1]) {
    const geos = [], gg = [];
    let cur = []; for (let i = 0; i <= S.length; i++) { const ii = i % S.length; if (i < S.length && curbOn[ii]) cur.push(ii); else { if (cur.length > 3) geos.push(openRibbon(cur.map(k => S[k]), side > 0 ? hw : -hw - 1.3, side > 0 ? hw + 1.3 : -hw, 0.035, 2)); cur = []; } }
    cur = []; for (let i = 0; i <= S.length; i++) { const ii = i % S.length; const outside = Math.sign(S[ii].k) === -side; if (i < S.length && gravOn[ii] && outside) cur.push(ii); else { if (cur.length > 3) gg.push(openRibbon(cur.map(k => S[k]), side > 0 ? hw + 1.3 : -hw - 15, side > 0 ? hw + 15 : -hw - 1.3, 0.015, 12)); cur = []; } }
    if (geos.length) G.add(new THREE.Mesh(mergeAll(geos), curbMat)); if (gg.length) { const m = new THREE.Mesh(mergeAll(gg), gravMat); m.receiveShadow = true; G.add(m); }
  }
  // barriers
  const inner = (s, i) => (Math.sign(S[i].k) === 1 ? 1 : -1);
  const bm = std({ map: barrierTex(), roughness: 0.8, side: THREE.DoubleSide }); bm.map.repeat.set(1, 1);
  for (const side of [1, -1]) {
    const off = (s, i) => side * (hw + (gravOn[i] && Math.sign(S[i].k) === -side ? 17 : 7));
    // smooth offsets
    const offs = S.map((s, i) => off(s, i)); const sm = offs.map((o, i) => { let a = 0; for (let j = -20; j <= 20; j++) a += offs[(i + j + S.length) % S.length]; return a / 41; });
    const g = wallStrip(P, (s, i) => sm[i], 0, 1.1, 8, 2, side); const m = new THREE.Mesh(g, bm); m.castShadow = true; m.receiveShadow = true; G.add(m);
    for (let i = 0; i < S.length; i += 3) { const j = (i + 3) % S.length; const a = S[i], b = S[j]; map.colliders.add({ t: 's', ax: a.x + a.nx * sm[i], az: a.z + a.nz * sm[i], bx: b.x + b.nx * sm[j], bz: b.z + b.nz * sm[j], r: 0.35, kind: 'concrete', e: 0.22 }); }
    if (side === 1) map._offL = sm; else map._offR = sm;
  }
  void inner;
  // start/finish
  const sfI = 50; const sf = S[sfI]; const yaw = Math.atan2(sf.tx, sf.tz);
  const chk = new THREE.Mesh(new THREE.PlaneGeometry(w, 2), std({ map: TEX.checker(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); chk.rotation.set(-Math.PI / 2, 0, -yaw + Math.PI / 2); chk.position.set(sf.x, 0.04, sf.z); G.add(chk);
  const gantry = new THREE.Group(); const gmMat = std({ color: 0x2b2f36, metalness: 0.6, roughness: 0.4 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8, 0.6), gmMat); p.position.set(s * (hw + 2), 4, 0); p.castShadow = true; gantry.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 5, 1.6, 0.8), gmMat); beam.position.y = 8; beam.castShadow = true; gantry.add(beam);
  const banner = cv(512, 64); const bx = banner.getContext('2d'); bx.fillStyle = '#c8102e'; bx.fillRect(0, 0, 512, 64); bx.fillStyle = '#fff'; bx.font = 'bold 40px sans-serif'; bx.textAlign = 'center'; bx.fillText('GRAND PRIX  ·  START / FINISH', 256, 46);
  const bmesh = new THREE.Mesh(new THREE.PlaneGeometry(w + 4.6, 1.3), std({ map: tex(banner, { wrap: false }), emissive: 0xffffff, emissiveMap: tex(banner, { wrap: false }), emissiveIntensity: 0.2 })); bmesh.position.set(0, 8, -0.41); bmesh.rotation.y = Math.PI; gantry.add(bmesh); const bm2 = bmesh.clone(); bm2.position.z = 0.41; bm2.rotation.y = 0; gantry.add(bm2);
  const startLights = []; for (let k = 0; k < 5; k++) { const lm = std({ color: 0x220000, emissive: 0xff1a1a, emissiveIntensity: 0 }); const l = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), lm); l.position.set(-2 + k, 7.4, -0.42); l.rotation.y = Math.PI; gantry.add(l); startLights.push(lm); }
  gantry.position.set(sf.x, 0, sf.z); gantry.rotation.y = yaw; G.add(gantry);
  for (const s of [-1, 1]) map.colliders.add({ t: 'c', x: sf.x + sf.nx * s * (hw + 2), z: sf.z + sf.nz * s * (hw + 2), r: 0.45, kind: 'metal', e: 0.2 });
  // pit building + grandstand along main straight
  const stI0 = 10, stI1 = 140; const mid = S[(stI0 + stI1) / 2 | 0]; const myaw = Math.atan2(mid.tx, mid.tz); const len = (stI1 - stI0) * 2;
  const pit = new THREE.Group(); const pitMat = std({ map: TEX.facade('modern').map, roughness: 0.5 }); const pitB = new THREE.Mesh(new THREE.BoxGeometry(16, 9, len * 0.8), [std({ map: TEX.concrete().map }), pitMat, std({ map: TEX.roofTop().map }), std({ map: TEX.concrete().map }), std({ map: TEX.concrete().map }), std({ map: TEX.concrete().map })]); pitB.position.y = 4.5; pitB.castShadow = true; pitB.receiveShadow = true; pit.add(pitB);
  const pitSide = (map._offL[(stI0 + stI1) / 2 | 0] > 0 ? 1 : -1) * -1; const pOff = pitSide * (hw + 18);
  pit.position.set(mid.x + mid.nx * pOff, 0, mid.z + mid.nz * pOff); pit.rotation.y = myaw; G.add(pit);
  map.colliders.add({ t: 'b', x: pit.position.x, z: pit.position.z, hx: 8, hz: len * 0.4, a: -myaw, kind: 'concrete' });
  const gs = new THREE.Group(); const crowd = std({ map: TEX.terrace(), roughness: 0.85 }); crowd.map.repeat.set(len / 30, 1);
  for (let k = 0; k < 7; k++) { const step = new THREE.Mesh(new THREE.BoxGeometry(3, 1, len * 0.7), [std({ color: 0x555a61 }), std({ color: 0x555a61 }), crowd, std({ color: 0x444 }), std({ color: 0x555a61 }), std({ color: 0x555a61 })]); step.position.set(k * 3, 0.5 + k * 1.1, 0); step.scale.y = 1 + k * 1.1; step.position.y = (1 + k * 1.1) / 2; step.receiveShadow = true; step.castShadow = true; gs.add(step); }
  { const rows = []; for (let k = 0; k < 7; k++) for (const dx of [-0.75, 0.6]) rows.push({ x: k * 3 + dx, y: 1 + k * 1.1, z: 0, ax: 0, az: 1, len: len * 0.66, face: -Math.PI / 2 }); addCrowd(gs, rows, 11); }
  const roofS = new THREE.Mesh(new THREE.BoxGeometry(24, 0.4, len * 0.72), std({ color: 0xdedede, metalness: 0.4, roughness: 0.4 })); roofS.position.set(9, 13, 0); roofS.castShadow = true; gs.add(roofS);
  for (let k = -3; k <= 3; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 13, 8), gmMat); c.position.set(20, 6.5, k * len * 0.1); gs.add(c); }
  const gOff = -pitSide * (hw + 14); gs.position.set(mid.x + mid.nx * gOff, 0, mid.z + mid.nz * gOff); gs.rotation.y = myaw + (pitSide < 0 ? Math.PI : 0); G.add(gs); map.crowd = { x: gs.position.x, z: gs.position.z };
  { const nx = -pitSide * mid.nx, nz = -pitSide * mid.nz; map.colliders.add({ t: 'b', x: gs.position.x + nx * 10, z: gs.position.z + nz * 10, hx: 11, hz: len * 0.36, a: Math.atan2(nz, nx), kind: 'concrete' }); }
  // floodlights & trees
  const lk = lampKit(); const fl = [], fll = [], pools = [], treeM = [], pineM = [];
  for (let i = 0; i < S.length; i += 40) { for (const side of [1, -1]) { const o = side > 0 ? map._offL[i] + side * 2.5 : map._offR[i] + side * 2.5; const s = S[i]; const x = s.x + s.nx * o, z = s.z + s.nz * o; const ry = Math.atan2(-s.nx * side, -s.nz * side) - Math.PI / 2; fl.push(mat4(x, 0, z, ry, 1.4)); fll.push(mat4(x, 0, z, ry, 1.4)); const px = x - Math.cos(ry) * 2.8, pz = z + Math.sin(ry) * 2.8; pools.push(mat4(px, 0.05, pz, 0, 26, 1, 26)); map.colliders.add({ t: 'c', x, z, r: 0.3, kind: 'pole' }); } }
  G.add(instanced(lk.pole, std({ color: 0x3b3f45, roughness: 0.5, metalness: 0.6 }), fl)); const lensMat = std({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: 0 }); map.nightMats.push({ m: lensMat, day: 0, sunset: 0.6, night: 3.5 }); G.add(instanced(lk.lens, lensMat, fll, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const poolMat = new THREE.MeshBasicMaterial({ map: TEX.pool(), color: 0xc8d8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }); const pm = instanced(pg, poolMat, pools, false); map.nightObjs.push({ obj: pm }); G.add(pm);
  const density = Q.density;
  for (let k = 0; k < 2300 * density; k++) { const x = (r() - 0.5) * 2400, z = (r() - 0.5) * 2400; const nr = P.nearest(x, z, 6); if (nr && nr.dist < 40) continue; if (!nr && Math.hypot(x, z) < 800) continue; (r() < 0.5 ? pineM : treeM).push(mat4(x, 0, z, r() * 6, 0.9 + r() * 0.7)); }
  const tmat = std({ vertexColors: true, roughness: 0.9 }); G.add(instanced(leafyGeo(false), tmat, treeM, TREE_SHADOW)); G.add(instanced(pineGeo(false), tmat, pineM, TREE_SHADOW));
  hills(G, r, 2000, 0x5e7a52);
  // cones at chicane
  const ci = 520; const cones = []; for (let k = 0; k < 6; k++) { const s = S[(ci + k * 4) % S.length]; cones.push({ x: s.x + s.nx * (hw + 0.6), z: s.z + s.nz * (hw + 0.6) }); } addCones(map, cones);
  map.surface = (x, z) => { const n = P.nearest(x, z, 1); if (!n) return SURF.grass; if (n.dist < hw) return SURF.asphalt; if (n.dist < hw + 1.3 && curbOn[n.i]) return SURF.curb; const side = Math.sign(n.lat); if (n.dist < hw + 15 && gravOn[n.i] && Math.sign(S[n.i].k) === -side) return SURF.gravel; return SURF.grass; };
  map.height = (x, z) => { const n = P.nearest(x, z, 1); if (n && n.dist > hw && n.dist < hw + 1.3 && curbOn[n.i]) return 0.035; return 0; };
  const sp = S[(sfI - 12 + S.length) % S.length]; map.spawn = { x: sp.x - sp.nx * 3, z: sp.z - sp.nz * 3, yaw: Math.atan2(sp.tx, sp.tz) };
  map.track = { P, sfI, hw: 7 }; map.startLights = startLights; map.mini = { kind: 'path', S };
  return map;
}
function openRibbon(arr, o0, o1, y, vl) { let d = 0; const S = arr.map((s, k) => { if (k) d += Math.hypot(s.x - arr[k - 1].x, s.z - arr[k - 1].z); return Object.assign({}, s, { d }); }); const g = ribbonOpen(S, o0, o1, y, vl); return g; }
function ribbonOpen(S, o0, o1, y, vl) { const pos = [], uv = [], idx = []; for (let i = 0; i < S.length; i++) { const s = S[i]; pos.push(s.x + s.nx * o0, s.h + y, s.z + s.nz * o0, s.x + s.nx * o1, s.h + y, s.z + s.nz * o1); uv.push(0, s.d / vl, 1, s.d / vl); if (i) { const q = (i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); } return g; }
function hills(G, r, R0, col, snow = false, colors, filter, ampK = 1) { // continuous ridged mountain range around the map (smooth shading, grass → rock → snow)
  const pn = new Perlin(r() * 1000 | 0); const NA = Math.round(240 * Math.max(1, R0 / 1000)), NR = 28, WR = 1050 * Math.max(1, R0 / 1400); const pos = new Float32Array((NA + 1) * (NR + 1) * 3), idx = [];
  const amp = (a) => 150 + 230 * (0.5 + 0.5 * pn.fbm(Math.cos(a) * 2.3 + 7, Math.sin(a) * 2.3, 2));
  for (let j = 0; j <= NR; j++) { const t = j / NR; const rr = R0 - 80 + Math.pow(t, 1.15) * WR; const prof = smooth(0, 0.28, t) * (1 - 0.3 * smooth(0.72, 1, t));
    for (let i = 0; i <= NA; i++) { const a = i / NA * Math.PI * 2; const x = Math.cos(a) * rr, z = Math.sin(a) * rr; const m = filter ? (+!!filter(x - 170) + +!!filter(x) + +!!filter(x + 170)) / 3 : 1;
      const y = -16 + (amp(a) * prof * (0.3 + 0.9 * pn.ridge(x / 560, z / 560, 5)) + 16 * prof * pn.fbm(x / 130, z / 130, 3)) * m * ampK; pos.set([x, y, z], (j * (NA + 1) + i) * 3); } }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const base = new THREE.Color(col), nrm = g.attributes.normal; const rock = [0.47, 0.45, 0.42]; const rr2 = rng(5);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
  const cc = g.attributes.color; for (let i = 0; i < cc.count; i++) { const y = pos[i * 3 + 1], ny = nrm.getY(i); const ht = clamp((y + 16) / 380, 0, 1); const slope = 1 - ny; const n = rr2() * 0.08;
    const tr = clamp(smooth(0.25, 0.5, slope + n) * smooth(0.12, 0.4, ht) + smooth(0.5, 0.85, ht) * 0.75, 0, 1); let cr = lerp(base.r, rock[0], tr), cg = lerp(base.g, rock[1], tr), cb = lerp(base.b, rock[2], tr);
    if (snow) { const sn = smooth(0.48, 0.62, ht + n * 1.5) * (1 - smooth(0.45, 0.7, slope)); cr = lerp(cr, 0.93, sn); cg = lerp(cg, 0.95, sn); cb = lerp(cb, 0.99, sn); }
    const sh = 0.82 + 0.25 * ht; cc.setXYZ(i, cr * sh, cg * sh, cb * sh); }
  const m = new THREE.Mesh(g, std({ vertexColors: true, roughness: 1 })); m.receiveShadow = false; G.add(m);
}

// ================================================================== ROAD + TERRAIN maps
function buildLand(theme, Q) {
  const map = baseMap(theme); const G = map.group; const seed = { mountain: 11, desert: 23, snow: 37, coast: 53, canyon: 71, country: 89 }[theme]; const r = rng(seed); const pn = new Perlin(seed);
  const K = 2; // map scale: twice as wide in each direction as before (roads, lakes, hills all spread out)
  const SZ = 1600 * K, NG = Math.round(SZ / (DENS >= 0.6 ? 10 : 12.5)), cell = SZ / NG; const half = SZ / 2;
  const roadW = theme === 'desert' ? 12 : theme === 'canyon' || theme === 'country' ? 8.5 : 10, hw = roadW / 2;
  map.fogDen = theme === 'desert' ? 0.0011 : theme === 'snow' ? 0.0019 : 0.0015;
  if (theme === 'desert') map.fog = { day: 0xe6d2b0, sunset: 0xe39a6a, night: 0x0d1020 };
  if (theme === 'snow') map.fog = { day: 0xdbe4ee, sunset: 0xd9b4a6, night: 0x0b1222 };
  if (theme === 'coast') { map.fog = { day: 0xc6dbee, sunset: 0xeaa684, night: 0x0b1426 }; map.fogDen = 0.0009; }
  if (theme === 'canyon') { map.fog = { day: 0xe2d0b2, sunset: 0xe39f6c, night: 0x0d1020 }; map.fogDen = 0.0014; }
  if (theme === 'country') { map.fog = { day: 0xcfdde6, sunset: 0xe9ad86, night: 0x0b1222 }; map.fogDen = 0.0011; }
  const coastX0 = (z) => 120 + 90 * Math.sin(z / 260) + 40 * Math.sin(z / 97 + 1); const coastX = (z) => K * coastX0(z / K);
  const base = (xw, zw) => { const x = xw / K, z = zw / K; const coastX = coastX0;
    if (theme === 'mountain') { const lake = Math.exp(-(((x - 160) / 170) ** 2 + ((z + 40) / 120) ** 2)); return 55 * pn.ridge(x / 520, z / 520, 5) + 22 * pn.fbm(x / 160 + 3, z / 160, 4) - 70 * lake + smooth(500, 780, Math.hypot(x, z)) * 60; }
    if (theme === 'coast') { const d = coastX(z) - x; return -5 + 7.5 * smooth(-50, 40, d) + 52 * smooth(60, 460, d) * (0.5 + 0.5 * pn.ridge(x / 380, z / 380, 4)) + 9 * pn.fbm(x / 120, z / 120, 3) * smooth(0, 80, d) - 14 * smooth(-40, -260, d); }
    if (theme === 'canyon') { const river = Math.exp(-(((x + 0.35 * z - 60) / 55) ** 2)); return 80 * pn.ridge(x / 420, z / 420, 5) + 26 * pn.fbm(x / 140, z / 140, 4) - 55 * river + smooth(480, 780, Math.hypot(x, z)) * 70; }
    if (theme === 'country') { const rr = Math.hypot(x * 0.9, z * 1.1); const pond = Math.exp(-(((x - 210) / 70) ** 2 + ((z + 160) / 55) ** 2)); return 5 * pn.fbm(x / 260, z / 260, 3) + smooth(380, 720, rr) * (55 + 45 * pn.ridge(x / 300, z / 300, 4)) + 14 * smooth(260, 420, rr) * pn.fbm(x / 90, z / 90, 3) - 9 * pond; }
    if (theme === 'desert') { const d = pn.fbm(x / 300, z / 300, 4) * 22 + Math.abs(Math.sin(x / 55 + pn.noise(x / 200, z / 200) * 3)) * 4; return d + smooth(560, 800, Math.hypot(x, z)) * 30; }
    const lake = Math.exp(-(((x + 120) / 150) ** 2 + ((z - 60) / 110) ** 2)); return 70 * pn.ridge(x / 480, z / 480, 5) + 18 * pn.fbm(x / 140, z / 140, 4) - 75 * lake + smooth(480, 780, Math.hypot(x, z)) * 80;
  };
  // road loop
  const ctrl = []; const nC = theme === 'desert' ? 9 : theme === 'canyon' ? 18 : theme === 'country' ? 13 : 16; const ox = theme === 'coast' ? -150 : 0;
  for (let i = 0; i < nC; i++) { const a = i / nC * Math.PI * 2; const rr = (theme === 'desert' ? 520 : theme === 'coast' ? 340 : theme === 'country' ? 300 : 430) + pn.noise(i * 0.7, 3.3) * (theme === 'desert' ? 120 : theme === 'coast' ? 110 : theme === 'country' ? 140 : 230); ctrl.push([K * (ox + Math.cos(a) * rr), K * Math.sin(a) * rr]); }
  const P = buildPath(ctrl, 2, true); const S = P.S; const n = S.length;
  // road heights: terrain, smoothed, grade limited
  let hs = S.map(s => base(s.x, s.z)); for (let pass = 0; pass < 4; pass++) { const w = 40; const out = hs.map((_, i) => { let a = 0; for (let j = -w; j <= w; j++) a += hs[(i + j + n) % n]; return a / (2 * w + 1); }); hs = out; }
  const water = theme === 'mountain' ? -6 : theme === 'snow' ? -4 : theme === 'coast' ? 0 : theme === 'canyon' ? -12 : theme === 'country' ? -3.2 : -1e9;
  hs = hs.map(h => Math.max(h, water + 3));
  for (let it = 0; it < 3; it++) { for (let i = 1; i < n * 2; i++) { const a = (i - 1) % n, b = i % n; hs[b] = clamp(hs[b], hs[a] - 0.16, hs[a] + 0.16); } for (let i = n * 2; i > 0; i--) { const a = i % n, b = (i - 1) % n; hs[b] = clamp(hs[b], hs[a] - 0.16, hs[a] + 0.16); } }
  for (let pass = 0; pass < 2; pass++) { const w = 6; hs = hs.map((_, i) => { let a = 0; for (let j = -w; j <= w; j++) a += hs[(i + j + n) % n]; return a / (2 * w + 1); }); }
  S.forEach((s, i) => (s.h = hs[i]));
  // terrain grid
  const H = new Float32Array((NG + 1) * (NG + 1)); const flat = hw + 15, blend = hw + 60;
  for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) { const x = -half + i * cell, z = -half + j * cell; let h = base(x, z); const nr = P.nearest(x, z, 5); if (nr && nr.dist < blend) { const t = smooth(flat, blend, nr.dist); h = lerp(nr.h - 0.25, h, t); } H[j * (NG + 1) + i] = h; }
  const terrH = (x, z) => { const fx = clamp((x + half) / cell, 0, NG - 1e-4), fz = clamp((z + half) / cell, 0, NG - 1e-4); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; const a = H[j * (NG + 1) + i], b = H[j * (NG + 1) + i + 1], c = H[(j + 1) * (NG + 1) + i], d = H[(j + 1) * (NG + 1) + i + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  const tg = new THREE.PlaneGeometry(SZ, SZ, NG, NG); tg.rotateX(-Math.PI / 2); const tp = tg.attributes.position; const tuv = tg.attributes.uv;
  // PlaneGeometry after rotateX(-PI/2): vertex order rows along -z..+z? compute directly by position
  for (let k = 0; k < tp.count; k++) { const x = tp.getX(k), z = tp.getZ(k); const i = Math.round((x + half) / cell), j = Math.round((z + half) / cell); tp.setY(k, H[j * (NG + 1) + i]); tuv.setXY(k, x / 6, z / 6); }
  // fix triangle split to match terrH (a-b-c / d-c-b with diag b-c) -> rebuild index
  const idx = []; const vid = (i, j) => { return j * (NG + 1) + i; };
  // map from grid (i,j) to vertex index in PlaneGeometry: PlaneGeometry rows go from +y (top) -> after rotate, z = -y => row 0 is z=-half
  const lookup = new Int32Array((NG + 1) * (NG + 1)); for (let k = 0; k < tp.count; k++) { const i = Math.round((tp.getX(k) + half) / cell), j = Math.round((tp.getZ(k) + half) / cell); lookup[vid(i, j)] = k; }
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const a = lookup[vid(i, j)], b = lookup[vid(i + 1, j)], c = lookup[vid(i, j + 1)], d = lookup[vid(i + 1, j + 1)]; idx.push(a, c, b, d, b, c); }
  tg.setIndex(idx); tg.computeVertexNormals();
  // vertex colors by slope / height
  const nrm = tg.attributes.normal; const cols = new Float32Array(tp.count * 3);
  for (let k = 0; k < tp.count; k++) { const y = tp.getY(k), ny = nrm.getY(k); const slope = 1 - ny; const x = tp.getX(k), z = tp.getZ(k); const nv = pn.noise(x / 40, z / 40) * 0.5 + 0.5; let c;
    if (theme === 'mountain') { const grass = [0.55 + nv * 0.15, 0.62 + nv * 0.1, 0.42], rock = [0.62, 0.6, 0.58]; const t = smooth(0.12, 0.3, slope); c = [lerp(grass[0], rock[0], t), lerp(grass[1], rock[1], t), lerp(grass[2], rock[2], t)]; if (y < water + 1.5) c = [0.55, 0.5, 0.4]; }
    else if (theme === 'coast') { const sand = smooth(4, 1.5, y); const t = smooth(0.14, 0.32, slope); const gr = [0.5 + nv * 0.12, 0.64 + nv * 0.1, 0.38]; c = [lerp(lerp(gr[0], 0.66, t), 1.0, sand), lerp(lerp(gr[1], 0.62, t), 0.92, sand), lerp(lerp(gr[2], 0.56, t), 0.74, sand)]; if (y < 0.3) c = [0.86, 0.78, 0.6]; }
    else if (theme === 'canyon') { const t = smooth(0.16, 0.34, slope); const au = [0.78 + nv * 0.2, 0.62 + nv * 0.08, 0.34]; c = [lerp(au[0], 0.78, t), lerp(au[1], 0.5, t), lerp(au[2], 0.4, t)]; if (y < water + 1.5) c = [0.5, 0.46, 0.38]; }
    else if (theme === 'country') { const t = smooth(0.1, 0.28, slope); const hill = smooth(6, 22, y); const fl = [0.62 + nv * 0.12, 0.68 + nv * 0.08, 0.34], fo = [0.36, 0.5, 0.3]; c = [lerp(lerp(fl[0], fo[0], hill), 0.6, t * 0.6), lerp(lerp(fl[1], fo[1], hill), 0.56, t * 0.6), lerp(lerp(fl[2], fo[2], hill), 0.48, t * 0.6)]; if (y < water + 1.2) c = [0.5, 0.46, 0.36]; }
    else if (theme === 'desert') { const t = smooth(0.15, 0.35, slope); c = [lerp(1, 0.85, t) * (0.92 + nv * 0.1), lerp(0.95, 0.62, t) * (0.92 + nv * 0.1), lerp(0.9, 0.5, t)]; }
    else { const t = smooth(0.25, 0.45, slope); c = [lerp(0.98, 0.6, t), lerp(0.99, 0.62, t), lerp(1, 0.66, t)]; }
    cols.set(c, k * 3); }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const gtex = theme === 'mountain' || theme === 'canyon' ? TEX.forest() : theme === 'coast' || theme === 'country' ? TEX.grass() : theme === 'desert' ? TEX.sand() : TEX.snow();
  const tmat = std({ map: gtex.map, normalMap: gtex.normalMap, vertexColors: true, roughness: theme === 'snow' ? 0.7 : 0.95 }); if (water > -1e8 && theme !== 'snow') uwShade(tmat, water, map); macroShade(tmat, theme === 'snow' ? 0.5 : 1);
  const terrain = new THREE.Mesh(tg, tmat); terrain.receiveShadow = true; G.add(terrain);
  // road ribbon + shoulders
  const kind = theme === 'desert' ? 'highway' : theme === 'snow' ? 'snow' : theme === 'canyon' ? 'dirt' : 'mountain'; const rt = TEX.road(kind);
  const rm = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: theme === 'snow' ? 0.55 : theme === 'canyon' ? 0.95 : 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const road = new THREE.Mesh(ribbon(P, -hw, hw, 0.03, rt.len), rm); road.receiveShadow = true; G.add(road);
  const shoulderMat = std({ map: (theme === 'desert' || theme === 'coast' ? TEX.sand() : theme === 'snow' ? TEX.snow() : TEX.gravel()).map, roughness: 1, color: theme === 'mountain' || theme === 'canyon' ? 0x9a9488 : 0xffffff });
  for (const s of [1, -1]) { const g = ribbon(P, s > 0 ? hw : -hw - 2.5, s > 0 ? hw + 2.5 : -hw, -0.05, 6); const m = new THREE.Mesh(g, shoulderMat); m.receiveShadow = true; G.add(m); }
  // water
  if (water > -1e8) {
    const wm = theme === 'snow' ? std({ color: 0xcfe2f0, roughness: 0.08, metalness: 0.2, normalMap: TEX.water(), normalScale: new THREE.Vector2(0.15, 0.15) }) : std({ color: 0x1f4a5c, roughness: 0.04, metalness: 0.5, normalMap: TEX.water(), normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity: 0.92 });
    if (theme === 'coast') { wm.color.set(0x16506e); wm.opacity = 0.94; }
    const wplane = new THREE.Mesh(new THREE.PlaneGeometry(theme === 'coast' ? 9000 : SZ, theme === 'coast' ? 9000 : SZ), wm); if (theme === 'coast') { wm.normalMap = TEX.water().clone(); wm.normalMap.repeat.set(220, 220); wm.normalMap.needsUpdate = true; } wplane.rotation.x = -Math.PI / 2; wplane.position.y = water; wplane.receiveShadow = true; G.add(wplane); if (theme !== 'snow') underside(G, wm, theme === 'coast' ? 9000 : SZ, water);
    if (theme === 'mountain' || theme === 'coast' || theme === 'canyon' || theme === 'country') map.update = (dt, t) => { wm.normalMap.offset.set(t * 0.004, t * 0.002); if (map.boats) for (const b of map.boats) { b.position.y = Math.sin(t * 0.8 + b.userData.p) * 0.25; b.rotation.z = Math.sin(t * 0.6 + b.userData.p) * 0.06; } if (map.beam) map.beam.rotation.y = t * 0.8; };
  }
  // guardrails where terrain drops
  const postGeo = new THREE.BoxGeometry(0.12, 0.9, 0.12); postGeo.translate(0, 0.45, 0); const posts = [];
  const railMat = std({ map: railTex(), metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide });
  const delin = [], delinR = [];
  for (const side of [1, -1]) {
    const need = S.map(s => { const o = side * (hw + 7); return terrH(s.x + s.nx * o, s.z + s.nz * o) < s.h - 3; });
    const on = need.map((v, i) => { for (let j = -15; j <= 15; j++) if (need[(i + j + n) % n]) return true; return false; });
    let cur = []; const segs = [];
    for (let i = 0; i <= n; i++) { const ii = i % n; if (i < n && on[ii]) cur.push(ii); else { if (cur.length > 4) segs.push(cur); cur = []; } }
    const o = side * (hw + 2.2); const geos = [];
    for (const sg of segs) { const sub = sg.map(k => S[k]); const pseudo = { S: sub, len: 0 }; let d = 0; pseudo.S = sub.map((s, k) => { if (k) d += 2; return Object.assign({}, s, { d }); }); pseudo.len = d;
      geos.push(wallOpen(pseudo.S, o, 0.45, 0.8, 4, side));
      for (let k = 0; k < sg.length; k += 2) { const s = S[sg[k]]; posts.push(mat4(s.x + s.nx * (o + side * 0.08), s.h, s.z + s.nz * (o + side * 0.08), 0)); }
      for (let k = 0; k + 2 < sg.length; k += 2) { const a = S[sg[k]], b = S[sg[k + 2]]; map.colliders.add({ t: 's', ax: a.x + a.nx * o, az: a.z + a.nz * o, bx: b.x + b.nx * o, bz: b.z + b.nz * o, r: 0.25, kind: 'metal', e: 0.25 }); } }
    if (geos.length) { const m = new THREE.Mesh(mergeAll(geos), railMat); m.castShadow = true; G.add(m); }
    for (let i = 0; i < n; i += 13) { if (on[i]) continue; const s = S[i]; const x = s.x + s.nx * side * (hw + 2.0), z = s.z + s.nz * side * (hw + 2.0); delin.push(mat4(x, s.h, z, Math.atan2(s.tx, s.tz))); delinR.push(mat4(x, s.h, z, Math.atan2(s.tx, s.tz))); }
  }
  G.add(instanced(postGeo, std({ color: 0x8c939a, metalness: 0.7, roughness: 0.4 }), posts));
  const dg = new THREE.BoxGeometry(0.1, 1.0, 0.1); dg.translate(0, 0.5, 0); G.add(instanced(dg, std({ color: 0xf0f0f0, roughness: 0.5 }), delin, false));
  const dr = new THREE.BoxGeometry(0.11, 0.12, 0.08); dr.translate(0, 0.85, 0); const drm = std({ color: 0xffaa22, emissive: 0xffa020, emissiveIntensity: 0.1 }); map.nightMats.push({ m: drm, day: 0.1, sunset: 0.6, night: 1.6 }); G.add(instanced(dr, drm, delinR, false));
  // vegetation / props
  const density = Q.density; const pine = [], leafy = [], cacti = [], rocks = [];
  const NT = (theme === 'desert' ? 500 : theme === 'coast' ? 1600 : theme === 'country' ? 2600 : 3800) * K * K * 0.7; let placed = 0; const palms = [], yellow = [];
  for (let k = 0; k < NT * density * 2 && placed < NT * density; k++) {
    const x = (r() - 0.5) * (SZ - 60), z = (r() - 0.5) * (SZ - 60); const nr = P.nearest(x, z, 2); if (nr && nr.dist < hw + 7) continue; const y = terrH(x, z); if (y < water + 0.5) continue;
    const hx = terrH(x + 2, z) - y, hz = terrH(x, z + 2) - y; if (Math.hypot(hx, hz) > 1.6) continue; placed++;
    if (theme === 'desert') { if (r() < 0.6) { cacti.push(mat4(x, y - 0.2, z, r() * 6, 0.7 + r() * 0.6)); map.colliders.add({ t: 'c', x, z, r: 0.45, kind: 'tree' }); } else { const s = 0.6 + r() * 2.2; rocks.push(mat4(x, y, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: s * 1.0, kind: 'rock' }); } }
    else if (theme === 'coast') { const s = 0.85 + r() * 0.5; if (y < 9) { palms.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.35, kind: 'tree' }); } else { leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree' }); } }
    else if (theme === 'country') { if (y < 7 && r() < 0.85) { placed--; continue; } const s = 0.8 + r() * 0.6; if (r() < 0.45) pine.push(mat4(x, y - 0.1, z, r() * 6, s, s * 1.1, s)); else leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree', e: 0.12 }); }
    else if (theme === 'canyon') { const s = 0.8 + r() * 0.7; const q = r(); if (q < 0.3) pine.push(mat4(x, y - 0.1, z, r() * 6, s)); else if (q < 0.65) leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); else yellow.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree', e: 0.12 }); if (r() < 0.08) { const rs = 0.6 + r() * 1.8; rocks.push(mat4(x + 3, terrH(x + 3, z), z, r() * 6, rs)); map.colliders.add({ t: 'c', x: x + 3, z, r: rs, kind: 'rock' }); } }
    else { const s = 0.8 + r() * 0.7; if (theme === 'snow' || r() < 0.65) pine.push(mat4(x, y - 0.1, z, r() * 6, s, s * (0.9 + r() * 0.4), s)); else leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree', e: 0.12 }); if (r() < 0.06) { const rs = 0.5 + r() * 1.5; rocks.push(mat4(x + 3, terrH(x + 3, z), z, r() * 6, rs)); map.colliders.add({ t: 'c', x: x + 3, z, r: rs, kind: 'rock' }); } }
  }
  const vmat = std({ vertexColors: true, roughness: 0.9 });
  if (pine.length) G.add(instanced(pineGeo(theme === 'snow'), vmat, pine, TREE_SHADOW));
  if (leafy.length) G.add(instanced(leafyGeo(theme === 'canyon' ? true : r() < 0.3), vmat, leafy, TREE_SHADOW));
  if (yellow.length) G.add(instanced(leafyGeo('yellow'), vmat, yellow, TREE_SHADOW));
  if (palms.length) G.add(instanced(palmGeo(), vmat, palms, TREE_SHADOW));
  if (cacti.length) G.add(instanced(cactusGeo(), std({ vertexColors: true, roughness: 0.8, flatShading: true }), cacti, TREE_SHADOW));
  if (rocks.length) { const rt2 = theme === 'desert' ? TEX.redrock() : TEX.rock(); G.add(instanced(rockGeo(3), std({ map: rt2.map, normalMap: rt2.normalMap, roughness: 0.95, color: theme === 'snow' ? 0xd8dde4 : 0xffffff }), rocks)); }
  // far mountains / mesas
  if (theme === 'desert') {
    const mt = TEX.redrock(); const mm = std({ map: mt.map, normalMap: mt.normalMap, roughness: 1 }); mm.map.repeat.set(3, 2);
    for (let k = 0; k < 22; k++) { const a = r() * Math.PI * 2, rr = (900 + r() * 500) * K; const w0 = (80 + r() * 160) * 1.5, h0 = (60 + r() * 120) * 1.4; const sh = new THREE.Shape(); const pts = 10; for (let i = 0; i < pts; i++) { const aa = i / pts * Math.PI * 2; const rad = w0 * (0.7 + r() * 0.5); sh.lineTo(Math.cos(aa) * rad, Math.sin(aa) * rad); } const g = new THREE.ExtrudeGeometry(sh, { depth: h0, bevelEnabled: true, bevelSize: 14, bevelThickness: 18, bevelSegments: 2 }); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mm); m.position.set(Math.cos(a) * rr, -10, Math.sin(a) * rr); G.add(m); }
    const tp2 = [], wires = []; for (let i = 0; i < n; i += 30) { const s = S[i]; const x = s.x + s.nx * (hw + 9), z = s.z + s.nz * (hw + 9); tp2.push(mat4(x, s.h, z, Math.atan2(s.tx, s.tz))); map.colliders.add({ t: 'c', x, z, r: 0.2, kind: 'pole' }); }
    const pg = mergeAll([(() => { const g = new THREE.CylinderGeometry(0.12, 0.16, 9, 6); g.translate(0, 4.5, 0); return g; })(), (() => { const g = new THREE.BoxGeometry(2.2, 0.12, 0.12); g.translate(0, 8.4, 0); return g; })()]);
    G.add(instanced(pg, std({ color: 0x6b5138, roughness: 0.9 }), tp2)); void wires;
  } else if (theme === 'coast') { hills(G, r, 1000 * K, 0x58744c, false, null, (x) => x < 100 * K); coastExtras(map, G, r, terrH, P, S, hw, coastX); }
  else hills(G, r, 1000 * K, theme === 'snow' ? 0x8c97a3 : theme === 'canyon' ? 0x8a6a48 : theme === 'country' ? 0x4f6b47 : 0x55704a, theme !== 'canyon' && theme !== 'country');
  if (theme === 'canyon') canyonExtras(map, G, r, P, S, hw);
  if (theme === 'country') countryExtras(map, G, r, terrH, P, S, hw, water);
  // boundary
  for (const [ax, az, bx, bz] of [[-half + 25, -half + 25, half - 25, -half + 25], [half - 25, -half + 25, half - 25, half - 25], [half - 25, half - 25, -half + 25, half - 25], [-half + 25, half - 25, -half + 25, -half + 25]]) map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.5, kind: 'rock' });
  // surfaces & heights
  const offSurf = theme === 'desert' ? SURF.sand : theme === 'snow' ? SURF.snow : SURF.grass; const roadSurf = theme === 'snow' ? SURF.snowroad : theme === 'canyon' ? SURF.dirtroad : SURF.asphalt;
  map.height = (x, z) => { const nr = P.nearest(x, z, 1); if (nr && nr.dist < hw + 0.2) return nr.h + 0.03; const t = terrH(x, z); if (nr && nr.dist < hw + 2.6) return Math.max(t, nr.h - 0.05); return t; };
  map.surface = (x, z) => { const nr = P.nearest(x, z, 1); if (nr && nr.dist < hw) return roadSurf; const y = terrH(x, z); if (y < water - 0.3) return theme === 'snow' ? SURF.ice : SURF.water; if (nr && nr.dist < hw + 2.6) return theme === 'mountain' || theme === 'canyon' ? SURF.gravel : theme === 'coast' ? SURF.sand : offSurf; if (theme === 'coast' && y < 3.5) return SURF.sand; if (theme === 'mountain' || theme === 'canyon') { const hx = terrH(x + 1, z) - y; return Math.abs(hx) > 0.5 ? SURF.dirt : SURF.grass; } return offSurf; };
  if (theme === 'snow') { const ice = map.surface; map.surface = (x, z) => { const s = ice(x, z); if (s === SURF.ice) return s; const y = terrH(x, z); if (y < water + 0.2 && !(P.nearest(x, z, 1)?.dist < hw)) return SURF.ice; return s; }; map.height = ((h0) => (x, z) => Math.max(h0(x, z), terrH(x, z) < water ? water : -1e9))(map.height); }
  const s0 = S[0]; if (theme === 'mountain' || theme === 'coast' || theme === 'canyon' || theme === 'country') map.height = ((h0) => (x, z) => Math.max(h0(x, z), water - 0.6))(map.height);
  map.spawn = { x: s0.x - s0.nx * 2.5, z: s0.z - s0.nz * 2.5, yaw: Math.atan2(s0.tx, s0.tz) };
  if (water > -1e8 && theme !== 'snow') {
    map.water = (x, z) => { if (terrH(x, z) >= water - 0.4) return null; const nr = P.nearest(x, z, 1); return nr && nr.dist < hw + 1.5 && nr.h > water - 0.5 ? null : water; }; map.seabed = terrH;
    // boat launch: the deep-water spot nearest the start, pointing at open water
    let best = null; const deep = (x, z, d) => terrH(x, z) < water - d && !(P.nearest(x, z, 1)?.dist < hw + 8);
    for (let gx = -half + 40; gx < half - 40; gx += 12) for (let gz = -half + 40; gz < half - 40; gz += 12) { if (!deep(gx, gz, 4)) continue; let ok = true; for (let a = 0; a < 8 && ok; a++) ok = deep(gx + Math.cos(a * 0.785) * 14, gz + Math.sin(a * 0.785) * 14, 2.5); if (!ok) continue; const dd = Math.hypot(gx - s0.x, gz - s0.z); if (!best || dd < best.d) best = { x: gx, z: gz, d: dd }; }
    if (best) { let by = 0, bd = -1; for (let a = 0; a < 16; a++) { const ya = a / 16 * Math.PI * 2; let run = 0; for (let k = 1; k <= 12; k++) { if (!deep(best.x + Math.sin(ya) * k * 8, best.z + Math.cos(ya) * k * 8, 2)) break; run = k; } if (run > bd) { bd = run; by = ya; } } map.waterSpawn = { x: best.x, z: best.z, yaw: by }; let ds = null; for (let gx = -half + 40; gx < half - 40; gx += 12) for (let gz = -half + 40; gz < half - 40; gz += 12) { if (!deep(gx, gz, 12)) continue; let ok = true; for (let a = 0; a < 8 && ok; a++) ok = deep(gx + Math.cos(a * 0.785) * 16, gz + Math.sin(a * 0.785) * 16, 7); if (!ok) continue; const dd = Math.hypot(gx - best.x, gz - best.z); if (!ds || dd < ds.d) ds = { x: gx, z: gz, d: dd }; } if (ds) map.subSpawn = { x: ds.x, z: ds.z, yaw: Math.atan2(ds.x - best.x, ds.z - best.z) || by }; }
    seaLife(map, G, r, () => { const x = (r() - 0.5) * (SZ - 80), z = (r() - 0.5) * (SZ - 80); const y = terrH(x, z); return y < water - 1.5 ? { x, z, y, d: water - y } : null; }, water, { kelp: theme === 'coast' ? 900 : 380, rocks: theme === 'coast' ? 200 : 90, schools: theme === 'coast' ? 10 : 5, fishR: theme === 'coast' ? 12 : 8, coral: theme === 'coast', wreck: theme === 'coast' && best ? { x: best.x + Math.sin(map.waterSpawn.yaw) * 90, z: best.z + Math.cos(map.waterSpawn.yaw) * 90 } : null });
  }
  addGroundCover(map, G, r, terrH, P, S, hw, water, theme);
  map.mini = { kind: 'path', S }; map.track = null; map.race = { P, sfI: 0, hw }; map.snow = theme === 'snow';
  return map;
}
function wallOpen(S, o, y0, y1, vl, faceIn) { const pos = [], uv = [], idx = []; for (let i = 0; i < S.length; i++) { const s = S[i]; const x = s.x + s.nx * o, z = s.z + s.nz * o; pos.push(x, s.h + y0, z, x, s.h + y1, z); uv.push(s.d / vl, 0, s.d / vl, 1); if (i) { const q = (i - 1) * 2; if (faceIn > 0) idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); else idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }


// ------------------------------------------------------------------ extra kit: palms, boats, lighthouse, planes, ramps
function palmGeo() {
  if (KIT.palm) return KIT.palm; const parts = []; const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3(Math.sin(t * 1.2) * 1.1 * t, t * 8.5, 0)); }
  const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.2, 7); colorGeo(trunk, (x, y) => { const ring = 0.85 + 0.15 * Math.sin(y * 9); return [0.5 * ring, 0.4 * ring, 0.27 * ring]; }); parts.push(trunk);
  const top = pts[10]; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const g = new THREE.PlaneGeometry(0.9, 4.2, 1, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 2.1; const t = y / 4.2; p.setXYZ(i, p.getX(i) * (1 - t * 0.7), -t * t * 1.8, y); } g.rotateX(0.25); g.rotateY(a); g.translate(top.x, top.y, top.z); colorGeo(g, (x, y) => [0.2 + (8.5 - y) * 0.02, 0.45, 0.14]); parts.push(g); }
  for (let k = 0; k < 4; k++) { const c = new THREE.SphereGeometry(0.16, 6, 5); c.translate(top.x + Math.cos(k * 1.6) * 0.25, top.y - 0.3, Math.sin(k * 1.6) * 0.25); colorGeo(c, () => [0.35, 0.25, 0.12]); parts.push(c); }
  return (KIT.palm = mergeAll(parts));
}
function woodTex() { if (KIT.wood) return KIT.wood; const c = cv(256, 256); const x = c.getContext('2d'); const r = rng(9); for (let i = 0; i < 8; i++) { x.fillStyle = `hsl(${28 + r() * 8},${45 + r() * 15}%,${42 + r() * 12}%)`; x.fillRect(0, i * 32, 256, 31); for (let k = 0; k < 40; k++) { x.fillStyle = 'rgba(60,35,15,.25)'; x.fillRect(r() * 256, i * 32 + r() * 30, 30 + r() * 60, 1); } x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, i * 32 + 31, 256, 1); } return (KIT.wood = tex(c)); }
function hazardTex() { if (KIT.haz) return KIT.haz; const c = cv(256, 32); const x = c.getContext('2d'); x.fillStyle = '#f2c200'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#111'; for (let i = -2; i < 12; i++) { x.beginPath(); x.moveTo(i * 32, 32); x.lineTo(i * 32 + 16, 32); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 + 16, 0); x.fill(); } return (KIT.haz = tex(c)); }
function signTex(text, bg = '#c8102e', fg = '#fff', w = 1024, h = 256) { const c = cv(w, h); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = `900 ${h * 0.55 | 0}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h * 0.54); return tex(c, { wrap: false }); }

function coastExtras(map, G, r, terrH, P, S, hw, coastX) {
  // lighthouse on a headland
  const lz = 330, lx = coastX(lz) - 26, ly = terrH(lx, lz);
  const lh = new THREE.Group(); lh.position.set(lx, ly - 0.5, lz);
  const white = std({ color: 0xf4f4f0, roughness: 0.6 }), red = std({ color: 0xc8202a, roughness: 0.5 });
  for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.3 - (i + 1) * 0.12, 2.3 - i * 0.12, 3, 24), i % 2 ? red : white); seg.position.y = 1.5 + i * 3; seg.castShadow = true; lh.add(seg); }
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 24), std({ color: 0x222 })); gal.position.y = 18.2; lh.add(gal);
  const lampM = std({ color: 0xfff4c0, emissive: 0xffe08a, emissiveIntensity: 0.3 }); map.nightMats.push({ m: lampM, day: 0.3, sunset: 2, night: 4 });
  const lan = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 16), std({ color: 0x9fc4d8, metalness: 0.4, roughness: 0.05, transparent: true, opacity: 0.5 })); lan.position.y = 19.5; lh.add(lan);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), lampM); bulb.position.y = 19.5; lh.add(bulb);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red); dome.position.y = 20.6; lh.add(dome);
  const beam = new THREE.Group(); beam.position.y = 19.5; const bg = new THREE.ConeGeometry(6, 90, 20, 1, true); bg.rotateZ(Math.PI / 2); bg.translate(45, 0, 0); const bm = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); beam.add(new THREE.Mesh(bg, bm)); lh.add(beam); map.beam = beam; map.nightObjs.push({ obj: beam });
  G.add(lh); map.colliders.add({ t: 'c', x: lx, z: lz, r: 2.5, kind: 'concrete', h: 21 });
  // sailboats
  map.boats = []; const hullM = std({ color: 0xf6f6f2, roughness: 0.4 }); const sailCols = [0xffffff, 0xf4e3c8, 0xd94b3b, 0x2f6db5];
  for (let k = 0; k < 9; k++) { const z = (r() - 0.5) * 1600; const x = coastX(z) + 160 + r() * 900; const b = new THREE.Group(); const sh = new THREE.Shape(); sh.moveTo(-1.2, 0); sh.lineTo(1.2, 0); sh.quadraticCurveTo(1.3, 3, 0, 5.5); sh.quadraticCurveTo(-1.3, 3, -1.2, 0); const hg = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.2 }); hg.rotateX(Math.PI / 2); hg.translate(0, 0.9, -2.7); b.add(new THREE.Mesh(hg, hullM));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 9, 6), std({ color: 0xcccccc })); mast.position.y = 5.3; b.add(mast); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.4, -0.1, 0, 9.4, -0.1, 0, 1.4, -3.2], 3)); sg.computeVertexNormals(); b.add(new THREE.Mesh(sg, std({ color: sailCols[k % 4], side: THREE.DoubleSide, roughness: 0.8 })));
    const sg2 = new THREE.BufferGeometry(); sg2.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0.2, 0, 8.6, 0.1, 0, 1.6, 2.4], 3)); sg2.computeVertexNormals(); b.add(new THREE.Mesh(sg2, std({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 })));
    b.position.set(x, 0, z); b.rotation.y = r() * 6; b.userData.p = r() * 6; G.add(b); map.boats.push(b); }
  // beach umbrellas
  const cols = [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0xffffff, 0xe67e22]; let n = 0;
  for (let i = 0; i < S.length && n < 26; i += 7) { const s = S[i]; for (const side of [1, -1]) { const o = side * (hw + 9 + r() * 10); const x = s.x + s.nx * o, z = s.z + s.nz * o; const y = terrH(x, z); if (y < 0.4 || y > 2.6 || r() < 0.5) continue; const u = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6), std({ color: 0xdddddd })); pole.position.y = 1.2; u.add(pole); const cg = new THREE.ConeGeometry(1.3, 0.5, 12, 1, true); const cm = std({ color: cols[n % 6], side: THREE.DoubleSide, roughness: 0.7 }); const cone = new THREE.Mesh(cg, cm); cone.position.y = 2.45; cone.castShadow = true; u.add(cone); const towel = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.8), std({ color: cols[(n + 2) % 6], roughness: 0.9 })); towel.rotation.x = -Math.PI / 2; towel.position.set(1.0, 0.03, 0); u.add(towel); u.position.set(x, y, z); u.rotation.y = r() * 6; G.add(u); map.colliders.add({ t: 'c', x, z, r: 0.12, kind: 'pole', h: 2.6 }); n++; } }
}
function canyonExtras(map, G, r, P, S, hw) {
  const s0 = S[4]; const yaw = Math.atan2(s0.tx, s0.tz); const arch = new THREE.Group(); const m = std({ color: 0x2b2f36, metalness: 0.5, roughness: 0.4 });
  for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.5, 0.6), m); p.position.set(sd * (hw + 1.5), 3.25, 0); p.castShadow = true; arch.add(p); }
  const ban = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 3.6, 1.4, 0.3), [m, m, m, m, std({ map: signTex('AUTUMN RALLY · 가을 협곡', '#e0621b'), roughness: 0.6 }), std({ map: signTex('FINISH · 결승', '#1b1b1b'), roughness: 0.6 })]); ban.position.y = 6.2; arch.add(ban);
  arch.position.set(s0.x, s0.h, s0.z); arch.rotation.y = yaw; G.add(arch); for (const sd of [-1, 1]) map.colliders.add({ t: 'c', x: s0.x + s0.nx * sd * (hw + 1.5), z: s0.z + s0.nz * sd * (hw + 1.5), r: 0.45, kind: 'metal', h: 6.5 });
  // hay bales on corner outsides + chevrons
  const hay = [], chev = []; const kAbs = S.map(s => Math.abs(s.k));
  for (let i = 0; i < S.length; i += 3) { if (kAbs[i] < 1 / 45) continue; const side = -Math.sign(S[i].k); const s = S[i]; const o = side * (hw + 1.6); if (i % 9 === 0) hay.push({ x: s.x + s.nx * o, z: s.z + s.nz * o, y: s.h, kind: 'hay' }); if (i % 21 === 0) chev.push(mat4(s.x + s.nx * side * (hw + 3.2), s.h, s.z + s.nz * side * (hw + 3.2), Math.atan2(s.tx, s.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2))); }
  addCones(map, hay.slice(0, 70));
  if (chev.length) { const cg = new THREE.BoxGeometry(1.4, 0.7, 0.06); cg.translate(0, 1.2, 0); const ct = (() => { const c = cv(256, 128); const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#ffd200'; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(30 + k * 70, 14); x.lineTo(80 + k * 70, 64); x.lineTo(30 + k * 70, 114); x.lineTo(55 + k * 70, 114); x.lineTo(105 + k * 70, 64); x.lineTo(55 + k * 70, 14); x.fill(); } return tex(c, { wrap: false }); })(); const cm = std({ map: ct, roughness: 0.5, emissive: 0x332200, emissiveMap: ct, emissiveIntensity: 0.2 }); map.nightMats.push({ m: cm, day: 0.2, sunset: 0.5, night: 1.2 }); G.add(instanced(cg, cm, chev)); const pg = new THREE.CylinderGeometry(0.04, 0.04, 1, 6); pg.translate(0, 0.45, 0); G.add(instanced(pg, std({ color: 0x777 }), chev)); }
}

// ------------------------------------------------------------------ AIRPORT
function jetGeo(livery) {
  const key = 'jet' + livery; if (KIT[key]) return KIT[key];
  const L = 38, R = 2.0; const prof = []; for (let i = 0; i <= 40; i++) { const y = -L / 2 + L * i / 40; let r = R; const tn = (y - (L / 2 - 5.5)) / 5.5; if (tn > 0) r = R * Math.sqrt(Math.max(0, 1 - tn * tn)) * 0.98 + 0.02; const tt = ((-L / 2 + 10) - y) / 10; if (tt > 0) r = R * (1 - tt * 0.82); prof.push(new THREE.Vector2(Math.max(0.01, r), y)); }
  const fg = new THREE.LatheGeometry(prof, 32); fg.rotateX(Math.PI / 2);
  const c = cv(512, 1024); const x = c.getContext('2d'); x.fillStyle = '#f4f5f7'; x.fillRect(0, 0, 512, 1024); x.fillStyle = '#b9bec5'; x.fillRect(0, 0, 512 * 0.18, 1024); x.fillRect(512 * 0.82, 0, 512 * 0.18, 1024);
  x.fillStyle = livery; for (const u of [0.31, 0.69]) x.fillRect(512 * (u - 0.035), 1024 * 0.06, 512 * 0.03, 1024 * 0.88);
  x.fillStyle = '#1d2733'; for (const u of [0.27, 0.73]) for (let v = 0.2; v < 0.86; v += 0.016) { x.beginPath(); x.roundRect(512 * u - 5, 1024 * v, 10, 9, 3); x.fill(); }
  x.fillStyle = '#121820'; x.fillRect(512 * 0.4, 1024 * 0.93, 512 * 0.2, 1024 * 0.02);
  for (const [u, rot] of [[0.215, -Math.PI / 2], [0.785, Math.PI / 2]]) { x.save(); x.translate(512 * u, 1024 * 0.55); x.rotate(rot); x.fillStyle = livery; x.font = '900 30px sans-serif'; x.textAlign = 'center'; x.fillText('SKY KOREA', 0, 10); x.restore(); }
  const ft = tex(c, { wrap: false }); const fuseM = std({ map: ft, roughness: 0.35, metalness: 0.2 }); const liv = std({ color: livery, roughness: 0.35, metalness: 0.2 }); const wingM = std({ color: 0xd8dce1, roughness: 0.4, metalness: 0.4 }); const darkM = std({ color: 0x2a2d33, roughness: 0.5, metalness: 0.5 });
  const wing = (span, root, tip, sweep, thick) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(span, -sweep); s.lineTo(span, -sweep - tip); s.lineTo(0, -root); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g; };
  const wings = []; for (const sd of [1, -1]) { const w = wing(17, 7.5, 1.8, 7, 0.35); if (sd < 0) w.scale(-1, 1, 1); w.rotateZ(sd * 0.08); w.translate(0, 2.4, 4); wings.push(w); const st = wing(6.5, 3.6, 1.3, 3.2, 0.2); if (sd < 0) st.scale(-1, 1, 1); st.translate(0, 4.2, -14.5); wings.push(st); }
  const fin = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-6.5, 0); s.lineTo(-10, 7.5); s.lineTo(-7.6, 7.5); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(-0.15, 5.2, -13); return g; })();
  const eng = []; for (const sd of [1, -1]) { const n = new THREE.CylinderGeometry(1.25, 1.05, 4.2, 20, 1, true); n.rotateX(Math.PI / 2); n.translate(sd * 6.3, 1.9, 6.4); eng.push(n); const py = new THREE.BoxGeometry(0.3, 1.0, 3); py.translate(sd * 6.3, 2.8, 5.2); eng.push(py); }
  const fan = []; for (const sd of [1, -1]) { const f = new THREE.CircleGeometry(1.15, 20); f.translate(sd * 6.3, 1.9, 8.45); fan.push(f); }
  const gear = []; for (const [gx, gz] of [[0, 14], [2.8, 0.5], [-2.8, 0.5]]) { const leg = new THREE.CylinderGeometry(0.15, 0.15, 2.2, 8); leg.translate(gx, 1.3, gz); gear.push(leg); const wh = new THREE.CylinderGeometry(0.55, 0.55, 0.45, 16); wh.rotateZ(Math.PI / 2); wh.translate(gx, 0.55, gz); gear.push(wh); }
  const fuse = fg.clone(); fuse.translate(0, 3.6, 0);
  return (KIT[key] = [[fuse, fuseM], [mergeAll(wings), wingM], [mergeAll([fin]), liv], [mergeAll(eng), wingM], [mergeAll(fan), darkM], [mergeAll(gear), darkM]]);
}
function buildAirport(Q) {
  const map = baseMap('airport'); const G = map.group; const r = rng(404); map.fogDen = 0.0008; map.fog = { day: 0xc4d6e8, sunset: 0xe6a87e, night: 0x0b1020 };
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), normalMap: gt.normalMap.clone(), roughness: 0.95 }); gm.map.repeat.set(500, 500); gm.normalMap.repeat.set(500, 500); gm.map.needsUpdate = gm.normalMap.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground); gm.map.repeat.set(1100, 1100); gm.normalMap.repeat.set(1100, 1100);
  const rects = []; const flat = (w, l, x, z, mat, rot = 0, y = 0.02, vLen = 0) => { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); if (vLen) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * l / vLen); } if (rot) g.rotateY(rot); g.translate(x, y, z); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; G.add(m); return m; };
  const rw = TEX.road('runway'); const rwm = std({ map: rw.map, normalMap: rw.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  flat(45, 2400, 0, 0, rwm, 0, 0.02, rw.len); rects.push([-22.5, -1200, 22.5, 1200]);
  const tx = TEX.road('taxi'); const txm = std({ map: tx.map, normalMap: tx.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  flat(23, 2200, -180, 0, txm, 0, 0.02, tx.len); rects.push([-191.5, -1100, -168.5, 1100]);
  for (const z of [-1090, -400, 300, 1000]) { flat(23, 158, -101, z, txm, Math.PI / 2, 0.021, tx.len); rects.push([-180, z - 11.5, -22, z + 11.5]); }
  const cc = TEX.concrete(); const apm = std({ map: cc.map.clone(), normalMap: cc.normalMap, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); apm.map.repeat.set(30, 90); apm.map.needsUpdate = true; flat(230, 760, -305, 0, apm, 0, 0.015); rects.push([-420, -380, -190, 380]);
  // markings
  const wm = std({ color: 0xf2f2f2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const mk = [];
  const bar = (w, l, x, z) => { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); g.translate(x, 0.03, z); mk.push(g); };
  for (const end of [-1, 1]) { for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) bar(1.8, 30, sd * (3 + i * 3.2), end * (1200 - 25)); for (const sd of [-1, 1]) { bar(9, 45, sd * 9, end * (1200 - 400)); for (let k = 0; k < 3; k++) bar(1.8, 22, sd * (7 + k * 2.6), end * (1200 - 180)); } }
  G.add(new THREE.Mesh(mergeAll(mk), wm));
  for (const [z, txt, rot] of [[-1120, '36', 0], [1120, '18', Math.PI]]) { const m = std({ map: signTex(txt, 'rgba(0,0,0,0)', '#f2f2f2', 256, 256), transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const g = new THREE.PlaneGeometry(14, 14); g.rotateX(-Math.PI / 2); if (rot) g.rotateY(rot); g.translate(0, 0.031, z); G.add(new THREE.Mesh(g, m)); }
  const ym = std({ color: 0xf2c200, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const yl = []; for (const z of [-220, 0, 220]) { const g = new THREE.PlaneGeometry(110, 0.3); g.rotateX(-Math.PI / 2); g.translate(-255, 0.03, z); yl.push(g); } G.add(new THREE.Mesh(mergeAll(yl), ym));
  // lights
  const lightG = new THREE.BoxGeometry(0.35, 0.3, 0.35); lightG.translate(0, 0.15, 0); const sets = { white: [], green: [], red: [], blue: [], amber: [] };
  for (let z = -1190; z <= 1190; z += 60) for (const sd of [-1, 1]) sets.white.push(mat4(sd * 24, 0, z)); for (let x = -21; x <= 21; x += 3) { sets.green.push(mat4(x, 0, -1203)); sets.red.push(mat4(x, 0, 1203)); }
  for (let z = -1100; z <= 1100; z += 50) for (const sd of [-1, 1]) sets.blue.push(mat4(-180 + sd * 12.5, 0, z)); for (let k = 1; k <= 10; k++) { sets.white.push(mat4(0, 0, -1200 - k * 30)); if (k % 3 === 0) for (let x = -12; x <= 12; x += 3) sets.white.push(mat4(x, 0, -1200 - k * 30)); }
  for (let k = 0; k < 4; k++) sets.amber.push(mat4(-30 - k * 3, 0, -900));
  const cols = { white: 0xfff6e0, green: 0x30ff70, red: 0xff2a20, blue: 0x3a6dff, amber: 0xffaa22 };
  for (const [k, list] of Object.entries(sets)) { const m = std({ color: 0x222222, emissive: cols[k], emissiveIntensity: 0.15 }); map.nightMats.push({ m, day: 0.15, sunset: 1.5, night: 3.5 }); G.add(instanced(lightG, m, list, false)); }
  // airliners
  const livs = [0x1b4f9c, 0xc8102e, 0x0f8b6e]; for (let i = 0; i < 3; i++) { const z = -220 + i * 220, x = -290; const jet = new THREE.Group(); for (const [g, m] of jetGeo(livs[i])) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; jet.add(mesh); } jet.position.set(x, 0, z); jet.rotation.y = -Math.PI / 2; G.add(jet);
    map.colliders.add({ t: 'b', x, z, hx: 19, hz: 2.1, a: 0, kind: 'metal', h: 5.6 }); for (const sd of [1, -1]) map.colliders.add({ t: 'c', x: x - 6.4, z: z + sd * 6.3, r: 1.3, kind: 'metal', h: 3.2 }); map.colliders.add({ t: 'c', x: x - 14, z, r: 0.5, kind: 'metal', h: 2 }); }
  // terminal + jet bridges
  const glassF = TEX.facade('glass'); const termM = std({ map: glassF.map.clone(), emissiveMap: glassF.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.12, metalness: 0.6 }); termM.map.repeat.set(1, 1); map.nightMats.push({ m: termM, day: 0, sunset: 0.3, night: 0.8 });
  const term = new THREE.Mesh(new THREE.BoxGeometry(60, 20, 700), [termM, termM, std({ map: TEX.roofTop().map, roughness: 0.9 }), termM, termM, termM]); term.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 1.4 : 30); }); term.position.set(-480, 10, 0); term.castShadow = true; term.receiveShadow = true; G.add(term); map.colliders.add({ t: 'b', x: -480, z: 0, hx: 30, hz: 350, a: 0, kind: 'building', h: 20 });
  const bridgeM = std({ color: 0xb8bcc3, roughness: 0.5, metalness: 0.5 }); for (let i = 0; i < 3; i++) { const z = -220 + i * 220 + 4; const b = new THREE.Mesh(new THREE.BoxGeometry(110, 3, 3.2), bridgeM); b.position.set(-395, 4.6, z); b.castShadow = true; G.add(b); const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3.5, 8), bridgeM); leg.position.set(-360, 1.7, z); G.add(leg); map.colliders.add({ t: 'c', x: -360, z, r: 0.5, kind: 'metal', h: 3.3 }); }
  // tower
  const tw = new THREE.Group(); const tm = std({ map: TEX.concrete().map, roughness: 0.8 }); const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.4, 46, 20), tm); shaft.position.y = 23; tw.add(shaft); const cab = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 5.2, 6, 8, 1), std({ color: 0x5f88a8, metalness: 0.6, roughness: 0.08 })); cab.position.y = 49; tw.add(cab); const rf = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.8, 8), tm); rf.position.y = 52.4; tw.add(rf); const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 8, 6), std({ color: 0xdddddd })); ant.position.y = 56.8; tw.add(ant);
  tw.children.forEach(c => (c.castShadow = true)); tw.position.set(-420, 0, 480); G.add(tw); map.colliders.add({ t: 'c', x: -420, z: 480, r: 3.4, kind: 'concrete', h: 53 }); map.nightObjs.push({ beacon: true, x: -420, y: 61, z: 480 });
  // hangars
  const hm = std({ color: 0xc9ccd1, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }); for (const z of [-640, -760]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 55, 32, 1, true, -Math.PI / 2, Math.PI), hm); h.rotation.z = Math.PI / 2; h.rotation.y = Math.PI / 2; h.position.set(-330, 0, z); h.castShadow = true; G.add(h); const back = new THREE.Mesh(new THREE.CircleGeometry(22, 32, 0, Math.PI), hm); back.position.set(-357.5, 0, z); back.rotation.y = Math.PI / 2; G.add(back); const door = new THREE.Mesh(new THREE.CircleGeometry(21.5, 32, 0, Math.PI), std({ color: 0x1a1c20, side: THREE.DoubleSide })); door.position.set(-302.6, 0, z); door.rotation.y = Math.PI / 2; G.add(door); map.colliders.add({ t: 'b', x: -330, z, hx: 27.5, hz: 22, a: 0, kind: 'building', h: 22 }); }
  // windsock
  const ws = new THREE.Group(); const wp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 8), std({ color: 0xdddddd })); wp.position.y = 3; ws.add(wp); const sock = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 12, 1, true), std({ color: 0xff6a00, side: THREE.DoubleSide })); sock.rotation.z = Math.PI / 2; sock.position.set(1.6, 5.8, 0); ws.add(sock); ws.position.set(40, 0, -950); G.add(ws); map.colliders.add({ t: 'c', x: 40, z: -950, r: 0.15, kind: 'pole', h: 6 });
  // service vehicles + floodlights
  parked(map, [{ x: -230, z: -300, yaw: 0.3 }, { x: -240, z: 140, yaw: -1.2 }, { x: -210, z: 330, yaw: 2 }, { x: -260, z: -40, yaw: 1.57 }], r);
  const lk = lampKit(); const fl = [], pools = []; for (let z = -360; z <= 360; z += 120) { fl.push(mat4(-200, 0, z, Math.PI, 2.2)); pools.push(mat4(-204.4, 0.05, z, 0, 40, 1, 40)); map.colliders.add({ t: 'c', x: -200, z, r: 0.4, kind: 'pole', h: 17 }); }
  G.add(instanced(lk.pole, std({ color: 0x5a5f66, metalness: 0.6, roughness: 0.4 }), fl)); const lensM = std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensM, day: 0, sunset: 1, night: 3.5 }); G.add(instanced(lk.lens, lensM, fl, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pm = instanced(pg, new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 }), pools, false); map.nightObjs.push({ obj: pm }); G.add(pm);
  hills(G, r, 1700, 0x5d7a55);
  for (const [ax, az, bx, bz] of [[-1500, -1500, 1500, -1500], [1500, -1500, 1500, 1500], [1500, 1500, -1500, 1500], [-1500, 1500, -1500, -1500]]) map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.5, kind: 'metal', h: 3 });
  const inR = (x, z) => rects.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  map.surface = (x, z) => (inR(x, z) ? SURF.asphalt : SURF.grass); map.height = () => 0;
  map.spawn = { x: 4, z: -1150, yaw: 0 }; map.heliSpawn = { x: -255, z: 345, yaw: Math.PI / 2 }; map.mini = { kind: 'rects', rects }; return map;
}

// ------------------------------------------------------------------ STUNT PARK
// ---- countryside village extras: rice paddies, tiled-roof houses, pavilion, hay bales, utility poles
function paddyTex() {
  if (KIT.paddy) return KIT.paddy; const c = cv(256, 256); const x = c.getContext('2d'); const r = rng(5);
  const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#6f8f45'); g.addColorStop(0.5, '#64843e'); g.addColorStop(1, '#73934a'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) { x.fillStyle = `rgba(${150 + r() * 60 | 0},${185 + r() * 50 | 0},${200 + r() * 40 | 0},${0.05 + r() * 0.08})`; x.fillRect(r() * 256, r() * 256, 2 + r() * 6, 1); }
  for (let row = 0; row < 16; row++) for (let k = 0; k < 64; k++) { const px = k * 4 + (row % 2) * 2, py = row * 16 + 8; const h = 7 + r() * 5; x.strokeStyle = `rgb(${130 + r() * 50 | 0},${185 + r() * 40 | 0},${70 + r() * 30 | 0})`; x.lineWidth = 1.6; x.beginPath(); for (let b = -1; b <= 1; b++) { x.moveTo(px, py + 3); x.lineTo(px + b * 2.2, py + 3 - h); } x.stroke(); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return (KIT.paddy = t);
}
function giwaTex() {
  if (KIT.giwa) return KIT.giwa; const c = cv(256, 256); const x = c.getContext('2d'); x.fillStyle = '#3b3f45'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) { const gx = i * 16; const g = x.createLinearGradient(gx, 0, gx + 16, 0); g.addColorStop(0, '#24272b'); g.addColorStop(0.35, '#555a61'); g.addColorStop(0.65, '#4a4f56'); g.addColorStop(1, '#202326'); x.fillStyle = g; x.fillRect(gx, 0, 16, 256); }
  for (let j = 0; j < 8; j++) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, j * 32 + 29, 256, 3); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return (KIT.giwa = t);
}
function hanokWallTex() {
  if (KIT.hwall) return KIT.hwall; const c = cv(512, 256); const x = c.getContext('2d'); x.fillStyle = '#efe9dc'; x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#6b4a2e'; for (let i = 0; i <= 4; i++) x.fillRect(i * 126, 0, 10, 256); x.fillRect(0, 0, 512, 12); x.fillRect(0, 150, 512, 8);
  for (let i = 0; i < 4; i++) { if (i % 2) continue; const wx = i * 126 + 30, wy = 40; x.fillStyle = '#f7f2e4'; x.fillRect(wx, wy, 76, 96); x.strokeStyle = '#7a5532'; x.lineWidth = 3; x.strokeRect(wx, wy, 76, 96); x.lineWidth = 1.5; for (let a = 1; a < 5; a++) { x.beginPath(); x.moveTo(wx + a * 15.2, wy); x.lineTo(wx + a * 15.2, wy + 96); x.stroke(); } for (let b = 1; b < 6; b++) { x.beginPath(); x.moveTo(wx, wy + b * 16); x.lineTo(wx + 76, wy + b * 16); x.stroke(); } }
  x.fillStyle = '#8f8a80'; x.fillRect(0, 200, 512, 56); x.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = 0; i < 40; i++) x.fillRect((i * 37) % 512, 200 + (i % 3) * 18, 30, 2);
  const t = tex(c); KIT.hwall = t; return t;
}
function hanokRoof(L, D, H, lift) { // concave tiled roof with upturned corners; L along x, D along z
  const nx = 24, nz = 16; const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const s = i / nx * 2 - 1, u = j / nz * 2 - 1; const y = H * Math.pow(1 - Math.abs(u), 1.7) + lift * Math.pow(Math.abs(s), 5) * (0.3 + 0.7 * Math.abs(u)) + 0.18 * Math.pow(Math.abs(u), 3); pos.push(s * L / 2 * (1 + 0.04 * Math.abs(u)), y, u * D / 2); uv.push(s * L / 3, u * D / 1.2); if (i && j) { const a = (j - 1) * (nx + 1) + i - 1, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(nx / 2 + (nz / 2) * (nx + 1)) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}
function hanokKit() {
  if (KIT.hanok) return KIT.hanok;
  const walls = new THREE.BoxGeometry(9, 2.7, 5); walls.translate(0, 0.6 + 1.35, 0);
  const base = new THREE.BoxGeometry(10.2, 0.6, 6.2); base.translate(0, 0.3, 0);
  const roof = hanokRoof(12.6, 8.6, 2.5, 0.9); roof.translate(0, 3.25, 0);
  const ridge = new THREE.BoxGeometry(10.6, 0.34, 0.4); ridge.translate(0, 5.85, 0); const rc = []; for (const e of [-1, 1]) { const g = new THREE.CylinderGeometry(0.22, 0.3, 0.6, 10); g.rotateZ(e * 0.9); g.translate(e * 5.4, 6.0, 0); rc.push(g); }
  const posts = []; for (const px of [-4.5, -1.5, 1.5, 4.5]) for (const pz of [-2.6, 2.6]) { const g = new THREE.CylinderGeometry(0.14, 0.16, 2.8, 8); g.translate(px, 2.0, pz); posts.push(g); }
  const floor = new THREE.BoxGeometry(9.6, 0.15, 1.2); floor.translate(0, 1.0, 3.1); posts.push(floor);
  KIT.hanok = { walls, base, roof, ridge: mergeAll([ridge, ...rc]), wood: mergeAll(posts) }; return KIT.hanok;
}
// ------------------------------------------------------------------ ground cover: wind-blown grass tufts, wild flowers, dry scrub
function tuftTex(kind) {
  const k = 'tuft' + kind; if (KIT[k]) return KIT[k]; const c = cv(256, 256); const x = c.getContext('2d'); const R = rng(kind.length * 31 + 5);
  const pal = { green: [[78, 116, 44], [130, 172, 70], [178, 206, 104]], flower: [[78, 116, 44], [124, 166, 66], [170, 200, 98]], dry: [[120, 96, 52], [196, 170, 104], [232, 214, 156]], scrub: [[70, 78, 56], [120, 128, 92], [164, 168, 126]], snow: [[118, 102, 70], [176, 158, 112], [214, 200, 160]] }[kind];
  const n = kind === 'scrub' ? 70 : 46;
  for (let i = 0; i < n; i++) { // blades: tapered curved strokes, dark at the root
    const bx = 40 + R() * 176, top = kind === 'scrub' ? 70 + R() * 120 : 20 + R() * 150, lean = (R() - 0.5) * 120, w = (kind === 'scrub' ? 3 : 5) + R() * 5;
    const g = x.createLinearGradient(0, 256, 0, top); const [a, b, t] = pal; g.addColorStop(0, `rgb(${a})`); g.addColorStop(0.55, `rgb(${b})`); g.addColorStop(1, `rgb(${t.map(v => Math.min(255, v + R() * 30 - 15))})`); x.fillStyle = g;
    x.beginPath(); x.moveTo(bx - w / 2, 256); x.quadraticCurveTo(bx + lean * 0.3, (256 + top) / 2, bx + lean, top); x.quadraticCurveTo(bx + lean * 0.3 + w * 0.3, (256 + top) / 2, bx + w / 2, 256); x.closePath(); x.fill();
  }
  if (kind === 'scrub') for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${pal[R() < 0.5 ? 1 : 2]},0.95)`; x.beginPath(); x.arc(60 + R() * 136, 70 + R() * 130, 4 + R() * 6, 0, 7); x.fill(); }
  if (kind === 'flower') for (let i = 0; i < 14; i++) { const fx = 50 + R() * 156, fy = 40 + R() * 110; const col = ['#f7f3e8', '#ffd84a', '#c9a2f2', '#ff9ab0', '#ffffff'][(R() * 5) | 0];
    x.strokeStyle = 'rgb(70,110,40)'; x.lineWidth = 3; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + (R() - 0.5) * 20, 256); x.stroke();
    x.fillStyle = col; for (let p = 0; p < 5; p++) { const a = p / 5 * 6.283; x.beginPath(); x.arc(fx + Math.cos(a) * 5, fy + Math.sin(a) * 5, 4.2, 0, 7); x.fill(); } x.fillStyle = '#e8b018'; x.beginPath(); x.arc(fx, fy, 3, 0, 7); x.fill(); }
  // mipmaps of a canvas average in black from the empty pixels (dark blobs in the distance): give empty pixels the blade colour
  const im = x.getImageData(0, 0, 256, 256).data; let sr = 0, sg = 0, sb = 0, sn = 0; for (let i = 0; i < im.length; i += 4) if (im[i + 3] > 128) { sr += im[i]; sg += im[i + 1]; sb += im[i + 2]; sn++; }
  sn = sn || 1; const d = new Uint8Array(256 * 256 * 4); for (let yy = 0; yy < 256; yy++) for (let xx = 0; xx < 256; xx++) { const i = (yy * 256 + xx) * 4, o = ((255 - yy) * 256 + xx) * 4; const a = im[i + 3]; d[o] = a > 8 ? im[i] : sr / sn; d[o + 1] = a > 8 ? im[i + 1] : sg / sn; d[o + 2] = a > 8 ? im[i + 2] : sb / sn; d[o + 3] = a; }
  const t = new THREE.DataTexture(d, 256, 256, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return (KIT[k] = t);
}
function tuftGeo() {
  if (KIT.tuftG) return KIT.tuftG; const parts = [];
  for (let i = 0; i < 3; i++) { const g = new THREE.PlaneGeometry(1, 0.7, 1, 2); g.translate(0, 0.33, 0); g.rotateY(i * Math.PI / 3); parts.push(g); }
  const g = mergeAll(parts); const p = g.attributes.position, nrm = g.attributes.normal; const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { nrm.setXYZ(i, 0, 1, 0); const v = 0.72 + 0.28 * clamp(p.getY(i) / 0.65, 0, 1); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v; } // lit like the ground, a little darker at the root
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return (KIT.tuftG = g);
}
function tuftMat(kind) {
  const m = std({ map: tuftTex(kind), alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: 1 });
  m.onBeforeCompile = (sh) => { sh.uniforms.uGT = GRASS_T; sh.vertexShader = 'uniform float uGT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  { float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23; float sway = (sin(uGT * 1.9 + ph) * 0.6 + sin(uGT * 3.3 + ph * 1.7) * 0.25) * 0.09 * position.y; transformed.x += sway; transformed.z += sway * 0.6; }
  #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); // both faces lit as the ground (DoubleSide would turn the back faces dark)'); };
  m.customProgramCacheKey = () => 'tuft'; return m;
}
function addGroundCover(map, G, r, terrH, P, S, hw, water, theme) {
  const plan = { country: [['green', 7000], ['flower', 1400]], mountain: [['green', 6500], ['flower', 900]], coast: [['green', 5200], ['flower', 600]], canyon: [['dry', 6000], ['green', 1200]], desert: [['scrub', 900]], snow: [['snow', 1400]] }[theme]; if (!plan || DENS < 0.5) return; // low quality: no tufts (fill-rate on phones)
  const amount = (DENS >= 1 ? Math.min(1.35, DENS) : DENS * 0.55) * 1.6; // the roads are twice as long now
  const used = map._used || []; const c = new THREE.Color();
  for (const [kind, n0] of plan) {
    const n = Math.round(n0 * amount); const ms = [], cs = [];
    for (let k = 0; k < n * 3 && ms.length < n; k++) {
      const s = S[(r() * S.length) | 0]; const side = r() < 0.5 ? 1 : -1; const o = side * (hw + 2.9 + Math.pow(r(), 1.7) * (theme === 'desert' ? 90 : 62)); const along = (r() - 0.5) * 6;
      const x = s.x + s.nx * o + s.tx * along, z = s.z + s.nz * o + s.tz * along; const y = terrH(x, z);
      if (y < water + (theme === 'coast' ? 2.2 : 0.4)) continue; const nr = P.nearest(x, z, 3); if (nr && nr.dist < hw + 2.7) continue;
      if (Math.abs(terrH(x + 1, z) - terrH(x - 1, z)) > 1.3 || Math.abs(terrH(x, z + 1) - terrH(x, z - 1)) > 1.3) continue; // too steep: bare rock
      if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2])) continue; if (map.colliders.query(x, z, 1.4, []).some(q => q.t === 'b')) continue;
      const sc = kind === 'scrub' ? 0.8 + r() * 0.9 : 0.75 + r() * 0.75; ms.push(mat4(x, y - 0.04, z, r() * 6.28, sc * (1 + r() * 0.5), sc, sc * (1 + r() * 0.5)));
      const v = 0.9 + r() * 0.25; cs.push(c.setRGB(v * (0.94 + r() * 0.1), v, v * (0.9 + r() * 0.1)).clone());
    }
    if (!ms.length) continue; const m = instanced(tuftGeo(), tuftMat(kind), ms, false); cs.forEach((cc, i) => m.setColorAt(i, cc)); m.instanceColor.needsUpdate = true; m.receiveShadow = TREE_SHADOW;
    m.onBeforeRender = () => { GRASS_T.value = performance.now() / 1000; }; G.add(m);
  }
}
function countryExtras(map, G, r, terrH, P, S, hw, water) {
  const flatAt = (x, z, a, w, d) => { const c = Math.cos(a), s = Math.sin(a); let mn = 1e9, mx = -1e9; for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const px = x + c * u * w / 2 + s * v * d / 2, pz = z - s * u * w / 2 + c * v * d / 2; const h = terrH(px, pz); mn = Math.min(mn, h); mx = Math.max(mx, h); } return [mn, mx]; };
  const clear = (x, z, rad, list) => { for (const o of list) if (Math.hypot(o[0] - x, o[1] - z) < rad + o[2]) return false; return true; };
  const used = []; map._used = used;
  // villages: houses lined up along the road
  const hk = hanokKit(); const hm = { walls: [], base: [], roof: [], ridge: [], wood: [] }; const villages = [Math.floor(S.length * 0.08), Math.floor(S.length * 0.42), Math.floor(S.length * 0.71)];
  for (const vi of villages) {
    for (let k = 0; k < 7; k++) {
      const s = S[(vi + k * 14) % S.length]; const side = k % 2 ? 1 : -1; const off = hw + 13 + r() * 6; const x = s.x + s.nx * side * off, z = s.z + s.nz * side * off;
      const yaw = Math.atan2(side * s.tz, -side * s.tx); const [mn, mx] = flatAt(x, z, yaw, 11, 7); if (mx - mn > 2.2 || mn < water + 0.6 || !clear(x, z, 8, used)) continue;
      used.push([x, z, 8]); const y = mn - 0.15; const M = mat4(x, y, z, yaw, 1, 1 + (mx - mn) * 0.08);
      for (const k2 of Object.keys(hm)) hm[k2].push(M);
      map.colliders.add({ t: 'b', x, z, hx: 5.2, hz: 3.3, a: -yaw, kind: 'wall', e: 0.2 });
    }
  }
  if (hm.walls.length) {
    G.add(instanced(hk.walls, std({ map: hanokWallTex(), roughness: 0.85 }), hm.walls)); G.add(instanced(hk.base, std({ map: TEX.rock().map, roughness: 0.95, color: 0xb8b2a6 }), hm.base));
    G.add(instanced(hk.roof, std({ map: giwaTex(), roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide }), hm.roof)); G.add(instanced(hk.ridge, std({ color: 0x2a2d31, roughness: 0.6 }), hm.ridge)); G.add(instanced(hk.wood, std({ color: 0x6b4a2e, roughness: 0.8 }), hm.wood));
  }
  // pavilion (정자) with a big zelkova tree at the first village entrance
  { const s = S[(villages[0] + 110) % S.length]; const x = s.x + s.nx * (hw + 12), z = s.z + s.nz * (hw + 12); const y = terrH(x, z); const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.atan2(s.tx, s.tz);
    const pr = new THREE.Mesh(hanokRoof(6.4, 6.4, 1.8, 0.8), std({ map: giwaTex(), roughness: 0.6, side: THREE.DoubleSide })); pr.position.y = 3.1; pr.castShadow = true; g.add(pr);
    const wm = std({ color: 0x7a4f2c, roughness: 0.8 }); for (const px of [-2.2, 2.2]) for (const pz of [-2.2, 2.2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 3.2, 8), wm); p.position.set(px, 1.6, pz); g.add(p); map.colliders.add({ t: 'c', x: x + Math.cos(g.rotation.y) * px + Math.sin(g.rotation.y) * pz, z: z - Math.sin(g.rotation.y) * px + Math.cos(g.rotation.y) * pz, r: 0.25, kind: 'tree' }); }
    const fl = new THREE.Mesh(new THREE.BoxGeometry(5, 0.2, 5), wm); fl.position.y = 0.7; g.add(fl); G.add(g); used.push([x, z, 6]);
    const tx = x + s.nx * 9, tz = z + s.nz * 9; G.add(instanced(leafyGeo(false), std({ vertexColors: true, roughness: 0.9 }), [mat4(tx, terrH(tx, tz) - 0.2, tz, 0, 2.6)], TREE_SHADOW)); map.colliders.add({ t: 'c', x: tx, z: tz, r: 1.2, kind: 'tree' }); used.push([tx, tz, 6]); }
  // rice paddies on the flat valley floor
  const fp = [], fu = [], fi = [], bund = []; let nP = 0;
  for (let k = 0; k < 900 && nP < 70; k++) {
    const x = (r() - 0.5) * 760, z = (r() - 0.5) * 760; const nr = P.nearest(x, z, 9); if (!nr || nr.dist < hw + 9 || nr.dist > 140) continue; const sN = S[nr.i];
    const w = 18 + r() * 16, d = 12 + r() * 10; const a = Math.atan2(sN.tx, sN.tz) + (r() < 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.1; const [mn, mx] = flatAt(x, z, a, w, d);
    if (mx - mn > 0.9 || mn < water + 0.8 || mn > 9 || !clear(x, z, Math.hypot(w, d) / 2 + 1, used)) continue; used.push([x, z, Math.hypot(w, d) / 2]); nP++;
    const c = Math.cos(a), s = Math.sin(a); const y = mx + 0.06; const base = fp.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = x + c * u * w / 2 + s * v * d / 2, pz = z - s * u * w / 2 + c * v * d / 2; fp.push(px, y, pz); fu.push(u * w / 8, v * d / 8); }
    fi.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    for (const [u, v, bw, bd] of [[0, -1, w + 0.5, 0.5], [0, 1, w + 0.5, 0.5], [-1, 0, 0.5, d], [1, 0, 0.5, d]]) { const g = new THREE.BoxGeometry(bw, mx - mn + 0.5, bd); g.translate(0, (mx - mn + 0.5) / 2, 0); g.rotateY(a); g.translate(x + c * u * w / 2 + s * v * d / 2, mn - 0.2, z - s * u * w / 2 + c * v * d / 2); bund.push(g); }
  }
  if (nP) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); g.setIndex(fi); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
    const fm = new THREE.Mesh(g, std({ map: paddyTex(), roughness: 0.62, metalness: 0.0 })); fm.receiveShadow = true; G.add(fm);
    const bm = new THREE.Mesh(mergeAll(bund), std({ color: 0xa8a070, map: TEX.grass().map, roughness: 1 })); bm.receiveShadow = true; G.add(bm); }
  // round white silage bales in mown fields
  const bales = []; for (let k = 0; k < 400 && bales.length < 70; k++) { const x = (r() - 0.5) * 700, z = (r() - 0.5) * 700; const nr = P.nearest(x, z, 6); if (!nr || nr.dist < hw + 8 || nr.dist > 90 || !clear(x, z, 6, used)) continue; const y = terrH(x, z); if (y < water + 1 || y > 10) continue; used.push([x, z, 4]); const n = 3 + (r() * 6 | 0); for (let i = 0; i < n; i++) { const bx = x + (r() - 0.5) * 8, bz = z + (r() - 0.5) * 8; bales.push(mat4(bx, terrH(bx, bz) + 0.72, bz, r() * 6)); map.colliders.add({ t: 'c', x: bx, z: bz, r: 0.85, kind: 'tire', e: 0.35 }); } }
  if (bales.length) { const bg = new THREE.CylinderGeometry(0.75, 0.75, 1.25, 20); bg.rotateZ(Math.PI / 2); G.add(instanced(bg, std({ color: 0xf4f4f2, roughness: 0.28, metalness: 0.02 }), bales)); }
  // utility poles with wires along the road
  const poles = [], wp = []; let last = null; for (let i = 0; i < S.length; i += 22) { const s = S[i]; const x = s.x + s.nx * (hw + 3.2), z = s.z + s.nz * (hw + 3.2); const y = terrH(x, z); if (y < water + 0.5) { last = null; continue; } poles.push(mat4(x, y, z, Math.atan2(s.tx, s.tz))); map.colliders.add({ t: 'c', x, z, r: 0.22, kind: 'pole' }); const top = [x, y + 8.6, z]; if (last) for (const dy of [0, -0.6]) { const mid = [(last[0] + top[0]) / 2, (last[1] + top[1]) / 2 + dy - 0.9, (last[2] + top[2]) / 2]; wp.push(last[0], last[1] + dy, last[2], mid[0], mid[1], mid[2], mid[0], mid[1], mid[2], top[0], top[1] + dy, top[2]); } last = top; }
  const pg = mergeAll([(() => { const g = new THREE.CylinderGeometry(0.13, 0.18, 9, 8); g.translate(0, 4.5, 0); return g; })(), (() => { const g = new THREE.BoxGeometry(1.8, 0.1, 0.1); g.translate(0, 8.6, 0); return g; })(), (() => { const g = new THREE.BoxGeometry(1.2, 0.08, 0.08); g.translate(0, 8.0, 0); return g; })()]);
  G.add(instanced(pg, std({ color: 0x8e9096, roughness: 0.7 }), poles)); const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); G.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x1a1a1a })));
}

function addRamp(map, G, feats, haz, cx, z0, w, len, prof, mat, hmax) {
  feats.push({ x0: cx - w / 2, x1: cx + w / 2, z0, z1: z0 + len, prof });
  const n = Math.max(8, Math.round(len * 1.5)); const P2 = [], U = [], I = []; const ys = []; for (let i = 0; i <= n; i++) ys.push(prof(len * i / n));
  for (let i = 0; i <= n; i++) for (const xx of [-w / 2, w / 2]) { P2.push(cx + xx, ys[i] + 0.01, z0 + len * i / n); U.push(xx > 0 ? 1 : 0, len * i / n / 3); }
  for (let i = 0; i < n; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); tg.setIndex(I); tg.computeVertexNormals(); if (tg.attributes.normal.getY(0) < 0) { const ix = tg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } tg.computeVertexNormals(); }
  const top = new THREE.Mesh(tg, mat); top.castShadow = true; top.receiveShadow = true; G.add(top);
  const sp = [], si = []; for (const xx of [-w / 2, w / 2]) { const base = sp.length / 3; for (let i = 0; i <= n; i++) { sp.push(cx + xx, 0, z0 + len * i / n, cx + xx, ys[i], z0 + len * i / n); } for (let i = 0; i < n; i++) { const a = base + i * 2; si.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  for (const [i, zz] of [[0, z0], [n, z0 + len]]) if (ys[i] > 0.05) { const base = sp.length / 3; sp.push(cx - w / 2, 0, zz, cx + w / 2, 0, zz, cx - w / 2, ys[i], zz, cx + w / 2, ys[i], zz); si.push(base, base + 1, base + 2, base + 2, base + 1, base + 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals(); const side = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x6b6f75, roughness: 0.8, side: THREE.DoubleSide })); side.castShadow = true; G.add(side);
  for (const xx of [-w / 2, w / 2]) map.colliders.add({ t: 's', ax: cx + xx, az: z0 + 0.5, bx: cx + xx, bz: z0 + len - 0.5, r: 0.15, kind: 'wood', h: hmax });
  if (ys[n] > 0.5) map.colliders.add({ t: 's', ax: cx - w / 2, az: z0 + len, bx: cx + w / 2, bz: z0 + len, r: 0.15, kind: 'wood', h: ys[n] });
  if (ys[0] > 0.5) map.colliders.add({ t: 's', ax: cx - w / 2, az: z0, bx: cx + w / 2, bz: z0, r: 0.15, kind: 'wood', h: ys[0] });
  const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.4), haz); const iMax = ys.indexOf(Math.max(...ys)); edge.position.set(cx, ys[iMax] + 0.03, z0 + len * iMax / n); G.add(edge);
}

function buildStunt(Q) {
  const map = baseMap('stunt'); const G = map.group; const r = rng(808); map.fogDen = 0.0011; const HALF = 400, RAD = 80, BANK = 28, BH = 9; // twice as wide as before
  const asp = TEX.asphalt(); const am = std({ map: asp.map.clone(), normalMap: asp.normalMap.clone(), roughness: 0.82, color: 0xb0b0b0 }); am.map.repeat.set(90, 90); am.normalMap.repeat.set(90, 90); am.map.needsUpdate = am.normalMap.needsUpdate = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), am); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; G.add(floor);
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), roughness: 1 }); gm.map.repeat.set(200, 200); gm.map.needsUpdate = true; const outer = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400), gm); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; G.add(outer);
  // painted drift circles
  const pm = std({ color: 0xf2f2f2, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const rings = []; for (const [cx, cz, rr] of [[0, -110, 22], [0, -110, 22.4]]) { const g = new THREE.RingGeometry(rr, rr + 0.35, 96); g.rotateX(-Math.PI / 2); g.translate(cx, 0.02, cz); rings.push(g); } G.add(new THREE.Mesh(mergeAll(rings), pm));
  // rounded-rect signed distance (negative inside)
  const sd = (x, z) => { const qx = Math.abs(x) - (HALF - RAD), qz = Math.abs(z) - (HALF - RAD); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RAD; };
  const bank = (x, z) => { const d = sd(x, z); if (d < -BANK) return 0; return Math.pow(clamp((d + BANK) / BANK, 0, 1), 1.7) * BH; };
  // bank mesh along perimeter
  const per = []; const segN = 400; for (let i = 0; i <= segN; i++) { const t = i / segN * Math.PI * 2; const c = Math.cos(t), s = Math.sin(t); const ex = Math.sign(c) * Math.pow(Math.abs(c), 0.18), ez = Math.sign(s) * Math.pow(Math.abs(s), 0.18); per.push([ex, ez]); }
  const rows = 10; const pos = [], uv = [], idx = []; let acc = 0;
  for (let i = 0; i <= segN; i++) { const [ex, ez] = per[i]; if (i) acc += Math.hypot(ex - per[i - 1][0], ez - per[i - 1][1]) * HALF; for (let k = 0; k <= rows; k++) { const f = 1 - (k / rows) * (BANK / HALF) * 1.0; let x = ex * HALF * f, z = ez * HALF * f; for (let it = 0; it < 4; it++) { const dd = sd(x, z) + (k / rows) * BANK; const len = Math.hypot(x, z) || 1; x -= x / len * dd; z -= z / len * dd; } pos.push(x, bank(x, z) + 0.01, z); uv.push(acc / 8, k / rows * 3); } }
  for (let i = 0; i < segN; i++) for (let k = 0; k < rows; k++) { const a = i * (rows + 1) + k, b = a + 1, c = a + rows + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals(); if (bg.attributes.normal.getY(0) < 0) { const ix = bg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } bg.computeVertexNormals(); }
  const cm = std({ map: TEX.concrete().map.clone(), roughness: 0.85, side: THREE.DoubleSide }); cm.map.repeat.set(1, 1); const bankM = new THREE.Mesh(bg, cm); bankM.receiveShadow = true; G.add(bankM);
  const wallPts = per.map(([ex, ez]) => { let x = ex * HALF, z = ez * HALF; for (let it = 0; it < 4; it++) { const dd = sd(x, z); const len = Math.hypot(x, z) || 1; x -= x / len * dd; z -= z / len * dd; } return [x, z]; });
  const wpos = [], wuv = [], widx = []; let wa = 0; for (let i = 0; i < wallPts.length; i++) { const [x, z] = wallPts[i]; if (i) wa += Math.hypot(x - wallPts[i - 1][0], z - wallPts[i - 1][1]); wpos.push(x, BH, z, x, BH + 1.4, z); wuv.push(wa / 8, 0, wa / 8, 1); if (i) { const q = (i - 1) * 2; widx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } if (i && i % 2 === 0) { const [px, pz] = wallPts[i - 2]; map.colliders.add({ t: 's', ax: px, az: pz, bx: x, bz: z, r: 0.4, kind: 'concrete', h: BH + 1.4 }); } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2)); wg.setIndex(widx); wg.computeVertexNormals(); G.add(new THREE.Mesh(wg, std({ map: barrierTex(), roughness: 0.8, side: THREE.DoubleSide })));
  // ramps: profile(zl) in local z from 0..len; all ramps aligned with +z
  const feats = []; const wood = std({ map: woodTex(), roughness: 0.75 }); const haz = std({ map: hazardTex(), roughness: 0.6 }); const cmat = std({ map: TEX.concrete().map, roughness: 0.85 });
  const ramp = (cx, z0, w, len, prof, mat, hmax) => addRamp(map, G, feats, haz, cx, z0, w, len, prof, mat, hmax);
  const lin = (a, b, L) => (z) => lerp(a, b, z / L); const kick = (h, L) => (z) => h * Math.pow(z / L, 1.5);
  // 1. kicker over containers
  ramp(-90, -62, 9, 14, kick(2.6, 14), wood, 2.6); ramp(-90, -30, 9, 18, lin(2.6, 0, 18), wood, 2.6);
  const contCols = [0xc8432b, 0x2b6cb0, 0x2f855a]; for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.6, 6), std({ color: contCols[i], roughness: 0.6, metalness: 0.4 })); c.position.set(-93.5 + i * 3.5, 1.3, -39); c.castShadow = true; G.add(c); map.colliders.add({ t: 'b', x: -93.5 + i * 3.5, z: -39, hx: 1.22, hz: 3, a: 0, kind: 'metal', h: 2.6 }); }
  // 2. mega ramp over wrecks
  ramp(95, -110, 12, 32, kick(6.5, 32), wood, 6.5); ramp(95, -50, 12, 40, lin(5.8, 0, 40), wood, 5.8);
  parked(map, [-1, 0, 1].map((k, i) => ({ x: 95 + k * 3.5, z: -64 + (i % 2) * 2, yaw: Math.PI / 2 + k * 0.2 })), r);
  // 3. table-top
  ramp(0, 40, 10, 12, lin(0, 2.2, 12), cmat, 2.2); ramp(0, 52, 10, 20, () => 2.2, cmat, 2.2); ramp(0, 72, 10, 12, lin(2.2, 0, 12), cmat, 2.2);
  // 4. whoops
  ramp(-110, 40, 9, 72, (z) => 0.32 * (1 - Math.cos(z / 6 * Math.PI * 2)), cmat, 0.65);
  // 5. bowling pins, 6. barrels, 7. slalom
  const props = []; let row = 0; for (let k = 1; k <= 4; k++) for (let j = 0; j < k; j++) props.push({ x: 95 + (j - (k - 1) / 2) * 1.2, z: 90 + row * 1.0 + k * 1.05, kind: 'pin' }), row += 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) props.push({ x: -6 + j * 0.75, z: -40 + i * 0.75, kind: 'barrel' });
  for (let i = 0; i < 10; i++) props.push({ x: (i % 2 ? 4 : -4) + 60, z: 130 - i * 12 });
  addCones(map, props);
  parked(map, [{ x: -150, z: 140, yaw: 0.4 }, { x: -144, z: 146, yaw: 1.9 }, { x: -156, z: 151, yaw: 2.8 }, { x: -149, z: 160, yaw: 0.9 }], r);
  // decor: sign + grandstand + floodlights
  const sign = new THREE.Mesh(new THREE.BoxGeometry(46, 9, 0.6), [std({ color: 0x222 }), std({ color: 0x222 }), std({ color: 0x222 }), std({ color: 0x222 }), std({ map: signTex('STUNT PARK', '#111', '#ffcc00'), emissive: 0xffffff, emissiveMap: signTex('STUNT PARK', '#111', '#ffcc00'), emissiveIntensity: 0.2 }), std({ color: 0x222 })]); sign.position.set(0, BH + 12, -HALF - 3); G.add(sign); for (const sx of [-18, 18]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 14, 8), std({ color: 0x333 })); p.position.set(sx, BH + 3, -HALF - 3); G.add(p); }
  const crowd = std({ map: TEX.terrace(), roughness: 0.85 }); crowd.map.repeat.set(4, 1); for (let k = 0; k < 6; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(120, 1 + k * 1.2, 3), [std({ color: 0x555a61 }), std({ color: 0x555a61 }), crowd, std({ color: 0x444 }), std({ color: 0x555a61 }), std({ color: 0x555a61 })]); st.position.set(0, (1 + k * 1.2) / 2 + BH, HALF + 4 + k * 3); st.castShadow = true; G.add(st); }
  { const rows = []; for (let k = 0; k < 6; k++) for (const dz of [-0.75, 0.6]) rows.push({ x: 0, y: BH + 1 + k * 1.2, z: HALF + 4 + k * 3 + dz, ax: 1, az: 0, len: 114, face: Math.PI }); addCrowd(G, rows, 21); }
  const lk = lampKit(); const fl = [], pools = []; for (const [x, z, ry] of [[-150, -150, Math.PI / 4], [150, -150, Math.PI * 3 / 4], [150, 150, -Math.PI * 3 / 4], [-150, 150, -Math.PI / 4], [0, -170, Math.PI / 2], [0, 170, -Math.PI / 2]]) { fl.push(mat4(x, 0, z, ry, 2.4)); pools.push(mat4(x - Math.cos(ry) * 4.8, 0.05, z + Math.sin(ry) * 4.8, 0, 60, 1, 60)); map.colliders.add({ t: 'c', x, z, r: 0.5, kind: 'pole', h: 19 }); }
  G.add(instanced(lk.pole, std({ color: 0x4a4f56, metalness: 0.6, roughness: 0.4 }), fl)); const lensM = std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensM, day: 0, sunset: 1, night: 3.5 }); G.add(instanced(lk.lens, lensM, fl, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pmm = instanced(pg, new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.38 }), pools, false); map.nightObjs.push({ obj: pmm }); G.add(pmm);
  hills(G, r, 900, 0x5d7a55);
  map.height = (x, z) => { let h = bank(x, z); for (const f of feats) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) h = Math.max(h, f.prof(z - f.z0)); return h; };
  map.surface = () => SURF.asphalt; map.spawn = { x: 0, z: -160, yaw: 0 }; map.mini = { kind: 'rects', rects: [[-HALF, -HALF, HALF, HALF], ...feats.map(f => [f.x0, f.z0, f.x1, f.z1])] };
  return map;
}

// ================================================================== PRACTICE GROUND (연습장): flat pad, jump ramps, 360° loop
function loopTex() {
  if (KIT.loopT) return KIT.loopT; const c = cv(256, 512); const x = c.getContext('2d'); const r = rng(77);
  x.fillStyle = '#3a3d42'; x.fillRect(0, 0, 256, 512); for (let i = 0; i < 9000; i++) { const g = 40 + r() * 50 | 0; x.fillStyle = `rgba(${g},${g},${g + 4},${0.25 + r() * 0.4})`; x.fillRect(r() * 256, r() * 512, 1 + r() * 2, 1 + r() * 2); }
  for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#f2f2f2' : '#d7261e'; x.fillRect(0, k * 64, 18, 64); x.fillRect(238, k * 64, 18, 64); }
  x.fillStyle = '#f2f2f2'; x.fillRect(22, 0, 5, 512); x.fillRect(229, 0, 5, 512); x.fillStyle = '#e8b10e'; for (let k = 0; k < 4; k++) x.fillRect(125, k * 128 + 20, 6, 70);
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; KIT.loopT = t; return t;
}
function buildLoop(map, G, L) {
  const N = 260, R = L.R, w = L.w, TH = 0.45, RAIL = 0.8; const P = [];
  for (let i = 0; i <= N; i++) { const th = i / N * Math.PI * 2; P.push({ th, x: L.cx - L.Wsh / 2 + L.Wsh * th / (Math.PI * 2), y: L.y0 + R - R * Math.cos(th), z: L.cz + R * Math.sin(th), ny: Math.cos(th), nz: -Math.sin(th) }); }
  let acc = 0; P.forEach((p, i) => { if (i) acc += Math.hypot(p.x - P[i - 1].x, p.y - P[i - 1].y, p.z - P[i - 1].z); p.d = acc; });
  const strip = (fa, fb, uvA, uvB, vl) => { const pos = [], uv = [], idx = []; P.forEach((p, i) => { const a = fa(p), b = fb(p); pos.push(...a, ...b); uv.push(uvA, p.d / vl, uvB, p.d / vl); if (i) { const q = (i - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const faceTo = (g, sign) => { g.computeVertexNormals(); const nn = g.attributes.normal; const p0 = P[N >> 2]; const k = (N >> 2) * 2; const dot = nn.getY(k) * p0.ny + nn.getZ(k) * p0.nz; if (dot * sign < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); } return g; };
  const off = (p, ex, h) => [p.x + ex, p.y + p.ny * h, p.z + p.nz * h];
  // driving surface (faces the centre), underside (faces out), edges
  const tm = std({ map: loopTex(), roughness: 0.78, metalness: 0.05 }); const inner = new THREE.Mesh(faceTo(strip(p => off(p, -w / 2, 0.01), p => off(p, w / 2, 0.01), 0, 1, 14), 1), tm); inner.receiveShadow = true; inner.castShadow = true; G.add(inner);
  const blue = std({ color: 0x1d5fb4, roughness: 0.35, metalness: 0.55 }); const outer = new THREE.Mesh(faceTo(strip(p => off(p, -w / 2 - 0.3, -TH), p => off(p, w / 2 + 0.3, -TH), 0, 1, 10), -1), blue); outer.castShadow = true; G.add(outer);
  const hz = std({ map: hazardTex(), roughness: 0.6, side: THREE.DoubleSide }); const rail = std({ map: barrierTex(), roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide });
  for (const e of [-1, 1]) {
    G.add(new THREE.Mesh(strip(p => off(p, e * (w / 2 + 0.3), -TH), p => off(p, e * (w / 2 + 0.3), RAIL), 0, 1, 4), rail));
    G.add(new THREE.Mesh(strip(p => off(p, e * w / 2, 0.01), p => off(p, e * w / 2, RAIL), 0, 1, 4), rail));
    G.add(new THREE.Mesh(strip(p => off(p, e * w / 2, RAIL), p => off(p, e * (w / 2 + 0.3), RAIL), 0, 1, 2), hz));
    const led = std({ color: 0x0b0d10, emissive: 0x29e0ff, emissiveIntensity: 0.4 }); map.nightMats.push({ m: led, day: 0.4, sunset: 1.6, night: 3.2 });
    G.add(new THREE.Mesh(strip(p => off(p, e * (w / 2 + 0.04), RAIL - 0.14), p => off(p, e * (w / 2 + 0.04), RAIL - 0.06), 0, 1, 2), led));
  }
  // support towers either side, beams to the track, top truss
  const steel = std({ color: 0x9aa4ae, roughness: 0.35, metalness: 0.75 }); const parts = []; const TX = L.Wsh / 2 + w / 2 + 2.6; const top = L.y0 + 2 * R + 2.6;
  const beam = (a, b, rad) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const len = Math.hypot(dx, dy, dz); const g = new THREE.CylinderGeometry(rad, rad, len, 10); g.translate(0, len / 2, 0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len)); g.applyQuaternion(q); g.translate(...a); parts.push(g); };
  for (const sx of [-1, 1]) {
    const X = L.cx + sx * TX; const zs = [L.cz - R - 0.6, L.cz + R + 0.6];
    for (const z of zs) { beam([X, 0, z], [X, top, z], 0.42); map.colliders.add({ t: 'c', x: X, z, r: 0.6, kind: 'metal', e: 0.2 }); const pad = new THREE.BoxGeometry(2.2, 0.4, 2.2); pad.translate(X, 0.2, z); parts.push(pad); }
    for (let y = 3; y < top; y += 4.2) { beam([X, y, zs[0]], [X, y, zs[1]], 0.18); if (y + 4.2 < top) { beam([X, y, zs[0]], [X, y + 4.2, zs[1]], 0.1); beam([X, y, zs[1]], [X, y + 4.2, zs[0]], 0.1); } }
    // arms to the track at quarter points
    for (const th of [Math.PI / 2, Math.PI * 1.5]) { const p = P[Math.round(th / (Math.PI * 2) * N)]; const ex = p.x + sx * (w / 2 + 0.3); const z = th < Math.PI ? zs[1] : zs[0]; beam([X, p.y, z], [ex, p.y, p.z], 0.2); beam([X, p.y - 2.5, z], [ex, p.y - 0.4, p.z], 0.12); }
    beam([X, top, zs[0] + 0.6], [X, top, zs[1] - 0.6], 0.25);
  }
  beam([L.cx - TX, top, L.cz], [L.cx + TX, top, L.cz], 0.38);
  const pt = P[N >> 1]; for (const ex of [-w / 2 - 0.2, w / 2 + 0.2]) beam([pt.x + ex, top, L.cz], [pt.x + ex, pt.y + TH, pt.z], 0.12);
  const sm = new THREE.Mesh(mergeAll(parts), steel); sm.castShadow = true; G.add(sm);
  // sign on the truss
  const st = signTex('LOOP  ·  90km/h 이상', '#0d1b2e', '#29e0ff', 1024, 160); const sgm = std({ map: st, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.35 }); map.nightMats.push({ m: sgm, day: 0.35, sunset: 0.9, night: 1.6 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(TX * 2 - 1.5, 2.4, 0.3), [steel, steel, steel, steel, steel, sgm]); sign.rotation.y = Math.PI; sign.position.set(L.cx, top + 1.9, L.cz - 0.5); G.add(sign);
  // ground: painted run-in and exit lanes, chevrons
  const paint = std({ color: 0xf2f2f2, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const red = std({ color: 0xd7261e, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ln = [], ch = []; const xin = L.cx - L.Wsh / 2, xout = L.cx + L.Wsh / 2;
  const box = (arr, x0, z0, x1, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0.02, (z0 + z1) / 2); arr.push(g); };
  for (const e of [-1, 1]) { box(ln, xin + e * w / 2 - 0.15, L.cz - 300, xin + e * w / 2 + 0.15, L.cz); box(ln, xout + e * w / 2 - 0.15, L.cz, xout + e * w / 2 + 0.15, L.cz + 70); }
  for (let z = L.cz - 290; z < L.cz - 20; z += 18) for (const e of [-1, 1]) { const g = new THREE.PlaneGeometry(0.6, 3.2); g.rotateX(-Math.PI / 2); g.rotateY(e * 0.65); g.translate(xin + e * 1.2, 0.02, z); ch.push(g); }
  G.add(new THREE.Mesh(mergeAll(ln), paint)); G.add(new THREE.Mesh(mergeAll(ch), red));
  // walls beside the structure + wrong-way stoppers
  for (const sx of [-1, 1]) map.colliders.add({ t: 's', ax: L.cx + sx * (L.Wsh / 2 + w / 2 + 0.4), az: L.cz - R - 1, bx: L.cx + sx * (L.Wsh / 2 + w / 2 + 0.4), bz: L.cz + R + 1, r: 0.3, kind: 'metal', e: 0.2, h: 3 });
  map.colliders.add({ t: 's', ax: xin - w / 2, az: L.cz + 4.6, bx: xin + w / 2, bz: L.cz + 4.6, r: 0.3, kind: 'metal', e: 0.2, h: 1.2 });
  map.colliders.add({ t: 's', ax: xout - w / 2, az: L.cz - 4.6, bx: xout + w / 2, bz: L.cz - 4.6, r: 0.3, kind: 'metal', e: 0.2, h: 1.2 });
}
function buildPractice(Q) {
  const map = baseMap('practice'); const G = map.group; const r = rng(4242); map.fogDen = 0.0007; const HALF = 720; // a much bigger open field
  map.fog = { day: 0xc4d6e8, sunset: 0xe6ab82, night: 0x0a0f1c };
  const asp = TEX.asphalt(); const am = std({ map: asp.map.clone(), normalMap: asp.normalMap.clone(), roughness: 0.84, color: 0xd2d2d2 }); am.map.repeat.set(140, 140); am.normalMap.repeat.set(140, 140); am.map.needsUpdate = am.normalMap.needsUpdate = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), am); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; G.add(floor);
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), roughness: 1 }); gm.map.repeat.set(220, 220); gm.map.needsUpdate = true; const outer = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), gm); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; outer.receiveShadow = true; G.add(outer);
  // painted grid, drift circles, parking bays
  const paint = std({ color: 0xe9e9e9, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const yel = std({ color: 0xf2c200, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lines = [], ylines = [];
  const quad = (arr, x0, z0, x1, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0.015, (z0 + z1) / 2); arr.push(g); };
  for (let k = -HALF + 40; k < HALF; k += 40) { if (Math.abs(k) < 30) continue; quad(lines, k - 0.08, -HALF, k + 0.08, HALF); quad(lines, -HALF, k - 0.08, HALF, k + 0.08); }
  for (const [cx, cz, rr] of [[150, 170, 24], [150, 170, 14], [-160, 170, 20]]) { const g = new THREE.RingGeometry(rr, rr + 0.4, 128); g.rotateX(-Math.PI / 2); g.translate(cx, 0.02, cz); ylines.push(g); }
  for (let i = 0; i < 10; i++) { quad(lines, 40 + i * 4, -280, 40.15 + i * 4, -268); } quad(lines, 40, -280.1, 76.15, -279.9);
  G.add(new THREE.Mesh(mergeAll(lines), paint)); G.add(new THREE.Mesh(mergeAll(ylines), yel));
  for (const [text, x, z, ry] of [['연습장', 0, -205, 0], ['DRIFT', 150, 140, 0]]) { const t = signTex(text, 'rgba(0,0,0,0)', '#f2f2f2', 1024, 256); const m = new THREE.Mesh(new THREE.PlaneGeometry(28, 7), std({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.rotation.x = -Math.PI / 2; m.rotation.z = ry; m.position.set(x, 0.03, z); G.add(m); }
  // ramps (all run toward +z)
  const feats = []; const wood = std({ map: woodTex(), roughness: 0.75 }); const haz = std({ map: hazardTex(), roughness: 0.6 }); const cmat = std({ map: TEX.concrete().map, roughness: 0.85 });
  const ramp = (cx, z0, w, len, prof, mat, hmax) => addRamp(map, G, feats, haz, cx, z0, w, len, prof, mat, hmax);
  const lin = (a, b, L) => (z) => lerp(a, b, z / L); const kick = (h, L) => (z) => h * Math.pow(z / L, 1.5);
  ramp(-90, -120, 8, 9, kick(1.3, 9), wood, 1.3); ramp(-90, -96, 8, 12, lin(1.1, 0, 12), wood, 1.1);
  ramp(-140, -150, 10, 15, kick(3, 15), wood, 3); ramp(-140, -110, 10, 20, lin(2.8, 0, 20), wood, 2.8);
  ramp(-205, -200, 13, 28, kick(5.6, 28), wood, 5.6); ramp(-205, -130, 13, 38, lin(5.2, 0, 38), wood, 5.2);
  ramp(-265, -60, 11, 12, lin(0, 2.4, 12), cmat, 2.4); ramp(-265, -48, 11, 22, () => 2.4, cmat, 2.4); ramp(-265, -26, 11, 12, lin(2.4, 0, 12), cmat, 2.4);
  ramp(110, -150, 10, 14, kick(2.2, 14), cmat, 2.2); ramp(110, -136, 10, 26, () => 2.2, cmat, 2.2); ramp(110, -110, 10, 14, lin(2.2, 0, 14), cmat, 2.2);
  ramp(175, -170, 10, 90, (z) => 0.35 * (1 - Math.cos(z / 7 * Math.PI * 2)), cmat, 0.7);
  ramp(240, -150, 12, 34, kick(7.5, 34), wood, 7.5); ramp(240, -60, 12, 46, lin(7, 0, 46), wood, 7);
  // speed signs at each kicker
  for (const [x, z, t] of [[-90, -128, '40+'], [-140, -158, '60+'], [-205, -208, '90+'], [240, -158, '120+'], [-4, -40, '90+']]) { const tx = signTex(t, '#ffffff', '#c8102e', 512, 256); const sg = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.12), [std({ color: 0xdddddd }), std({ color: 0xdddddd }), std({ color: 0xdddddd }), std({ color: 0xdddddd }), std({ map: tx }), std({ color: 0xdddddd })]); sg.rotation.y = Math.PI; sg.position.set(x + 8, 2.6, z); G.add(sg); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), std({ color: 0x888888, metalness: 0.6 })); pole.position.set(x + 8, 1.1, z); G.add(pole); map.colliders.add({ t: 'c', x: x + 8, z, r: 0.12, kind: 'pole' }); }
  // the loop
  const LOOP = { cx: 0, cz: 120, R: 11, Wsh: 8, w: 7, y0: 0 }; buildLoop(map, G, LOOP); map.loops = [LOOP];
  // cones: slalom + figure eight markers
  const props = []; for (let i = 0; i < 12; i++) props.push({ x: 70 + (i % 2 ? 3 : -3), z: -40 + i * 11 }); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; props.push({ x: -160 + Math.cos(a) * 20, z: 170 + Math.sin(a) * 20 }); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) props.push({ x: 150 + j * 0.8, z: 240 + i * 0.8, kind: 'barrel' });
  addCones(map, props);
  // tyre stacks along the edge
  const tg = new THREE.TorusGeometry(0.45, 0.2, 10, 20); tg.rotateX(Math.PI / 2); const tm4 = []; for (let i = 0; i < Math.floor((HALF * 2 - 16) / 16) + 1; i++) { const x = -HALF + 8 + i * 16; for (const z of [HALF - 6, -HALF + 6]) { for (let k = 0; k < 3; k++) tm4.push(mat4(x, 0.2 + k * 0.38, z)); map.colliders.add({ t: 'c', x, z, r: 0.7, kind: 'tire', e: 0.5 }); } }
  G.add(instanced(tg, std({ color: 0x18191b, roughness: 0.9 }), tm4));
  // boundary fence
  const fence = std({ map: barrierTex(), roughness: 0.7, side: THREE.DoubleSide }); const fg = []; for (const [ax, az, bx, bz] of [[-HALF, -HALF, HALF, -HALF], [HALF, -HALF, HALF, HALF], [HALF, HALF, -HALF, HALF], [-HALF, HALF, -HALF, -HALF]]) { const len = Math.hypot(bx - ax, bz - az); const g = new THREE.PlaneGeometry(len, 1.2); g.rotateY(-Math.atan2(bz - az, bx - ax)); g.translate((ax + bx) / 2, 0.6, (az + bz) / 2); fg.push(g); map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.4, kind: 'metal', e: 0.25 }); }
  G.add(new THREE.Mesh(mergeAll(fg), fence));
  // control building + grandstand + floodlights
  const bldg = new THREE.Mesh(new THREE.BoxGeometry(30, 7, 12), [std({ color: 0xd9dde2 }), std({ color: 0xd9dde2 }), std({ color: 0x3a3f45 }), std({ color: 0x777 }), std({ map: TEX.facade('glass').map }), std({ color: 0xd9dde2 })]); bldg.position.set(-40, 3.5, -HALF + 20); bldg.castShadow = true; G.add(bldg); map.colliders.add({ t: 'b', x: -40, z: -HALF + 20, hx: 15, hz: 6, a: 0, kind: 'wall' });
  const bs = signTex('ALL DRIVE 연습장', '#111', '#ff3b2f', 1024, 160); const bsm = std({ map: bs, emissive: 0xffffff, emissiveMap: bs, emissiveIntensity: 0.3 }); map.nightMats.push({ m: bsm, day: 0.3, sunset: 0.9, night: 1.5 }); const bsg = new THREE.Mesh(new THREE.PlaneGeometry(26, 3.2), bsm); bsg.position.set(-40, 8.8, -HALF + 13.9); G.add(bsg);
  const crowd = std({ map: TEX.terrace(), roughness: 0.85 }); crowd.map.repeat.set(4, 1); for (let k = 0; k < 5; k++) { const stp = new THREE.Mesh(new THREE.BoxGeometry(100, 1 + k * 1.1, 3), [std({ color: 0x555a61 }), std({ color: 0x555a61 }), crowd, std({ color: 0x444 }), std({ color: 0x555a61 }), std({ color: 0x555a61 })]); stp.rotation.y = Math.PI; stp.position.set(0, (1 + k * 1.1) / 2, HALF + 4 + k * 3); stp.castShadow = true; G.add(stp); }
  { const rows = []; for (let k = 0; k < 5; k++) for (const dz of [-0.75, 0.6]) rows.push({ x: 0, y: 1 + k * 1.1, z: HALF + 4 + k * 3 + dz, ax: 1, az: 0, len: 94, face: Math.PI }); addCrowd(G, rows, 31); }
  const lk = lampKit(); const fl = [], pools = []; for (const [x, z, ry] of [[-HALF + 40, -HALF + 40, Math.PI / 4], [HALF - 40, -HALF + 40, Math.PI * 3 / 4], [HALF - 40, HALF - 40, -Math.PI * 3 / 4], [-HALF + 40, HALF - 40, -Math.PI / 4], [-280, -280, Math.PI / 4], [280, -280, Math.PI * 3 / 4], [280, 280, -Math.PI * 3 / 4], [-280, 280, -Math.PI / 4], [-60, 60, 0], [60, 60, Math.PI], [26, -120, Math.PI / 2]]) { fl.push(mat4(x, 0, z, ry, 2.4)); pools.push(mat4(x - Math.cos(ry) * 4.8, 0.05, z + Math.sin(ry) * 4.8, 0, 60, 1, 60)); map.colliders.add({ t: 'c', x, z, r: 0.5, kind: 'pole', h: 20 }); }
  G.add(instanced(lk.pole, std({ color: 0x4a4f56, metalness: 0.6, roughness: 0.4 }), fl)); const lensM = std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensM, day: 0, sunset: 1, night: 3.5 }); G.add(instanced(lk.lens, lensM, fl, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pmm = instanced(pg, new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.38 }), pools, false); map.nightObjs.push({ obj: pmm }); G.add(pmm);
  // ---- tutorial start: a glowing pad, a 70 m light beam and a turning sign, visible from anywhere on the field
  { const TP = { x: 18, z: -108, r: 6 }; map.tutorial = TP; const glow = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(TP.r - 0.7, TP.r, 72), glow(0x38c8ff, 0.9)); ring.rotation.x = -Math.PI / 2; ring.position.set(TP.x, 0.03, TP.z); G.add(ring);
    const padT = signTex('튜토리얼', 'rgba(0,0,0,0)', '#bfefff', 1024, 256); const pad = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: padT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); pad.rotation.x = -Math.PI / 2; pad.position.set(TP.x, 0.035, TP.z); G.add(pad);
    const bc = cv(16, 256), bx = bc.getContext('2d'); const bg = bx.createLinearGradient(0, 0, 0, 256); bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.55, 'rgba(255,255,255,0.35)'); bg.addColorStop(1, 'rgba(255,255,255,1)'); bx.fillStyle = bg; bx.fillRect(0, 0, 16, 256);
    const beamM = glow(0x40c8ff, 0.55); beamM.alphaMap = tex(bc, { srgb: false, wrap: false }); const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 70, 24, 1, true), beamM); beam.position.set(TP.x, 35, TP.z); G.add(beam);
    const sc = cv(1024, 360), sx = sc.getContext('2d'); sx.fillStyle = '#0d2b45'; sx.beginPath(); sx.roundRect(8, 8, 1008, 344, 60); sx.fill(); sx.lineWidth = 14; sx.strokeStyle = '#40c8ff'; sx.stroke();
    sx.fillStyle = '#fff'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.font = '900 150px sans-serif'; sx.fillText('튜토리얼', 512, 150); sx.fillStyle = '#9fe3ff'; sx.font = '800 64px sans-serif'; sx.fillText('여기로 오면 시작!', 512, 280);
    const signM = new THREE.MeshBasicMaterial({ map: tex(sc, { wrap: false }), side: THREE.DoubleSide, fog: false, toneMapped: false }); const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.16), signM); sign.position.set(TP.x, 10, TP.z); G.add(sign);
    const arrow = new THREE.Mesh((() => { const sh = new THREE.Shape(); sh.moveTo(-1.1, 1.2); sh.lineTo(1.1, 1.2); sh.lineTo(1.1, 0.2); sh.lineTo(2, 0.2); sh.lineTo(0, -1.6); sh.lineTo(-2, 0.2); sh.lineTo(-1.1, 0.2); sh.closePath(); return new THREE.ShapeGeometry(sh); })(), new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, fog: false, toneMapped: false })); arrow.position.set(TP.x, 6, TP.z); G.add(arrow);
    sign.onBeforeRender = (rd, sc, cam) => { const t = performance.now() / 1000; const ya = Math.atan2(cam.position.x - TP.x, cam.position.z - TP.z); sign.rotation.y = ya; arrow.rotation.y = ya; arrow.position.y = 6 + Math.sin(t * 2.4) * 0.5; ring.material.opacity = 0.6 + 0.35 * Math.sin(t * 3); }; // always faces you, so the text never reads backwards
    map.tutorialFx = { ring, beam, sign, arrow, pad }; }
  // ---- parking lot (주차장): three rows of bays off two aisles, a parallel-parking row, wheel stops and a tall P sign
  { const PK = { x0: 196, x1: 292, z0: 22, z1: 112 }; const bays = []; const BW = 2.8, BD = 5.5;
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(PK.x1 - PK.x0, PK.z1 - PK.z0), (() => { const m = std({ map: asp.map.clone(), roughness: 0.9, color: 0x8d9096, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.map.repeat.set(24, 22); m.map.needsUpdate = true; return m; })());
    lot.rotation.x = -Math.PI / 2; lot.position.set((PK.x0 + PK.x1) / 2, 0.01, (PK.z0 + PK.z1) / 2); lot.receiveShadow = true; G.add(lot);
    const pl = [], blue = []; const rows = [[23, 1], [41.5, -1], [41.5, 1], [60, -1]]; // [z of the bay's head (nose) line, direction out to the aisle]
    for (const [zh, out] of rows) { const zc = zh + out * BD / 2; for (let k = 0; k < 30; k++) { const x = 202 + BW / 2 + k * BW; bays.push({ x, z: zc, yaw: out > 0 ? Math.PI : 0, w: BW, d: BD, kind: 'perp' }); }
      for (let k = 0; k <= 30; k++) quad(pl, 202 + k * BW - 0.06, Math.min(zh, zh + out * BD), 202 + k * BW + 0.06, Math.max(zh, zh + out * BD)); quad(pl, 202, zh - 0.06, 202 + 30 * BW, zh + 0.06); }
    for (let k = 0; k < 9; k++) { const x0 = 206 + k * 8.5; bays.push({ x: x0 + 4, z: 96.25, yaw: Math.PI / 2, w: 2.5, d: 8, kind: 'para' }); quad(pl, x0 - 0.06, 95, x0 + 0.06, 97.5); quad(pl, x0 + 8 - 0.06, 95, x0 + 8 + 0.06, 97.5); } quad(pl, 206, 94.94, 206 + 9 * 8.5, 95.06);
    for (let k = 0; k < 3; k++) { const b = bays[k + 4]; const g = new THREE.PlaneGeometry(BW - 0.4, BD - 0.6); g.rotateX(-Math.PI / 2); g.translate(b.x, 0.014, b.z); blue.push(g); } // accessible bays
    G.add(new THREE.Mesh(mergeAll(pl), paint)); G.add(new THREE.Mesh(mergeAll(blue), std({ color: 0x2b6fd6, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    for (const [t, x, z] of [['주차장 PARKING', 244, 76], ['평행주차', 242, 90]]) { const tt = signTex(t, 'rgba(0,0,0,0)', '#f2f2f2', 1024, 256); const m = new THREE.Mesh(new THREE.PlaneGeometry(t.length > 5 ? 24 : 12, 6), std({ map: tt, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; m.position.set(x, 0.02, z); G.add(m); }
    // wheel stops at the head of every perpendicular bay
    const ws = []; const wsG = new THREE.BoxGeometry(1.7, 0.15, 0.22); for (const b of bays) if (b.kind === 'perp') { const hz = b.z + Math.cos(b.yaw) * (BD / 2 - 0.55); ws.push(mat4(b.x, 0.075, hz)); map.colliders.add({ t: 'b', x: b.x, z: hz, hx: 0.85, hz: 0.11, a: 0, kind: 'concrete', e: 0.1, h: 0.16 }); }
    G.add(instanced(wsG, std({ color: 0xf0c419, roughness: 0.7 }), ws));
    // a tall P sign at the entrance
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 9, 10), std({ color: 0x8a9098, metalness: 0.6, roughness: 0.4 })); pole.position.set(196, 4.5, 72); G.add(pole); map.colliders.add({ t: 'c', x: 196, z: 72, r: 0.25, kind: 'pole', e: 0.1 });
    const pc = cv(256, 256), px = pc.getContext('2d'); px.fillStyle = '#1f5fd1'; px.beginPath(); px.roundRect(6, 6, 244, 244, 36); px.fill(); px.lineWidth = 10; px.strokeStyle = '#fff'; px.stroke(); px.fillStyle = '#fff'; px.font = '900 190px sans-serif'; px.textAlign = 'center'; px.textBaseline = 'middle'; px.fillText('P', 128, 138);
    const pm = std({ map: tex(pc, { wrap: false }), emissive: 0xffffff, emissiveMap: tex(pc, { wrap: false }), emissiveIntensity: 0.25 }); map.nightMats.push({ m: pm, day: 0.25, sunset: 0.8, night: 1.4 });
    const psg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 3), [pm, pm, std({ color: 0x1f5fd1 }), std({ color: 0x1f5fd1 }), std({ color: 0x1f5fd1 }), std({ color: 0x1f5fd1 })]); psg.position.set(196, 9, 72); G.add(psg);
    // some bays are taken; the tutorial's target bay and its neighbours stay free
    const target = 30 + 14; const taken = new Set(); const slots = [];
    bays.forEach((b, i) => { if (Math.abs(i - target) <= 1 || (i >= 4 && i <= 6)) return; if (r() < (b.kind === 'para' ? 0.45 : 0.38)) { taken.add(i); slots.push({ x: b.x, z: b.z, yaw: b.yaw + (r() < 0.25 ? Math.PI : 0) + (r() - 0.5) * 0.06 }); } });
    parked(map, slots, r); map.parking = { bays, taken, target, area: PK };
  }
  hills(G, r, 1150, 0x6f8aa3, true, undefined, undefined, 0.6); hills(G, r, 480, 0x6a9a52, false, undefined, undefined, 0.15); // hazy blue far range + near green rolling hills
  macroShade(am, 0.7); // break up the endless asphalt
  { // a belt of trees around the field so the horizon isn't an empty line
    const leafy = [], pine = []; const n = DENS < 0.5 ? 110 : 240;
    for (let k = 0; k < n * 2 && leafy.length + pine.length < n; k++) { const a = r() * Math.PI * 2, rr = 338 + Math.pow(r(), 0.7) * 60; const x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (z > 300 && Math.abs(x) < 75) continue;
      const sc = 1.0 + r() * 0.7; (r() < 0.55 ? leafy : pine).push(mat4(x, -0.1, z, r() * 6, sc, sc * (0.9 + r() * 0.3), sc)); }
    G.add(instanced(leafyGeo(false), std({ vertexColors: true, roughness: 0.9 }), leafy, false)); G.add(instanced(pineGeo(false), std({ vertexColors: true, roughness: 0.9 }), pine, false)); }
  map.height = (x, z) => { let h = 0; for (const f of feats) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) h = Math.max(h, f.prof(z - f.z0)); return h; };
  map.surface = () => SURF.asphalt; map.spawn = { x: LOOP.cx - LOOP.Wsh / 2, z: -150, yaw: 0 }; map.heliSpawn = { x: -40, z: -250, yaw: 0 }; map.planeSpawn = { x: -40, z: -275, yaw: 0 };
  map.mini = { kind: 'rects', rects: [[-HALF, -HALF, HALF, HALF], ...feats.map(f => [f.x0, f.z0, f.x1, f.z1]), [LOOP.cx - LOOP.Wsh / 2 - 3.5, LOOP.cz - 220, LOOP.cx - LOOP.Wsh / 2 + 3.5, LOOP.cz], [LOOP.cx - 10, LOOP.cz - 11, LOOP.cx + 10, LOOP.cz + 11], [LOOP.cx + LOOP.Wsh / 2 - 3.5, LOOP.cz, LOOP.cx + LOOP.Wsh / 2 + 3.5, LOOP.cz + 70]] };
  return map;
}

// ================================================================== HARBOR (항구): container terminal, cranes, ship, breakwater lighthouse
function containerTex() {
  if (KIT.cont) return KIT.cont; const c = cv(512, 128); const x = c.getContext('2d'); x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 64; i++) { const g = x.createLinearGradient(i * 8, 0, i * 8 + 8, 0); g.addColorStop(0, '#9a9a9a'); g.addColorStop(0.5, '#f4f4f4'); g.addColorStop(1, '#a8a8a8'); x.fillStyle = g; x.fillRect(i * 8, 6, 8, 116); }
  x.fillStyle = '#7d7d7d'; x.fillRect(0, 0, 512, 6); x.fillRect(0, 122, 512, 6); x.fillRect(0, 0, 6, 128); x.fillRect(506, 0, 6, 128);
  x.fillStyle = 'rgba(60,40,20,0.18)'; for (let i = 0; i < 30; i++) x.fillRect(Math.random() * 512, 100 + Math.random() * 20, 2 + Math.random() * 10, 8 + Math.random() * 14);
  x.fillStyle = 'rgba(255,255,255,0.85)'; x.font = '700 20px sans-serif'; x.fillText('RDLU 204718 4', 30, 34);
  const t = tex(c); return (KIT.cont = t);
}
function buildHarbor(Q) {
  const map = baseMap('harbor'); const G = map.group; const r = rng(3131); map.fogDen = 0.0012; map.fog = { day: 0xc3d3e2, sunset: 0xe3a582, night: 0x0a1020 };
  const X0 = -860, X1 = 260, Z0 = -700, Z1 = 700, QX = X1; /* yard ~3x bigger than before */ const PIER = { x0: QX, x1: QX + 300, z0: 236, z1: 254 };
  const ct = TEX.concrete(); const cm = std({ map: ct.map.clone(), roughness: 0.9, color: 0xb9b6ae }); cm.map.repeat.set((X1 - X0) / 6, (Z1 - Z0) / 6); cm.map.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), cm); ground.rotation.x = -Math.PI / 2; ground.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2); ground.receiveShadow = true; G.add(ground);
  const pier = new THREE.Mesh(new THREE.BoxGeometry(PIER.x1 - PIER.x0, 4, PIER.z1 - PIER.z0), [std({ color: 0x8f8c85 }), std({ color: 0x8f8c85 }), cm, std({ color: 0x8f8c85 }), std({ color: 0x8f8c85 }), std({ color: 0x8f8c85 })]); pier.position.set((PIER.x0 + PIER.x1) / 2, -2, (PIER.z0 + PIER.z1) / 2); pier.receiveShadow = true; G.add(pier);
  const quay = new THREE.Mesh(new THREE.BoxGeometry(2, 16, Z1 - Z0), std({ color: 0x8a8780, roughness: 0.95 })); quay.position.set(QX - 1, -8, 0); G.add(quay);
  const SEAB = -15; const bedY = (x, z) => SEAB + 1.6 * Math.sin(x * 0.021 + 1) * Math.sin(z * 0.017) + 0.9 * Math.sin(x * 0.07 + z * 0.05);
  { const sd = TEX.sand(); const bm = std({ map: sd.map.clone(), roughness: 1, color: 0x9a9a82 }); uwShade(bm, -2.6, map); bm.map.repeat.set(160, 300); bm.map.needsUpdate = true; const bg = new THREE.PlaneGeometry(1600, 3000, 160, 300); bg.rotateX(-Math.PI / 2); const bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i) + QX + 800, z = bp.getZ(i); bp.setY(i, bedY(x, z)); } bg.computeVertexNormals(); bg.translate(QX + 800, 0, 0); const bed = new THREE.Mesh(bg, bm); bed.receiveShadow = true; G.add(bed);
    const pil = []; for (let x = PIER.x0 + 10; x < PIER.x1; x += 15) for (const z of [PIER.z0 + 2, PIER.z1 - 2]) pil.push(mat4(x, SEAB - 2, z)); const pg = new THREE.CylinderGeometry(0.9, 1.1, 14, 14); pg.translate(0, 7, 0); G.add(instanced(pg, std({ map: TEX.concrete().map, roughness: 0.9, color: 0x7d8a86 }), pil)); }
  // sea
  const wm = std({ color: 0x184e6a, roughness: 0.05, metalness: 0.5, normalMap: TEX.water().clone(), normalScale: new THREE.Vector2(0.6, 0.6), transparent: true, opacity: 0.95 }); wm.normalMap.repeat.set(200, 200); wm.normalMap.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), wm); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -2.6, 0); G.add(sea); underside(G, wm, 3000, -2.6, QX + 1500);
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), roughness: 1, color: 0x9aa88a }); gm.map.repeat.set(200, 200); gm.map.needsUpdate = true; const land = new THREE.Mesh(new THREE.PlaneGeometry(1400, 2400), gm); land.rotation.x = -Math.PI / 2; land.position.set(X0 - 700, -0.05, 0); G.add(land);
  // painted lanes
  const pmat = std({ color: 0xf2c200, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const lines = [];
  const quad = (x0, z0, x1, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0.02, (z0 + z1) / 2); lines.push(g); };
  for (let x = X0 + 30; x < 250; x += 4) { quad(x, Z0 + 14, x + 2, Z0 + 14.3); quad(x, Z1 - 14.3, x + 2, Z1 - 14); } for (let z = Z0 + 20; z < Z1 - 20; z += 6) { quad(X0 + 30, z, X0 + 30.3, z + 3); quad(220, z, 220.3, z + 3); }
  // container blocks with aisles
  const ctex = containerTex(); const cgeo = new THREE.BoxGeometry(12.2, 2.6, 2.44); cgeo.translate(0, 1.3, 0); const cols = [0xc8432b, 0x2b6cb0, 0x2f855a, 0xd69e2e, 0x805ad5, 0x718096, 0xdd6b20, 0x2c7a7b, 0xe2e8f0, 0x9b2c2c];
  const cms = [], ccol = [];
  for (let bx = -280; bx <= 140; bx += 46) for (let bz = Z0 + 50; bz <= Z1 - 70; bz += 40) {
    if (Math.abs(bz + 10) < 12 || (bz > 200 && bz < 300)) continue; const rows = 8; const h0 = 1 + (r() * 4 | 0);
    for (let i = 0; i < rows; i++) { const h = Math.max(1, Math.min(4, h0 + (r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0))); for (let k = 0; k < 2; k++) for (let j = 0; j < h; j++) { cms.push(mat4(bx + k * 12.6, j * 2.62, bz + i * 2.6)); ccol.push(cols[(r() * cols.length) | 0]); } }
    map.colliders.add({ t: 'b', x: bx + 6.3, z: bz + 2.6 * 3.5, hx: 12.6, hz: 2.6 * 4 + 0.1, a: 0, kind: 'metal', e: 0.2 });
  }
  const cIM = instanced(cgeo, std({ map: ctex, roughness: 0.55, metalness: 0.35 }), cms); const cc = new THREE.Color(); ccol.forEach((c, i) => cIM.setColorAt(i, cc.setHex(c))); cIM.instanceColor.needsUpdate = true; G.add(cIM);
  // rubber-tyred yard gantries over some blocks
  const yel = std({ color: 0xf2b400, roughness: 0.5, metalness: 0.5 }); const rtg = [];
  const bbox = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); rtg.push(g); };
  for (const [gx, gz] of [[-234, -130], [-142, 30], [-50, -170], [42, 110]]) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bbox(1, 18, 1, gx + 6.3 + sx * 15, 9, gz + 9 + sz * 5); map.colliders.add({ t: 'c', x: gx + 6.3 + sx * 15, z: gz + 9 + sz * 5, r: 0.8, kind: 'metal' }); } for (const sz of [-1, 1]) bbox(32, 1.6, 1.4, gx + 6.3, 18.5, gz + 9 + sz * 5); bbox(5, 3, 11, gx + 6.3, 17.5, gz + 9); }
  const rm = new THREE.Mesh(mergeAll(rtg), yel); rm.castShadow = true; G.add(rm);
  // ship-to-shore cranes on the quay
  const red = std({ color: 0xc23a2b, roughness: 0.45, metalness: 0.55 }), wht = std({ color: 0xeeeeee, roughness: 0.45, metalness: 0.4 }); const cR = [], cW = [];
  const B = (arr, w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); arr.push(g); };
  for (const cz of [-600, -510, -420, -330, -240, -150, -60, 30, 120, 380, 470, 560]) {
    for (const lx of [QX - 26, QX - 4]) for (const sz of [-1, 1]) { B(cR, 1.6, 44, 1.6, lx, 22, cz + sz * 9); map.colliders.add({ t: 'c', x: lx, z: cz + sz * 9, r: 1.2, kind: 'metal' }); }
    for (const sz of [-1, 1]) { B(cW, 24, 2, 1.6, QX - 15, 14, cz + sz * 9); B(cW, 24, 2, 1.6, QX - 15, 30, cz + sz * 9); B(cR, 1.2, 27, 1.2, QX - 15, 22, cz + sz * 9, 0.62); }
    for (const sz of [-1, 1]) B(cR, 120, 2.6, 2, QX + 16, 46, cz + sz * 4); B(cW, 14, 5, 8, QX - 10, 49.5, cz); B(cR, 2, 18, 2, QX - 30, 55, cz); for (const sz of [-1, 1]) B(cW, 0.4, 32, 0.4, QX + 30, 54, cz + sz * 4, -1.1); B(cW, 3, 2, 6, QX + 30, 42, cz);
  }
  const cranes = [new THREE.Mesh(mergeAll(cR), red), new THREE.Mesh(mergeAll(cW), wht)]; cranes.forEach(m => { m.castShadow = true; G.add(m); });
  // container ship alongside
  const hullG = new THREE.BoxGeometry(40, 18, 250); hullG.translate(QX + 42, -2, 0); const hp = hullG.attributes.position; for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i); if (z > 100) { const k = (z - 100) / 25; hp.setX(i, lerp(hp.getX(i), QX + 42, Math.min(0.85, k * 0.85))); } } hullG.computeVertexNormals();
  const hull = new THREE.Mesh(hullG, [std({ color: 0x1b2a3a, roughness: 0.6, metalness: 0.4 }), std({ color: 0x1b2a3a }), std({ color: 0x2e3b47 }), std({ color: 0x8b1f1a }), std({ color: 0x1b2a3a }), std({ color: 0x1b2a3a })]); hull.castShadow = true; G.add(hull);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(40.2, 3.2, 250.2), std({ color: 0x8b1f1a, roughness: 0.6 })); boot.position.set(QX + 42, -9.4, 0); G.add(boot); map.colliders.add({ t: 'b', x: QX + 42, z: 0, hx: 20.5, hz: 125, a: 0, kind: 'metal', e: 0.2, h: 7 });
  const sc = []; const scol = []; for (let bz = -100; bz < 95; bz += 13.4) for (let ix = 0; ix < 13; ix++) { const h = 2 + ((r() * 4) | 0); for (let j = 0; j < h; j++) { const m = mat4(QX + 42 - 15.6 + ix * 2.6, 7 + j * 2.62, bz, Math.PI / 2); sc.push(m); scol.push(cols[(r() * cols.length) | 0]); } }
  const sIM = instanced(cgeo, std({ map: ctex, roughness: 0.55, metalness: 0.35 }), sc); scol.forEach((c, i) => sIM.setColorAt(i, cc.setHex(c))); sIM.instanceColor.needsUpdate = true; G.add(sIM);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(34, 20, 12), [wht, wht, wht, wht, std({ map: TEX.facade('modern').map, roughness: 0.6 }), wht]); bridge.position.set(QX + 42, 17, -112); bridge.castShadow = true; G.add(bridge);
  const funnel = new THREE.Mesh(new THREE.BoxGeometry(8, 10, 7), std({ color: 0xc23a2b })); funnel.position.set(QX + 42, 30, -118); G.add(funnel);
  // warehouses on the land side
  const wt = TEX.facade('brick'); const shedM = std({ color: 0x9aa7b4, roughness: 0.55, metalness: 0.45 }); for (const [wx, n0, z0, dz] of [[-345, 4, -190, 120], [-620, 10, -640, 135], [-790, 6, -560, 200]]) for (let k = 0; k < n0; k++) { const z = z0 + k * dz; const sh = new THREE.Mesh(new THREE.BoxGeometry(26, 12, 90), [shedM, std({ map: wt.map, roughness: 0.8 }), std({ color: 0x55606b, metalness: 0.5, roughness: 0.4 }), shedM, shedM, shedM]); sh.position.set(wx, 6, z); sh.castShadow = true; G.add(sh); map.colliders.add({ t: 'b', x: wx, z, hx: 13, hz: 45, a: 0, kind: 'wall' }); }
  // high-mast lights
  const lk = lampKit(); const fl = [], pools = []; for (let x = X0 + 60; x <= 200; x += 100) for (const z of [Z0 + 25, -10, Z1 - 25, -350, 350]) { fl.push(mat4(x, 0, z, Math.PI / 2 * ((x / 100) % 2), 2.8)); pools.push(mat4(x, 0.05, z, 0, 70, 1, 70)); map.colliders.add({ t: 'c', x, z, r: 0.5, kind: 'pole', h: 20 }); }
  G.add(instanced(lk.pole, std({ color: 0x4a4f56, metalness: 0.6, roughness: 0.4 }), fl)); const lensM = std({ color: 0xffffff, emissive: 0xffe6c0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensM, day: 0, sunset: 1, night: 3.5 }); G.add(instanced(lk.lens, lensM, fl, false));
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const pmm = instanced(pg, new THREE.MeshBasicMaterial({ map: TEX.pool(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.32 }), pools, false); map.nightObjs.push({ obj: pmm }); G.add(pmm);
  // bollards + quay edge, pier edges, lighthouse at the end of the breakwater
  const bol = []; for (let z = Z0 + 6; z < Z1 - 2; z += 12) { if (z > PIER.z0 - 3 && z < PIER.z1 + 3) continue; bol.push(mat4(QX - 0.8, 0, z)); }
  for (let x = PIER.x0 + 8; x < PIER.x1 - 10; x += 14) for (const z of [PIER.z0 + 0.8, PIER.z1 - 0.8]) bol.push(mat4(x, 0, z));
  const bg = mergeAll([(() => { const g = new THREE.CylinderGeometry(0.25, 0.32, 0.7, 12); g.translate(0, 0.35, 0); return g; })(), (() => { const g = new THREE.CylinderGeometry(0.38, 0.3, 0.14, 12); g.translate(0, 0.74, 0); return g; })()]); G.add(instanced(bg, std({ color: 0x23272c, roughness: 0.6, metalness: 0.5 }), bol));
  for (const [ax, az, bx, bz] of [[QX, Z0, QX, PIER.z0], [QX, PIER.z1, QX, Z1], [PIER.x0, PIER.z0, PIER.x1, PIER.z0], [PIER.x0, PIER.z1, PIER.x1, PIER.z1], [PIER.x1, PIER.z0, PIER.x1, PIER.z1], [X0, Z0, X1, Z0], [X0, Z1, X1, Z1], [X0, Z0, X0, Z1]]) map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.5, kind: 'metal', e: 0.25 });
  { const lx = PIER.x1 - 6, lz = (PIER.z0 + PIER.z1) / 2; const lh = new THREE.Group(); lh.position.set(lx, 0, lz); const bodyT = cv(64, 256); const bx = bodyT.getContext('2d'); for (let i = 0; i < 8; i++) { bx.fillStyle = i % 2 ? '#f4f4f4' : '#c8102e'; bx.fillRect(0, i * 32, 64, 32); }
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 16, 24), std({ map: tex(bodyT), roughness: 0.6 })); tw.position.y = 8; tw.castShadow = true; lh.add(tw);
    const lamp = std({ color: 0xffffff, emissive: 0xfff2c0, emissiveIntensity: 0.4 }); map.nightMats.push({ m: lamp, day: 0.4, sunset: 2, night: 5 }); const lm = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.6, 16), lamp); lm.position.y = 16.8; lh.add(lm); const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.4, 16), std({ color: 0x222 })); cap.position.y = 18.3; lh.add(cap); G.add(lh); map.colliders.add({ t: 'c', x: lx, z: lz, r: 2.3, kind: 'wall' }); }
  hills(G, r, 1100, 0x5b6f57, false, null, (x) => x < 0);
  map.update = (dt, t) => { wm.normalMap.offset.set(t * 0.005, t * 0.003); };
  const onPier = (x, z) => x >= PIER.x0 && x <= PIER.x1 && z >= PIER.z0 && z <= PIER.z1;
  map.height = (x, z) => (x <= QX || onPier(x, z) ? 0 : -2.6); map.surface = (x, z) => (x <= QX || onPier(x, z) ? SURF.asphalt : SURF.water);
  map.water = (x, z) => (x <= QX + 0.4 || onPier(x, z) ? null : -2.6); map.seabed = (x, z) => (x <= QX ? 0 : bedY(x, z));
  seaLife(map, G, r, () => { const x = QX + 8 + r() * 600, z = (r() - 0.5) * 900; if (onPier(x, z) || (x < QX + 64 && Math.abs(z) < 128)) return null; const y = bedY(x, z); return { x, z, y, d: -2.6 - y }; }, -2.6, { kelp: 700, rocks: 160, schools: 9, fishR: 12, wreck: { x: QX + 150, z: -60 } });
  map.spawn = { x: -14.6, z: -238, yaw: 0 }; map.heliSpawn = { x: -300, z: -230, yaw: 0 }; map.planeSpawn = { x: -300, z: -10, yaw: Math.PI / 2 }; map.waterSpawn = { x: QX + 95, z: -200, yaw: 0 };
  map.mini = { kind: 'rects', rects: [[X0, Z0, X1, Z1], [PIER.x0, PIER.z0, PIER.x1, PIER.z1]] };
  return map;
}

// ================================================================== BRIDGES (다리 계곡): river gorge with a swaying suspension bridge, an arch bridge and a wooden trestle bridge
function buildBridges(Q) {
  const map = baseMap('bridges'); const G = map.group; const r = rng(2718); const pn = new Perlin(2718);
  map.fog = { day: 0xc9dbe6, sunset: 0xe6ab86, night: 0x0b1222 }; map.fogDen = 0.0011;
  const SZ = 2600, NG = Math.round(SZ / (DENS >= 0.6 ? 7.5 : 9)), cell = SZ / NG, half = SZ / 2; const WL = -24, RX = 110, RW = 9, ZE = 780; // canyon twice as long
  const riverX = (z) => 18 * Math.sin(z / 140); const gw = (z) => lerp(60, 26, smooth(80, 200, z));
  const base = (x, z) => {
    const d = Math.abs(x - riverX(z)), w = gw(z); const flat = smooth(170, 330, Math.abs(x)) + smooth(ZE + 60, ZE + 200, Math.abs(z)) + 0.6 * smooth(560, 1100, Math.abs(x));
    const hills = flat * (30 + 60 * pn.ridge(x / 300, z / 300, 4)) + 4 * pn.fbm(x / 120, z / 120, 3) * flat;
    const plateau = hills + 1.2 * pn.fbm(x / 60, z / 60, 2) * smooth(15, 40, Math.min(Math.abs(Math.abs(x) - RX), 99));
    const g = smooth(w * 0.42, w * 1.04, d); return lerp(-31 + 2 * pn.fbm(x / 30, z / 30, 2), plateau, g);
  };
  const H = new Float32Array((NG + 1) * (NG + 1)); for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) H[j * (NG + 1) + i] = base(-half + i * cell, -half + j * cell);
  const terrH = (x, z) => { const fx = clamp((x + half) / cell, 0, NG - 1e-4), fz = clamp((z + half) / cell, 0, NG - 1e-4); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; const a = H[j * (NG + 1) + i], b = H[j * (NG + 1) + i + 1], c = H[(j + 1) * (NG + 1) + i], d = H[(j + 1) * (NG + 1) + i + 1]; return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
  // terrain mesh (same triangle split as terrH)
  const pos = new Float32Array((NG + 1) * (NG + 1) * 3), uvs = new Float32Array((NG + 1) * (NG + 1) * 2); const idx = [];
  for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++) { const k = j * (NG + 1) + i; const x = -half + i * cell, z = -half + j * cell; pos.set([x, H[k], z], k * 3); uvs.set([x / 6, z / 6], k * 2); }
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const a = j * (NG + 1) + i, b = a + 1, c = a + NG + 1, d = c + 1; idx.push(a, c, b, d, b, c); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); tg.setIndex(idx); tg.computeVertexNormals();
  const nrm = tg.attributes.normal; const cols = new Float32Array(pos.length);
  for (let k = 0; k < pos.length / 3; k++) { const y = pos[k * 3 + 1], ny = nrm.getY(k); const slope = 1 - ny; const nv = pn.noise(pos[k * 3] / 40, pos[k * 3 + 2] / 40) * 0.5 + 0.5; const t = smooth(0.12, 0.3, slope); const gr = [0.5 + nv * 0.12, 0.62 + nv * 0.1, 0.36], rock = [0.6, 0.57, 0.53]; let c = [lerp(gr[0], rock[0], t), lerp(gr[1], rock[1], t), lerp(gr[2], rock[2], t)]; if (y < WL + 2) c = [0.55, 0.52, 0.46]; else if (y < -8) c = [lerp(c[0], 0.58, 0.5), lerp(c[1], 0.55, 0.5), lerp(c[2], 0.5, 0.5)]; cols.set(c, k * 3); }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3)); const gtex = TEX.forest(); const terrain = new THREE.Mesh(tg, std({ map: gtex.map, normalMap: gtex.normalMap, vertexColors: true, roughness: 0.95 })); terrain.receiveShadow = true; G.add(terrain); uwShade(terrain.material, WL, map);
  // river
  const wm = std({ color: 0x1f5a66, roughness: 0.05, metalness: 0.45, normalMap: TEX.water().clone(), normalScale: new THREE.Vector2(0.7, 0.7), transparent: true, opacity: 0.9 }); wm.normalMap.repeat.set(60, 60); wm.normalMap.needsUpdate = true;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ), wm); water.rotation.x = -Math.PI / 2; water.position.y = WL; G.add(water); underside(G, wm, SZ, WL);
  // roads: two along the river + three crossings
  const rt = TEX.road('mountain'); const rm = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const roadG = []; const roadPlane = (x0, z0, x1, z1, y = 0.03) => { const L = Math.hypot(x1 - x0, z1 - z0); const g = new THREE.PlaneGeometry(RW, L); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * L / rt.len); g.rotateY(Math.atan2(x1 - x0, z1 - z0)); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); roadG.push(g); };
  roadPlane(-RX, -ZE, -RX, ZE); roadPlane(RX, -ZE, RX, ZE);
  const BR = [{ kind: 'arch', z: -220, x0: -96, x1: 96, w: 10 }, { kind: 'rope', z: 0, x0: -82, x1: 82, w: 5 }, { kind: 'wood', z: 230, x0: -22, x1: 58, w: 6 }];
  for (const b of BR) { roadPlane(-RX + RW / 2, b.z, b.x0, b.z, 0.035); roadPlane(b.x1, b.z, RX - RW / 2, b.z, 0.035); }
  for (const zz of [-ZE, ZE]) for (const xx of [-RX, RX]) { const g = new THREE.CircleGeometry(14, 40); g.rotateX(-Math.PI / 2); g.translate(xx, 0.03, zz); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.2, uv.getY(k) * 0.2); roadG.push(g); }
  const roads = new THREE.Mesh(mergeAll(roadG), rm); roads.receiveShadow = true; G.add(roads);
  const onRoad = (x, z) => (Math.abs(Math.abs(x) - RX) < RW / 2 + 1 && Math.abs(z) < ZE + 15) || BR.some(b => Math.abs(z - b.z) < RW / 2 + 1 && Math.abs(x) < RX) || [[-RX, -ZE], [RX, -ZE], [-RX, ZE], [RX, ZE]].some(([a, c]) => Math.hypot(x - a, z - c) < 15);
  // ---- 1. steel arch bridge (튼튼한 다리)
  const steel = std({ color: 0x2f6fb4, roughness: 0.35, metalness: 0.7 }), conc = std({ map: TEX.concrete().map, roughness: 0.85, color: 0xc8c4bc }); const parts = [], cparts = [];
  const A = BR[0]; const archH = 26, spanA = 150;
  { const deck = new THREE.BoxGeometry(A.x1 - A.x0, 1.4, A.w + 1.2); deck.translate(0, -0.42, A.z); cparts.push(deck);
    const dt = new THREE.PlaneGeometry(A.x1 - A.x0, A.w); dt.rotateX(-Math.PI / 2); const uv = dt.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), uv.getX(k) * (A.x1 - A.x0) / rt.len); dt.rotateY(Math.PI / 2); dt.translate(0, 0.29, A.z); const dm = new THREE.Mesh(dt, rm); dm.receiveShadow = true; G.add(dm);
    for (const s of [-1, 1]) { const zz = A.z + s * (A.w / 2 + 0.35); const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; const x = -spanA / 2 + spanA * u; pts.push(new THREE.Vector3(x, 0.3 + archH * 4 * u * (1 - u), zz)); } parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.55, 10));
      for (let i = 2; i < 40; i += 2) { const p = pts[i]; const g = new THREE.CylinderGeometry(0.06, 0.06, p.y - 0.3, 6); g.translate(p.x, 0.3 + (p.y - 0.3) / 2, zz); parts.push(g); }
      for (let i = 4; i <= 36; i += 4) { const p = pts[i]; const q = new THREE.BoxGeometry(0.35, 0.35, A.w + 0.7); q.translate(p.x, p.y, A.z); if (p.y > 6) parts.push(q); }
      map.colliders.add({ t: 's', ax: A.x0 + 2, az: zz, bx: A.x1 - 2, bz: zz, r: 0.35, kind: 'metal', e: 0.25, h: 1.6, y0: -1 });
      const rail = new THREE.PlaneGeometry(A.x1 - A.x0, 1.0); rail.translate(0, 0.8, zz); const rm2 = new THREE.Mesh(rail, std({ map: barrierTex(), roughness: 0.6, side: THREE.DoubleSide })); G.add(rm2); }
    for (const px of [-58, 58]) { const pier = new THREE.BoxGeometry(5, 34, A.w + 2); pier.translate(px, -18, A.z); cparts.push(pier); map.colliders.add({ t: 'b', x: px, z: A.z, hx: 2.5, hz: A.w / 2 + 1, a: 0, kind: 'concrete', h: -1 }); }
    const lk = lampKit(); const lamps = []; for (let x = -80; x <= 80; x += 32) for (const s of [-1, 1]) lamps.push(mat4(x, 0.3, A.z + s * (A.w / 2 + 0.2), s > 0 ? Math.PI : 0, 0.8)); G.add(instanced(lk.pole, std({ color: 0x4a4f56, metalness: 0.6, roughness: 0.4 }), lamps)); const lensM = std({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 0 }); map.nightMats.push({ m: lensM, day: 0, sunset: 1, night: 3 }); G.add(instanced(lk.lens, lensM, lamps, false)); }
  const am = new THREE.Mesh(mergeAll(parts), steel); am.castShadow = true; G.add(am); const cm = new THREE.Mesh(mergeAll(cparts), conc); cm.castShadow = true; cm.receiveShadow = true; G.add(cm);
  // ---- 2. suspension rope bridge (출렁다리): deck moves with load
  const B = BR[1]; const LEN = B.x1 - B.x0, SAG = 2.2; const sb = { u0: 0.5, load: 0, amp: 0.05, t: 0 }; map.bridge = sb;
  const env = (u) => 4 * u * (1 - u);
  const deckY = (u) => { const e = env(u); return 0.3 - SAG * e - sb.load * 0.9 * Math.exp(-(((u - sb.u0) / 0.13) ** 2)) * e + sb.amp * Math.sin(sb.t * 2.3 + u * 4) * e; };
  const roll = (u) => sb.amp * 0.12 * Math.sin(sb.t * 1.7 + u * 3) * env(u);
  const NP = 300; const plankG = new THREE.BoxGeometry(LEN / NP * 0.82, 0.09, B.w); const plankM = std({ map: woodTex(), roughness: 0.8 }); const planks = new THREE.InstancedMesh(plankG, plankM, NP); planks.castShadow = true; planks.receiveShadow = true; G.add(planks);
  const red = std({ color: 0xc23a2b, roughness: 0.4, metalness: 0.5 }); const tw = [];
  for (const sx of [-1, 1]) { const X = sx > 0 ? B.x1 : B.x0; for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.9, 18, 0.9); g.translate(X, 9, B.z + s * (B.w / 2 + 0.7)); tw.push(g); map.colliders.add({ t: 'c', x: X, z: B.z + s * (B.w / 2 + 0.7), r: 0.6, kind: 'metal' }); } for (const y of [6, 12, 17.4]) { const g = new THREE.BoxGeometry(0.6, 0.6, B.w + 2.3); g.translate(X, y, B.z); tw.push(g); } const sg = new THREE.BoxGeometry(0.3, 2.2, B.w + 1.4); sg.translate(X, 15, B.z); tw.push(sg); }
  G.add(Object.assign(new THREE.Mesh(mergeAll(tw), red), { castShadow: true }));
  const bst = signTex('출렁다리', '#c23a2b', '#ffffff', 1024, 256); for (const sx of [-1, 1]) { const sm = new THREE.Mesh(new THREE.PlaneGeometry(B.w + 1.2, 1.9), std({ map: bst, roughness: 0.6 })); sm.position.set((sx > 0 ? B.x1 : B.x0) - sx * 0.2, 15, B.z); sm.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2; G.add(sm); }
  const NR = 80; const ropeM = new THREE.LineBasicMaterial({ color: 0x2a2724 }); const mk = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
  const mainG = [mk(NR + 1), mk(NR + 1)], railG = [mk(NR + 1), mk(NR + 1)], hangG = mk(NR * 2 * 2); for (const g of [...mainG, ...railG]) G.add(new THREE.Line(g, ropeM)); G.add(new THREE.LineSegments(hangG, ropeM));
  for (const sx of [-1, 1]) for (const s of [-1, 1]) { const X = sx > 0 ? B.x1 : B.x0; const g = mk(2); g.attributes.position.array.set([X, 17.6, B.z + s * (B.w / 2 + 0.7), X + sx * 22, terrH(X + sx * 22, B.z + s * 4), B.z + s * 4]); G.add(new THREE.Line(g, ropeM)); }
  const mtx = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), sc1 = new THREE.Vector3(1, 1, 1), pp = new THREE.Vector3();
  const updRope = () => {
    for (let i = 0; i < NP; i++) { const u = (i + 0.5) / NP; const x = B.x0 + LEN * u; const y = deckY(u) - 0.05; const du = 1 / NP; const sl = (deckY(Math.min(1, u + du)) - deckY(Math.max(0, u - du))) / (2 * du * LEN); ee.set(roll(u), 0, Math.atan(sl)); qq.setFromEuler(ee); mtx.compose(pp.set(x, y, B.z), qq, sc1); planks.setMatrixAt(i, mtx); }
    planks.instanceMatrix.needsUpdate = true;
    for (let si = 0; si < 2; si++) { const s = si ? 1 : -1; const zz = B.z + s * (B.w / 2 + 0.25); const ma = mainG[si].attributes.position.array, ra = railG[si].attributes.position.array, ha = hangG.attributes.position.array;
      for (let i = 0; i <= NR; i++) { const u = i / NR; const x = B.x0 + LEN * u; const dy = deckY(u); const cab = 17.6 - (17.6 - (dy + 1.6)) * env(u) ** 0.85; ma.set([x, cab, B.z + s * (B.w / 2 + 0.7)], i * 3); ra.set([x, dy + 1.15 + roll(u) * s * B.w / 2, zz], i * 3); if (i < NR) ha.set([x, cab, B.z + s * (B.w / 2 + 0.7), x, dy + 1.15, zz], (si * NR + i) * 6); }
      mainG[si].attributes.position.needsUpdate = true; railG[si].attributes.position.needsUpdate = true; }
    hangG.attributes.position.needsUpdate = true;
  };
  for (const s of [-1, 1]) map.colliders.add({ t: 's', ax: B.x0 + 1, az: B.z + s * (B.w / 2 + 0.25), bx: B.x1 - 1, bz: B.z + s * (B.w / 2 + 0.25), r: 0.25, kind: 'wood', e: 0.3, h: 2.5, y0: -5 });
  map.setLoad = (x, z, mass, speed, dt) => { const on = x > B.x0 && x < B.x1 && Math.abs(z - B.z) < B.w / 2 + 0.5; const tl = on ? clamp(mass / 1600, 0.12, 2.2) : 0; sb.load = lerp(sb.load, tl, 1 - Math.exp(-dt * 3)); if (on) sb.u0 = (x - B.x0) / LEN; sb.amp = lerp(sb.amp, on ? Math.min(0.45, 0.1 + speed * 0.018) : 0.04, 1 - Math.exp(-dt * (on ? 0.8 : 0.25))); };
  // ---- 3. wooden trestle bridge (나무다리)
  const C = BR[2]; const LW = C.x1 - C.x0; const hump = (u) => 0.3 + 1.6 * Math.max(0, Math.sin(Math.PI * clamp(u, 0, 1))) ** 1.3;
  { const wood = std({ map: woodTex(), roughness: 0.78, color: 0xc9a27a }); const logM = std({ map: woodTex(), roughness: 0.85, color: 0x8a6a4a }); const pl = [], logs = [];
    for (let i = 0; i < 140; i++) { const u = (i + 0.5) / 140; const x = C.x0 + LW * u; const g = new THREE.BoxGeometry(LW / 140 * 0.88, 0.14, C.w); const sl = (hump(u + 0.004) - hump(u - 0.004)) / (0.008 * LW); g.rotateZ(Math.atan(sl)); g.translate(x, hump(u) - 0.07 + (i % 3 === 0 ? 0.015 : 0), C.z); pl.push(g); }
    const deckM = new THREE.Mesh(mergeAll(pl), wood); deckM.receiveShadow = true; deckM.castShadow = true; G.add(deckM);
    for (const s of [-1, 1]) { const zz = C.z + s * (C.w / 2 + 0.15); const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30; pts.push(new THREE.Vector3(C.x0 + LW * u, hump(u) + 1.0, zz)); } logs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.09, 8));
      for (let i = 0; i <= 20; i++) { const u = i / 20; const g = new THREE.CylinderGeometry(0.1, 0.11, 1.1, 8); g.translate(C.x0 + LW * u, hump(u) + 0.5, zz); logs.push(g); }
      map.colliders.add({ t: 's', ax: C.x0 + 1, az: zz, bx: C.x1 - 1, bz: zz, r: 0.2, kind: 'wood', e: 0.3, h: 3.5, y0: 0 }); }
    for (let x = C.x0 + 6; x < C.x1 - 4; x += 8) { const u = (x - C.x0) / LW; const top = hump(u) - 0.15; const bot = terrH(x, C.z) - 1; if (top - bot < 1) continue; for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.16, 0.2, top - bot, 8); g.translate(x, (top + bot) / 2, C.z + s * (C.w / 2 - 0.4)); logs.push(g); if (bot < WL + 1) map.colliders.add({ t: 'c', x, z: C.z + s * (C.w / 2 - 0.4), r: 0.3, kind: 'wood', h: top - 0.4 }); } const cb = new THREE.BoxGeometry(0.25, 0.25, C.w); cb.translate(x, top - 0.2, C.z); logs.push(cb); for (const d of [-1, 1]) { const h2 = Math.min(top - bot, 10); const br = new THREE.CylinderGeometry(0.09, 0.09, Math.hypot(h2, C.w - 0.8), 6); br.rotateX(d * Math.atan2(C.w - 0.8, h2)); br.translate(x, top - h2 / 2, C.z); logs.push(br); } }
    const lm = new THREE.Mesh(mergeAll(logs), logM); lm.castShadow = true; G.add(lm); }
  // ---- rocks in the river, trees on the plateau, guard posts at gorge edges near roads
  const rocks = []; for (let i = 0; i < 90; i++) { const z = (r() - 0.5) * 1000, x = riverX(z) + (r() - 0.5) * gw(z) * 0.9; const y = terrH(x, z); if (y > WL + 1) continue; rocks.push(mat4(x, y + 0.5, z, r() * 6, 1 + r() * 2.5)); }
  const rk = TEX.rock(); G.add(instanced(rockGeo(5), std({ map: rk.map, normalMap: rk.normalMap, roughness: 0.95 }), rocks));
  const pine = [], leafy = []; let placed = 0; const NT = 7800 * Q.density;
  for (let k = 0; k < NT * 3 && placed < NT; k++) { const x = (r() - 0.5) * (SZ - 60), z = (r() - 0.5) * (SZ - 60); if (onRoad(x, z)) continue; if (BR.some(b => Math.abs(z - b.z) < 12 && x > b.x0 - 8 && x < b.x1 + 8)) continue; const y = terrH(x, z); if (y < -3 && y > WL - 1) { if (r() > 0.15) continue; } if (y < WL + 1) continue; const hx = terrH(x + 2, z) - y, hz = terrH(x, z + 2) - y; if (Math.hypot(hx, hz) > 1.4) continue; placed++; const s = 0.8 + r() * 0.7; if (r() < 0.6) pine.push(mat4(x, y - 0.1, z, r() * 6, s, s * 1.1, s)); else leafy.push(mat4(x, y - 0.1, z, r() * 6, s)); map.colliders.add({ t: 'c', x, z, r: 0.4 * s, kind: 'tree', e: 0.12 }); }
  const vmat = std({ vertexColors: true, roughness: 0.9 }); if (pine.length) G.add(instanced(pineGeo(false), vmat, pine, TREE_SHADOW)); if (leafy.length) G.add(instanced(leafyGeo(false), vmat, leafy, TREE_SHADOW));
  hills(G, r, 1900, 0x55704a, true);
  for (const [ax, az, bx, bz] of [[-half + 25, -half + 25, half - 25, -half + 25], [half - 25, -half + 25, half - 25, half - 25], [half - 25, half - 25, -half + 25, half - 25], [-half + 25, half - 25, -half + 25, -half + 25]]) map.colliders.add({ t: 's', ax, az, bx, bz, r: 0.5, kind: 'rock' });
  // ---- height & surface
  const deckAt = (x, z) => {
    if (Math.abs(z - A.z) < A.w / 2 + 0.3 && x > A.x0 && x < A.x1) { const e = Math.min(x - A.x0, A.x1 - x); return 0.3 * Math.min(1, e / 6); }
    if (Math.abs(z - B.z) < B.w / 2 + 0.3 && x > B.x0 && x < B.x1) return deckY((x - B.x0) / LEN);
    if (Math.abs(z - C.z) < C.w / 2 + 0.3 && x > C.x0 && x < C.x1) return hump((x - C.x0) / LW);
    return null;
  };
  map.height = (x, z) => { const d = deckAt(x, z); if (d !== null) return d; return Math.max(terrH(x, z), WL - 0.6); };
  map.surface = (x, z) => { if (Math.abs(z - C.z) < C.w / 2 + 0.3 && x > C.x0 && x < C.x1) return SURF.wood; if (Math.abs(z - B.z) < B.w / 2 + 0.3 && x > B.x0 && x < B.x1) return SURF.wood; if (deckAt(x, z) !== null || onRoad(x, z)) return SURF.asphalt; const y = terrH(x, z); if (y < WL - 0.3) return SURF.water; return y < -6 ? SURF.gravel : SURF.grass; };
  map.water = (x, z) => (terrH(x, z) < WL - 0.4 ? WL : null); map.seabed = terrH;
  seaLife(map, G, r, () => { for (let k = 0; k < 30; k++) { const z = (r() - 0.5) * 1100, x = riverX(z) + (r() - 0.5) * gw(z) * 0.8; const y = terrH(x, z); if (y < WL - 1.5) return { x, z, y, d: WL - y }; } return null; }, WL, { kelp: 500, rocks: 140, schools: 7, fishR: 10 });
  map.update = (dt, t) => { wm.normalMap.offset.set(t * 0.01, t * 0.004); sb.t = t; updRope(); };
  updRope();
  map.spawn = { x: -RX - 2.2, z: -290, yaw: 0 }; map.heliSpawn = { x: -RX - 30, z: -300, yaw: 0 }; map.planeSpawn = { x: RX + 2.2, z: -300, yaw: 0 }; map.waterSpawn = { x: riverX(-120), z: -120, yaw: 0 };
  map.mini = { kind: 'rects', rects: [[-half, -half, half, half], [-RX - RW / 2, -ZE, -RX + RW / 2, ZE], [RX - RW / 2, -ZE, RX + RW / 2, ZE], ...BR.map(b => [-RX, b.z - b.w / 2, RX, b.z + b.w / 2])] };
  return map;
}

// ================================================================== stadium: a wide oval speedway inside a bowl of grandstands (gentle turns only)
const hexCss = (h) => '#' + h.toString(16).padStart(6, '0');
let STAD_TEX = null;
function stadTex() {
  if (STAD_TEX) return STAD_TEX; const r = rng(31); const T = {};
  const shirt = () => r() < 0.55 ? hexCss(SHIRTS[(r() * SHIRTS.length) | 0]) : `hsl(${(r() * 360) | 0},${(50 + r() * 40) | 0}%,${(35 + r() * 35) | 0}%)`;
  const skin = () => hexCss(SKINS[(r() * SKINS.length) | 0]); const hair = () => ['#1b140f', '#2b1d14', '#4a3423', '#0f0f10', '#6b4a2b', '#b8b2a8'][(r() * 6) | 0];
  // step face seen from the track: the upper bodies of the people sitting on the step below
  { const c = cv(512, 64), g = c.getContext('2d'); g.fillStyle = '#353a42'; g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 32; i++) { const x = i * 16 + 8 + (r() - 0.5) * 4; if (r() < 0.1) { g.fillStyle = '#1f5fb0'; g.fillRect(x - 6, 34, 12, 30); continue; }
      const sh = shirt(); if (r() < 0.18) { g.strokeStyle = sh; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x - 4, 42); g.lineTo(x - 9, 10 + r() * 6); g.moveTo(x + 4, 42); g.lineTo(x + 9, 10 + r() * 6); g.stroke(); }
      g.fillStyle = sh; g.beginPath(); g.ellipse(x, 54, 7, 18, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = skin(); g.beginPath(); g.arc(x, 28, 5.2, 0, 6.283); g.fill(); g.fillStyle = r() < 0.2 ? shirt() : hair(); g.beginPath(); g.arc(x, 26.5, 5.4, Math.PI * 1.05, Math.PI * 1.95); g.fill(); }
    T.riserPeople = tex(c); }
  // step top seen from above: people at the back, a concrete aisle at the front (canvas top = back edge)
  { const c = cv(512, 64), g = c.getContext('2d'); g.fillStyle = '#8a8d93'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#2d3138'; g.fillRect(0, 0, 512, 34);
    for (let i = 0; i < 32; i++) { const x = i * 16 + 8 + (r() - 0.5) * 4; if (r() < 0.1) { g.fillStyle = '#1f5fb0'; g.fillRect(x - 6, 4, 12, 22); continue; } g.fillStyle = shirt(); g.fillRect(x - 7, 8, 14, 22); g.fillStyle = r() < 0.2 ? shirt() : hair(); g.beginPath(); g.arc(x, 16, 5, 0, 6.283); g.fill(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.05})`; g.fillRect(r() * 512, 34 + r() * 30, 2, 2); }
    T.topPeople = tex(c); }
  // empty step top: concrete with a row of blue seats along the back
  { const c = cv(512, 64), g = c.getContext('2d'); g.fillStyle = '#8a8d93'; g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.06})`; g.fillRect(r() * 512, r() * 64, 2, 2); }
    for (let i = 0; i < 32; i++) { g.fillStyle = '#1f5fb0'; g.fillRect(i * 16 + 2, 4, 12, 20); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(i * 16 + 2, 20, 12, 4); }
    T.topSeats = tex(c); }
  // concrete step face
  { const c = cv(256, 32), g = c.getContext('2d'); g.fillStyle = '#767a81'; g.fillRect(0, 0, 256, 32); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + r() * 0.06})`; g.fillRect(r() * 256, r() * 32, 2, 2); } g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 256, 3); T.riser = tex(c); }
  // advertising boards on the walls
  { const c = cv(1024, 64), g = c.getContext('2d'); const ads = [['#c8102e', '#fff', 'ALL DRIVE'], ['#0b3d91', '#ffd200', '경기장'], ['#111', '#7CFC00', 'SPEED'], ['#ffd200', '#111', 'RACING'], ['#00897b', '#fff', '달려라!'], ['#ff6f00', '#fff', 'GO GO'], ['#6a1b9a', '#fff', 'ALL DRIVE'], ['#f5f5f5', '#c8102e', 'TURBO']];
    ads.forEach(([bg, fg, t], i) => { g.fillStyle = bg; g.fillRect(i * 128, 0, 128, 64); g.fillStyle = fg; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, i * 128 + 64, 36, 120); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(i * 128, 0, 128, 6); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(i * 128 + 126, 0, 2, 64); });
    T.ads = tex(c); }
  // catch fence (see-through)
  { const c = cv(64, 128), g = c.getContext('2d'); g.clearRect(0, 0, 64, 128); g.strokeStyle = 'rgba(210,215,222,1)'; g.lineWidth = 1.6; for (let k = -2; k < 6; k++) { g.beginPath(); g.moveTo(0, k * 32); g.lineTo(64, k * 32 + 64); g.stroke(); g.beginPath(); g.moveTo(64, k * 32); g.lineTo(0, k * 32 + 64); g.stroke(); } g.lineWidth = 3; g.beginPath(); g.moveTo(0, 2); g.lineTo(64, 2); g.stroke(); T.fence = tex(c); }
  // mowed infield
  { const c = cv(256, 256), g = c.getContext('2d'); g.fillStyle = '#5f9a47'; g.fillRect(0, 0, 128, 256); g.fillStyle = '#4f8a3c'; g.fillRect(128, 0, 128, 256); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,40,10' : '200,230,150'},${0.06 + r() * 0.08})`; g.fillRect(r() * 256, r() * 256, 2, 3); } T.infield = tex(c); }
  // big screen
  { const c = cv(1024, 384), g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, '#0b1d3a'); gr.addColorStop(1, '#1b4f9c'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 384);
    for (let i = 0; i < 32; i++) { g.fillStyle = i % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 32, 330, 32, 27); g.fillStyle = i % 2 ? '#f4f4f4' : '#111'; g.fillRect(i * 32, 357, 32, 27); }
    g.fillStyle = '#ffd200'; g.font = 'bold 150px sans-serif'; g.textAlign = 'center'; g.fillText('ALL DRIVE', 512, 190); g.fillStyle = '#fff'; g.font = 'bold 70px sans-serif'; g.fillText('경기장 · STADIUM', 512, 290); g.strokeStyle = '#0a0a0a'; g.lineWidth = 16; g.strokeRect(0, 0, 1024, 384); T.screen = tex(c, { wrap: false }); }
  return (STAD_TEX = T);
}
// a strip between (lateral o0, height y0) and (o1, y1) over path samples i0..i1; u runs along it (metres / vLen), v across 0→1
function bandGeo(P, i0, i1, every, o0, y0, o1, y1, vLen) {
  const S = P.S, n = S.length; const pos = [], uv = [], idx = []; const om = (o0 + o1) / 2; let k = 0, d = 0, lx = 0, lz = 0;
  const js = []; for (let j = i0; j < i1; j += every) js.push(j); js.push(i1);
  for (const j of js) { const s = S[((j % n) + n) % n]; const mx = s.x + s.nx * om, mz = s.z + s.nz * om; if (k) d += Math.hypot(mx - lx, mz - lz); lx = mx; lz = mz;
    pos.push(s.x + s.nx * o0, y0, s.z + s.nz * o0, s.x + s.nx * o1, y1, s.z + s.nz * o1); uv.push(d / vLen, 0, d / vLen, 1); if (k) { const q = (k - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } k++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function buildStadium(Q) {
  const map = baseMap('stadium'); const G = map.group; const r = rng(91); map.fogDen = 0.0007; const T = stadTex();
  const A = 120, RAD = 200, hw = 10; // straights 240 m, turns of radius 200 m: never sharp
  const ctrl = []; const step = 10;
  for (let x = -A; x < A; x += step) ctrl.push([x, -RAD]);
  for (let k = 0; k < Math.round(Math.PI * RAD / step); k++) { const t = -Math.PI / 2 + k / Math.round(Math.PI * RAD / step) * Math.PI; ctrl.push([A + RAD * Math.cos(t), RAD * Math.sin(t)]); }
  for (let x = A; x > -A; x -= step) ctrl.push([x, RAD]);
  for (let k = 0; k < Math.round(Math.PI * RAD / step); k++) { const t = Math.PI / 2 + k / Math.round(Math.PI * RAD / step) * Math.PI; ctrl.push([-A + RAD * Math.cos(t), RAD * Math.sin(t)]); }
  const P = buildPath(ctrl, 2, true); const S = P.S, n = S.length;
  const IN = Math.sign(S[0].nx * -S[0].x + S[0].nz * -S[0].z) || 1, OUT = -IN; // lateral sign towards the infield / the stands
  const at = (i, lat) => { const s = S[((i % n) + n) % n]; return { x: s.x + s.nx * lat, z: s.z + s.nz * lat, s }; };
  // ground
  const gt = TEX.grass(); const gm = std({ map: gt.map.clone(), normalMap: gt.normalMap.clone(), roughness: 0.95 }); gm.map.repeat.set(300, 300); gm.normalMap.repeat.set(300, 300); gm.map.needsUpdate = gm.normalMap.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; G.add(ground);
  { const ri = RAD - hw - 4.5; const sh = new THREE.Shape(); sh.moveTo(-A, -ri); sh.lineTo(A, -ri); sh.absarc(A, 0, ri, -Math.PI / 2, Math.PI / 2, false); sh.lineTo(-A, ri); sh.absarc(-A, 0, ri, Math.PI / 2, Math.PI * 1.5, false);
    const ig = new THREE.ShapeGeometry(sh, 48); ig.rotateX(Math.PI / 2); const it = T.infield; it.repeat.set(1 / 30, 1 / 30); const im = new THREE.Mesh(ig, std({ map: it, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide })); im.position.y = 0.012; im.receiveShadow = true; G.add(im); }
  // racing surface, run-off, inner apron
  const rt = TEX.road('track'); const tm = std({ map: rt.map, normalMap: rt.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const road = new THREE.Mesh(ribbon(P, -hw, hw, 0.025, rt.len), tm); road.receiveShadow = true; G.add(road);
  const am = TEX.asphalt(); const apronMat = std({ map: am.map, color: 0xb4b6ba, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  { const m = new THREE.Mesh(mergeAll([bandGeo(P, 0, n, 2, OUT * hw, 0.02, OUT * (hw + 7.2), 0.02, 8), bandGeo(P, 0, n, 2, IN * hw, 0.02, IN * (hw + 4.6), 0.02, 8)]), apronMat); m.receiveShadow = true; G.add(m); }
  { const lm = new THREE.MeshBasicMaterial({ color: 0x1f5fb0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }); G.add(new THREE.Mesh(bandGeo(P, 0, n, 2, IN * (hw + 0.4), 0.03, IN * (hw + 0.9), 0.03, 8), lm)); }
  // walls (with colliders): low inner wall keeps everyone off the grass, outer wall with ad boards and a catch fence
  const innerOff = hw + 4.6, outerOff = hw + 3.4;
  { const bm = std({ map: barrierTex(), roughness: 0.8, side: THREE.DoubleSide }); const m = new THREE.Mesh(mergeAll([bandGeo(P, 0, n, 2, IN * innerOff, 0, IN * innerOff, 1.0, 8), bandGeo(P, 0, n, 2, IN * innerOff, 1.0, IN * (innerOff + 0.35), 1.0, 8)]), bm); m.castShadow = true; m.receiveShadow = true; G.add(m); }
  { const wm = std({ map: T.ads, roughness: 0.6, side: THREE.DoubleSide }); const m = new THREE.Mesh(bandGeo(P, 0, n, 2, OUT * outerOff, 0, OUT * outerOff, 1.3, 40), wm); m.castShadow = true; m.receiveShadow = true; G.add(m);
    const cap = new THREE.Mesh(bandGeo(P, 0, n, 2, OUT * outerOff, 1.3, OUT * (outerOff + 0.4), 1.3, 8), std({ color: 0xd8dadf, roughness: 0.6, side: THREE.DoubleSide })); G.add(cap);
    const fm = std({ map: T.fence, color: 0xdfe3e8, metalness: 0.5, roughness: 0.5, alphaTest: 0.5, side: THREE.DoubleSide }); const f = new THREE.Mesh(bandGeo(P, 0, n, 1, OUT * (outerOff + 0.2), 1.3, OUT * (outerOff + 0.2), 5.6, 2.2), fm); G.add(f); }
  for (let i = 0; i < n; i += 3) { const j = Math.min(i + 3, n); for (const [lat, kind] of [[IN * innerOff, 'concrete'], [OUT * outerOff, 'concrete']]) { const a = at(i, lat), b = at(j, lat); map.colliders.add({ t: 's', ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 0.35, kind, e: 0.22 }); } }
  { const post = new THREE.CylinderGeometry(0.08, 0.1, 5.8, 6); post.translate(0, 2.9, 0); const pm = []; for (let i = 0; i < n; i += 6) { const p = at(i, OUT * (outerOff + 0.25)); pm.push(mat4(p.x, 0, p.z)); } G.add(instanced(post, std({ color: 0x9aa1a8, metalness: 0.6, roughness: 0.4 }), pm, false)); }
  // grandstands all the way round: K steps, the front NEAR steps hold 3D people near the camera, painted people further away
  const K = 14, D = 2.0, H = 0.9, Y0 = 2.6, NEAR = 4, F0 = hw + 7.2; const yk = (k) => Y0 + k * H, of = (k) => F0 + k * D;
  const backOff = of(K), yTop = yk(K - 1) + 2.2;
  { const plainTop = std({ map: T.topSeats, roughness: 0.85, side: THREE.DoubleSide }), pplTop = std({ map: T.topPeople, roughness: 0.9, side: THREE.DoubleSide }), plainRis = std({ map: T.riser, roughness: 0.9, side: THREE.DoubleSide }), pplRis = std({ map: T.riserPeople, roughness: 0.9, side: THREE.DoubleSide });
    const tops0 = [], tops1 = [], ris0 = [], ris1 = [];
    for (let k = 0; k < K; k++) { (k < NEAR ? tops0 : tops1).push(bandGeo(P, 0, n, 2, OUT * of(k), yk(k), OUT * of(k + 1), yk(k), 10));
      if (k === 0) ris0.push(bandGeo(P, 0, n, 2, OUT * of(0), 0, OUT * of(0), Y0, 12)); else (k <= NEAR ? ris0 : ris1).push(bandGeo(P, 0, n, 2, OUT * of(k), yk(k - 1), OUT * of(k), yk(k), 10)); }
    ris0.push(bandGeo(P, 0, n, 2, OUT * backOff, yk(K - 1), OUT * backOff, yTop, 12));
    for (const [list, mat] of [[tops0, plainTop], [tops1, pplTop], [ris0, plainRis], [ris1, pplRis]]) { const m = new THREE.Mesh(mergeAll(list), mat); m.castShadow = true; m.receiveShadow = true; G.add(m); }
    const pod = new THREE.Mesh(bandGeo(P, 0, n, 2, OUT * (of(0) - 0.02), 0.5, OUT * (of(0) - 0.02), 1.7, 30), std({ map: T.ads, roughness: 0.6, emissive: 0xffffff, emissiveMap: T.ads, emissiveIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide })); G.add(pod);
    // roof ring, its supports and the light strip under its edge
    const roofMat = std({ color: 0xe9ebee, metalness: 0.35, roughness: 0.45, side: THREE.DoubleSide }); const roof = new THREE.Mesh(bandGeo(P, 0, n, 2, OUT * (backOff + 0.6), yTop + 3.6, OUT * (backOff - 12), yTop + 2.4, 12), roofMat); roof.castShadow = true; roof.receiveShadow = true; G.add(roof);
    const lightMat = std({ color: 0xf4f6f8, emissive: 0xfff6e0, emissiveIntensity: 0 }); map.nightMats.push({ m: lightMat, day: 0, sunset: 0.9, night: 3 }); G.add(new THREE.Mesh(bandGeo(P, 0, n, 2, OUT * (backOff - 11.6), yTop + 2.2, OUT * (backOff - 11.6), yTop + 2.5, 6), lightMat));
    const col = new THREE.CylinderGeometry(0.28, 0.32, yTop + 3.7 - yk(K - 1), 8); col.translate(0, (yTop + 3.7 - yk(K - 1)) / 2, 0); const cm = []; for (let i = 0; i < n; i += 12) { const p = at(i, OUT * (backOff - 0.3)); cm.push(mat4(p.x, yk(K - 1), p.z)); } G.add(instanced(col, std({ color: 0xcfd3d8, metalness: 0.5, roughness: 0.4 }), cm));
    // flags along the top
    const pole = new THREE.CylinderGeometry(0.06, 0.06, 6, 6); pole.translate(0, 3, 0); const flag = new THREE.PlaneGeometry(2.2, 1.3); flag.translate(1.1, 5.2, 0); const pM = [], fM = [];
    for (let i = 0; i < n; i += 36) { const p = at(i, OUT * (backOff + 0.9)); const s = p.s; const ry = Math.atan2(s.tx, s.tz); pM.push(mat4(p.x, yTop + 3.6, p.z)); fM.push(mat4(p.x, yTop + 3.6, p.z, ry + Math.PI / 2)); }
    G.add(instanced(pole, std({ color: 0xdddddd, metalness: 0.6, roughness: 0.4 }), pM, false)); const fl = instanced(flag, std({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }), fM, false); const cc = new THREE.Color(); for (let i = 0; i < fM.length; i++) fl.setColorAt(i, cc.setHex([0xc8102e, 0xffd200, 0x0b3d91, 0x00a651, 0xff6f00, 0xffffff][i % 6])); fl.instanceColor.needsUpdate = true; G.add(fl);
    // press boxes above the main straight
    const win = cv(256, 64); { const g = win.getContext('2d'); g.fillStyle = '#2b3440'; g.fillRect(0, 0, 256, 64); for (let i = 0; i < 8; i++) { const gr = g.createLinearGradient(0, 8, 0, 56); gr.addColorStop(0, '#9fc6e8'); gr.addColorStop(1, '#3d6585'); g.fillStyle = gr; g.fillRect(i * 32 + 3, 10, 26, 44); } }
    const wt = tex(win); const boxMat = std({ map: wt, roughness: 0.25, metalness: 0.3, emissive: 0xffe9b0, emissiveMap: wt, emissiveIntensity: 0 }); map.nightMats.push({ m: boxMat, day: 0, sunset: 0.5, night: 1.4 });
    G.add(new THREE.Mesh(bandGeo(P, 25, 95, 2, OUT * (backOff - 0.05), yTop - 2.2, OUT * (backOff - 0.05), yTop + 2.3, 8), boxMat)); }
  // 3D crowd in segments; far away each segment swaps to painted people
  { const pplTop = std({ map: T.topPeople, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }), pplRis = std({ map: T.riserPeople, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    const SEG = 25; let seed = 5;
    for (let i0 = 0; i0 < n; i0 += SEG) { const i1 = Math.min(n, i0 + SEG); const rows = [];
      for (let k = 0; k < NEAR; k++) for (let j = i0; j < i1; j += 5) { const j1 = Math.min(i1, j + 5); const off = OUT * (of(k) + 1.2); const a = at(j, off), b = at(j1, off); const len = Math.hypot(b.x - a.x, b.z - a.z); if (len < 1) continue; const m = at((j + j1) >> 1, off).s;
        rows.push({ x: (a.x + b.x) / 2, y: yk(k), z: (a.z + b.z) / 2, ax: (b.x - a.x) / len, az: (b.z - a.z) / len, len, face: Math.atan2(IN * m.nx, IN * m.nz) }); }
      const c = at((i0 + i1) >> 1, OUT * of(2)); const lod = new THREE.LOD(); lod.position.set(c.x, 0, c.z);
      const near = new THREE.Group(); const nIn = new THREE.Group(); nIn.position.set(-c.x, 0, -c.z); addCrowd(nIn, rows, seed++); near.add(nIn);
      const geos = []; for (let k = 0; k < NEAR; k++) { geos.push(bandGeo(P, i0, i1, 2, OUT * of(k), yk(k) + 0.03, OUT * of(k + 1), yk(k) + 0.03, 10)); geos.push(bandGeo(P, i0, i1, 2, OUT * (of(k + 1) - 0.03), yk(k), OUT * (of(k + 1) - 0.03), yk(k + 1), 10)); }
      const far = new THREE.Group(); const tops = new THREE.Mesh(mergeAll(geos.filter((_, q) => q % 2 === 0)), pplTop), rises = new THREE.Mesh(mergeAll(geos.filter((_, q) => q % 2 === 1)), pplRis); for (const m of [tops, rises]) { m.position.set(-c.x, 0, -c.z); m.receiveShadow = true; far.add(m); }
      lod.addLevel(near, 0); lod.addLevel(far, 150); G.add(lod); } }
  // big screen in the infield, facing both straights
  { const g = new THREE.Group(); const frame = std({ color: 0x1c1f24, metalness: 0.5, roughness: 0.5 }); const scr = std({ map: T.screen, emissive: 0xffffff, emissiveMap: T.screen, emissiveIntensity: 0.55, roughness: 0.4 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(36, 14, 1.4), frame); box.position.y = 14; box.castShadow = true; g.add(box);
    for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(34.6, 12.8), scr); p.position.set(0, 14, s * 0.72); if (s < 0) p.rotation.y = Math.PI; g.add(p); const leg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8, 1.2), frame); leg.position.set(s * 10, 3.5, 0); leg.castShadow = true; g.add(leg); }
    map.nightMats.push({ m: scr, day: 0.55, sunset: 0.8, night: 1.1 }); G.add(g); }
  // start / finish gantry halfway down the main straight
  const sfI = Math.round(A / (P.len / n)); const sf = S[sfI]; const yaw = Math.atan2(sf.tx, sf.tz); const w = hw * 2;
  { const chk = new THREE.Mesh(new THREE.PlaneGeometry(w, 2), std({ map: TEX.checker(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); chk.rotation.set(-Math.PI / 2, 0, -yaw + Math.PI / 2); chk.position.set(sf.x, 0.045, sf.z); G.add(chk); }
  const gantry = new THREE.Group(); const gmMat = std({ color: 0x2b2f36, metalness: 0.6, roughness: 0.4 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 0.6), gmMat); p.position.set(s * (hw + 2), 4.5, 0); p.castShadow = true; gantry.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 5, 1.8, 0.8), gmMat); beam.position.y = 9; beam.castShadow = true; gantry.add(beam);
  const banner = cv(512, 64); { const bx = banner.getContext('2d'); bx.fillStyle = '#0b3d91'; bx.fillRect(0, 0, 512, 64); bx.fillStyle = '#ffd200'; bx.font = 'bold 38px sans-serif'; bx.textAlign = 'center'; bx.fillText('ALL DRIVE 경기장  ·  START / FINISH', 256, 46, 500); }
  const bt = tex(banner, { wrap: false }); const bmesh = new THREE.Mesh(new THREE.PlaneGeometry(w + 4.6, 1.5), std({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.25 })); bmesh.position.set(0, 9, -0.41); bmesh.rotation.y = Math.PI; gantry.add(bmesh); const bm2 = bmesh.clone(); bm2.position.z = 0.41; bm2.rotation.y = 0; gantry.add(bm2);
  const startLights = []; for (let k = 0; k < 5; k++) { const lm = std({ color: 0x220000, emissive: 0xff1a1a, emissiveIntensity: 0 }); const l = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16), lm); l.position.set(-2 + k, 8.3, -0.42); l.rotation.y = Math.PI; gantry.add(l); startLights.push(lm); }
  gantry.position.set(sf.x, 0, sf.z); gantry.rotation.y = yaw; G.add(gantry);
  for (const s of [-1, 1]) map.colliders.add({ t: 'c', x: sf.x + sf.nx * s * (hw + 2), z: sf.z + sf.nz * s * (hw + 2), r: 0.45, kind: 'metal', e: 0.2 });
  // night: light pools on the track
  { const pools = []; for (let i = 0; i < n; i += 30) for (const lat of [-hw * 0.45, hw * 0.45]) { const p = at(i, lat); pools.push(mat4(p.x, 0.06, p.z, 0, 30, 1, 30)); }
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2); const poolMat = new THREE.MeshBasicMaterial({ map: TEX.pool(), color: 0xc8d8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45 }); const pm = instanced(pg, poolMat, pools, false); map.nightObjs.push({ obj: pm }); G.add(pm); }
  hills(G, r, 1150, 0x6f8aa3, false, undefined, undefined, 0.7);
  map.surface = (x, z) => { const nr = P.nearest(x, z, 2); if (!nr) return SURF.grass; if (nr.dist < hw) return SURF.asphalt; if (Math.sign(nr.lat) === OUT) return SURF.concrete; return nr.dist < innerOff + 0.5 ? SURF.concrete : SURF.grass; };
  map.height = () => 0;
  const sp = at(sfI - 30, OUT * 3); map.spawn = { x: sp.x, z: sp.z, yaw: Math.atan2(sp.s.tx, sp.s.tz) };
  map.track = { P, sfI, hw }; map.raceLaps = 2; map.startLights = startLights; map.mini = { kind: 'path', S }; map.crowd = { all: true }; map.floodlit = true;
  return map;
}

export function buildMap(id, Q) {
  const map = buildMap0(id, Q); const u = map.update; // every map ticks the crowd shader (sway, jumping when excited)
  map.update = (dt, t) => { CROWD_T.value = t; crowdPeak = Math.max(0, crowdPeak - dt * 0.16); CROWD_X.value += (0.2 + crowdPeak * 0.8 - CROWD_X.value) * Math.min(1, dt * 4); if (u) u(dt, t); };
  return map;
}
function buildMap0(id, Q) {
  TREE_SHADOW = Q.treeShadow !== false; DENS = Q.density ?? 1;
  if (id === 'stadium') return buildStadium(Q);
  if (id === 'city') return buildCity(Q);
  if (id === 'circuit') return buildCircuit(Q);
  if (id === 'airport') return buildAirport(Q);
  if (id === 'stunt') return buildStunt(Q);
  if (id === 'practice') return buildPractice(Q);
  if (id === 'harbor') return buildHarbor(Q);
  if (id === 'bridges') return buildBridges(Q);
  return buildLand(id, Q);
}

// ================================================================== underwater life: swaying kelp, rocks, coral, fish schools and an old wreck (shown only below the surface)
let KELP_GEO = null, FISH_GEO = null;
function kelpGeo() {
  if (KELP_GEO) return KELP_GEO; const parts = [];
  for (const ry of [0, Math.PI / 2]) { const g = new THREE.PlaneGeometry(0.42, 1, 1, 10); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.5; p.setY(i, y); p.setX(i, p.getX(i) * (1 - y * 0.55) + Math.sin(y * 7) * 0.06); } g.rotateY(ry); parts.push(g); }
  const c = []; const cnt = parts.reduce((a, g) => a + g.attributes.position.count, 0); void cnt;
  KELP_GEO = mergeAll(parts); const p = KELP_GEO.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); c.push(0.35 + y * 0.65, 0.55 + y * 0.45, 0.3 + y * 0.25); } KELP_GEO.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return KELP_GEO;
}
function fishGeo() {
  if (FISH_GEO) return FISH_GEO; const body = new THREE.SphereGeometry(0.5, 10, 7); body.scale(0.16, 0.34, 0.7);
  const tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, 0, 0.2, -0.55, 0, -0.2, -0.55, 0, 0, -0.3, 0, -0.2, -0.55, 0, 0.2, -0.55], 3)); tail.computeVertexNormals();
  const fin = new THREE.BufferGeometry(); fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.16, 0.1, 0, 0.28, -0.08, 0, 0.15, -0.15, 0, 0.16, 0.1, 0, 0.15, -0.15, 0, 0.28, -0.08], 3)); fin.computeVertexNormals();
  FISH_GEO = mergeAll([body, tail, fin]); return FISH_GEO;
}
function seaLife(map, G, r, pick, WL, o) {
  const L = new THREE.Group(); L.visible = false; G.add(L); const uTime = map.uwTime || (map.uwTime = { value: 0 });
  // kelp
  const km = []; for (let k = 0; k < o.kelp * 4 && km.length < o.kelp; k++) { const p = pick(); if (!p || p.d < 2.2) continue; const n = 1 + (r() * 4 | 0); for (let j = 0; j < n && km.length < o.kelp; j++) { const x = p.x + (r() - 0.5) * 3, z = p.z + (r() - 0.5) * 3; const h = Math.min(p.d - 0.6, 2.5 + r() * 7); km.push(mat4(x, p.y - 0.1, z, r() * 6.28, 0.8 + r() * 0.8, h, 0.8 + r() * 0.8)); } }
  if (km.length) { const kmat = std({ color: 0x6f9a3a, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
    kmat.onBeforeCompile = (sh) => { sh.uniforms.uTime = uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = 0.0;
      #ifdef USE_INSTANCING
        ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
      #endif
      float kk = transformed.y * transformed.y; transformed.x += sin(uTime * 1.2 + ph + transformed.y * 2.6) * 0.22 * kk; transformed.z += cos(uTime * 0.9 + ph * 1.3 + transformed.y * 2.1) * 0.18 * kk;`); };
    const kelp = instanced(kelpGeo(), kmat, km, false); kelp.frustumCulled = false; L.add(kelp); }
  // rocks & coral
  const rm = [], cm = [], ccol = []; const CC = [0xff6f61, 0xffb347, 0xe85d9a, 0x9b5de5, 0xf7d046, 0x4cc9f0];
  for (let k = 0; k < o.rocks * 4 && rm.length < o.rocks; k++) { const p = pick(); if (!p) continue; const s = 0.5 + r() * 2.2; rm.push(mat4(p.x, p.y + s * 0.2, p.z, r() * 6.28, s, s * (0.5 + r() * 0.5), s)); if (o.coral && p.d < 14) for (let j = 0; j < 3; j++) { const cs = 0.3 + r() * 0.7; cm.push(mat4(p.x + (r() - 0.5) * s * 2.6, p.y + cs * 0.3, p.z + (r() - 0.5) * s * 2.6, r() * 6.28, cs, cs * (0.6 + r()), cs)); ccol.push(CC[(r() * CC.length) | 0]); } }
  if (rm.length) { const rk = TEX.rock(); L.add(instanced(rockGeo(9), std({ map: rk.map, normalMap: rk.normalMap, roughness: 0.95, color: 0x7d8a80 }), rm, false)); }
  if (cm.length) { const cg = mergeAll([(() => { const g = new THREE.ConeGeometry(0.35, 1, 7); g.translate(0, 0.5, 0); return g; })(), (() => { const g = new THREE.SphereGeometry(0.32, 9, 7); g.translate(0.3, 0.35, 0.1); return g; })(), (() => { const g = new THREE.CylinderGeometry(0.06, 0.1, 0.9, 6); g.rotateZ(0.5); g.translate(-0.25, 0.45, 0); return g; })()]);
    const ci = instanced(cg, std({ roughness: 0.7 }), cm, false); const c = new THREE.Color(); ccol.forEach((h, i) => ci.setColorAt(i, c.setHex(h))); ci.instanceColor.needsUpdate = true; L.add(ci); }
  // wreck: a small fishing boat lying on its side
  if (o.wreck) { const wx = o.wreck.x, wz = o.wreck.z; const by = map.seabed(wx, wz); if (by < WL - 6) { const w = new THREE.Group(); w.position.set(wx, by + 0.6, wz); w.rotation.set(0.12, 0.7, 0.42); const rust = std({ color: 0x6b4a36, roughness: 0.95, metalness: 0.3 }), dark = std({ color: 0x2f2a26, roughness: 1 });
      const hs = new THREE.Shape(); hs.moveTo(-2.4, 0); hs.lineTo(2.4, 0); hs.quadraticCurveTo(2.6, 1.6, 2.5, 2.2); hs.lineTo(-2.5, 2.2); hs.quadraticCurveTo(-2.6, 1.6, -2.4, 0); const hg = new THREE.ExtrudeGeometry(hs, { depth: 12, bevelEnabled: false }); hg.translate(0, 0, -6); const hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i); if (z > 2) { const k = (z - 2) / 4; hp.setX(i, hp.getX(i) * (1 - k * 0.9)); hp.setY(i, hp.getY(i) + k * 0.6); } } hg.computeVertexNormals();
      w.add(new THREE.Mesh(hg, rust)); const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 3), rust); cab.position.set(0, 3.2, -2.5); w.add(cab); const win = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.6, 2), dark); win.position.set(0, 3.6, -2.4); w.add(win); const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 6, 8), rust); mast.position.set(0, 5, 1.5); mast.rotation.z = 0.3; w.add(mast); L.add(w);
      map.colliders.add({ t: 'c', x: wx, z: wz, r: 3.5, kind: 'metal', h: by + 3.5 }); } }
  // fish schools
  const schools = []; const fm = std({ color: 0xffffff, roughness: 0.35, metalness: 0.55 }); const FC = [[0xc9d6e3, 0x8fa6bb], [0xffb03b, 0xff7b00], [0x7fd8ff, 0x2f8fd8], [0xf6e35a, 0x6ac46a], [0xe0e0e8, 0x9a7cff]];
  for (let k = 0; k < o.schools * 8 && schools.length < o.schools; k++) { const p = pick(); if (!p || p.d < 5) continue; const N = 22 + (r() * 22 | 0); const im = new THREE.InstancedMesh(fishGeo(), fm, N); im.frustumCulled = false; const pal = FC[(r() * FC.length) | 0]; const c = new THREE.Color();
    const off = []; for (let i = 0; i < N; i++) { off.push([(r() - 0.5) * 2, (r() - 0.5) * 0.8, (r() - 0.5) * 2, r() * 6.28, 0.7 + r() * 0.6]); im.setColorAt(i, c.setHex(pal[0]).lerp(new THREE.Color(pal[1]), r())); } im.instanceColor.needsUpdate = true; L.add(im);
    schools.push({ im, off, x: p.x, z: p.z, bed: p.y, d: p.d, R: o.fishR * (0.5 + r() * 0.7), w: (0.08 + r() * 0.08) * (r() < 0.5 ? -1 : 1), ph: r() * 6.28, sz: 0.8 + r() * 0.9 }); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  map.lifeUpdate = (dt, t, cam, under) => {
    L.visible = under; if (!under) return; uTime.value = t;
    for (const s of schools) { const cx = s.x + Math.cos(t * s.w + s.ph) * s.R, cz = s.z + Math.sin(t * s.w + s.ph) * s.R; const dx = cx - cam.x, dz = cz - cam.z; s.im.visible = dx * dx + dz * dz < 160 * 160; if (!s.im.visible) continue;
      const cy = s.bed + Math.min(s.d - 1.2, 1.5 + s.d * 0.35) + Math.sin(t * 0.3 + s.ph) * 0.6; const heading = Math.atan2(-Math.sin(t * s.w + s.ph) * Math.sign(s.w), Math.cos(t * s.w + s.ph) * Math.sign(s.w));
      // scatter away from the camera when it gets close
      const cdx = cx - cam.x, cdy = cy - cam.y, cdz = cz - cam.z; const cd = Math.hypot(cdx, cdy, cdz); const flee = cd < 7 ? (7 - cd) / 7 : 0;
      for (let i = 0; i < s.off.length; i++) { const f = s.off[i]; const sp = s.sz * 2.2 * (1 + flee * 1.5); const wob = Math.sin(t * 2 + f[3]) * 0.3;
        P.set(cx + (f[0] + wob) * sp + (flee ? cdx / cd * flee * 4 : 0), cy + f[1] * sp + Math.sin(t * 1.7 + f[3]) * 0.15, cz + (f[2] - wob * 0.5) * sp + (flee ? cdz / cd * flee * 4 : 0));
        E.set(0, heading + Math.sin(t * 6 + f[3]) * 0.12, 0); Q.setFromEuler(E); S.setScalar(f[4] * s.sz); M.compose(P, Q, S); s.im.setMatrixAt(i, M); }
      s.im.instanceMatrix.needsUpdate = true; }
  };
}

// terrain below the waterline: sandy, darker with depth, with animated caustics
// break up texture tiling: a second, 9x larger read of the ground texture modulates brightness and hue over tens of metres
function macroShade(mat, k = 1) {
  const prev = mat.onBeforeCompile; const tag = prev ? 'uw' : '';
  mat.onBeforeCompile = (sh, rd) => { if (prev) prev(sh, rd); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef USE_MAP
  { vec3 mc = texture2D(map, vMapUv * 0.111 + vec2(0.37, 0.61)).rgb; vec3 mc2 = texture2D(map, vMapUv * 0.027 + vec2(0.13, 0.29)).rgb; float l = dot(mc, vec3(0.33)) + dot(mc2, vec3(0.33)) - 0.9;
    diffuseColor.rgb *= 1.0 + ${(0.55 * k).toFixed(2)} * l; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.0, 0.88), ${(0.5 * k).toFixed(2)} * clamp(l * 2.0 + 0.5, 0.0, 1.0)); }
  #endif`); };
  mat.customProgramCacheKey = () => 'macro' + tag + k;
}
function uwShade(mat, WL, map) {
  const uTime = map.uwTime || (map.uwTime = { value: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime; sh.uniforms.uWL = { value: WL };
    sh.vertexShader = 'varying vec3 vUwP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vUwP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform float uTime; uniform float uWL; varying vec3 vUwP;\nfloat uwCaus(vec2 p, float t) { vec2 q = p * 0.42; float a = sin(q.x * 1.7 + sin(q.y * 1.3 + t * 0.9) * 1.6 + t * 0.6); float b = sin(q.y * 1.9 + sin(q.x * 1.1 - t * 0.7) * 1.7 - t * 0.5); float c = 1.0 - abs(a + b) * 0.5; float d = sin(q.x * 3.1 - q.y * 2.3 + t * 1.3) * 0.5 + 0.5; return pow(clamp(c, 0.0, 1.0), 7.0) * (0.6 + d * 0.4); }\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float uwk = smoothstep(uWL + 0.2, uWL - 1.4, vUwP.y); if (uwk > 0.0) { float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float dep = clamp((uWL - vUwP.y) / 22.0, 0.0, 1.0);
    vec3 sandC = mix(vec3(0.86, 0.79, 0.62), vec3(0.55, 0.6, 0.55), dep) * (0.5 + lum * 1.5); sandC += vec3(0.75, 0.95, 1.0) * uwCaus(vUwP.xz, uTime) * 0.55 * (1.0 - dep) * uwk;
    diffuseColor.rgb = mix(diffuseColor.rgb, sandC, uwk); } }`);
  };
  mat.customProgramCacheKey = () => 'uw' + WL;
}

// the water surface seen from below: a downward-facing sheet that shimmers with the same moving normal map
function underside(G, wm, size, y, cx = 0) {
  const m = std({ color: 0x0b4f60, emissive: 0x3aa7bd, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0, normalMap: wm.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), transparent: true, opacity: 0.93 });
  const u = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m); u.rotation.x = Math.PI / 2; u.position.set(cx, y - 0.01, 0); u.receiveShadow = false; u.castShadow = false; G.add(u); return u;
}
