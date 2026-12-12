import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TEX, clamp, lerp, smooth } from './util.js?v=56';
export const HOOK = {}; // filled by vehicles2.js (seated driver builder)

// ------------------------------------------------------------------ car catalogue
// t = 0 rear .. 1 front.  +x = car's left, +z = forward, y up. Units: meters.
export const CARS = [
  {
    id: 'gt', cat: '스포츠', kind: 'car', badge: 'R', name: '로쏘 GT8', cls: '그랜드 투어러', engine: '4.0L V8 트윈터보', hp: 620, torque: 760, mass: 1580, drive: 'RWD', top: 320, z100: 3.4,
    desc: '프런트 미드십 V8, 롱 노즈 패스트백 쿠페',
    gears: [3.13, 2.12, 1.57, 1.24, 1.0, 0.81, 0.65], final: 3.44, redline: 7800, idle: 900, grip: 1.18, cgz: 0.05, hcg: 0.46, curve: 'turbo',
    sound: { type: 'v8', cyl: 8, rough: 0.35, formant: 1.0, turbo: 0.6, pops: 1, sc: 0 },
    paints: ['#b30f1c', '#f2b705', '#0d0d0f', '#e9ebee', '#1d4e9e', '#9aa3ab', '#0f4a32'], metal: 0.45,
    shape: { L: 4.55, W: 1.96, clear: 0.13, zf: 1.30, zr: -1.40, wr: 0.35, ww: 0.28, track: 1.68, liftF: 0.12, liftR: 0.16,
      belt: [[0, .55], [.03, .8], [.1, .9], [.2, .93], [.3, .94], [.45, .92], [.6, .87], [.7, .79], [.82, .7], [.92, .6], [.975, .5], [1, .42]],
      pf: 3.2, pr: 4.5, hf: 3, hr: 5, n: 4, tumble: .2, tuck: .25, flare: .06, rock: .16,
      cab: { r0: .14, r1: .36, f1: .52, f0: .665, h: .43, base: .85, top: .74, b: 0, rf: .36, rp: 1.6, fp: 1.5, crown: .04 } },
    style: { hl: 'slim', hlX: .6, hlY: .6, hlW: .42, hlH: .085, tl: 'slim', tlY: .8, grille: 'wide', gY: .38, rim: '10', rimCol: 0x1c1d20, caliper: 0xd01a1a, exhaust: 4, intakes: true },
    inter: { leather: '#5a0f12', stitch: '#d9a066', trim: 'carbon', seats: 2, accent: 0xff2a2a },
  },
  {
    id: 'hyper', cat: '스포츠', kind: 'car', badge: 'V', name: '볼텍스 SV12', cls: '하이퍼카', engine: '6.5L V12 자연흡기', hp: 780, torque: 720, mass: 1450, drive: 'AWD', top: 350, z100: 2.7,
    desc: '미드십 V12, 액티브 리어윙과 카본 모노코크',
    gears: [3.4, 2.4, 1.8, 1.42, 1.16, 0.96, 0.8], final: 3.1, redline: 9000, idle: 1000, grip: 1.3, cgz: -0.15, hcg: 0.38, curve: 'na', down: 1.2,
    sound: { type: 'v12', cyl: 12, rough: 0.12, formant: 1.35, turbo: 0, pops: 0.6, sc: 0 },
    paints: ['#ff6a00', '#76c442', '#0a0a0a', '#e8e8e8', '#6a1b9a', '#ffd400', '#1565c0'], metal: 0.55,
    shape: { L: 4.7, W: 2.05, clear: 0.10, zf: 1.38, zr: -1.37, wr: 0.36, ww: 0.33, track: 1.76, liftF: 0.08, liftR: 0.2,
      belt: [[0, .6], [.03, .88], [.12, .98], [.25, 1.0], [.35, .98], [.5, .92], [.6, .84], [.7, .72], [.8, .62], [.9, .52], [.97, .42], [1, .36]],
      pf: 2.4, pr: 6, hf: 2.5, hr: 6, n: 4.5, tumble: .25, tuck: .3, flare: .1, rock: .2,
      cab: { r0: .28, r1: .42, f1: .55, f0: .74, h: .3, base: .78, top: .66, b: 0, rf: .45, rp: 1.4, fp: 1.3, crown: .03 } },
    style: { hl: 'slim', hlX: .7, hlY: .5, hlW: .46, hlH: .06, hlSkew: .5, tl: 'bar', tlY: .9, grille: 'none', gY: .3, rim: 'y', rimCol: 0x2a2b2e, caliper: 0xffcc00, wing: true, exhaust: 2, intakes: true },
    inter: { leather: '#111111', stitch: '#ff6a00', trim: 'carbon', seats: 2, accent: 0xff7a00 },
  },
  {
    id: 'sedan', cat: '일상', kind: 'car', badge: 'N', name: '노르딕 S9', cls: '퍼포먼스 세단', engine: '4.4L V8 트윈터보', hp: 600, torque: 800, mass: 1950, drive: 'AWD', top: 305, z100: 3.2,
    desc: '5인승 럭셔리 세단, 우드 트림과 마사지 시트',
    gears: [5.0, 3.2, 2.14, 1.72, 1.31, 1.0, 0.82, 0.64], final: 2.93, redline: 7000, idle: 650, grip: 1.1, cgz: 0.1, hcg: 0.52, curve: 'turbo',
    sound: { type: 'v8', cyl: 8, rough: 0.2, formant: 0.9, turbo: 0.5, pops: 0.2, sc: 0 },
    paints: ['#1b2a41', '#0b0b0c', '#c9ccd1', '#f3f3f1', '#5b0e14', '#30443a', '#7d6b55'], metal: 0.7,
    shape: { L: 5.05, W: 1.92, clear: 0.14, zf: 1.5, zr: -1.5, wr: 0.36, ww: 0.26, track: 1.64, liftF: 0.14, liftR: 0.14,
      belt: [[0, .62], [.03, .86], [.08, .95], [.2, .98], [.28, .985], [.5, .965], [.7, .94], [.8, .9], [.9, .84], [.97, .72], [1, .6]],
      pf: 5, pr: 6, hf: 4, hr: 4, n: 4.2, tumble: .16, tuck: .22, flare: .02, rock: .15,
      cab: { r0: .2, r1: .34, f1: .6, f0: .73, h: .48, base: .88, top: .76, b: .45, rf: .36, rp: 1.5, fp: 1.5, crown: .03 } },
    style: { hl: 'slim', hlX: .66, hlY: .74, hlW: .42, hlH: .1, tl: 'wide', tlY: .88, grille: 'big', gY: .6, rim: 'multi', rimCol: 0xc9ccd0, caliper: 0x1e5bd6, chrome: true, exhaust: 4 },
    inter: { leather: '#a87b4f', stitch: '#f2e3cc', trim: 'wood', seats: 5, accent: 0x4fa3ff },
  },
  {
    id: 'suv', cat: '일상', kind: 'car', badge: 'A', name: '아틀라스 X7', cls: 'SUV', engine: '3.0L V6 트윈터보', hp: 400, torque: 550, mass: 2250, drive: 'AWD', top: 250, z100: 5.1,
    desc: '높은 시야와 상시 사륜, 루프랙 장착 SUV',
    gears: [4.7, 3.14, 2.1, 1.67, 1.29, 1.0, 0.84, 0.67], final: 3.15, redline: 6500, idle: 700, grip: 1.0, cgz: 0.05, hcg: 0.72, curve: 'turbo',
    sound: { type: 'v6', cyl: 6, rough: 0.25, formant: 0.95, turbo: 0.7, pops: 0, sc: 0 },
    paints: ['#eef0f2', '#22262b', '#5d6b74', '#1f3b57', '#6b5a43', '#8c1a20', '#3d4f3a'], metal: 0.5,
    shape: { L: 4.95, W: 2.0, clear: 0.24, zf: 1.47, zr: -1.5, wr: 0.40, ww: 0.28, track: 1.70, liftF: 0.2, liftR: 0.18,
      belt: [[0, .78], [.03, 1.06], [.08, 1.12], [.3, 1.15], [.6, 1.13], [.75, 1.1], [.86, 1.06], [.95, .96], [1, .82]],
      pf: 7, pr: 9, hf: 5, hr: 6, n: 5, tumble: .1, tuck: .15, flare: .05, rock: .26,
      cab: { r0: .02, r1: .06, f1: .62, f0: .76, h: .62, base: .9, top: .84, b: .43, c: .2, rf: .28, rp: 1.2, fp: 1.4, crown: .02 } },
    style: { hl: 'square', hlX: .68, hlY: .98, hlW: .38, hlH: .13, tl: 'vertical', tlY: 1.0, grille: 'big', gY: .78, rim: '5', rimCol: 0xbfc3c7, caliper: 0x333333, rack: true, exhaust: 2, cladding: true },
    inter: { leather: '#3a3d42', stitch: '#9aa0a6', trim: 'alu', seats: 5, accent: 0x66ccff },
  },
  {
    id: 'pickup', cat: '특수', kind: 'car', badge: 'T', name: '레인저 T150', cls: '픽업트럭', engine: '5.0L V8 자연흡기', hp: 450, torque: 560, mass: 2400, drive: 'AWD', top: 210, z100: 5.9,
    desc: '풀사이즈 픽업, 오프로드 타이어와 적재함',
    gears: [4.17, 2.34, 1.52, 1.14, 0.86, 0.69], final: 3.55, redline: 6000, idle: 650, grip: 0.98, cgz: 0.3, hcg: 0.8, curve: 'na',
    sound: { type: 'v8', cyl: 8, rough: 0.55, formant: 0.7, turbo: 0, pops: 0, sc: 0 },
    paints: ['#1f4f8b', '#b8bcc0', '#101112', '#f1f1ef', '#8a1c1c', '#4a5a3a', '#c56a1a'], metal: 0.35,
    shape: { L: 5.6, W: 2.05, clear: 0.28, zf: 1.65, zr: -1.85, wr: 0.42, ww: 0.3, track: 1.74, liftF: 0.18, liftR: 0.1,
      belt: [[0, .9], [.03, 1.12], [.4, 1.15], [.5, 1.16], [.62, 1.18], [.75, 1.2], [.88, 1.2], [.96, 1.1], [1, .92]],
      pf: 9, pr: 14, hf: 6, hr: 12, n: 6, tumble: .06, tuck: .12, flare: .05, rock: .2,
      cab: { r0: .385, r1: .4, f1: .63, f0: .73, h: .6, base: .9, top: .85, b: .49, rf: .25, rp: 1, fp: 1.4, crown: .02 }, bed: [.025, .385] },
    style: { hl: 'square', hlX: .7, hlY: 1.0, hlW: .36, hlH: .18, tl: 'vertical', tlY: 1.0, grille: 'truck', gY: .85, rim: 'steel', rimCol: 0x9ea2a6, caliper: 0x222222, exhaust: 1, cladding: true },
    inter: { leather: '#2d2a26', stitch: '#7a6a55', trim: 'alu', seats: 5, accent: 0xffaa33 },
  },
  {
    id: 'hatch', cat: '스포츠', kind: 'car', badge: 'P', name: '피코 R', cls: '핫해치', engine: '2.0L 직렬4 터보', hp: 320, torque: 420, mass: 1450, drive: 'AWD', top: 270, z100: 3.8,
    desc: '가볍고 날카로운 핸들링의 랠리 혈통 해치백',
    gears: [3.36, 2.09, 1.47, 1.1, 0.87, 0.73], final: 4.0, redline: 7200, idle: 850, grip: 1.12, cgz: 0.12, hcg: 0.5, curve: 'turbo',
    sound: { type: 'i4', cyl: 4, rough: 0.3, formant: 1.2, turbo: 1.0, pops: 1, sc: 0 },
    paints: ['#f5c400', '#0057b8', '#e10600', '#f0f0f0', '#1a1a1a', '#00a2a8', '#ff5a1f'], metal: 0.3,
    shape: { L: 4.15, W: 1.82, clear: 0.12, zf: 1.33, zr: -1.29, wr: 0.33, ww: 0.235, track: 1.56, liftF: 0.12, liftR: 0.12,
      belt: [[0, .72], [.02, .92], [.06, .98], [.15, .99], [.4, .97], [.6, .94], [.7, .9], [.8, .84], [.9, .76], [.97, .62], [1, .5]],
      pf: 4, pr: 9, hf: 3.5, hr: 8, n: 4.3, tumble: .18, tuck: .2, flare: .06, rock: .17,
      cab: { r0: .03, r1: .13, f1: .58, f0: .72, h: .48, base: .87, top: .74, b: .4, rf: .34, rp: 1.4, fp: 1.5, crown: .03 } },
    style: { hl: 'slim', hlX: .66, hlY: .7, hlW: .36, hlH: .09, tl: 'slim', tlY: .9, grille: 'wide', gY: .42, rim: '5', rimCol: 0x141516, caliper: 0xe01b1b, roofwing: true, exhaust: 2, intakes: true },
    inter: { leather: '#1c1c1e', stitch: '#ffcc00', trim: 'carbon', seats: 5, accent: 0xffd000 },
  },
  {
    id: 'muscle', cat: '스포츠', kind: 'car', badge: '69', name: '썬더 69', cls: '머슬카', engine: '6.2L V8 슈퍼차저', hp: 707, torque: 880, mass: 1900, drive: 'RWD', top: 300, z100: 3.9,
    desc: '슈퍼차저 빅블록, 레이싱 스트라이프와 후드 스쿱',
    gears: [2.66, 1.78, 1.3, 1.0, 0.74, 0.5], final: 3.7, redline: 6400, idle: 800, grip: 1.05, cgz: 0.15, hcg: 0.55, curve: 'sc',
    sound: { type: 'v8', cyl: 8, rough: 0.75, formant: 0.8, turbo: 0, pops: 0.8, sc: 1 },
    paints: ['#1d5c2f', '#0a0a0a', '#c1121f', '#1f3f8f', '#f28c00', '#e6e2d6', '#5e2b7e'], metal: 0.4,
    shape: { L: 4.85, W: 1.95, clear: 0.13, zf: 1.45, zr: -1.40, wr: 0.36, ww: 0.28, track: 1.62, liftF: 0.14, liftR: 0.12,
      belt: [[0, .72], [.02, .87], [.08, .91], [.25, .93], [.4, .93], [.6, .91], [.75, .9], [.9, .87], [.98, .8], [1, .64]],
      pf: 11, pr: 11, hf: 7, hr: 7, n: 4.6, tumble: .1, tuck: .2, flare: .05, rock: .15,
      cab: { r0: .21, r1: .34, f1: .52, f0: .64, h: .41, base: .86, top: .76, b: 0, rf: .34, rp: 1.5, fp: 1.5, crown: .03 } },
    style: { hl: 'round', hlX: .72, hlY: .74, tl: 'wide', tlY: .82, grille: 'muscle', gY: .66, rim: '5', rimCol: 0xd9dcdf, caliper: 0xd01a1a, scoop: true, stripes: true, ducktail: true, exhaust: 2, chrome: true },
    inter: { leather: '#141414', stitch: '#bbbbbb', trim: 'alu', seats: 4, accent: 0xff3b3b },
  },
  {
    id: 'ev', cat: '일상', kind: 'car', badge: 'E', name: '볼트 E-GT', cls: '전기 그란투리스모', engine: '듀얼 모터 전기', hp: 760, torque: 1100, mass: 2250, drive: 'AWD', top: 260, z100: 3.0,
    desc: '즉각적인 토크, 파노라마 글라스 루프의 전기 GT',
    gears: [1], final: 8.4, redline: 16000, idle: 0, grip: 1.12, cgz: 0.0, hcg: 0.42, curve: 'ev', ev: true,
    sound: { type: 'ev' },
    paints: ['#e8eaec', '#0e1a2b', '#7a1f2b', '#2b2d31', '#3a6f8f', '#c0a062', '#6e7379'], metal: 0.65,
    shape: { L: 4.85, W: 1.97, clear: 0.12, zf: 1.45, zr: -1.45, wr: 0.36, ww: 0.27, track: 1.67, liftF: 0.12, liftR: 0.14,
      belt: [[0, .64], [.03, .86], [.1, .9], [.3, .9], [.5, .88], [.65, .82], [.78, .72], [.9, .62], [.97, .52], [1, .44]],
      pf: 3.5, pr: 5, hf: 3, hr: 5, n: 4, tumble: .2, tuck: .22, flare: .05, rock: .16,
      cab: { r0: .11, r1: .3, f1: .56, f0: .745, h: .44, base: .85, top: .72, b: .4, rf: .38, rp: 1.6, fp: 1.4, crown: .04 } },
    style: { hl: 'bar', hlX: .7, hlY: .52, hlW: .3, hlH: .05, tl: 'bar', tlY: .84, grille: 'none', gY: .3, rim: 'aero', rimCol: 0x2b2c2f, caliper: 0xbfc3c7, glassRoof: true, exhaust: 0, intakes: true },
    inter: { leather: '#e7e3dc', stitch: '#b7b0a5', trim: 'white', seats: 5, accent: 0x29e0ff },
  },
  {
    id: 'formula', cat: '스포츠', kind: 'car', badge: 'F', name: '포뮬러 X', cls: '오픈휠 싱글시터', engine: '1.6L V6 터보 하이브리드', hp: 1000, torque: 640, mass: 800, drive: 'RWD', top: 345, z100: 2.2,
    desc: '헤일로와 거대한 윙, 1.5톤 다운포스의 레이스카',
    gears: [2.9, 2.3, 1.9, 1.62, 1.42, 1.26, 1.13, 1.02], final: 5.8, redline: 15000, idle: 4000, grip: 1.5, cgz: -0.2, hcg: 0.28, curve: 'turbo', down: 4.2, maxSteer: 0.42,
    sound: { type: 'v6', cyl: 6, rough: 0.08, formant: 1.7, turbo: 0.45, pops: 0.4, sc: 0 },
    paints: ['#c8102e', '#00a19c', '#ff8000', '#1e41ff', '#e8e8e8', '#0b0b0b', '#2a7f3f'], metal: 0.3,
    shape: { L: 5.2, W: 1.0, clear: 0.07, zf: 1.75, zr: -1.75, wr: 0.36, ww: 0.36, track: 1.62, liftF: 0.1, liftR: 0.05, open: true, H: 0.98,
      planPts: [[0, .2], [.05, .26], [.18, .34], [.3, .46], [.42, .5], [.5, .44], [.57, .3], [.66, .21], [.8, .16], [.93, .11], [1, .05]],
      belt: [[0, .5], [.06, .55], [.25, .6], [.4, .66], [.48, .68], [.56, .62], [.65, .56], [.8, .48], [.94, .34], [1, .26]],
      pf: 10, pr: 10, hf: 3, hr: 5, n: 3.4, tumble: .3, tuck: .25, flare: 0, rock: .1, fender: 0,
      cab: { r0: .5, r1: .51, f1: .6, f0: .615, h: 0, base: .62, top: .6, b: 0, rf: .3, rp: 1, fp: 1, crown: 0, open: true } },
    style: { hl: 'none', hlY: 0.42, tl: 'rain', tlY: .42, grille: 'none', gY: .3, rim: 'formula', rimCol: 0x111214, caliper: 0x333333, rimFrac: 0.66, formula: true, noHandles: true, exhaust: 0 },
    inter: { leather: '#1a1a1a', stitch: '#666', trim: 'carbon', seats: 1, accent: 0x00e5ff, kind: 'formula' },
  },
  {
    id: 'taxi', cat: '공공', kind: 'car', badge: 'K', name: '시티 택시', cls: '서울 택시', engine: '2.0L 직렬4 LPG', hp: 160, torque: 196, mass: 1550, drive: 'FWD', top: 190, z100: 9.6,
    desc: '지붕 표시등과 미터기가 달린 꽃담황토색 택시',
    gears: [4.4, 2.7, 1.8, 1.4, 1.0, 0.8], final: 3.65, redline: 6500, idle: 750, grip: 0.95, cgz: 0.15, hcg: 0.55, curve: 'na',
    sound: { type: 'i4', cyl: 4, rough: 0.22, formant: 0.85, turbo: 0, pops: 0, sc: 0 },
    paints: ['#ee8a2c', '#f3f3f1', '#151517', '#c9ccd1', '#2b5aa0'], metal: 0.15,
    shape: { L: 4.85, W: 1.86, clear: 0.15, zf: 1.42, zr: -1.42, wr: 0.34, ww: 0.23, track: 1.6, liftF: 0.14, liftR: 0.14,
      belt: [[0, .64], [.03, .86], [.08, .94], [.2, .97], [.28, .975], [.5, .955], [.7, .93], [.8, .89], [.9, .82], [.97, .7], [1, .58]],
      pf: 5, pr: 6, hf: 4, hr: 4, n: 4.2, tumble: .16, tuck: .22, flare: .02, rock: .15,
      cab: { r0: .2, r1: .33, f1: .6, f0: .73, h: .5, base: .88, top: .76, b: .45, rf: .36, rp: 1.5, fp: 1.5, crown: .03 } },
    style: { hl: 'slim', hlX: .66, hlY: .73, hlW: .4, hlH: .1, tl: 'wide', tlY: .86, grille: 'big', gY: .58, rim: 'multi', rimCol: 0xc9ccd0, caliper: 0x333333, chrome: true, exhaust: 1, roofSign: 'TAXI', livery: 'taxi' },
    inter: { leather: '#2a2a2c', stitch: '#555555', trim: 'alu', seats: 5, accent: 0xffaa33, meter: true },
  },
  {
    id: 'police', cat: '공공', kind: 'car', badge: 'P', name: '폴리스 인터셉터', cls: '경찰 순찰차', engine: '3.5L V6 트윈터보', hp: 400, torque: 560, mass: 2250, drive: 'AWD', top: 240, z100: 4.7,
    desc: '경광등과 사이렌(경적 버튼), 푸시바를 단 순찰차',
    gears: [4.7, 3.1, 2.1, 1.67, 1.29, 1.0, 0.84, 0.67], final: 3.15, redline: 6800, idle: 700, grip: 1.05, cgz: 0.1, hcg: 0.55, curve: 'turbo',
    sound: { type: 'v6', cyl: 6, rough: 0.25, formant: 0.95, turbo: 0.6, pops: 0.2, sc: 0 }, siren: true,
    paints: ['#f4f5f7', '#121316'], metal: 0.35,
    shape: { L: 5.0, W: 1.92, clear: 0.15, zf: 1.48, zr: -1.48, wr: 0.36, ww: 0.26, track: 1.64, liftF: 0.14, liftR: 0.14,
      belt: [[0, .64], [.03, .87], [.08, .96], [.2, .99], [.28, .995], [.5, .975], [.7, .95], [.8, .91], [.9, .85], [.97, .73], [1, .6]],
      pf: 5, pr: 6, hf: 4, hr: 4, n: 4.4, tumble: .15, tuck: .22, flare: .03, rock: .16,
      cab: { r0: .2, r1: .34, f1: .6, f0: .73, h: .49, base: .88, top: .76, b: .45, rf: .36, rp: 1.5, fp: 1.5, crown: .03 } },
    style: { hl: 'slim', hlX: .66, hlY: .76, hlW: .42, hlH: .1, tl: 'wide', tlY: .9, grille: 'big', gY: .6, rim: '5', rimCol: 0x1a1b1e, caliper: 0x333333, exhaust: 2, lightbar: true, pushbar: true, livery: 'police' },
    inter: { leather: '#1c1c1e', stitch: '#444', trim: 'alu', seats: 5, accent: 0x3d7bff },
  },
  {
    id: 'retro', cat: '일상', kind: 'car', badge: 'B', name: '버블 클래식', cls: '클래식카', engine: '1.6L 수평대향4 공랭', hp: 110, torque: 150, mass: 950, drive: 'RWD', top: 170, z100: 10.2,
    desc: '둥근 차체, 크롬 범퍼와 화이트월 타이어의 투톤 클래식',
    gears: [3.8, 2.06, 1.26, 0.89], final: 4.1, redline: 5400, idle: 850, grip: 0.86, cgz: -0.2, hcg: 0.55, curve: 'na',
    sound: { type: 'flat4', cyl: 4, rough: 0.65, formant: 0.72, turbo: 0, pops: 0.5, sc: 0 },
    paints: ['#8fcfc0', '#f2c94c', '#e35d6a', '#a7c7e7', '#2f4858', '#c0392b', '#7a9a4a'], metal: 0.08,
    shape: { L: 4.05, W: 1.62, clear: 0.16, zf: 1.2, zr: -1.2, wr: 0.33, ww: 0.17, track: 1.34, liftF: 0.16, liftR: 0.16,
      belt: [[0, .52], [.05, .72], [.15, .8], [.3, .82], [.5, .84], [.7, .82], [.85, .76], [.95, .62], [1, .46]],
      pf: 2.3, pr: 2.1, hf: 2.3, hr: 2.1, n: 3.0, tumble: .24, tuck: .3, flare: .12, rock: .12, fender: .1,
      cab: { r0: .12, r1: .33, f1: .6, f0: .72, h: .56, base: .8, top: .72, b: 0, rf: .55, rp: 2.2, fp: 1.8, crown: .1 } },
    style: { hl: 'round1', hlX: .66, hlY: .72, tl: 'round', tlY: .74, grille: 'none', gY: .4, rim: 'dish', rimCol: 0xf2f0ea, caliper: 0x333333, rimFrac: 0.62, bumpers: true, whitewall: true, roofPaint: '#f4efe4', chrome: true, exhaust: 1 },
    inter: { leather: '#c9a27e', stitch: '#8a6a4a', trim: 'wood', seats: 4, accent: 0xffcc88 },
  },
  {
    id: 'van', cat: '일상', kind: 'car', badge: 'C', name: '캠퍼 밴', cls: '캠핑 밴', engine: '2.2L 직렬4 디젤', hp: 180, torque: 440, mass: 2300, drive: 'RWD', top: 170, z100: 9.4,
    desc: '투톤 차체와 루프 서핑보드, 캠핑 감성 미니밴',
    gears: [4.2, 2.5, 1.6, 1.2, 1.0, 0.8], final: 3.9, redline: 4500, idle: 750, grip: 0.94, cgz: 0.1, hcg: 0.85, curve: 'turbo',
    sound: { type: 'diesel', cyl: 4, rough: 0.7, formant: 0.65, turbo: 0.5, pops: 0, sc: 0 },
    paints: ['#3e7c8a', '#e07a2f', '#7a9a4a', '#c23b3b', '#2f3e56', '#d9c9a3', '#555b63'], metal: 0.15,
    shape: { L: 5.0, W: 1.96, clear: 0.2, zf: 1.62, zr: -1.55, wr: 0.36, ww: 0.23, track: 1.68, liftF: 0.16, liftR: 0.14,
      belt: [[0, .86], [.03, 1.02], [.5, 1.04], [.82, 1.04], [.9, 1.0], [.97, .86], [1, .7]],
      pf: 6, pr: 14, hf: 4, hr: 12, n: 6, tumble: .05, tuck: .12, flare: .02, rock: .2,
      cab: { r0: .02, r1: .04, f1: .84, f0: .93, h: 1.0, base: .94, top: .9, b: .68, pillars: [.48, .28], rf: .18, rp: 1, fp: 1.2, crown: .01 } },
    style: { hl: 'round', hlX: .7, hlY: .8, tl: 'vertical', tlY: 1.0, grille: 'big', gY: .66, rim: 'dish', rimCol: 0xf2f0ea, caliper: 0x333333, rimFrac: 0.62, roofPaint: '#f4f1ea', livery: 'stripe', surfboard: true, bumpers: true, exhaust: 1 },
    inter: { leather: '#8a6f55', stitch: '#e8d9b5', trim: 'wood', seats: 5, accent: 0xffbb66 },
  },
  {
    id: 'ambulance', cat: '공공', kind: 'car', badge: 'A', name: '119 구급차', cls: '구급차', engine: '2.5L 직렬4 디젤', hp: 175, torque: 430, mass: 2700, drive: 'RWD', top: 165, z100: 11.2,
    desc: '경광등과 사이렌(경적 버튼)을 단 119 구급차',
    gears: [4.2, 2.5, 1.6, 1.2, 1.0, 0.8], final: 3.9, redline: 4500, idle: 750, grip: 0.94, cgz: 0.1, hcg: 0.85, curve: 'turbo',
    sound: { type: 'diesel', cyl: 4, rough: 0.7, formant: 0.65, turbo: 0.5, pops: 0, sc: 0 }, siren: true,
    paints: ['#f6f6f3', '#fdf3e6'], metal: 0.15,
    shape: { L: 5.0, W: 1.96, clear: 0.2, zf: 1.62, zr: -1.55, wr: 0.36, ww: 0.23, track: 1.68, liftF: 0.16, liftR: 0.14,
      belt: [[0, .86], [.03, 1.02], [.5, 1.04], [.82, 1.04], [.9, 1.0], [.97, .86], [1, .7]],
      pf: 6, pr: 14, hf: 4, hr: 12, n: 6, tumble: .05, tuck: .12, flare: .02, rock: .2,
      cab: { r0: .02, r1: .04, f1: .84, f0: .93, h: 1.0, base: .94, top: .9, b: .68, pillars: [.48, .28], rf: .18, rp: 1, fp: 1.2, crown: .01 } },
    style: { hl: 'round', hlX: .7, hlY: .8, tl: 'vertical', tlY: 1.0, grille: 'big', gY: .66, rim: 'dish', rimCol: 0xf2f0ea, caliper: 0x333333, rimFrac: 0.62, livery: 'ambulance', lightbar: true, bumpers: true, exhaust: 1 },
    inter: { leather: '#8a6f55', stitch: '#e8d9b5', trim: 'wood', seats: 5, accent: 0xffbb66 },
  },
  {
    id: 'bus', cat: '공공', kind: 'car', badge: 'B', name: '시티 버스', cls: '저상 시내버스', engine: '11L 직렬6 디젤', hp: 340, torque: 1600, mass: 11500, drive: 'RWD', top: 100, z100: 26,
    desc: 'LED 행선지 표시기, 승객석과 손잡이 기둥까지 갖춘 버스',
    gears: [3.4, 1.9, 1.4, 1.0, 0.75, 0.62], final: 5.4, redline: 2600, idle: 600, grip: 0.9, cgz: -0.4, hcg: 1.1, curve: 'turbo', governor: 100, maxSteer: 0.62, susp: { sag: 0.13, travel: 0.15 },
    sound: { type: 'diesel', cyl: 6, rough: 0.6, formant: 0.5, turbo: 0.4, pops: 0, sc: 0 }, airbrake: true,
    paints: ['#2f8f4e', '#1f5fb4', '#d8402f', '#f2b51a'], metal: 0.12,
    shape: { L: 11.5, W: 2.5, clear: 0.3, zf: 3.25, zr: -2.75, wr: 0.5, ww: 0.3, track: 2.0, liftF: 0.08, liftR: 0.25, dualRear: true,
      belt: [[0, 1.05], [.012, 1.16], [.5, 1.16], [.985, 1.16], [1, 1.0]],
      pf: 40, pr: 40, hf: 16, hr: 16, n: 12, tumble: .02, tuck: .05, flare: 0, rock: .1, fender: 0,
      cab: { r0: .004, r1: .007, f1: .987, f0: .996, h: 1.72, base: .985, top: .975, b: 0, pillars: [.09, .18, .27, .36, .45, .54, .63, .72, .81, .9], rf: .08, rp: 1, fp: 1, crown: 0 } },
    style: { hl: 'square', hlX: .72, hlY: .62, hlW: .34, hlH: .14, tl: 'vertical', tlY: .9, grille: 'none', gY: .5, rim: 'bus', rimCol: 0xdadde0, caliper: 0x222222, rimFrac: 0.6, destSign: true, busDoors: true, bigMirrors: true, noHandles: true, exhaust: 0 },
    inter: { leather: '#2b5aa0', stitch: '#1a3a6a', trim: 'alu', seats: 1, accent: 0x9ad0ff, kind: 'bus' },
  },
  {
    id: 'monster', cat: '특수', kind: 'car', badge: 'M', name: '몬스터 빅풋', cls: '몬스터 트럭', engine: '8.8L V8 슈퍼차저', hp: 1500, torque: 1800, mass: 5000, drive: 'AWD', top: 160, z100: 4.0,
    desc: '1.7m 거대 타이어, 롱 트래블 서스펜션과 불꽃 데칼',
    gears: [2.5, 1.6, 1.15, 0.9], final: 14.5, redline: 7000, idle: 900, grip: 1.1, cgz: 0.1, hcg: 1.55, curve: 'sc', susp: { sag: 0.28, travel: 0.5 }, maxSteer: 0.55,
    sound: { type: 'v8', cyl: 8, rough: 0.9, formant: 0.6, turbo: 0, pops: 1, sc: 1 },
    paints: ['#ff2a00', '#00b3ff', '#7cff00', '#ffd400', '#8a2be2', '#111111', '#ffffff'], metal: 0.45,
    shape: { L: 5.6, W: 2.04, clear: 1.38, zf: 1.85, zr: -1.75, wr: 0.84, ww: 0.66, track: 2.76, liftF: 0.06, liftR: 0.04, open: true, bedFloor: 1.78,
      belt: [[0, 2.12], [.03, 2.36], [.4, 2.39], [.6, 2.43], [.75, 2.46], [.88, 2.46], [.96, 2.36], [1, 2.16]],
      pf: 9, pr: 14, hf: 6, hr: 12, n: 6, tumble: .06, tuck: .12, flare: 0, rock: .2, fender: 0,
      cab: { r0: .385, r1: .4, f1: .63, f0: .73, h: .6, base: .9, top: .85, b: .49, rf: .25, rp: 1, fp: 1.4, crown: .02 }, bed: [.025, .385] },
    style: { hl: 'square', hlX: .7, hlY: 2.24, hlW: .34, hlH: .16, tl: 'vertical', tlY: 2.24, grille: 'truck', gY: 2.12, rim: 'beadlock', rimCol: 0x1c1d20, caliper: 0x222222, rimFrac: 0.5, lugs: true, chassis: true, stacks: true, livery: 'flames', exhaust: 0 },
    inter: { leather: '#1d1d1f', stitch: '#ff5a00', trim: 'carbon', seats: 2, accent: 0xff5a00 },
  },
  {
    id: 'mini', cat: '일상', kind: 'car', badge: 'm', name: '포포 미니', cls: '경차', engine: '1.0L 직렬3 터보', hp: 100, torque: 172, mass: 960, drive: 'FWD', top: 165, z100: 11.5,
    desc: '골목도 쏙쏙, 동글동글 귀여운 투톤 경차',
    gears: [3.5, 1.95, 1.3, 1.0, 0.82], final: 4.3, redline: 6500, idle: 800, grip: 0.9, cgz: 0.1, hcg: 0.62, curve: 'turbo',
    sound: { type: 'i4', cyl: 3, rough: 0.35, formant: 1.35, turbo: 0.3, pops: 0, sc: 0 },
    paints: ['#9fd8c8', '#f6d55c', '#f4a6b8', '#8fc1e3', '#f2f2f0', '#d64545'], metal: 0.12,
    shape: { L: 3.6, W: 1.62, clear: 0.15, zf: 1.17, zr: -1.13, wr: 0.3, ww: 0.185, track: 1.42, liftF: 0.12, liftR: 0.12,
      belt: [[0, .64], [.02, .84], [.08, .9], [.3, .9], [.6, .89], [.78, .86], [.9, .8], [.97, .68], [1, .56]],
      pf: 4, pr: 10, hf: 3, hr: 9, n: 4.4, tumble: .1, tuck: .2, flare: .04, rock: .17,
      cab: { r0: .02, r1: .06, f1: .62, f0: .8, h: .64, base: .88, top: .82, b: .44, rf: .3, rp: 1.1, fp: 1.7, crown: .02 } },
    style: { hl: 'round', hlX: .62, hlY: .8, tl: 'vertical', tlY: .96, grille: 'wide', gY: .5, rim: 'aero', rimCol: 0xe6e8ea, caliper: 0x333333, roofPaint: '#f4f4f2', exhaust: 1 },
    inter: { leather: '#d9cbb5', stitch: '#8a7a64', trim: 'alu', seats: 4, accent: 0x66ddcc },
  },
  {
    id: 'minivan', cat: '일상', kind: 'car', badge: 'F', name: '패밀리 원', cls: '미니밴', engine: '3.5L V6', hp: 290, torque: 350, mass: 2100, drive: 'FWD', top: 200, z100: 8.2,
    desc: '슬라이딩 도어와 넓은 3열 시트, 가족 여행용 미니밴',
    gears: [4.4, 2.8, 1.9, 1.45, 1.15, 0.95, 0.76], final: 3.6, redline: 6600, idle: 700, grip: 0.95, cgz: 0.1, hcg: 0.7, curve: 'na',
    sound: { type: 'v6', cyl: 6, rough: 0.2, formant: 0.95, turbo: 0, pops: 0, sc: 0 },
    paints: ['#e9ebee', '#2b3440', '#8b1e2b', '#5c6b75', '#1f4f8b', '#c8b79a'], metal: 0.45,
    shape: { L: 5.15, W: 1.98, clear: 0.16, zf: 1.6, zr: -1.48, wr: 0.35, ww: 0.235, track: 1.7, liftF: 0.14, liftR: 0.14,
      belt: [[0, .72], [.02, .96], [.06, 1.0], [.5, 1.0], [.75, .98], [.85, .94], [.93, .86], [.98, .74], [1, .6]],
      pf: 5, pr: 12, hf: 4, hr: 10, n: 5, tumble: .08, tuck: .18, flare: .02, rock: .18,
      cab: { r0: .02, r1: .05, f1: .7, f0: .84, h: .78, base: .9, top: .84, b: .5, c: .26, pillars: [.68], rf: .22, rp: 1.1, fp: 1.5, crown: .015 } },
    style: { hl: 'slim', hlX: .68, hlY: .9, hlW: .4, hlH: .12, tl: 'vertical', tlY: 1.05, grille: 'big', gY: .66, rim: 'multi', rimCol: 0xc9ccd0, caliper: 0x333333, chrome: true, rack: true, exhaust: 1 },
    inter: { leather: '#c9c0b0', stitch: '#7a7062', trim: 'wood', seats: 7, accent: 0x66ccff },
  },
  {
    id: 'jeep', cat: '특수', kind: 'car', badge: 'J', name: '트레일 4X4', cls: '오프로더', engine: '3.6L V6', hp: 285, torque: 353, mass: 2050, drive: 'AWD', top: 180, z100: 7.6,
    desc: '각진 차체, 커다란 펜더와 뒤쪽 스페어 타이어의 정통 오프로더',
    gears: [4.7, 3.1, 2.1, 1.67, 1.29, 1.0, 0.84, 0.67], final: 3.73, redline: 6400, idle: 700, grip: 1.0, cgz: 0.05, hcg: 0.78, curve: 'na',
    sound: { type: 'v6', cyl: 6, rough: 0.4, formant: 0.8, turbo: 0, pops: 0, sc: 0 },
    paints: ['#4a5a3a', '#d9a441', '#b8282e', '#f1f1ef', '#1c1d20', '#2e6fb0'], metal: 0.15,
    shape: { L: 4.4, W: 1.92, clear: 0.3, zf: 1.36, zr: -1.26, wr: 0.42, ww: 0.3, track: 1.62, liftF: 0.08, liftR: 0.08,
      belt: [[0, .98], [.02, 1.12], [.5, 1.12], [.7, 1.12], [.8, 1.1], [.92, 1.06], [.98, 1.0], [1, .92]],
      pf: 10, pr: 14, hf: 8, hr: 12, n: 7, tumble: .04, tuck: .08, flare: .1, rock: .22, fender: .08,
      cab: { r0: .03, r1: .05, f1: .6, f0: .66, h: .64, base: .93, top: .9, b: .45, rf: .1, rp: 1, fp: 1.2, crown: 0 } },
    style: { hl: 'round', hlX: .62, hlY: 1.0, tl: 'vertical', tlY: 1.06, grille: 'truck', gY: .92, rim: 'beadlock', rimCol: 0x2a2c30, caliper: 0x222222, lugs: true, pushbar: true, rack: true, cladding: true, spare: true, exhaust: 1 },
    inter: { leather: '#3a3530', stitch: '#8a7a64', trim: 'alu', seats: 4, accent: 0xffaa33 },
  },
  {
    id: 'rally', cat: '스포츠', kind: 'car', badge: 'W', name: '랠리 RS', cls: '랠리카', engine: '2.0L 직렬4 터보', hp: 380, torque: 480, mass: 1250, drive: 'AWD', top: 210, z100: 3.2,
    desc: '흙길도 날아다니는 랠리카. 지붕 스쿠프와 안개등, 머드가드',
    gears: [3.0, 2.2, 1.7, 1.38, 1.15, 0.98], final: 4.6, redline: 7500, idle: 1000, grip: 1.18, cgz: 0.1, hcg: 0.52, curve: 'turbo',
    sound: { type: 'i4', cyl: 4, rough: 0.45, formant: 1.15, turbo: 1.0, pops: 1, sc: 0 },
    paints: ['#f2f2f2', '#0b3d91', '#e10600', '#ffd000', '#111111'], metal: 0.25,
    shape: { L: 4.15, W: 1.88, clear: 0.2, zf: 1.33, zr: -1.29, wr: 0.34, ww: 0.24, track: 1.6, liftF: 0.14, liftR: 0.14,
      belt: [[0, .74], [.02, .94], [.06, 1.0], [.15, 1.01], [.4, .99], [.6, .96], [.7, .92], [.8, .86], [.9, .78], [.97, .64], [1, .52]],
      pf: 4, pr: 9, hf: 3.5, hr: 8, n: 4.3, tumble: .18, tuck: .2, flare: .1, rock: .17,
      cab: { r0: .03, r1: .13, f1: .58, f0: .72, h: .48, base: .87, top: .74, b: .4, rf: .34, rp: 1.4, fp: 1.5, crown: .03 } },
    style: { hl: 'slim', hlX: .66, hlY: .72, hlW: .36, hlH: .09, tl: 'slim', tlY: .92, grille: 'wide', gY: .44, rim: 'multi', rimCol: 0xf2f2f2, caliper: 0xff6a00, roofwing: true, scoop: true, livery: 'rally', lightpod: true, mudflaps: true, exhaust: 1, intakes: true },
    inter: { leather: '#1c1c1e', stitch: '#ff6a00', trim: 'carbon', seats: 2, accent: 0xff6a00 },
  },
  {
    id: 'limo', cat: '일상', kind: 'car', badge: 'L', name: '로열 리무진', cls: '리무진', engine: '6.6L V12 트윈터보', hp: 560, torque: 800, mass: 2900, drive: 'RWD', top: 250, z100: 5.6,
    desc: '아주 긴 차체에 창문이 줄줄이, 뒷좌석이 넓은 리무진',
    gears: [5.0, 3.2, 2.14, 1.72, 1.31, 1.0, 0.82, 0.64], final: 2.93, redline: 6500, idle: 600, grip: 1.0, cgz: 0.1, hcg: 0.55, curve: 'turbo',
    sound: { type: 'v12', cyl: 12, rough: 0.1, formant: 1.0, turbo: 0.3, pops: 0, sc: 0 },
    paints: ['#0b0b0c', '#f3f3f1', '#c9ccd1', '#3a0f14', '#1b2a41'], metal: 0.65,
    shape: { L: 6.6, W: 1.95, clear: 0.15, zf: 2.3, zr: -2.25, wr: 0.37, ww: 0.25, track: 1.66, liftF: 0.14, liftR: 0.14,
      belt: [[0, .64], [.02, .88], [.06, .96], [.15, .99], [.5, .98], [.75, .96], [.85, .92], [.93, .85], [.98, .73], [1, .6]],
      pf: 5, pr: 6, hf: 4, hr: 4, n: 4.4, tumble: .16, tuck: .22, flare: .02, rock: .15,
      cab: { r0: .15, r1: .25, f1: .66, f0: .76, h: .52, base: .88, top: .78, b: .58, c: .42, pillars: [.32], rf: .34, rp: 1.5, fp: 1.5, crown: .02 } },
    style: { hl: 'slim', hlX: .66, hlY: .76, hlW: .42, hlH: .1, tl: 'wide', tlY: .9, grille: 'big', gY: .6, rim: 'multi', rimCol: 0xd8dadd, caliper: 0x333333, chrome: true, exhaust: 2 },
    inter: { leather: '#e8dcc8', stitch: '#8a6a4a', trim: 'wood', seats: 5, accent: 0xffcc88 },
  },
  {
    id: 'wagon', cat: '일상', kind: 'car', badge: 'E', name: '에스테이트 왜건', cls: '왜건', engine: '2.0L 직렬4 터보', hp: 260, torque: 370, mass: 1680, drive: 'AWD', top: 240, z100: 6.2,
    desc: '길게 뻗은 지붕과 넓은 트렁크, 루프랙 왜건',
    gears: [4.2, 2.6, 1.7, 1.25, 1.0, 0.82, 0.65], final: 3.7, redline: 6800, idle: 750, grip: 1.02, cgz: 0.1, hcg: 0.55, curve: 'turbo',
    sound: { type: 'i4', cyl: 4, rough: 0.2, formant: 1.0, turbo: 0.6, pops: 0, sc: 0 },
    paints: ['#2f4f4f', '#c9ccd1', '#7a2e2e', '#e9ebee', '#1d2a3a', '#6b5a43'], metal: 0.55,
    shape: { L: 4.9, W: 1.86, clear: 0.15, zf: 1.45, zr: -1.4, wr: 0.34, ww: 0.235, track: 1.6, liftF: 0.14, liftR: 0.14,
      belt: [[0, .7], [.02, .9], [.08, .96], [.3, .97], [.6, .95], [.75, .93], [.85, .89], [.92, .83], [.98, .71], [1, .59]],
      pf: 5, pr: 10, hf: 4, hr: 9, n: 4.3, tumble: .16, tuck: .22, flare: .03, rock: .15,
      cab: { r0: .03, r1: .08, f1: .6, f0: .74, h: .5, base: .88, top: .78, b: .45, c: .2, rf: .3, rp: 1.2, fp: 1.5, crown: .02 } },
    style: { hl: 'slim', hlX: .66, hlY: .74, hlW: .4, hlH: .1, tl: 'slim', tlY: .9, grille: 'wide', gY: .5, rim: 'y', rimCol: 0xb8bcc0, caliper: 0x1e5bd6, rack: true, exhaust: 2 },
    inter: { leather: '#2b2b2d', stitch: '#9aa0a6', trim: 'alu', seats: 5, accent: 0x4fa3ff },
  },
  {
    id: 'schoolbus', cat: '공공', kind: 'car', badge: 'S', name: '노랑 통학버스', cls: '어린이 통학버스', engine: '2.5L 직렬4 디젤', hp: 170, torque: 400, mass: 3300, drive: 'RWD', top: 130, z100: 17,
    desc: '노란색 어린이 통학버스. 지붕 표시등과 큰 거울',
    gears: [4.4, 2.6, 1.6, 1.2, 1.0, 0.8], final: 4.3, redline: 4200, idle: 750, grip: 0.92, cgz: 0.1, hcg: 0.95, curve: 'turbo',
    sound: { type: 'diesel', cyl: 4, rough: 0.7, formant: 0.6, turbo: 0.5, pops: 0, sc: 0 },
    paints: ['#f6c400', '#f2a900'], metal: 0.12,
    shape: { L: 6.1, W: 2.02, clear: 0.2, zf: 2.0, zr: -1.85, wr: 0.37, ww: 0.24, track: 1.72, liftF: 0.16, liftR: 0.14,
      belt: [[0, .86], [.03, 1.02], [.5, 1.04], [.85, 1.04], [.91, 1.0], [.97, .86], [1, .7]],
      pf: 6, pr: 14, hf: 4, hr: 12, n: 6, tumble: .05, tuck: .12, flare: .02, rock: .2,
      cab: { r0: .02, r1: .04, f1: .86, f0: .93, h: 1.08, base: .94, top: .9, b: .7, pillars: [.2, .36, .52], rf: .16, rp: 1, fp: 1.2, crown: .01 } },
    style: { hl: 'round', hlX: .7, hlY: .8, tl: 'vertical', tlY: 1.0, grille: 'big', gY: .66, rim: 'steel', rimCol: 0xf2f2f2, caliper: 0x333333, bumpers: true, bigMirrors: true, roofSign: '어린이', livery: 'school', exhaust: 1 },
    inter: { leather: '#3a5f8a', stitch: '#d9d9d9', trim: 'alu', seats: 5, accent: 0xffcc33 },
  },
  {
    id: 'icecream', cat: '특수', kind: 'car', badge: 'I', name: '스윗 아이스크림', cls: '아이스크림 트럭', engine: '2.2L 직렬4 디젤', hp: 160, torque: 380, mass: 2700, drive: 'RWD', top: 150, z100: 13,
    desc: '지붕에 커다란 아이스크림이 올라간 알록달록 푸드트럭',
    gears: [4.2, 2.5, 1.6, 1.2, 1.0, 0.8], final: 4.1, redline: 4500, idle: 750, grip: 0.92, cgz: 0.1, hcg: 0.9, curve: 'turbo',
    sound: { type: 'diesel', cyl: 4, rough: 0.6, formant: 0.65, turbo: 0.4, pops: 0, sc: 0 },
    paints: ['#f9c6d3', '#bfe7f2', '#fff1a8', '#ffffff', '#cbb8f0'], metal: 0.1,
    shape: { L: 5.3, W: 1.98, clear: 0.2, zf: 1.7, zr: -1.6, wr: 0.36, ww: 0.23, track: 1.68, liftF: 0.16, liftR: 0.14,
      belt: [[0, .86], [.03, 1.02], [.5, 1.04], [.82, 1.04], [.9, 1.0], [.97, .86], [1, .7]],
      pf: 6, pr: 14, hf: 4, hr: 12, n: 6, tumble: .05, tuck: .12, flare: .02, rock: .2,
      cab: { r0: .02, r1: .04, f1: .84, f0: .93, h: 1.0, base: .94, top: .9, b: .68, pillars: [.48], rf: .18, rp: 1, fp: 1.2, crown: .01 } },
    style: { hl: 'round', hlX: .7, hlY: .8, tl: 'round', tlY: 1.0, grille: 'big', gY: .66, rim: 'dish', rimCol: 0xf2f0ea, caliper: 0x333333, rimFrac: 0.62, roofPaint: '#fff4f8', bumpers: true, chrome: true, livery: 'icecream', cone: true, exhaust: 1 },
    inter: { leather: '#f4b6c2', stitch: '#ffffff', trim: 'alu', seats: 2, accent: 0xff88bb },
  },
];

// ------------------------------------------------------------------ helpers
function mergeAll(geos) { return mergeGeometries(geos.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; })); }
export function rod(a, b, r, mat, seg = 8) { const d = new THREE.Vector3().subVectors(b, a); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; }
export function curve1D(pts) {
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1];
    const n = pts.length; if (t >= pts[n - 1][0]) return pts[n - 1][1];
    let k = 0; while (k < n - 2 && t > pts[k + 1][0]) k++;
    const u = (t - pts[k][0]) / (pts[k + 1][0] - pts[k][0]);
    const p0 = pts[Math.max(0, k - 1)][1], p1 = pts[k][1], p2 = pts[k + 1][1], p3 = pts[Math.min(n - 1, k + 2)][1];
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  };
}
function roundRectShape(w, h, r, skew = 0) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  if (skew) { const pts = s.getPoints(6).map(p => new THREE.Vector2(p.x + skew * p.y, p.y)); return new THREE.Shape(pts); }
  return s;
}
function lampGeo(w, h, d, r, skew = 0) {
  const g = new THREE.ExtrudeGeometry(roundRectShape(w, h, r, skew), { depth: d, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: Math.min(w, h) * 0.12, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -d * 0.9); return g;
}

// materials shared across all cars (cheap, never modified per car)
let SHARED = null;
export function shared() {
  if (SHARED) return SHARED;
  SHARED = {
    trim: new THREE.MeshStandardMaterial({ color: 0x121315, roughness: 0.55, metalness: 0.1 }),
    under: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.9, side: THREE.DoubleSide }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 1 }),
    darkChrome: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.18, metalness: 1 }),
    gloss: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.12, metalness: 0.3 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.92, metalness: 0 }),
    tireTex: (() => { const t = tyreTex(); return new THREE.MeshStandardMaterial({ color: 0xffffff, map: t, bumpMap: t, bumpScale: 3, roughness: 0.9, metalness: 0 }); })(),
    disc: new THREE.MeshStandardMaterial({ color: 0x8d8f93, roughness: 0.35, metalness: 0.9, map: TEX.brushed() }),
    grille: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.honeycomb(), roughness: 0.5, metalness: 0.4 }),
    well: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, side: THREE.DoubleSide }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.02, metalness: 1 }),
    plateR: new THREE.MeshStandardMaterial({ map: TEX.plate(), roughness: 0.4 }),
    liner: new THREE.MeshStandardMaterial({ color: 0x1a1a1b, roughness: 0.95 }),
    carpet: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 1 }),
    dash: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.75, metalness: 0.05 }),
    head: new THREE.MeshStandardMaterial({ color: 0x6a6c70, roughness: 0.95, side: THREE.BackSide, emissive: 0x1c1d21 }),
    exhaust: new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.25, metalness: 1 }),
    black: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    crack: new THREE.MeshBasicMaterial({ map: TEX.crack(), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
  };
  return SHARED;
}

// ------------------------------------------------------------------ build
export function buildCar(spec, opt = {}) {
  const lod = !!opt.lod; const S = spec.shape; const st = spec.style; const C = S.cab; const M = shared();
  const L = S.L, W = S.W; const zOf = (t) => -L / 2 + t * L;
  const belt = curve1D(S.belt);
  const OPEN = !!S.open; const planF = S.planPts ? curve1D(S.planPts) : null;
  const endK = (t) => { const u = (t - 0.5) * 2; const p = u > 0 ? S.pf : S.pr; return Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), p)), 1 / p); };
  const plan = planF ? (t) => Math.max(0, planF(t)) * endK(t) : (t) => W / 2 * endK(t);
  const flare = OPEN ? () => 0 : (t) => { const z = zOf(t); let f = 0; for (const az of [S.zf, S.zr]) { const d = (z - az) / (S.wr * 1.6); f += Math.exp(-d * d); } return S.flare * f; };
  const hwF = (t) => plan(t) * (1 + flare(t) / (W / 2));
  const yTop = (t) => belt(t);
  const yBot = (t) => Math.min(S.clear + S.liftF * smooth(0.84, 1, t) + S.liftR * smooth(0.16, 0, t), yTop(t) - 0.12);
  const Ra = S.wr + 0.075;
  const archY = OPEN ? () => -1 : (t) => { const z = zOf(t); let y = -1; for (const az of [S.zf, S.zr]) { const dz = z - az; if (Math.abs(dz) < Ra) y = Math.max(y, S.wr + Math.sqrt(Ra * Ra - dz * dz) * 0.95); } return y; };
  const tAx = (az) => (az + L / 2) / L;
  const bumpAmt = OPEN ? [0, 0] : [S.zf, S.zr].map(az => Math.max(0, 2 * S.wr + 0.13 - belt(tAx(az))) + (S.fender ?? 0.03));
  const fBump = (t) => { const z = zOf(t); let b = 0; [S.zf, S.zr].forEach((az, i) => { const d = (z - az) / (S.wr * 2.0); b = Math.max(b, bumpAmt[i] * Math.exp(-d * d * d * d)); }); return b; };
  // arc-length section tables
  const TB = 200; const tabCache = new Map();
  function table(t) {
    const key = Math.round(t * 1e6); let tb = tabCache.get(key); if (tb) return tb;
    const hw = hwF(t), yt = yTop(t), yb = yBot(t); let yc = (yt + yb) / 2, hh = (yt - yb) / 2;
    const u = (t - 0.5) * 2; const ph = u > 0 ? S.hf : S.hr; const kEnd = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), ph)), 1 / ph); hh *= kEnd;
    const fb = fBump(t), A = archY(t);
    const N = 400; const px = new Float32Array(N + 1), py = new Float32Array(N + 1), len = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const phi = -Math.PI / 2 + (i / N) * Math.PI * 2; const c = Math.cos(phi), s = Math.sin(phi);
      let x = hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / S.n); const sy = Math.sign(s) * Math.pow(Math.abs(s), 2 / S.n);
      if (sy > 0) x *= 1 - S.tumble * sy * sy * 0.5; else x *= 1 - S.tuck * sy * sy;
      let y = yc + hh * sy; const ax = hw > 1e-4 ? Math.abs(x) / hw : 0;
      if (sy > 0 && fb > 0) y += fb * smooth(0.22, 0.8, ax) * Math.sqrt(sy) * kEnd;
      if (A > yb) { const yTo = yt + fb * kEnd; const w = smooth(0.6, 0.86, ax); const y2 = A + (y - yb) * (yTo - A) / Math.max(0.05, yTo - yb); y = lerp(y, Math.max(y, y2), w); }
      px[i] = x; py[i] = y; if (i) len[i] = len[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
    }
    const xs = new Float32Array(TB + 1), ys = new Float32Array(TB + 1); const tot = len[N] || 1; let k = 0;
    for (let j = 0; j <= TB; j++) { const target = (j / TB) * tot; while (k < N - 1 && len[k + 1] < target) k++; const seg = (len[k + 1] - len[k]) || 1; const f = clamp((target - len[k]) / seg, 0, 1); xs[j] = lerp(px[k], px[k + 1], f); ys[j] = lerp(py[k], py[k + 1], f); }
    tb = { xs, ys, z: zOf(t), yb, yt }; tabCache.set(key, tb); return tb;
  }
  function bodyAt(t, a, out) {
    const tb = table(t); a = ((a % 1) + 1) % 1; const f = a * TB; const i = Math.min(TB - 1, f | 0); const r = f - i;
    out.set(lerp(tb.xs[i], tb.xs[i + 1], r), lerp(tb.ys[i], tb.ys[i + 1], r), tb.z); return out;
  }
  // shoulder: a on left upper quadrant where x == xb
  const shoulderCache = new Map();
  function shoulder(t, frac) {
    const key = Math.round(t * 1e6) + frac; let s = shoulderCache.get(key); if (s) return s;
    const tb = table(t); const xb = frac * plan(t); let j = TB / 2; while (j > 1 && tb.xs[j] < xb) j--;
    const x0 = tb.xs[j], x1 = tb.xs[j + 1]; const f = x0 === x1 ? 0 : clamp((xb - x0) / (x1 - x0), 0, 1);
    s = { a: (j + f) / TB, x: lerp(x0, x1, f), y: lerp(tb.ys[j], tb.ys[j + 1], f) }; shoulderCache.set(key, s); return s;
  }
  const rockA = (t) => { const tb = table(t); const yr = tb.yb + S.rock * (tb.yt - tb.yb) * (st.cladding ? 1.6 : 1); let j = 0; while (j < TB / 2 && tb.ys[j] < yr) j++; return Math.max(0.02, j / TB); };

  // cabin height
  const cabH = (t) => {
    if (t <= C.r0 || t >= C.f0) return 0; let k;
    if (t < C.r1) { const u = (t - C.r0) / (C.r1 - C.r0); k = 1 - Math.pow(1 - u, C.rp); }
    else if (t > C.f1) { const u = (C.f0 - t) / (C.f0 - C.f1); k = 1 - Math.pow(1 - u, C.fp); } else k = 1;
    const tm = (C.r1 + C.f1) / 2, hw = (C.f0 - C.r0) / 2; const crown = 1 - C.crown * Math.pow((t - tm) / hw, 2);
    return C.h * k * crown;
  };
  const tmp = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function cabAt(t, a, out) {
    const sh = shoulder(t, C.base); const h = cabH(t); const xb = sh.x, yb = sh.y;
    // body arc point
    const ab = sh.a + a * (1 - 2 * sh.a); bodyAt(t, ab, tmpB);
    const aS = 0.22; const xt = xb * C.top; const ys = yb + h * (1 - C.rf);
    let x, y;
    if (a <= aS || a >= 1 - aS) { const q = a <= aS ? a / aS : (1 - a) / aS; const xx = lerp(xb, xt, Math.pow(q, 1.15)); x = a <= aS ? xx : -xx; y = yb + q * (ys - yb); }
    else { const th = (a - aS) / (1 - 2 * aS) * Math.PI; const c = Math.cos(th), s = Math.sin(th); x = xt * Math.sign(c) * Math.pow(Math.abs(c), 2 / 3.2); y = ys + h * C.rf * Math.pow(Math.abs(s), 2 / 3.2); }
    const kb = smooth(0, 0.14, h);
    out.set(lerp(tmpB.x, x, kb), lerp(tmpB.y, y, kb), zOf(t)); return out;
  }

  // t sampling
  const NT = lod ? 56 : 120; const ts = [];
  for (let i = 0; i <= NT; i++) { const u = i / NT; ts.push(lerp(u, 0.5 - 0.5 * Math.cos(Math.PI * u), 0.55)); }
  const snap = (v) => { let b = 0; for (let i = 0; i < ts.length; i++) if (Math.abs(ts[i] - v) < Math.abs(ts[b] - v)) b = i; return b; };
  function patch(fn, tArr, a0, a1, na, inset = 0) {
    const nt = tArr.length - 1; const pos = new Float32Array((nt + 1) * (na + 1) * 3); const uv = new Float32Array((nt + 1) * (na + 1) * 2); const v = new THREE.Vector3(); let p = 0, q = 0;
    for (let i = 0; i <= nt; i++) { const t = tArr[i]; const A0 = typeof a0 === 'function' ? a0(t) : a0, A1 = typeof a1 === 'function' ? a1(t) : a1;
      for (let j = 0; j <= na; j++) { fn(t, A0 + (A1 - A0) * j / na, v); if (inset) { v.x *= 1 - inset * 1.3; v.y -= inset; } pos[p++] = v.x; pos[p++] = v.y; pos[p++] = v.z; uv[q++] = nt ? i / nt : 0; uv[q++] = j / na; } }
    const idx = []; for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + 1, c = a + na + 1, d = c + 1; idx.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const tRange = (t0, t1) => { const i0 = snap(t0), i1 = snap(t1); return ts.slice(i0, i1 + 1); };
  const cabT = (t0, t1, n) => { const a = []; for (let i = 0; i <= n; i++) a.push(lerp(t0, t1, i / n)); return a; };

  // ---------------------------------------------------- materials (per car)
  const paintCol = new THREE.Color(opt.paint || spec.paints[0]);
  const paint = new THREE.MeshPhysicalMaterial({ color: paintCol, metalness: spec.metal, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1118, metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
  const roofMat = st.roofPaint ? new THREE.MeshPhysicalMaterial({ color: new THREE.Color(st.roofPaint), metalness: 0.1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }) : paint;
  const roofGlass = st.glassRoof ? new THREE.MeshPhysicalMaterial({ color: 0x05070a, metalness: 0.4, roughness: 0.05, transparent: true, opacity: 0.85, side: THREE.DoubleSide, envMapIntensity: 1.8 }) : paint;
  if (!lod && !OPEN && !st.noSeams && !['formula', 'bus', 'schoolbus', 'icecream', 'van', 'ambulance', 'monster'].includes(spec.id)) {
    const Ra2 = S.wr + 0.075; const doors4 = (spec.inter?.seats ?? 4) >= 4; const zA = Math.min(zOf(C.f0) - 0.02, S.zf - Ra2 - 0.06), zB = zOf(C.b ?? (C.r1 + C.f0) / 2);
    paintDetail(paint, { zA, zB, zC: doors4 ? S.zr + Ra2 + 0.03 : -99, zCowl: zOf(C.f0) + 0.05, zTrunk: zOf(C.r0) - 0.04, xHood: W / 2 * 0.74, ySill: S.clear + 0.1, zFront: L / 2 - 0.3, zRear: -L / 2 + 0.25, flake: spec.metal > 0.3 ? 1 : 0.35 });
  }
  const rimMat = new THREE.MeshStandardMaterial({ color: st.rimCol, metalness: 0.9, roughness: st.rimCol > 0x808080 ? 0.22 : 0.35 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: st.caliper, metalness: 0.2, roughness: 0.35 });

  const root = new THREE.Group(); root.name = spec.id;
  const body = new THREE.Group(); root.add(body);
  const deform = []; const glassParts = [];
  function addMesh(geo, mat, deformable = true, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; body.add(m); if (deformable) deform.push(m); return m; }

  // ---------------------------------------------------- body
  const holeFrac = C.base; const holeT0 = S.bed ? S.bed[0] : C.r0, holeT1 = C.f0;
  const ih0 = snap(holeT0), ih1 = snap(holeT1);
  const NA = lod ? 40 : 84;
  const aL = (t) => shoulder(t, holeFrac).a, aR = (t) => 1 - shoulder(t, holeFrac).a;
  const tA = ts.slice(0, ih0 + 1), tB = ts.slice(ih1), tC = ts.slice(ih0, ih1 + 1);
  addMesh(patch(bodyAt, tA, rockA, (t) => 1 - rockA(t), NA), paint);
  addMesh(patch(bodyAt, tB, rockA, (t) => 1 - rockA(t), NA), paint);
  addMesh(patch(bodyAt, tC, rockA, aL, NA / 3 | 0), paint);
  addMesh(patch(bodyAt, tC, aR, (t) => 1 - rockA(t), NA / 3 | 0), paint);
  addMesh(patch(bodyAt, ts, (t) => 1 - rockA(t), (t) => 1 + rockA(t), lod ? 12 : 22), M.trim);

  // stripes
  if (st.stripes && !lod) {
    const sm = new THREE.MeshStandardMaterial({ color: 0xf3f3ee, roughness: 0.3, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const [s0, s1] of [[0.462, 0.488], [0.512, 0.538]]) {
      addMesh(patch(bodyAt, tA.filter(t => t > 0.02), s0, s1, 3), sm);
      addMesh(patch(bodyAt, tB.filter(t => t < 0.985), s0, s1, 3), sm);
      if (!C.open) addMesh(patch(cabAt, cabT(C.r0 + 0.002, C.f0 - 0.002, 40), s0, s1, 3, -0.003), sm);
    }
  }

  // ---------------------------------------------------- cabin
  const tws = cabT(C.f1 - 0.01, C.f0, lod ? 8 : 16), trw = cabT(C.r0, C.r1 + 0.005, lod ? 6 : 12);
  const troof = cabT(C.r1 + 0.005, C.f1 - 0.01, lod ? 14 : Math.max(30, Math.round(L * 6)));
  const SIDE0 = 0.02, SIDE1 = 0.26, PIL = 0.29;
  const cabPaint = (tArr, a0, a1, n, mat = paint) => addMesh(patch(cabAt, tArr, a0, a1, n), mat);
  const cabGlass = (tArr, a0, a1, n) => { const g = patch(cabAt, tArr, a0, a1, n); const m = addMesh(g, glass, true, false); m.renderOrder = 2; glassParts.push(m); if (!lod) { const cr = new THREE.Mesh(g, M.crack); cr.visible = false; cr.renderOrder = 3; body.add(cr); m.userData.crack = cr; } return m; };
  const pillarsT = [C.b, C.c, ...(C.pillars || [])].filter(Boolean).sort((x, y) => x - y); const pw = Math.min(0.018, 0.1 / L * 1.6);
  if (!C.open) {
    cabPaint(troof, PIL - 0.03, 1 - PIL + 0.03, 24, roofMat);
    if (st.glassRoof) { const g = patch(cabAt, troof.filter((t, i) => i > 1 && i < troof.length - 2), PIL + 0.02, 1 - PIL - 0.02, 16, -0.004); const m = new THREE.Mesh(g, roofGlass); m.renderOrder = 1; body.add(m); deform.push(m); }
    cabGlass(tws, PIL, 1 - PIL, 20); cabGlass(trw, PIL, 1 - PIL, 20);
    cabPaint(tws, SIDE1, PIL, 3, roofMat); cabPaint(tws, 1 - PIL, 1 - SIDE1, 3, roofMat);
    cabPaint(trw, 0, PIL, 8, roofMat); cabPaint(trw, 1 - PIL, 1, 8, roofMat);
    const tf0 = C.r1 + 0.005, tf1 = C.f0; const edges = [tf0];
    for (const pt of pillarsT) { edges.push(pt - pw, pt + pw); for (const sd of [1, -1]) cabPaint(cabT(pt - pw, pt + pw, 3), sd > 0 ? SIDE0 : 1 - SIDE1, sd > 0 ? SIDE1 : 1 - SIDE0, 8, M.gloss); }
    edges.push(tf1);
    for (let i = 0; i < edges.length; i += 2) { const s0 = edges[i], s1 = edges[i + 1]; if (s1 - s0 < 0.004) continue; const n = Math.max(3, Math.round((s1 - s0) * L * (lod ? 8 : 18))); cabGlass(cabT(s0, s1, n), SIDE0, SIDE1, 10); cabGlass(cabT(s0, s1, n), 1 - SIDE1, 1 - SIDE0, 10); }
    const trimMat = st.chrome ? M.chrome : M.gloss;
    cabPaint(cabT(C.r1, C.f0, 40), 0, SIDE0, 1, trimMat); cabPaint(cabT(C.r1, C.f0, 40), 1 - SIDE0, 1, 1, trimMat);
    if (!lod) {
      const hm = M.head; const add = (g) => { const m = new THREE.Mesh(g, hm); body.add(m); };
      add(patch(cabAt, troof, SIDE1, 1 - SIDE1, 20, 0.02));
      add(patch(cabAt, tws, SIDE1, PIL + 0.005, 2, 0.02)); add(patch(cabAt, tws, 1 - PIL - 0.005, 1 - SIDE1, 2, 0.02));
      add(patch(cabAt, trw, 0, PIL, 6, 0.02)); add(patch(cabAt, trw, 1 - PIL, 1, 6, 0.02));
      for (const pt of pillarsT) for (const sd of [1, -1]) add(patch(cabAt, cabT(pt - pw - 0.002, pt + pw + 0.002, 3), sd > 0 ? 0 : 1 - SIDE1, sd > 0 ? SIDE1 : 1, 6, 0.02));
    }
  }

  // ---------------------------------------------------- pickup bed
  if (S.bed) {
    const t0 = S.bed[0], t1 = C.r0; const sh0 = shoulder(t0 + 0.02, holeFrac), sh1 = shoulder(t1, holeFrac); const fl = S.bedFloor ?? S.wr * 2 + 0.12;
    const xw = Math.min(sh0.x, sh1.x) - 0.005; const z0 = zOf(t0), z1 = zOf(t1); const len = z1 - z0; const hgt = Math.min(sh0.y, sh1.y) - fl;
    const bm = M.liner; const bed = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(xw * 2, len), bm); floor.rotation.x = -Math.PI / 2; floor.position.set(0, fl, (z0 + z1) / 2); bed.add(floor);
    for (const s of [1, -1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(len, hgt + 0.1), bm); w.rotation.y = s * -Math.PI / 2; w.position.set(s * xw, fl + hgt / 2, (z0 + z1) / 2); bed.add(w); }
    const fw = new THREE.Mesh(new THREE.PlaneGeometry(xw * 2, hgt + 0.25), bm); fw.position.set(0, fl + hgt / 2 + 0.05, z1 - 0.005); fw.rotation.y = Math.PI; bed.add(fw);
    const tg = new THREE.Mesh(new THREE.PlaneGeometry(xw * 2, hgt + 0.1), bm); tg.position.set(0, fl + hgt / 2, z0 + 0.03); bed.add(tg);
    for (const s of [1, -1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, len), M.trim); rail.position.set(s * (xw + 0.02), Math.min(sh0.y, sh1.y) + 0.01, (z0 + z1) / 2); bed.add(rail); }
    body.add(bed);
  }

  // ---------------------------------------------------- raycast helpers for attachments
  body.updateMatrixWorld(true);
  const bodyMeshes = deform.slice(0, 5); const surf = axisCaster(bodyMeshes);
  function place(obj, hit, out = 0.004) { obj.position.copy(hit.p).addScaledVector(hit.n, out); const tgt = hit.p.clone().add(hit.n); obj.lookAt(tgt); body.add(obj); return obj; }

  const lamps = { head: [], tail: [], rev: [] }; const lampGroups = [];
  const rearPos = (x, y) => surf(new THREE.Vector3(x, y, -L), new THREE.Vector3(0, 0, 1));
  function proj(dir, cx, cy, w, h, nx, ny, off = 0.005) {
    const pos = [], uv = [], ok = []; const o = new THREE.Vector3(), d = new THREE.Vector3();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny; const a = (u - 0.5) * w, y = cy + (v - 0.5) * h;
      if (dir === 'front') { o.set(cx + a, y, L); d.set(0, 0, -1); } else if (dir === 'rear') { o.set(cx - a, y, -L); d.set(0, 0, 1); }
      else if (dir === 'left') { o.set(3, y, cx - a); d.set(-1, 0, 0); } else { o.set(-3, y, cx + a); d.set(1, 0, 0); }
      const hit = surf(o, d);
      if (hit) { pos.push(hit.p.x + hit.n.x * off, hit.p.y + hit.n.y * off, hit.p.z + hit.n.z * off); ok.push(1); } else { pos.push(cx, cy, 0); ok.push(0); }
      uv.push(u, v);
    }
    const idx = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1; if (ok[a] && ok[b] && ok[c] && ok[e]) idx.push(a, b, c, c, b, e); }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
  const decalMat = (t, opts = {}) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: t.map, roughness: 0.15, metalness: 0.35, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, t.em ? { emissiveMap: t.em, emissive: 0xffffff, emissiveIntensity: 1 } : {}, opts)); m.userData.c0 = m.color.getHex(); return m; };
  function decal(dir, cx, cy, w, h, t, kind, nx = 14, ny = 6, opts) {
    const g = proj(dir, cx, cy, w, h, nx, ny); if (!g) return null; const m = decalMat(t, opts); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 1; body.add(mesh); deform.push(mesh);
    if (kind) lampGroups.push({ g: mesh, mats: [m], kind, c: g.boundingSphere.center.clone() }); return { mesh, m };
  }
  // headlights
  if (st.hl === 'bar') { const r = decal('front', 0, st.hlY, W * 0.6, 0.06, lampTex('headBar', W * 0.6 / 0.06, false), 'head', 40, 4); if (r) lamps.head.push(r.m); }
  for (const s of [1, -1]) {
    if (st.hl === 'none') { }
    else if (st.hl !== 'bar') {
      const kind = st.hl === 'round' ? 'headRound' : st.hl === 'round1' ? 'headRound1' : st.hl === 'square' ? 'headSquare' : 'headSlim';
      const w = st.hl === 'round' ? 0.4 : st.hl === 'round1' ? 0.24 : st.hlW, h = st.hl === 'round' ? 0.19 : st.hl === 'round1' ? 0.24 : st.hlH * 1.9;
      const r = decal('front', s * W / 2 * st.hlX, st.hlY, w, h, lampTex(kind, w / h, s < 0, st.hlSkew), 'head', 16, 6); if (r) lamps.head.push(r.m);
    } else { const r = decal('front', s * W / 2 * 0.62, st.hlY - 0.07, 0.2, 0.05, lampTex('headSlim', 4, s < 0, 0), 'head', 8, 3); if (r) lamps.head.push(r.m); }
    if (st.tl !== 'bar' && st.tl !== 'rain') {
      let tw = 0.38, th = 0.11, tx = s * W / 2 * 0.64, kind = 'tailSlim';
      if (st.tl === 'round') { tw = 0.13; th = 0.13; tx = s * W / 2 * 0.62; kind = 'tailRound'; }
      if (st.tl === 'vertical') { tw = 0.14; th = 0.38; tx = s * W / 2 * 0.84; kind = 'tailVert'; } else if (st.tl === 'wide') { tw = 0.5; th = 0.13; kind = 'tailWide'; }
      const r = decal('rear', tx, st.tlY, tw, th, lampTex(kind, tw / th, s > 0), 'tail', 12, 6); if (r) lamps.tail.push(r.m);
    }
    if (st.tl === 'rain') { if (s > 0) { const tm2 = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1010, emissiveIntensity: 0.3 }); const rl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), tm2); rl.position.set(0, st.tlY, -L / 2 + 0.02); body.add(rl); lamps.tail.push(tm2); lampGroups.push({ g: rl, mats: [tm2], kind: 'tail' }); } }
    else { const rvx = st.tl === 'vertical' ? s * W / 2 * 0.84 : s * W / 2 * 0.42, rvy = st.tl === 'vertical' ? st.tlY - 0.25 : st.tlY - (st.tl === 'bar' ? 0.07 : 0.1);
    const rv = decal('rear', rvx, rvy, 0.11, 0.045, lampTex('rev', 2.4, false), 'tail', 4, 2); if (rv) { rv.m.emissiveIntensity = 0; lamps.rev.push(rv.m); } }
    if (st.intakes && !lod) decal('front', s * W / 2 * 0.6, Math.max(st.gY - 0.06, S.clear + 0.2), 0.36, 0.14, grilleTex('intake', 0.36 / 0.14, s < 0), null, 10, 4);
  }
  if (st.tl === 'bar') { const r = decal('rear', 0, st.tlY, W * 0.86, 0.06, lampTex('tailBar', W * 0.86 / 0.06, false), 'tail', 40, 4); if (r) lamps.tail.push(r.m); }
  // grille
  if (st.grille !== 'none') {
    const gw = { wide: 0.9, kidney: 0.34, big: spec.id === 'sedan' ? 0.78 : 1.0, truck: 1.3, muscle: 1.45 }[st.grille], gh = { wide: 0.18, kidney: 0.26, big: spec.id === 'sedan' ? 0.24 : 0.32, truck: 0.44, muscle: 0.22 }[st.grille];
    const xs = st.grille === 'kidney' ? [-0.19, 0.19] : [0];
    for (const gx of xs) decal('front', gx, st.gY, gw, gh, grilleTex(st.grille, gw / gh, false), null, 18, 6);
  }
  // plates + badges
  if (!st.formula) decal('rear', 0, st.tl === 'vertical' ? Math.max(S.clear + 0.4, st.tlY - 0.32) : Math.max(S.clear + 0.32, st.tlY - 0.27), 0.52, 0.115, { map: TEX.plate() }, null, 6, 2, { alphaTest: 0, metalness: 0, roughness: 0.4 });
  if (!lod && !st.formula) {
    if (st.grille !== 'truck' && st.grille !== 'muscle') decal('front', 0, Math.max(S.clear + 0.17, st.gY - (st.grille === 'big' ? 0.24 : 0.17)), 0.52, 0.115, { map: TEX.plate() }, null, 6, 2, { alphaTest: 0, metalness: 0, roughness: 0.4 });
    const bt = badgeTex(spec.badge || spec.name[0]);
    decal('front', 0, st.grille === 'none' ? st.hlY + 0.02 : st.gY + (st.grille === 'kidney' ? 0.2 : 0), 0.085, 0.085, bt, null, 4, 4, { metalness: 0.8, roughness: 0.2 });
    decal('rear', 0, st.tlY + (st.tl === 'bar' ? -0.06 : 0.02), 0.085, 0.085, bt, null, 4, 4, { metalness: 0.8, roughness: 0.2 });
  }
  for (const s of [1, -1]) {
    // side mirror
    if (!lod && !C.open) {
      const sh = shoulder(C.f0 - 0.035, C.base); const mg = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), paint); housing.scale.set(0.55, 0.62, 1.0); mg.add(housing);
      const glassM = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), M.mirror); glassM.scale.set(0.5, 0.58, 1); glassM.position.z = -0.075; glassM.rotation.y = Math.PI; mg.add(glassM);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.05), M.trim); arm.position.set(-s * 0.06, -0.03, 0.01); mg.add(arm);
      mg.position.set(s * (sh.x + 0.1), sh.y + 0.07, zOf(C.f0 - 0.04));
      if (st.bigMirrors) { mg.scale.setScalar(2.6); mg.position.set(s * (sh.x + 0.32), sh.y + 1.2, zOf(C.f0) + 0.45); const armB = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 8), M.trim); armB.rotation.z = s * 1.1; armB.position.set(s * (sh.x + 0.1), sh.y + 1.35, zOf(C.f0) + 0.25); body.add(armB); }
      body.add(mg); lampGroups.push({ g: mg, mats: [], kind: 'mirror' });
    }
    // door handles
    if (!lod && !st.noHandles && !C.open) {
      const tH = (C.b || (C.r1 + C.f0) / 2) + 0.03; const hit = surf(new THREE.Vector3(s * 3, (yTop(tH) + yBot(tH)) / 2 + 0.12, zOf(tH)), new THREE.Vector3(-s, 0, 0));
      if (hit) { const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.02), st.chrome ? M.chrome : M.darkChrome); hdl.position.copy(hit.p).addScaledVector(hit.n, 0.008); hdl.rotation.y = Math.PI / 2; body.add(hdl); }
    }
    // wheel wells
    if (!OPEN) for (const az of [S.zf, S.zr]) {
      const Rw = S.wr + 0.05; const wg = new THREE.CylinderGeometry(Rw, Rw, 0.26, 20, 1, true, 0, Math.PI); wg.rotateZ(Math.PI / 2);
      const well = new THREE.Mesh(wg, M.well); well.position.set(s * (S.track / 2 - 0.05), S.wr, az); body.add(well);
    }
  }
  // exhausts
  if (st.exhaust) {
    const ex = st.exhaust; const xs = ex === 1 ? [-0.55] : ex === 2 ? (st.roofwing || st.wing ? [-0.08, 0.08] : [-0.5, 0.5]) : [-0.6, -0.46, 0.46, 0.6];
    for (const x of xs) { const hit = rearPos(x * W / 2 * 1.2, S.clear + S.liftR + 0.1); const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 16, 1, true), M.exhaust); pipe.rotation.x = Math.PI / 2; pipe.position.set(x * W / 2 * 1.2, S.clear + S.liftR + 0.08, (hit ? hit.p.z : -L / 2) + 0.03); body.add(pipe); const inner = new THREE.Mesh(new THREE.CircleGeometry(0.04, 14), M.black); inner.rotation.y = Math.PI; inner.position.copy(pipe.position); inner.position.z -= 0.09; body.add(inner); }
  }
  // rear wing
  if (st.wing) {
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0.08, 0.05, 0.25, 0.04, 0.34, 0.0); sh.bezierCurveTo(0.24, 0.01, 0.1, -0.015, 0, 0);
    const wg = new THREE.ExtrudeGeometry(sh, { depth: W * 0.92, bevelEnabled: false, curveSegments: 10 }); wg.translate(0, 0, -W * 0.46); wg.rotateY(Math.PI / 2);
    const wing = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ map: TEX.carbon(), roughness: 0.25, metalness: 0.4 })); const wt = 0.07; wing.position.set(0, yTop(wt) + 0.32, zOf(wt) + 0.12); wing.rotation.x = 0.12; wing.castShadow = true; body.add(wing); deform.push(wing);
    for (const s of [1, -1]) { const strut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.12), M.trim); strut.position.set(s * 0.42, yTop(wt) + 0.15, zOf(wt) + 0.05); body.add(strut); const ep = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.38), M.trim); ep.position.set(s * W * 0.46, yTop(wt) + 0.33, zOf(wt) + 0.02); body.add(ep); }
  }
  if (st.roofwing) { const t = C.r1 + 0.005; const sh = shoulder(t, C.base); const y = sh.y + cabH(t); const w = new THREE.Mesh(new THREE.BoxGeometry(sh.x * 1.7, 0.03, 0.26), paint); w.position.set(0, y + 0.01, zOf(C.r1) - 0.1); w.rotation.x = -0.18; body.add(w); deform.push(w); }
  if (st.ducktail) { const t = 0.03; const dt = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.04, 0.12), paint); dt.position.set(0, yTop(t + 0.01) + 0.015, zOf(t) + 0.06); dt.rotation.x = 0.25; body.add(dt); deform.push(dt); }
  if (st.scoop) { const t = 0.82; const sc = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.6), paint); sc.position.set(0, yTop(t) + 0.03, zOf(t)); body.add(sc); deform.push(sc); const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.06), M.grille); mouth.position.set(0, yTop(t) + 0.045, zOf(t) + 0.301); body.add(mouth); }
  if (st.rack) for (const s of [1, -1]) { const pts = []; for (let i = 0; i <= 12; i++) { const t = lerp(C.r1 + 0.02, C.f1 - 0.02, i / 12); const v = new THREE.Vector3(); cabAt(t, s > 0 ? 0.31 : 0.69, v); v.y += 0.05; pts.push(v); } const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.02, 8), M.darkChrome); body.add(tube); }

  const special = {};
  if (!lod) buildExtras(spec, { body, root, deform, lampGroups, lamps, paint, M, L, W, S, st, C, zOf, yTop, yBot, plan, shoulder, cabH, cabAt, bodyAt, surf, proj, decal, decalMat, special, rearPos });
  else if (st.roofSign || st.lightbar) buildExtras(spec, { body, root, deform, lampGroups, lamps, paint, M, L, W, S, st, C, zOf, yTop, yBot, plan, shoulder, cabH, cabAt, bodyAt, surf, proj, decal, decalMat, special, rearPos, lod: true });
  // ---------------------------------------------------- wheels
  const wheels = [];
  const wheelProto = makeWheel(spec, rimMat, caliperMat, lod);
  for (const [az, front] of [[S.zf, true], [S.zr, false]]) for (const s of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * S.track / 2, S.wr, az);
    const side = new THREE.Group(); side.rotation.y = s > 0 ? 0 : Math.PI; pivot.add(side);
    const spin = wheelProto.spin.clone(); side.add(spin); const cal = wheelProto.cal.clone(); side.add(cal);
    if (S.dualRear && !front) { const d2 = wheelProto.spin.clone(); d2.position.x = -S.ww * 1.05; spin.add(d2); }
    root.add(pivot); wheels.push({ pivot, spin, front, s, x: s * S.track / 2, z: az, misalign: 0, flip: s < 0 ? -1 : 1 });
  }

  // ---------------------------------------------------- interior
  let inter = null;
  if (!lod && opt.interior !== false) { const k = { zOf, shoulder, cabH, C, S, paint, L, yTop }; inter = spec.inter.kind === 'bus' ? buildBusInterior(spec, k) : spec.inter.kind === 'formula' ? buildFormulaInterior(spec, k) : buildInterior(spec, k); }
  if (inter) { root.add(inter.group); if (inter.drv && HOOK.seat) inter.driver = HOOK.seat(inter, inter.drv, spec); }

  // ---------------------------------------------------- merge static body parts (fewer draw calls)
  { const merges = flattenByMaterial(body, new Set(lampGroups.filter(l => l.kind === 'mirror').map(l => l.g)), new Set([paint, roofMat, M.trim, M.gloss, M.chrome, M.darkChrome, M.head, M.well, M.liner, M.exhaust, M.black]));
    for (const mg of merges) { const wasDef = mg.from.some(o => deform.includes(o)); for (const o of mg.from) { const i = deform.indexOf(o); if (i >= 0) deform.splice(i, 1); } if (wasDef) deform.push(mg.mesh); } }
  // ---------------------------------------------------- deformation bookkeeping
  const deformables = deform.map(m => { const pa = m.geometry.attributes.position; return { mesh: m, orig: pa.array.slice(), pa }; });

  const car = {
    spec, root, body, wheels, lamps, lampGroups, glassParts, deformables, paint, glass, inter, special, kind: 'car',
    dims: { L, W, wr: S.wr, zf: S.zf, zr: S.zr, track: S.track, H: S.H ?? (shoulder((C.r1 + C.f1) / 2, C.base).y + C.h) },
    damage: { front: 0, rear: 0, left: 0, right: 0, total: 0 },
    setPaint(hex) { paint.color.set(hex); },
    deformAt(P, D, s, R, total) { return deformCar(car, P, D, s, R, total); },
    repair() { repairCar(car); },
  };
  snapshotHomes(car);
  return car;
}


// merge static meshes under `root` by material (skipping subtrees in `keep`), baking transforms relative to root
export function flattenByMaterial(root, keep = new Set(), onlyMats = null) {
  root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(); const groups = new Map(); const victims = [];
  const visit = (o) => { if (keep.has(o)) return; if (o.isMesh && !o.isInstancedMesh && !(o.material && o.material.transparent) && (!onlyMats || onlyMats.has(o.material)) && !Array.isArray(o.material)) { victims.push(o); } for (const c of o.children) visit(c); };
  for (const c of root.children) visit(c);
  for (const o of victims) { let g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.index) { const a = new Uint32Array(g.attributes.position.count); for (let i = 0; i < a.length; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); } g.morphAttributes = {}; g.clearGroups(); const key = o.material; const arr = groups.get(key) || []; arr.push({ g, o }); groups.set(key, arr); }
  const made = [];
  for (const [mat, list] of groups) { if (list.length < 2) continue; const merged = mergeGeometries(list.map(x => x.g)); if (!merged) continue; const m = new THREE.Mesh(merged, mat); m.castShadow = list.some(x => x.o.castShadow); m.receiveShadow = true; for (const x of list) x.o.parent.remove(x.o); root.add(m); made.push({ mesh: m, from: list.map(x => x.o) }); }
  return made;
}


// fast ray caster for axis-aligned rays (±x, ±z) against static meshes at identity: triangles binned on a 2D grid
function axisCaster(meshes) {
  let nt = 0; for (const m of meshes) nt += m.geometry.index.count / 3;
  const T = new Float32Array(nt * 9); let k = 0;
  for (const m of meshes) { const p = m.geometry.attributes.position.array, ix = m.geometry.index.array; for (let i = 0; i < ix.length; i++) { const v = ix[i] * 3; T[k++] = p[v]; T[k++] = p[v + 1]; T[k++] = p[v + 2]; } }
  const grids = {}; const N = 64;
  function grid(axis) {
    if (grids[axis]) return grids[axis]; const ua = axis === 'z' ? 0 : 2; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < T.length; i += 3) { u0 = Math.min(u0, T[i + ua]); u1 = Math.max(u1, T[i + ua]); v0 = Math.min(v0, T[i + 1]); v1 = Math.max(v1, T[i + 1]); }
    const du = (u1 - u0) / N || 1, dv = (v1 - v0) / N || 1; const cells = Array.from({ length: N * N }, () => []);
    for (let t = 0; t < nt; t++) { const b = t * 9; const us = [T[b + ua], T[b + 3 + ua], T[b + 6 + ua]], vs = [T[b + 1], T[b + 4], T[b + 7]];
      const a0 = Math.max(0, Math.floor((Math.min(...us) - u0) / du)), a1 = Math.min(N - 1, Math.floor((Math.max(...us) - u0) / du)), c0 = Math.max(0, Math.floor((Math.min(...vs) - v0) / dv)), c1 = Math.min(N - 1, Math.floor((Math.max(...vs) - v0) / dv));
      for (let a = a0; a <= a1; a++) for (let c = c0; c <= c1; c++) cells[c * N + a].push(t); }
    return (grids[axis] = { ua, u0, v0, du, dv, cells });
  }
  return function (o, d) {
    const axis = Math.abs(d.z) > 0.5 ? 'z' : 'x'; const G = grid(axis); const u = axis === 'z' ? o.x : o.z; const a = Math.floor((u - G.u0) / G.du), c = Math.floor((o.y - G.v0) / G.dv); if (a < 0 || c < 0 || a >= N || c >= N) return null;
    let best = 1e9, bt = -1; const dx = d.x, dy = d.y, dz = d.z;
    for (const t of G.cells[c * N + a]) { const b = t * 9; const e1x = T[b + 3] - T[b], e1y = T[b + 4] - T[b + 1], e1z = T[b + 5] - T[b + 2], e2x = T[b + 6] - T[b], e2y = T[b + 7] - T[b + 1], e2z = T[b + 8] - T[b + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x; const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const inv = 1 / det;
      const sx = o.x - T[b], sy = o.y - T[b + 1], sz = o.z - T[b + 2]; const uu = (sx * px + sy * py + sz * pz) * inv; if (uu < 0 || uu > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x; const vv = (dx * qx + dy * qy + dz * qz) * inv; if (vv < 0 || uu + vv > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * inv; if (tt > 1e-5 && tt < best) { best = tt; bt = t; } }
    if (bt < 0) return null; const b = bt * 9;
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(T[b + 3] - T[b], T[b + 4] - T[b + 1], T[b + 5] - T[b + 2]), new THREE.Vector3(T[b + 6] - T[b], T[b + 7] - T[b + 1], T[b + 8] - T[b + 2])).normalize(); if (n.dot(d) > 0) n.negate();
    return { p: new THREE.Vector3(o.x + dx * best, o.y + dy * best, o.z + dz * best), n };
  };
}

// ------------------------------------------------------------------ lamp / grille / badge textures (canvas)
function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const LT = new Map();
function poly(x, pts, W, H) { x.beginPath(); pts.forEach((p, i) => { const px = p[0] * W, py = p[1] * H; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.closePath(); }
function lampTex(kind, aspect, flip, skew = 0) {
  const key = kind + '|' + aspect.toFixed(2) + '|' + flip + '|' + skew; if (LT.has(key)) return LT.get(key);
  const W = 256, H = Math.max(20, Math.min(256, Math.round(256 / aspect))); const c = cvs(W, H), e = cvs(W, H); const x = c.getContext('2d'), ex = e.getContext('2d');
  for (const k of [x, ex]) { if (flip) { k.translate(W, 0); k.scale(-1, 1); } k.lineJoin = 'round'; k.lineCap = 'round'; }
  const lens = (pts, c1, c2, bez = '#8f99a3') => { poly(x, pts, W, H); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fill(); x.lineWidth = Math.max(2, H * 0.06); x.strokeStyle = bez; x.stroke(); };
  const glow = (k, cx, cy, r, col) => { const g = k.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(0.55, col); g.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = g; k.beginPath(); k.arc(cx, cy, r, 0, Math.PI * 2); k.fill(); };
  const line = (k, pts, wd, col) => { k.beginPath(); pts.forEach((p, i) => i ? k.lineTo(p[0] * W, p[1] * H) : k.moveTo(p[0] * W, p[1] * H)); k.lineWidth = wd; k.strokeStyle = col; k.stroke(); };
  if (kind === 'headSlim') {
    const sk = skew ? 0.08 : 0; const pts = [[0.03, 0.8], [0.1, 0.26 + sk], [0.55, 0.12], [0.97, 0.06], [0.95, 0.5], [0.6, 0.8], [0.12, 0.94]];
    lens(pts, '#2a3038', '#0c0e11');
    poly(x, [[0.16, 0.72], [0.2, 0.42], [0.88, 0.24], [0.86, 0.5], [0.55, 0.72]], W, H); x.fillStyle = '#353c45'; x.fill();
    for (const [px, py] of [[0.36, 0.56], [0.62, 0.46]]) { const g = x.createRadialGradient(px * W, py * H, 0, px * W, py * H, H * 0.22); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#c7d2dc'); g.addColorStop(0.8, '#5b6570'); g.addColorStop(1, '#1b1e22'); x.fillStyle = g; x.beginPath(); x.arc(px * W, py * H, H * 0.22, 0, 7); x.fill(); glow(ex, px * W, py * H, H * 0.2, 'rgba(200,210,220,0.75)'); }
    const drl = [[0.12, 0.84], [0.15, 0.34], [0.55, 0.2], [0.92, 0.14]]; line(x, drl, H * 0.075, '#f4f8ff'); line(ex, drl, H * 0.09, '#ffffff');
  } else if (kind === 'headSquare') {
    const pts = [[0.03, 0.1], [0.97, 0.06], [0.97, 0.9], [0.03, 0.94]]; lens(pts, '#262b31', '#0e1013', '#aab3bc');
    for (const px of [0.3, 0.66]) { x.fillStyle = '#3a414a'; x.fillRect((px - 0.15) * W, 0.22 * H, 0.3 * W, 0.6 * H); const g = x.createRadialGradient(px * W, 0.52 * H, 0, px * W, 0.52 * H, H * 0.3); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#b9c3cc'); g.addColorStop(1, '#2a2f35'); x.fillStyle = g; x.beginPath(); x.arc(px * W, 0.52 * H, H * 0.27, 0, 7); x.fill(); glow(ex, px * W, 0.52 * H, H * 0.26, 'rgba(210,220,230,0.8)'); }
    const drl = [[0.06, 0.16], [0.94, 0.12], [0.94, 0.86]]; line(x, drl, H * 0.07, '#f4f8ff'); line(ex, drl, H * 0.08, '#fff');
  } else if (kind === 'headRound') {
    for (const [px, r] of [[0.27, 0.42], [0.73, 0.37]]) { const cx = px * W, cy = H / 2, R = r * H; x.fillStyle = '#c9cfd5'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.fillStyle = '#5c646d'; x.beginPath(); x.arc(cx, cy, R * 0.84, 0, 7); x.fill(); const g = x.createRadialGradient(cx - R * 0.2, cy - R * 0.2, 0, cx, cy, R * 0.8); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#dfe6ec'); g.addColorStop(1, '#6e7881'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 0.78, 0, 7); x.fill(); glow(ex, cx, cy, R * 0.8, 'rgba(255,244,225,0.9)'); }
  } else if (kind === 'headRound1') {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.47; x.fillStyle = '#dfe4e8'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.fillStyle = '#6b737c'; x.beginPath(); x.arc(cx, cy, R * 0.86, 0, 7); x.fill();
    const g = x.createRadialGradient(cx - R * 0.25, cy - R * 0.25, 0, cx, cy, R * 0.82); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#e6ecf1'); g.addColorStop(1, '#7c8690'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 0.8, 0, 7); x.fill();
    x.strokeStyle = 'rgba(120,130,140,.5)'; x.lineWidth = 2; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(cx + i * R * 0.22, cy - R * 0.7); x.lineTo(cx + i * R * 0.22, cy + R * 0.7); x.stroke(); }
    glow(ex, cx, cy, R * 0.8, 'rgba(255,244,225,0.95)');
  } else if (kind === 'tailRound') {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.46; x.fillStyle = '#c9ced3'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); const g = x.createRadialGradient(cx, cy, 0, cx, cy, R * 0.85); g.addColorStop(0, '#ff6a6a'); g.addColorStop(1, '#6a0710'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 0.84, 0, 7); x.fill(); glow(ex, cx, cy, R * 0.8, 'rgba(255,30,30,0.9)');
  } else if (kind === 'headBar') {
    x.fillStyle = '#0c0e11'; x.beginPath(); x.roundRect(2, H * 0.2, W - 4, H * 0.6, H * 0.3); x.fill();
    line(x, [[0.02, 0.5], [0.98, 0.5]], H * 0.28, '#f2f7ff'); line(ex, [[0.02, 0.5], [0.98, 0.5]], H * 0.34, '#fff');
  } else if (kind === 'tailSlim') {
    const pts = [[0.03, 0.2], [0.97, 0.08], [0.94, 0.6], [0.5, 0.86], [0.06, 0.9]]; lens(pts, '#6a0710', '#2a0306', '#3a0a0e');
    poly(ex, pts, W, H); ex.fillStyle = 'rgba(255,30,30,0.28)'; ex.fill();
    const led = [[0.08, 0.6], [0.1, 0.28], [0.9, 0.18], [0.88, 0.5]]; line(x, led, H * 0.09, '#ff5a5a'); line(ex, led, H * 0.11, '#ff2020');
  } else if (kind === 'tailWide') {
    const pts = [[0.02, 0.1], [0.98, 0.1], [0.98, 0.9], [0.02, 0.9]]; lens(pts, '#6a0710', '#2a0306', st2('#3a0a0e'));
    poly(ex, pts, W, H); ex.fillStyle = 'rgba(255,30,30,0.3)'; ex.fill();
    for (const yy of [0.3, 0.5, 0.7]) { line(x, [[0.08, yy], [0.92, yy]], H * 0.07, '#ff6060'); line(ex, [[0.08, yy], [0.92, yy]], H * 0.09, '#ff2020'); }
  } else if (kind === 'tailVert') {
    const pts = [[0.08, 0.03], [0.92, 0.03], [0.92, 0.97], [0.08, 0.97]]; lens(pts, '#6a0710', '#2a0306', '#3a0a0e');
    poly(ex, pts, W, H); ex.fillStyle = 'rgba(255,30,30,0.3)'; ex.fill();
    for (let i = 0; i < 6; i++) { const yy = 0.1 + i * 0.15; line(x, [[0.25, yy], [0.75, yy]], H * 0.03, '#ff6060'); line(ex, [[0.25, yy], [0.75, yy]], H * 0.04, '#ff2020'); }
  } else if (kind === 'tailBar') {
    x.fillStyle = '#2a0306'; x.beginPath(); x.roundRect(2, H * 0.15, W - 4, H * 0.7, H * 0.3); x.fill();
    line(x, [[0.01, 0.5], [0.99, 0.5]], H * 0.3, '#ff4a4a'); line(ex, [[0.01, 0.5], [0.99, 0.5]], H * 0.4, '#ff1a1a');
  } else if (kind === 'rev') {
    x.fillStyle = '#d8dde2'; x.beginPath(); x.roundRect(2, 2, W - 4, H - 4, H * 0.3); x.fill(); ex.fillStyle = '#fff'; ex.beginPath(); ex.roundRect(6, 6, W - 12, H - 12, H * 0.3); ex.fill();
  }
  const r = { map: ctex(c), em: ctex(e) }; LT.set(key, r); return r;
}
function st2(c) { return c; }
function grilleTex(kind, aspect, flip) {
  const key = 'g' + kind + aspect.toFixed(2) + flip; if (LT.has(key)) return LT.get(key);
  const W = 512, H = Math.max(32, Math.min(512, Math.round(512 / aspect))); const c = cvs(W, H); const x = c.getContext('2d'); if (flip) { x.translate(W, 0); x.scale(-1, 1); }
  const hex = () => { x.save(); x.clip(); x.fillStyle = '#060607'; x.fillRect(0, 0, W, H); x.strokeStyle = '#3b3d41'; x.lineWidth = 2.2; const s = 9; for (let j = -1; j < H / (s * 1.6) + 1; j++) for (let i = -1; i < W / (s * 1.75) + 1; i++) { const cx = i * s * 1.75 + (j % 2) * s * 0.87, cy = j * s * 1.5; x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; x.lineTo(cx + s * Math.cos(a), cy + s * Math.sin(a)); } x.closePath(); x.stroke(); } x.restore(); };
  const chrome = (wd) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f4f6f8'); g.addColorStop(0.5, '#8a929a'); g.addColorStop(1, '#e2e6ea'); x.strokeStyle = g; x.lineWidth = wd; x.stroke(); };
  const rr = (m, r) => { x.beginPath(); x.roundRect(m, m, W - 2 * m, H - 2 * m, r); };
  if (kind === 'wide') { x.beginPath(); x.moveTo(W * 0.06, H * 0.08); x.lineTo(W * 0.94, H * 0.08); x.lineTo(W * 0.99, H * 0.92); x.lineTo(W * 0.01, H * 0.92); x.closePath(); hex(); x.beginPath(); x.moveTo(W * 0.06, H * 0.08); x.lineTo(W * 0.94, H * 0.08); x.lineTo(W * 0.99, H * 0.92); x.lineTo(W * 0.01, H * 0.92); x.closePath(); x.strokeStyle = '#151618'; x.lineWidth = 6; x.stroke(); }
  else if (kind === 'intake') { x.beginPath(); x.moveTo(W * 0.04, H * 0.15); x.lineTo(W * 0.96, H * 0.05); x.lineTo(W * 0.9, H * 0.92); x.lineTo(W * 0.1, H * 0.95); x.closePath(); hex(); }
  else if (kind === 'kidney') { rr(10, H * 0.32); x.fillStyle = '#050506'; x.fill(); x.save(); x.clip(); for (let i = 1; i < 9; i++) { const xx = i * W / 9; const g = x.createLinearGradient(xx - 6, 0, xx + 6, 0); g.addColorStop(0, '#666'); g.addColorStop(0.5, '#f2f4f6'); g.addColorStop(1, '#555'); x.fillStyle = g; x.fillRect(xx - 7, 0, 14, H); } x.restore(); rr(10, H * 0.32); chrome(18); }
  else if (kind === 'big' || kind === 'truck') { rr(8, H * 0.12); hex(); x.save(); rr(8, H * 0.12); x.clip(); const bars = kind === 'truck' ? 3 : 4; for (let i = 1; i <= bars; i++) { const yy = i * H / (bars + 1); const g = x.createLinearGradient(0, yy - 10, 0, yy + 10); g.addColorStop(0, '#5f666d'); g.addColorStop(0.5, '#f4f6f8'); g.addColorStop(1, '#4e555b'); x.fillStyle = g; x.fillRect(0, yy - (kind === 'truck' ? 16 : 8), W, kind === 'truck' ? 32 : 16); } x.restore(); rr(8, H * 0.12); chrome(kind === 'truck' ? 28 : 16); }
  else if (kind === 'muscle') { rr(6, H * 0.2); hex(); rr(6, H * 0.2); chrome(12); x.fillStyle = '#c9ced3'; x.fillRect(W / 2 - 6, 6, 12, H - 12); }
  const r = { map: ctex(c) }; LT.set(key, r); return r;
}
function badgeTex(letter) {
  const key = 'b' + letter; if (LT.has(key)) return LT.get(key);
  const c = cvs(128, 128); const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 128, 128); g.addColorStop(0, '#f6f7f8'); g.addColorStop(0.5, '#8d959c'); g.addColorStop(1, '#e8ebee');
  x.fillStyle = g; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.fillStyle = '#121418'; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.fill();
  x.fillStyle = g; x.font = 'bold 54px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(letter, 64, 68);
  const r = { map: ctex(c) }; LT.set(key, r); return r;
}

// paint: metallic flake under the clear coat, and the shut lines of doors, bonnet and boot (drawn in the shader, so they follow crash dents)
function paintDetail(mat, o) {
  const U = { uSZ: { value: new THREE.Vector4(o.zA, o.zB, o.zC, o.zCowl) }, uS2: { value: new THREE.Vector4(o.zTrunk, o.xHood, o.ySill, o.zFront) }, uS3: { value: new THREE.Vector2(o.zRear, o.flake) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vObjP; varying vec3 vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vObjP = position; vObjN = normal;');
    sh.fragmentShader = 'uniform vec4 uSZ; uniform vec4 uS2; uniform vec2 uS3; varying vec3 vObjP; varying vec3 vObjN;\nfloat seamL(float d, float px) { return 1.0 - smoothstep(0.0028, 0.0028 + px * 1.5, abs(d)); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  float seamM = 0.0; float pxw = length(fwidth(vObjP)) + 1e-5;
  { vec3 n = normalize(vObjN); float side = smoothstep(0.4, 0.72, abs(n.x)), top = smoothstep(0.3, 0.65, n.y); float m = 0.0; float ax = abs(vObjP.x);
    if (vObjP.y > uS2.z) { m = max(m, seamL(vObjP.z - uSZ.x, pxw) * side); m = max(m, seamL(vObjP.z - uSZ.y, pxw) * side); m = max(m, seamL(vObjP.z - uSZ.z, pxw) * side); }
    if (vObjP.z > uSZ.w && vObjP.z < uS2.w) m = max(m, seamL(ax - uS2.y, pxw) * top);
    if (ax < uS2.y) { m = max(m, seamL(vObjP.z - uSZ.w, pxw) * top); m = max(m, seamL(vObjP.z - uS2.x, pxw) * top); }
    if (vObjP.z < uS2.x && vObjP.z > uS3.x) m = max(m, seamL(ax - uS2.y, pxw) * top);
    seamM = m * clamp(0.009 / pxw, 0.0, 1.0); diffuseColor.rgb *= 1.0 - 0.78 * seamM; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 fc = floor(vObjP * 700.0); float h = fract(sin(dot(fc, vec3(12.9898, 78.233, 37.719))) * 43758.5453); vec3 fd = vec3(fract(h * 13.1), fract(h * 71.7), fract(h * 37.3)) - 0.5;
    normal = normalize(normal + fd * 0.55 * uS3.y * clamp(1.0 - pxw * 260.0, 0.0, 1.0)); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  #ifdef USE_CLEARCOAT\n  material.clearcoat *= 1.0 - seamM;\n  #endif');
  };
  mat.customProgramCacheKey = () => 'paintDetail';
}
// tyre: u = around the wheel, v = across the profile (0..0.32 sidewall, .32-.44 shoulder, .44-.56 tread, .56-.68 shoulder, .68-1 sidewall)
function tyreTex() {
  const W = 2048, H = 512; const c = cvs(W, H); const x = c.getContext('2d'); const Y = (v) => (1 - v) * H;
  x.fillStyle = '#1e1e20'; x.fillRect(0, 0, W, H);
  // sidewalls: fine moulding rings and raised lettering (one side mirrored so it reads from either side of the car)
  for (const [v0, v1] of [[0, 0.32], [0.68, 1]]) { for (let k = 0; k < 7; k++) { const v = v0 + (v1 - v0) * (0.08 + k * 0.13); x.fillStyle = k % 2 ? '#232326' : '#1a1a1c'; x.fillRect(0, Y(v) - 2, W, 3); } }
  const label = (v, flip) => { x.save(); x.font = '700 46px Arial, sans-serif'; x.fillStyle = '#4a4a4f'; x.textBaseline = 'middle'; const words = ['ALL DRIVE', 'P ZERO SPORT', '245/40 ZR19  96Y', 'TUBELESS · RADIAL'];
    for (let rep = 0; rep < 2; rep++) { let u = rep * W / 2 + 40; for (const w of words) { const tw = x.measureText(w).width; x.save(); x.translate(u + tw / 2, Y(v)); if (flip) x.scale(-1, 1); x.fillText(w, -tw / 2, 0); x.restore(); u += tw + 70; } } x.restore(); };
  label(0.17, false); label(0.83, true);
  // shoulders: lateral blocks
  for (const [v0, v1] of [[0.32, 0.44], [0.56, 0.68]]) for (let u = 0; u < W; u += 24) { x.fillStyle = '#0c0c0d'; x.fillRect(u, Y(v1), 7, (v1 - v0) * H); }
  // tread: three circumferential grooves and angled sipes
  x.fillStyle = '#262628'; x.fillRect(0, Y(0.56), W, 0.12 * H); x.fillStyle = '#0a0a0b'; for (const v of [0.47, 0.5, 0.53]) x.fillRect(0, Y(v) - 3, W, 6);
  x.strokeStyle = '#111113'; x.lineWidth = 3; for (let u = 0; u < W; u += 18) { x.beginPath(); x.moveTo(u, Y(0.555)); x.lineTo(u + 8, Y(0.535)); x.moveTo(u + 4, Y(0.465)); x.lineTo(u + 12, Y(0.445)); x.stroke(); }
  const t = ctex(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
export function makeWheel(spec, rimMat, calMat, lod) {
  const S = spec.shape, st = spec.style; const R = S.wr, w = S.ww; const rimR = R * (st.rimFrac ?? (spec.id === 'pickup' ? 0.62 : 0.72)); const M = shared();
  const spin = new THREE.Group();
  // tire lathe (axis Y), then rotate to X
  const prof = []; const sw = w / 2; const sh = (R - rimR);
  prof.push(new THREE.Vector2(rimR * 0.99, -sw * 0.86));
  for (let i = 0; i <= 6; i++) { const a = i / 6; prof.push(new THREE.Vector2(rimR + sh * (0.15 + 0.6 * a), -sw * (0.9 + 0.12 * Math.sin(a * Math.PI)))); }
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; prof.push(new THREE.Vector2(R - sh * 0.22 * (1 - Math.sin(a)), -sw * 0.98 + sw * 0.2 * (1 - Math.cos(a)))); }
  const half = prof.slice(); for (let i = half.length - 1; i >= 0; i--) prof.push(new THREE.Vector2(half[i].x, -half[i].y));
  const tg = new THREE.LatheGeometry(prof, lod ? 18 : 40); tg.rotateZ(Math.PI / 2);
  { const np = prof.length, hp = np / 2; const vmap = (j) => j < 8 ? j / 7 * 0.32 : j < hp ? 0.32 + (j - 7) / (hp - 8) * 0.12 : j < np - 8 ? 0.56 + (j - hp) / (hp - 8) * 0.12 : 0.68 + (j - (np - 8)) / 7 * 0.32;
    const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) { const j = Math.round(uv.getY(i) * (np - 1)); uv.setXY(i, uv.getX(i), vmap(j)); } }
  let tgeo = tg;
  if (st.lugs) { const lg = [tg]; const N = lod ? 18 : 30; for (let i = 0; i < N; i++) for (const side of [-1, 1]) { const b = new THREE.BoxGeometry(w * 0.42, 0.07, 0.15); b.translate(side * w * 0.24, R + 0.015, 0); b.rotateX((i + (side > 0 ? 0.5 : 0)) / N * Math.PI * 2); lg.push(b); } tgeo = mergeAll(lg); }
  const tire = new THREE.Mesh(tgeo, st.lugs ? M.tire : M.tireTex); tire.castShadow = true; spin.add(tire);
  if (st.whitewall) { const ww2 = new THREE.Mesh(new THREE.RingGeometry(rimR * 1.08, rimR + (R - rimR) * 0.62, lod ? 16 : 40), new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.7 })); ww2.rotation.y = Math.PI / 2; ww2.position.x = w * 0.5 + 0.004; spin.add(ww2); }
  // rim barrel + lip
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, w * 0.86, lod ? 16 : 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.9, roughness: 0.4, side: THREE.DoubleSide })); barrel.rotation.z = Math.PI / 2; spin.add(barrel);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.012, 6, lod ? 16 : 40), rimMat); lip.rotation.y = Math.PI / 2; lip.position.x = w * 0.43; spin.add(lip);
  // face
  const face = []; const fx = w * 0.36; const hubR = rimR * 0.2;
  const spoke = (a0, wIn, wOut, rIn, rOut, depth = 0.035, curve = 0) => { const s = new THREE.Shape(); s.moveTo(rIn, -wIn / 2); s.lineTo(rOut, -wOut / 2); s.lineTo(rOut, wOut / 2); s.lineTo(rIn, wIn / 2); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: !lod, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }); g.rotateY(Math.PI / 2); g.rotateX(a0); if (curve) g.rotateX(curve); g.translate(fx - depth, 0, 0); return g; };
  const design = st.rim;
  if (design === '5') for (let i = 0; i < 5; i++) face.push(spoke(i * Math.PI * 2 / 5, 0.07, 0.13, hubR * 0.8, rimR * 0.98, 0.045));
  else if (design === '10') for (let i = 0; i < 10; i++) face.push(spoke(i * Math.PI / 5 + (i % 2 ? 0.08 : -0.08), 0.035, 0.05, hubR * 0.8, rimR * 0.98, 0.035));
  else if (design === 'multi') for (let i = 0; i < 15; i++) face.push(spoke(i * Math.PI * 2 / 15, 0.025, 0.035, hubR * 0.9, rimR * 0.98, 0.03));
  else if (design === 'y') for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; face.push(spoke(a, 0.06, 0.05, hubR * 0.8, rimR * 0.55, 0.04)); face.push(spoke(a + 0.17, 0.035, 0.045, rimR * 0.5, rimR * 0.98, 0.035)); face.push(spoke(a - 0.17, 0.035, 0.045, rimR * 0.5, rimR * 0.98, 0.035)); }
  else if (design === 'aero' || design === 'steel') {
    const s = new THREE.Shape(); s.absarc(0, 0, rimR * 0.99, 0, Math.PI * 2, false);
    const nh = design === 'aero' ? 5 : 6;
    for (let i = 0; i < nh; i++) { const a = i * Math.PI * 2 / nh; const hpth = new THREE.Path(); if (design === 'aero') { hpth.absarc(0, 0, rimR * 0.85, a, a + 0.55, false); hpth.absarc(0, 0, rimR * 0.62, a + 0.75, a + 0.2, true); } else { hpth.absarc(Math.cos(a) * rimR * 0.6, Math.sin(a) * rimR * 0.6, rimR * 0.13, 0, Math.PI * 2, true); } s.holes.push(hpth); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: !lod, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: lod ? 10 : 24 }); g.rotateY(Math.PI / 2); g.translate(fx - 0.03, 0, 0); face.push(g);
  }
  else if (design === 'dish' || design === 'bus' || design === 'beadlock') {
    if (design === 'dish') { const pr = []; for (let i = 0; i <= 10; i++) { const a = i / 10; pr.push(new THREE.Vector2(rimR * 0.97 * (1 - a), 0.012 + Math.sin(a * Math.PI / 2) * 0.05)); } const lg = new THREE.LatheGeometry(pr.reverse(), lod ? 16 : 36); lg.rotateZ(-Math.PI / 2); lg.translate(fx - 0.03, 0, 0); face.push(lg); }
    else { const sh = new THREE.Shape(); sh.absarc(0, 0, rimR * 0.99, 0, Math.PI * 2, false); const nh = design === 'bus' ? 10 : 8; for (let i = 0; i < nh; i++) { const a = i * Math.PI * 2 / nh; const hp = new THREE.Path(); if (design === 'bus') hp.absarc(Math.cos(a) * rimR * 0.62, Math.sin(a) * rimR * 0.62, rimR * 0.1, 0, Math.PI * 2, true); else { hp.moveTo(Math.cos(a - 0.22) * rimR * 0.4, Math.sin(a - 0.22) * rimR * 0.4); hp.lineTo(Math.cos(a - 0.3) * rimR * 0.8, Math.sin(a - 0.3) * rimR * 0.8); hp.lineTo(Math.cos(a + 0.3) * rimR * 0.8, Math.sin(a + 0.3) * rimR * 0.8); hp.lineTo(Math.cos(a + 0.22) * rimR * 0.4, Math.sin(a + 0.22) * rimR * 0.4); } sh.holes.push(hp); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: !lod, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: lod ? 10 : 28 }); g.rotateY(Math.PI / 2); g.translate(fx - 0.035, 0, 0); face.push(g);
      if (design === 'beadlock' && !lod) { for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; const b = new THREE.CylinderGeometry(0.018, 0.018, 0.03, 6); b.rotateZ(Math.PI / 2); b.translate(fx + 0.02, Math.cos(a) * rimR * 0.93, Math.sin(a) * rimR * 0.93); face.push(b); } const ring = new THREE.TorusGeometry(rimR * 0.93, 0.03, 6, 48); ring.rotateY(Math.PI / 2); ring.translate(fx + 0.005, 0, 0); face.push(ring); } }
  } else if (design === 'formula') { for (let i = 0; i < 10; i++) face.push(spoke(i * Math.PI / 5, 0.03, 0.045, hubR * 0.9, rimR * 0.98, 0.03)); }
  if (face.length) { const m = new THREE.Mesh(mergeAll(face), rimMat); m.castShadow = true; spin.add(m); }
  if (design === 'dish') { const tr = new THREE.Mesh(new THREE.TorusGeometry(rimR * 0.9, 0.012, 6, lod ? 16 : 40), M.chrome); tr.rotation.y = Math.PI / 2; tr.position.x = fx + 0.01; spin.add(tr); }
  if (design === 'formula') { const nut = new THREE.Mesh(new THREE.CylinderGeometry(hubR * 0.7, hubR * 0.7, 0.06, 6), new THREE.MeshStandardMaterial({ color: 0xff3020, metalness: 0.6, roughness: 0.3 })); nut.rotation.z = Math.PI / 2; nut.position.x = fx + 0.02; spin.add(nut); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(hubR, hubR * 1.1, 0.05, 20), rimMat); hub.rotation.z = Math.PI / 2; hub.position.x = fx - 0.01; spin.add(hub);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(hubR * 0.6, 20), M.gloss); cap.rotation.y = Math.PI / 2; cap.position.x = fx + 0.016; spin.add(cap);
  if (!lod) { const nuts = []; for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; const n = new THREE.CylinderGeometry(0.011, 0.011, 0.03, 6); n.rotateZ(Math.PI / 2); n.translate(fx + 0.01, Math.cos(a) * hubR * 0.72, Math.sin(a) * hubR * 0.72); nuts.push(n); } spin.add(new THREE.Mesh(mergeGeometries(nuts), M.chrome)); }
  // brake disc (spins)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.84, rimR * 0.84, 0.03, lod ? 16 : 36), M.disc); disc.rotation.z = Math.PI / 2; disc.position.x = fx - 0.09; spin.add(disc);
  // caliper (static, sits at the rear-top of disc)
  const cal = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.2), calMat); cal.position.set(fx - 0.085, rimR * 0.62, -rimR * 0.3); cal.rotation.x = -0.45;
  return { spin, cal };
}

// ------------------------------------------------------------------ interior
export function canvasScreen(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, ctx: c.getContext('2d'), tex: t }; }

const SOFT = new Map(); function softBox(w, h, d, r, puff = 0) { // a padded box: rounded edges and a slightly domed face (seat cushions, backrests, headrests)
  const key = [w, h, d, r, puff].map(v => v.toFixed(3)).join('|'); let g = SOFT.get(key); if (g) return g; g = new THREE.BoxGeometry(w, h, d, 6, 6, 6); const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(); const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz)); const n = v.clone().sub(c); if (n.lengthSq() > 1e-12) v.copy(c).addScaledVector(n.normalize(), r); if (puff) { const fx = 1 - (v.x / (w / 2)) ** 2, fy = 1 - (v.y / (h / 2)) ** 2; if (v.z > 0) v.z += puff * Math.max(0, fx) * Math.max(0, fy); } p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); SOFT.set(key, g); return g; }
function buildInterior(spec, k) {
  const { zOf, shoulder, cabH, C, S } = k; const I = spec.inter; const L2 = S.L / 2; const M = shared(); const g = new THREE.Group();
  const tm = (C.r1 + C.f1) / 2; const shm = shoulder(tm, C.base); const xi = shm.x - 0.07; const belt = shm.y;
  const zWs = zOf(C.f0), shWs = shoulder(C.f0 - 0.01, C.base); const yWs = shWs.y;
  const roofY = shm.y + cabH(tm); const zTop = zOf(C.f1);
  const leather = new THREE.MeshStandardMaterial({ map: TEX.leather(I.leather, I.stitch), roughness: 0.62, metalness: 0 });
  const trim = I.trim === 'carbon' ? new THREE.MeshStandardMaterial({ map: TEX.carbon(), roughness: 0.2, metalness: 0.4 })
    : I.trim === 'wood' ? new THREE.MeshStandardMaterial({ color: 0x6b3d1f, roughness: 0.25, metalness: 0.1 })
      : I.trim === 'white' ? new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.3 })
        : new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.9, map: TEX.brushed() });
  const accent = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: I.accent, emissiveIntensity: 0.5 });
  const floorY = S.clear + 0.1;
  // eye
  let eyeY = roofY - 0.17; let eyeZ = zTop - 0.44; /* sit a little forward: more windscreen, less headliner */ const drvX = xi * 0.5;
  let seatY = Math.max(floorY + 0.12, eyeY - 0.8); eyeY = Math.min(eyeY, seatY + 0.82);
  const seatZ = eyeZ - 0.12;
  // floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(xi * 2, zWs - zOf(C.r0) + 0.2), M.carpet); floor.rotation.x = -Math.PI / 2; floor.position.set(0, floorY, (zWs + zOf(C.r0)) / 2); g.add(floor);
  // dashboard profile extruded across width
  const ds = new THREE.Shape(); const dz0 = zWs + 0.05, dTop = yWs - 0.015, depth = clamp(dz0 - (eyeZ + 0.62), 0.5, 1.05);
  ds.moveTo(dz0, dTop); ds.quadraticCurveTo(dz0 - depth * 0.6, dTop + 0.07, dz0 - depth, dTop + 0.02); ds.quadraticCurveTo(dz0 - depth - 0.07, dTop - 0.03, dz0 - depth - 0.02, dTop - 0.12);
  ds.lineTo(dz0 - depth + 0.08, dTop - 0.34); ds.quadraticCurveTo(dz0 - depth + 0.22, floorY + 0.05, dz0 - 0.2, floorY); ds.lineTo(dz0 + 0.05, floorY); ds.lineTo(dz0 + 0.05, dTop);
  const dg = new THREE.ExtrudeGeometry(ds, { depth: xi * 2, bevelEnabled: false, curveSegments: 10 }); dg.rotateY(-Math.PI / 2); dg.translate(xi, 0, 0);
  // after rotateY(-PI/2): shape.x -> -z... fix orientation: we want shape.x -> +z
  dg.computeVertexNormals();
  const dash = new THREE.Mesh(dg, M.dash); dash.receiveShadow = true; g.add(dash);
  // trim band
  const band = new THREE.Mesh(new THREE.BoxGeometry(xi * 2, 0.05, 0.02), trim); band.position.set(0, dTop - 0.1, dz0 - depth - 0.03); g.add(band);
  const amb = new THREE.Mesh(new THREE.BoxGeometry(xi * 2 - 0.1, 0.006, 0.006), accent); amb.position.set(0, dTop - 0.13, dz0 - depth - 0.045); g.add(amb);
  // vents
  for (const vx of [-xi * 0.75, -0.12, 0.12, xi * 0.75]) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.02), M.gloss); v.position.set(vx, dTop - 0.05, dz0 - depth - 0.035); g.add(v); for (let i = 0; i < 4; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.004, 0.012), M.chrome); sl.position.set(vx, dTop - 0.07 + i * 0.013, dz0 - depth - 0.045); g.add(sl); } }
  // cluster screen
  const cl = canvasScreen(512, 200); const cmat = new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false });
  const clm = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.125), cmat); clm.position.set(drvX, dTop + 0.075, dz0 - depth + 0.1); clm.rotation.set(0.25, Math.PI, 0); g.add(clm);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 16, 1, true, -Math.PI / 2, Math.PI), M.dash); hood.rotation.set(0, 0, Math.PI / 2); hood.scale.set(1, 1, 0.35); hood.position.set(drvX, dTop + 0.07, dz0 - depth + 0.16); g.add(hood);
  // center screen
  const big = I.trim === 'white'; const sc = canvasScreen(big ? 512 : 448, big ? 340 : 256); const smat = new THREE.MeshBasicMaterial({ map: sc.tex, toneMapped: false });
  const sw = big ? 0.34 : 0.24, shh = big ? 0.225 : 0.14;
  const scm = new THREE.Mesh(new THREE.PlaneGeometry(sw, shh), smat); scm.position.set(0, dTop + (big ? 0.15 : 0.0), dz0 - depth - (big ? -0.02 : 0.05)); scm.rotation.set(0.12, Math.PI, 0); g.add(scm);
  const bez = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.02, shh + 0.02, 0.015), M.gloss); bez.position.copy(scm.position); bez.position.z += 0.009; bez.rotation.copy(scm.rotation); g.add(bez);
  // console
  const conH = (spec.inter.seats === 2 ? 0.36 : 0.28); const conLen = Math.max(0.5, (dz0 - depth) - (seatZ - 0.3));
  const con = new THREE.Mesh(new THREE.BoxGeometry(0.26, conH, conLen), M.dash); con.position.set(0, floorY + conH / 2, dz0 - depth - conLen / 2 + 0.1); g.add(con);
  const ct = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, conLen - 0.05), trim); ct.position.set(0, floorY + conH + 0.006, con.position.z); g.add(ct);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), M.chrome); knob.position.set(0, floorY + conH + 0.08, con.position.z + 0.08); g.add(knob);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.08, 8), M.darkChrome); stick.position.set(0, floorY + conH + 0.04, con.position.z + 0.08); g.add(stick);
  // steering wheel
  const sw0 = new THREE.Group(); sw0.position.set(drvX, eyeY - 0.36, eyeZ + 0.5); sw0.rotation.x = 0.38; g.add(sw0);
  const steer = new THREE.Group(); sw0.add(steer);
  const rimG = new THREE.TorusGeometry(0.18, 0.018, 12, 48); if (spec.inter.seats === 2) { const p = rimG.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.14) p.setY(i, -0.14 + (p.getY(i) + 0.14) * 0.3); rimG.computeVertexNormals(); }
  steer.add(new THREE.Mesh(rimG, leather));
  for (const a of [0, Math.PI, -Math.PI / 2]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.028, 0.012), M.dash); sp.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, -0.012); sp.rotation.z = a; steer.add(sp); }
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.04, 24), M.dash); pad.rotation.x = Math.PI / 2; pad.position.z = -0.02; steer.add(pad);
  const emb = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), trim); emb.position.z = 0.002; emb.rotation.y = Math.PI; emb.position.z = 0.001; steer.add(emb);
  const red = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.02), new THREE.MeshStandardMaterial({ color: I.accent })); red.position.set(0, 0.18, 0); steer.add(red);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 12), M.dash); col.rotation.x = Math.PI / 2; col.position.z = 0.17; sw0.add(col);
  for (const s of [1, -1]) { const pd = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.008), trim); pd.position.set(s * 0.13, 0.02, 0.05); sw0.add(pd); }
  // seats
  const seat = (x, z, sporty) => {
    const s = new THREE.Group(); s.position.set(x, seatY, z);
    const cush = new THREE.Mesh(softBox(0.48, 0.12, 0.5, 0.045), leather); cush.position.y = -0.04; s.add(cush); const ci = new THREE.Mesh(softBox(0.3, 0.05, 0.42, 0.02), leather); ci.position.set(0, 0.025, 0.02); s.add(ci); // padded centre insert
    const back = new THREE.Group(); back.position.set(0, 0, -0.23); back.rotation.x = -0.32; s.add(back);
    const bb = new THREE.Mesh(softBox(0.48, 0.66, 0.12, 0.05, 0.025), leather); bb.position.y = 0.33; back.add(bb); const bi = new THREE.Mesh(softBox(0.3, 0.48, 0.05, 0.022, 0.012), leather); bi.position.set(0, 0.32, 0.055); back.add(bi);
    if (sporty) for (const k of [1, -1]) { const bol = new THREE.Mesh(softBox(0.08, 0.5, 0.16, 0.035), leather); bol.position.set(k * 0.24, 0.28, 0.03); bol.rotation.y = k * 0.3; back.add(bol); const cb = new THREE.Mesh(softBox(0.08, 0.1, 0.46, 0.035), leather); cb.position.set(k * 0.24, 0.02, 0.23); s.add(cb); }
    const hr = new THREE.Mesh(softBox(0.26, 0.17, 0.1, 0.045, 0.012), leather); hr.position.y = 0.78; back.add(hr); for (const px of [-0.07, 0.07]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 8), M.chrome); post.position.set(px, 0.67, -0.005); back.add(post); } // headrest on two chrome posts
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, Math.max(0.02, seatY - floorY - 0.1), 0.42), M.dash); base.position.y = -(seatY - floorY) / 2 - 0.05; s.add(base);
    g.add(s);
  };
  const sporty = I.seats === 2 || spec.id === 'hatch';
  seat(drvX, seatZ, sporty); seat(-drvX, seatZ, sporty);
  if (I.seats > 2) { const rz = seatZ - 0.9; const rb = new THREE.Mesh(softBox(xi * 1.8, 0.14, 0.5, 0.05), leather); rb.position.set(0, seatY - 0.02, rz); g.add(rb); const rbb = new THREE.Mesh(softBox(xi * 1.8, 0.6, 0.14, 0.05, 0.02), leather); rbb.position.set(0, seatY + 0.3, rz - 0.26); rbb.rotation.x = -0.25; g.add(rbb); }
  else { const tw = (seatZ - 0.5 + L2) / (2 * L2); const wh = shoulder(tw, C.base).y + cabH(tw) - floorY - 0.06; const wall = new THREE.Mesh(new THREE.PlaneGeometry(xi * 2, wh), M.dash); wall.position.set(0, floorY + wh / 2, seatZ - 0.5); g.add(wall); }
  // door cards
  for (const s of [1, -1]) {
    const zFront = zOf(C.f1 + (C.f0 - C.f1) * 0.35); const bl = Math.min(belt, shoulder(C.f1 + (C.f0 - C.f1) * 0.35, C.base).y) - 0.03; const dl = Math.max(0.6, zFront - (seatZ - 0.55)); const zc = zFront - dl / 2;
    const dc = new THREE.Mesh(new THREE.PlaneGeometry(dl, bl - floorY), leather); dc.rotation.y = -s * Math.PI / 2; dc.position.set(s * (xi + 0.02), (bl + floorY) / 2, zc); g.add(dc);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, dl), M.dash); top.position.set(s * (xi + 0.0), bl - 0.015, zc); g.add(top);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.4), leather); arm.position.set(s * (xi - 0.02), bl - 0.2, seatZ + 0.15); g.add(arm);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.1), M.chrome); hd.position.set(s * (xi - 0.0), bl - 0.1, seatZ + 0.45); g.add(hd);
    const tr = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.025, dl * 0.8), trim); tr.position.set(s * (xi + 0.008), bl - 0.06, zc); g.add(tr);
    const amb2 = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, dl * 0.75), accent); amb2.position.set(s * (xi + 0.005), bl - 0.08, zc); g.add(amb2);
    const spk = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), M.trim); spk.position.set(s * (xi + 0.005), floorY + 0.18, zFront - 0.2); spk.rotation.y = -s * Math.PI / 2; g.add(spk);
  }
  // rear-view mirror
  const rv = new THREE.Group(); const rvm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.03), M.dash); rv.add(rvm);
  const rvGlassMat = new THREE.MeshBasicMaterial({ color: 0x8899aa }); const rvg = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.058), rvGlassMat); rvg.position.z = -0.016; rvg.rotation.y = Math.PI; rv.add(rvg);
  rv.position.set(0, roofY - 0.09, zTop - 0.07); rv.rotation.set(0.08, -0.28, 0); g.add(rv);
  // sun visors
  let meter = null, mtm = null; if (I.meter) { meter = canvasScreen(256, 96); const box = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.09), M.gloss); box.position.set(-0.05, dTop + 0.05, dz0 - depth + 0.12); g.add(box); mtm = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.055), new THREE.MeshBasicMaterial({ map: meter.tex, toneMapped: false })); mtm.position.set(-0.05, dTop + 0.05, dz0 - depth + 0.074); mtm.rotation.set(0.15, Math.PI, 0); g.add(mtm); }
  flattenByMaterial(g, new Set([sw0, clm, scm, bez, rv, mtm].filter(Boolean)));
  g.traverse(o => { if (o.isMesh) { o.receiveShadow = true; } });
  const drv = { hip: new THREE.Vector3(drvX, seatY + 0.1, seatZ - 0.06), head: new THREE.Vector3(drvX, eyeY + 0.01, eyeZ - 0.04), sw0, R: 0.172, hz: -0.022, feet: [new THREE.Vector3(drvX + 0.12, floorY + 0.07, eyeZ + 0.6), new THREE.Vector3(drvX - 0.1, floorY + 0.07, eyeZ + 0.62)] };
  return { group: g, steer, cluster: cl, screen: sc, meter, eye: new THREE.Vector3(drvX, eyeY, eyeZ), mirrorMat: rvGlassMat, mirrorMesh: rvg, mirrorPos: rv.position.clone(), accent, drv };
}

// ------------------------------------------------------------------ extras: signs, light bars, liveries, special bodies
function textCanvas(w, h, draw) { const c = cvs(w, h); draw(c.getContext('2d'), w, h); return ctex(c); }
function liveryTex(kind, flip, aspect) {
  const key = 'liv' + kind + flip + aspect.toFixed(2); if (LT.has(key)) return LT.get(key);
  const W = 1024, H = Math.max(64, Math.min(1024, Math.round(1024 / aspect))); const c = cvs(W, H); const x = c.getContext('2d');
  if (kind === 'police') {
    x.fillStyle = '#1a4aa8'; x.fillRect(0, H * 0.28, W, H * 0.34); x.fillStyle = '#f5c400'; x.fillRect(0, H * 0.66, W, H * 0.07);
    x.fillStyle = '#fff'; x.font = `900 ${H * 0.26 | 0}px sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('POLICE', W * 0.06, H * 0.46); x.font = `900 ${H * 0.24 | 0}px sans-serif`; x.fillText('경찰', W * 0.56, H * 0.46);
    x.fillStyle = '#fff'; x.font = `700 ${H * 0.12 | 0}px sans-serif`; x.fillText('112', W * 0.84, H * 0.46);
  } else if (kind === 'taxi') {
    x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.roundRect(W * 0.18, H * 0.18, W * 0.64, H * 0.52, H * 0.12); x.fill();
    x.fillStyle = '#d0601a'; x.font = `900 ${H * 0.28 | 0}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('서울택시', W * 0.5, H * 0.4);
    x.fillStyle = '#333'; x.font = `700 ${H * 0.11 | 0}px sans-serif`; x.fillText('SEOUL TAXI · 32바 1234', W * 0.5, H * 0.6);
  } else if (kind === 'flames') {
    if (flip) { x.translate(W, 0); x.scale(-1, 1); }
    const tongues = 9; for (let k = 0; k < tongues; k++) { const y0 = H * (0.18 + k * 0.075); const len = W * (0.45 + Math.sin(k * 1.7) * 0.18 + 0.25); x.beginPath(); x.moveTo(0, y0 - H * 0.06); x.bezierCurveTo(len * 0.4, y0 - H * 0.12, len * 0.7, y0 + H * 0.02, len, y0 - H * 0.03); x.bezierCurveTo(len * 0.7, y0 + H * 0.06, len * 0.35, y0 + H * 0.1, 0, y0 + H * 0.07); x.closePath();
      const g = x.createLinearGradient(0, 0, len, 0); g.addColorStop(0, '#fff3a0'); g.addColorStop(0.35, '#ffb000'); g.addColorStop(0.75, '#ff4a00'); g.addColorStop(1, '#b30000'); x.fillStyle = g; x.fill(); x.lineWidth = 5; x.strokeStyle = 'rgba(20,0,0,.8)'; x.stroke(); }
  } else if (kind === 'stripe') {
    x.fillStyle = '#f4f1ea'; x.fillRect(0, H * 0.2, W, H * 0.5); x.fillStyle = '#e8792b'; x.fillRect(0, H * 0.74, W, H * 0.07); x.fillStyle = '#2c3e50'; x.fillRect(0, H * 0.84, W, H * 0.04);
  } else if (kind === 'ambulance') {
    x.fillStyle = '#e8581c'; x.fillRect(0, H * 0.56, W, H * 0.14); x.fillStyle = '#1f6fd1'; x.fillRect(0, H * 0.72, W, H * 0.05);
    x.fillStyle = '#e8581c'; x.font = `900 ${H * 0.3 | 0}px sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('119 구급대', W * (flip ? 0.36 : 0.06), H * 0.34);
    const cx = W * (flip ? 0.16 : 0.84), cy = H * 0.34, rr = H * 0.2; x.fillStyle = '#1f6fd1'; for (let k = 0; k < 3; k++) { x.save(); x.translate(cx, cy); x.rotate(k * Math.PI / 3); x.fillRect(-rr * 0.28, -rr, rr * 0.56, rr * 2); x.restore(); } x.strokeStyle = '#fff'; x.lineWidth = H * 0.025; x.beginPath(); x.moveTo(cx, cy + rr * 0.7); x.lineTo(cx, cy - rr * 0.7); x.stroke();
  } else if (kind === 'bus') {
    x.fillStyle = '#ffffff'; x.font = `900 ${H * 0.5 | 0}px sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('152', W * 0.03, H * 0.5); x.font = `700 ${H * 0.24 | 0}px sans-serif`; x.fillText('시내버스  ·  시청 ↔ 강남역', W * 0.3, H * 0.52);
  } else if (kind === 'rally') {
    if (flip) { x.translate(W, 0); x.scale(-1, 1); }
    x.fillStyle = '#0b3d91'; x.beginPath(); x.moveTo(W * 0.0, H * 0.95); x.lineTo(W * 0.42, H * 0.95); x.lineTo(W * 0.7, H * 0.05); x.lineTo(W * 0.52, H * 0.05); x.closePath(); x.fill();
    x.fillStyle = '#e10600'; x.beginPath(); x.moveTo(W * 0.46, H * 0.95); x.lineTo(W * 0.56, H * 0.95); x.lineTo(W * 0.84, H * 0.05); x.lineTo(W * 0.74, H * 0.05); x.closePath(); x.fill();
    x.fillStyle = '#ffd000'; x.fillRect(0, H * 0.82, W * 0.42, H * 0.06);
    if (flip) { x.setTransform(1, 0, 0, 1, 0, 0); }
    const nx = flip ? W * 0.7 : W * 0.3; x.fillStyle = '#fff'; x.beginPath(); x.arc(nx, H * 0.45, H * 0.3, 0, Math.PI * 2); x.fill(); x.lineWidth = H * 0.04; x.strokeStyle = '#111'; x.stroke();
    x.fillStyle = '#111'; x.font = `900 ${H * 0.36 | 0}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('27', nx, H * 0.47);
    x.fillStyle = '#fff'; x.font = `900 ${H * 0.13 | 0}px sans-serif`; x.textAlign = flip ? 'left' : 'right'; x.fillText('ALL DRIVE RALLY', flip ? W * 0.06 : W * 0.95, H * 0.2);
  } else if (kind === 'school') {
    x.fillStyle = '#16181c'; x.fillRect(0, H * 0.06, W, H * 0.05); x.fillRect(0, H * 0.89, W, H * 0.05);
    x.fillStyle = '#16181c'; x.font = `900 ${H * 0.36 | 0}px sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText('어린이 통학버스', W * 0.5, H * 0.44);
    x.font = `800 ${H * 0.15 | 0}px sans-serif`; x.fillText('SCHOOL BUS  ·  어린이 보호차량', W * 0.5, H * 0.74);
  } else if (kind === 'icecream') {
    const cols = ['#ff7eb6', '#ffffff', '#7fd6f2', '#ffffff']; for (let i = 0; i < 24; i++) { x.fillStyle = cols[i % 4]; x.fillRect(i * W / 24, H * 0.84, W / 24 + 1, H * 0.16); }
    x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.roundRect(W * 0.08, H * 0.08, W * 0.6, H * 0.62, H * 0.12); x.fill();
    x.fillStyle = '#e2457a'; x.font = `900 ${H * 0.26 | 0}px sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText('아이스크림', W * 0.38, H * 0.3); x.fillStyle = '#3aa6c8'; x.font = `800 ${H * 0.14 | 0}px sans-serif`; x.fillText('ICE CREAM · 시원하고 달콤해요', W * 0.38, H * 0.56);
    const cx = W * 0.84, cy = H * 0.5; x.fillStyle = '#e0a45c'; x.beginPath(); x.moveTo(cx - H * 0.14, cy); x.lineTo(cx + H * 0.14, cy); x.lineTo(cx, cy + H * 0.36); x.closePath(); x.fill(); for (const [dx, dy, c] of [[0, -0.12, '#ff8fb8'], [-0.1, -0.02, '#a8e6cf'], [0.1, -0.02, '#fff3b0']]) { x.fillStyle = c; x.beginPath(); x.arc(cx + dx * H, cy + dy * H, H * 0.12, 0, Math.PI * 2); x.fill(); }
  } else if (kind === 'door') {
    x.fillStyle = '#222'; x.fillRect(0, 0, W, H); for (const s of [0, 0.5]) { x.fillStyle = '#0d151c'; x.fillRect(W * (s + 0.04), H * 0.04, W * 0.42, H * 0.92); const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(120,160,190,.35)'); g.addColorStop(1, 'rgba(20,30,40,.2)'); x.fillStyle = g; x.fillRect(W * (s + 0.04), H * 0.04, W * 0.42, H * 0.92); x.fillStyle = '#9aa0a6'; x.fillRect(W * (s + 0.06), H * 0.48, W * 0.38, H * 0.02); }
    x.fillStyle = '#ffcc00'; x.fillRect(W * 0.485, 0, W * 0.03, H);
  }
  const r = { map: ctex(c) }; LT.set(key, r); return r;
}
function ledSign(text, w, h, col = '#ffb020') {
  return textCanvas(w, h, (x, W, H) => { x.fillStyle = '#050505'; x.fillRect(0, 0, W, H); x.fillStyle = col; x.font = `700 ${H * 0.62 | 0}px sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.shadowColor = col; x.shadowBlur = 6; x.fillText(text, W / 2, H * 0.54); x.shadowBlur = 0;
    x.fillStyle = 'rgba(0,0,0,.45)'; for (let yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 1); for (let xx = 0; xx < W; xx += 4) x.fillRect(xx, 0, 1, H); });
}
function buildExtras(spec, k) {
  const { body, deform, lampGroups, lamps, paint, M, L, W, S, st, C, zOf, yTop, plan, shoulder, cabH, cabAt, surf, decal, special, rearPos } = k; const lod = !!k.lod;
  const tm = (C.r1 + C.f1) / 2; const roofY = (t) => shoulder(t, C.base).y + cabH(t);
  if (st.roofSign) {
    const t = textCanvas(256, 96, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff6cf'); g.addColorStop(1, '#ffd46b'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#1b1b1b'; x.font = '900 58px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(st.roofSign, w / 2, h / 2 + 3); });
    const face = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.4 }); const side = new THREE.MeshStandardMaterial({ color: 0xf2c24a, roughness: 0.5 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.17, 0.22), [side, side, side, side, face, face]); box.position.set(0, roofY(tm) + 0.09, zOf(tm) + 0.1); body.add(box); special.sign = face;
  }
  if (st.lightbar) {
    const y = roofY(tm + 0.04), z = zOf(tm + 0.04); const base = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.3), M.trim); base.position.set(0, y + 0.03, z); body.add(base);
    const r = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1a1a, emissiveIntensity: 0.2, roughness: 0.2, transparent: true, opacity: 0.92 }), b = new THREE.MeshStandardMaterial({ color: 0x001a5a, emissive: 0x2050ff, emissiveIntensity: 0.2, roughness: 0.2, transparent: true, opacity: 0.92 });
    for (const [mat, sx] of [[r, 1], [b, -1]]) { const lens = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.27), mat); lens.position.set(sx * 0.29, y + 0.1, z); body.add(lens); }
    const mid = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.27), new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xffffff, emissiveIntensity: 0.1 })); mid.position.set(0, y + 0.1, z); body.add(mid);
    special.lightbar = { r, b };
  }
  if (lod) return;
  const front = (x, y) => surf(new THREE.Vector3(x, y, L), new THREE.Vector3(0, 0, -1));
  if (st.pushbar) {
    const y0 = S.clear + 0.18, y1 = st.gY + 0.12; const hz = front(0, y0); const z = (hz ? hz.p.z : L / 2) + 0.12; const pb = new THREE.Group();
    for (const sx of [-0.38, 0.38]) pb.add(rod(new THREE.Vector3(sx, y0, z), new THREE.Vector3(sx, y1, z + 0.02), 0.035, M.gloss));
    pb.add(rod(new THREE.Vector3(-0.42, y1, z + 0.02), new THREE.Vector3(0.42, y1, z + 0.02), 0.035, M.gloss)); pb.add(rod(new THREE.Vector3(-0.42, (y0 + y1) / 2, z + 0.01), new THREE.Vector3(0.42, (y0 + y1) / 2, z + 0.01), 0.03, M.gloss));
    for (const sx of [-0.38, 0.38]) pb.add(rod(new THREE.Vector3(sx, y0, z), new THREE.Vector3(sx, y0 + 0.02, z - 0.2), 0.03, M.gloss)); body.add(pb);
  }
  if (st.bumpers) for (const end of [1, -1]) {
    const y = S.clear + 0.2; const pts = []; for (let i = 0; i <= 12; i++) { const x = (i / 12 - 0.5) * W * 0.92; const h = end > 0 ? front(x, y) : rearPos(x, y); if (h) pts.push(new THREE.Vector3(x, y, h.p.z + end * 0.05)); }
    if (pts.length > 3) { const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.042, 10), st.chrome ? M.chrome : M.gloss); tube.castShadow = true; body.add(tube); for (const sx of [-0.35, 0.35]) { const p = pts[Math.round((sx / (W * 0.92) + 0.5) * (pts.length - 1))]; if (p) { const ov = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.12, 4, 8), M.chrome); ov.position.copy(p); ov.position.z += end * 0.02; body.add(ov); } } }
  }
  if (st.surfboard) {
    const y = roofY(tm) + 0.07; for (const dz of [-0.55, 0.55]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.03, 0.05), M.gloss); bar.position.set(0, y, zOf(tm) + dz); body.add(bar); for (const sx of [-1, 1]) { const ft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.07), M.gloss); ft.position.set(sx * W * 0.4, y - 0.035, zOf(tm) + dz); body.add(ft); } }
    const sh = new THREE.Shape(); const BL = 2.6, BW = 0.56; sh.moveTo(0, -BL / 2); sh.bezierCurveTo(BW * 0.6, -BL * 0.35, BW * 0.55, BL * 0.3, 0, BL / 2); sh.bezierCurveTo(-BW * 0.55, BL * 0.3, -BW * 0.6, -BL * 0.35, 0, -BL / 2);
    const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 24 }); bg.rotateX(-Math.PI / 2);
    const bt = textCanvas(64, 256, (x, w, h) => { x.fillStyle = '#f6f1e3'; x.fillRect(0, 0, w, h); x.fillStyle = '#18a0b5'; x.fillRect(0, h * 0.3, w, h * 0.08); x.fillStyle = '#ef6c2b'; x.fillRect(0, h * 0.42, w, h * 0.03); x.fillStyle = '#18a0b5'; x.fillRect(w * 0.47, 0, w * 0.06, h); });
    const uv = bg.attributes.uv, pp = bg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / BW + 0.5, -pp.getZ(i) / BL + 0.5);
    const board = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: bt, roughness: 0.25 })); board.position.set(0.15, y + 0.03, zOf(tm)); board.castShadow = true; body.add(board);
  }
  if (st.livery) {
    const lv = st.livery; const spots = { police: [0.05 * L, 0.66, L * 0.72, 0.4], taxi: [0.05, 0.66, 1.9, 0.38], flames: [L * 0.14, S.clear + 0.5, L * 0.8, 0.62], stripe: [0, 0.94, L * 0.98, 0.34], ambulance: [0.02, 1.0, L * 0.96, 0.62], rally: [0.05, 0.6, L * 0.78, 0.42], school: [0.1, 0.72, L * 0.7, 0.36], icecream: [-0.1, 0.7, L * 0.8, 0.56] }[lv];
    for (const dir of ['left', 'right']) { const [cz, cy, w, h] = spots; const r = decal(dir, dir === 'left' ? cz : -cz, cy, w, h, liveryTex(lv, dir === 'right', w / h), null, 40, 10, { metalness: 0.15, roughness: 0.32, alphaTest: 0.3 }); if (r) r.mesh.renderOrder = 1; }
    if (lv === 'police') decal('front', 0, st.gY + 0.19, 0.42, 0.085, { map: textCanvas(512, 100, (x, w, h) => { x.fillStyle = '#1a4aa8'; x.font = '900 70px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLICE', w / 2, h / 2); }) }, null, 10, 3, { alphaTest: 0.3, metalness: 0.1 });
  }
  if (st.destSign) {
    const tF = ledSign('152  시청 ↔ 강남역', 1024, 128); const m = new THREE.MeshStandardMaterial({ map: tF, emissiveMap: tF, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.6 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.78, 0.26), m); sign.position.set(0, roofY(0.99) - 0.22, zOf(0.993) - 0.07); body.add(sign);
    const tR = ledSign('152', 256, 128); const mr = new THREE.MeshStandardMaterial({ map: tR, emissiveMap: tR, emissive: 0xffffff, emissiveIntensity: 1.1 }); const rs = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.26), mr); rs.rotation.y = Math.PI; rs.position.set(0, roofY(0.01) - 0.25, zOf(0.007) + 0.07); body.add(rs);
    special.dest = [m, mr];
    for (const dir of ['left', 'right']) decal(dir, dir === 'left' ? 2.3 : -1.5, 0.78, 2.6, 0.32, liveryTex('bus', false, 2.6 / 0.32), null, 16, 4, { alphaTest: 0.3, metalness: 0.1 });
  }
  if (st.busDoors) { for (const cz of [S.zf + 1.25, -0.2]) decal('right', cz, 0.74, 1.15, 0.84, liveryTex('door', false, 1.15 / 0.84), null, 8, 6, { alphaTest: 0, metalness: 0.4, roughness: 0.15 }); }
  if (st.spare) { // spare wheel on the tailgate
    const y = S.clear + 0.62; const h = rearPos(0, y); const z = (h ? h.p.z : -L / 2) - 0.16; const g = new THREE.Group(); g.position.set(0, y, z);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.13, 14, 32), M.tire); g.add(tire); for (let i = 0; i < 18; i++) { const lug = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.2), M.tire); const a = i / 18 * Math.PI * 2; lug.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0); lug.rotation.z = a; g.add(lug); }
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.1, 28), paint); cover.rotation.x = Math.PI / 2; cover.position.z = -0.03; g.add(cover); const badge = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), M.chrome); badge.position.z = -0.081; badge.rotation.y = Math.PI; g.add(badge);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.12), M.gloss); arm.position.set(0, 0, 0.1); g.add(arm); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); body.add(g);
  }
  if (st.lightpod) { // four rally lamps on the nose
    const y = st.gY + 0.04; const h = front(0, y); const z = (h ? h.p.z : L / 2) + 0.07; const lm = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff2d0, emissiveIntensity: 0.6, roughness: 0.1 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.05), M.gloss); bar.position.set(0, y - 0.11, z - 0.04); body.add(bar);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.1, 22), M.gloss); cup.rotation.x = Math.PI / 2; cup.position.set(x, y, z); body.add(cup); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 22), lm); lens.position.set(x, y, z + 0.052); body.add(lens); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.01, 6, 22), M.chrome); rim.position.set(x, y, z + 0.05); body.add(rim); }
    lamps.head.push(lm);
  }
  if (st.mudflaps) { const fm = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.85 }); const lt = textCanvas(128, 128, (x, w, h) => { x.fillStyle = '#e10600'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '900 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('RALLY', w / 2, h / 2); }); const fm2 = new THREE.MeshStandardMaterial({ map: lt, roughness: 0.8 });
    for (const az of [S.zf, S.zr]) for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(S.ww + 0.08, 0.3, 0.012), az === S.zr ? fm2 : fm); f.position.set(sx * S.track / 2, S.clear + 0.1, az - S.wr - 0.08); body.add(f); } }
  if (st.cone) { // giant ice cream on the roof
    const y = roofY(tm) + 0.02, z = zOf(tm) + 0.2; const wt = textCanvas(128, 128, (x, w, h) => { x.fillStyle = '#d8964a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#a86a2a'; x.lineWidth = 5; for (let i = -8; i < 8; i++) { x.beginPath(); x.moveTo(i * 20, 0); x.lineTo(i * 20 + h, h); x.stroke(); x.beginPath(); x.moveTo(i * 20 + h, 0); x.lineTo(i * 20, h); x.stroke(); } }); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(3, 2);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 28, 1, true), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.75, side: THREE.DoubleSide })); cone.rotation.x = Math.PI; cone.position.set(0, y + 0.52, z); body.add(cone);
    const sc = [[0, 1.12, 0, 0.42, 0xff8fb8], [-0.18, 1.42, 0.04, 0.34, 0xa8e6cf], [0.17, 1.44, -0.04, 0.33, 0xfff3b0], [0, 1.72, 0, 0.3, 0x7a4a2a]]; for (const [dx, dy, dz, r, c] of sc) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 26, 18), new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 })); m.scale.y = 0.85; m.position.set(dx, y + dy, z + dz); m.castShadow = true; body.add(m); }
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xd0101a, roughness: 0.2, clearcoat: 1 })); cherry.position.set(0, y + 2.02, z); body.add(cherry); body.add(rod(new THREE.Vector3(0, y + 2.1, z), new THREE.Vector3(0.05, y + 2.28, z - 0.03), 0.012, new THREE.MeshStandardMaterial({ color: 0x3a6b2a })));
    for (const [dx, c] of [[-0.3, 0xff8fb8], [0.3, 0x7fd6f2]]) { const sp = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.07, 3, 6), new THREE.MeshStandardMaterial({ color: c })); sp.position.set(dx * 0.6, y + 1.6, z + 0.25); sp.rotation.set(0.4, 0, dx); body.add(sp); }
  }
  if (st.formula) buildFormulaParts(spec, k);
  if (st.chassis) {
    const cm = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, metalness: 0.6, roughness: 0.4 }); const chrome = M.chrome; const springM = new THREE.MeshStandardMaterial({ color: 0xff5a00, metalness: 0.5, roughness: 0.3 });
    for (const sx of [-0.55, 0.55]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, L * 0.88), cm); rail.position.set(sx, S.clear - 0.08, 0); rail.castShadow = true; body.add(rail); }
    for (const z of [S.zf, S.zr, 0]) { const cr = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.14), cm); cr.position.set(0, S.clear - 0.08, z); body.add(cr); }
    for (const az of [S.zf, S.zr]) { body.add(rod(new THREE.Vector3(-S.track / 2 + 0.2, S.wr, az), new THREE.Vector3(S.track / 2 - 0.2, S.wr, az), 0.09, cm, 12)); const diff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), cm); diff.position.set(0, S.wr, az); body.add(diff);
      for (const sx of [-1, 1]) for (const dz of [-0.28, 0.28]) { const a = new THREE.Vector3(sx * 0.62, S.clear + 0.05, az + dz), b = new THREE.Vector3(sx * 0.98, S.wr + 0.12, az + dz * 0.6); body.add(rod(a, b, 0.06, chrome, 10)); const sp = rod(a.clone().lerp(b, 0.15), a.clone().lerp(b, 0.75), 0.085, springM, 10); body.add(sp); } }
  }
  if (st.stacks) for (const sx of [-0.72, 0.72]) { const z = zOf(C.r0) - 0.12; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.5, 16), M.chrome); p.position.set(sx, roofY(C.r1 + 0.05) - 0.35, z); p.castShadow = true; body.add(p); const cap = new THREE.Mesh(new THREE.CircleGeometry(0.065, 14), M.black); cap.rotation.x = -Math.PI / 2; cap.position.set(sx, p.position.y + 0.751, z); body.add(cap); special.stacks = (special.stacks || []).concat([new THREE.Vector3(sx, p.position.y + 0.76, z)]); }
}
function buildFormulaParts(spec, k) {
  const { body, deform, paint, M, L, W, S, st, zOf, yTop, plan, decal } = k;
  const carbon = new THREE.MeshStandardMaterial({ map: TEX.carbon(), roughness: 0.25, metalness: 0.4 }); const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5, metalness: 0.2 });
  const foil = (chord, thick, span) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(chord * 0.2, thick, chord * 0.7, thick * 0.8, chord, 0.0); sh.bezierCurveTo(chord * 0.7, thick * 0.15, chord * 0.2, -thick * 0.2, 0, 0); const g = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -span / 2); g.rotateY(Math.PI / 2); return g; };
  // front wing
  const zf = zOf(0.985); const fw = new THREE.Group(); const span = 1.9;
  const m1 = new THREE.Mesh(foil(0.42, 0.04, span), carbon); m1.position.set(0, 0.1, zf + 0.02); fw.add(m1);
  const m2 = new THREE.Mesh(foil(0.25, 0.035, span * 0.86), paint); m2.position.set(0, 0.16, zf - 0.22); m2.rotation.x = 0.28; fw.add(m2);
  for (const sx of [-1, 1]) { const ep = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.24, 0.55), paint); ep.position.set(sx * span / 2, 0.2, zf - 0.12); fw.add(ep); }
  for (const sx of [-0.12, 0.12]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.12), carbon); p.position.set(sx, 0.22, zf - 0.08); fw.add(p); }
  body.add(fw); deform.push(m1, m2);
  // rear wing
  const zr = zOf(0.03); const rw = new THREE.Group(); const rs = 0.95;
  const r1 = new THREE.Mesh(foil(0.36, 0.05, rs), carbon); r1.position.set(0, 0.86, zr + 0.02); r1.rotation.x = 0.12; rw.add(r1);
  const r2 = new THREE.Mesh(foil(0.2, 0.04, rs), paint); r2.position.set(0, 0.98, zr - 0.18); r2.rotation.x = 0.45; rw.add(r2);
  for (const sx of [-1, 1]) { const ep = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.55, 0.62), paint); ep.position.set(sx * rs / 2, 0.72, zr - 0.08); rw.add(ep); }
  const py = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.2), carbon); py.position.set(0, 0.62, zr - 0.02); rw.add(py); body.add(rw); deform.push(r1, r2);
  // floor plank
  const fl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.025, L * 0.5), black); fl.position.set(0, 0.06, -0.15); body.add(fl);
  // cockpit, halo, helmet, airbox
  const tc = 0.555, zc = zOf(tc), yc = yTop(tc);
  const helmetM = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.25, metalness: 0.2 }); const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 18), helmetM); helmet.position.set(0, yc + 0.1, zOf(0.53)); helmet.scale.set(1, 1, 1.12); body.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.138, 24, 12, -Math.PI * 0.32, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.2), new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.05, metalness: 0.9 })); visor.position.copy(helmet.position); visor.scale.copy(helmet.scale); body.add(visor);
  const hstripe = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.012, 6, 30, Math.PI), paint); hstripe.rotation.set(0, Math.PI / 2, 0); hstripe.position.copy(helmet.position); body.add(hstripe);
  const ti = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.9, roughness: 0.3 });
  const loop = new THREE.CatmullRomCurve3([new THREE.Vector3(0.27, yc - 0.02, zc - 0.32), new THREE.Vector3(0.25, yc + 0.22, zc - 0.12), new THREE.Vector3(0.18, yc + 0.3, zc + 0.1), new THREE.Vector3(0, yc + 0.32, zc + 0.2), new THREE.Vector3(-0.18, yc + 0.3, zc + 0.1), new THREE.Vector3(-0.25, yc + 0.22, zc - 0.12), new THREE.Vector3(-0.27, yc - 0.02, zc - 0.32)]);
  body.add(new THREE.Mesh(new THREE.TubeGeometry(loop, 40, 0.028, 10), ti)); body.add(rod(new THREE.Vector3(0, yc + 0.32, zc + 0.2), new THREE.Vector3(0, yc + 0.02, zc + 0.42), 0.03, ti, 10));
  const ab = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), paint); ab.scale.set(0.17, 0.2, 0.6); ab.position.set(0, yc + 0.12, zOf(0.43)); body.add(ab); deform.push(ab);
  const intake = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), M.black); intake.position.set(0, yc + 0.24, zOf(0.43) + 0.42); body.add(intake);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.26, 1.1), paint); fin.position.set(0, yc + 0.14, zOf(0.25)); body.add(fin);
  // sidepod intakes + mirrors
  for (const sx of [-1, 1]) { decal('front', sx * 0.38, 0.42, 0.2, 0.2, grilleTex('intake', 1, sx < 0), null, 6, 6); const mg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.05), paint); mg.position.set(sx * 0.44, 0.7, zOf(0.6)); body.add(mg); body.add(rod(new THREE.Vector3(sx * 0.36, 0.6, zOf(0.6)), new THREE.Vector3(sx * 0.42, 0.69, zOf(0.6)), 0.008, carbon)); const mgl = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.045), M.mirror); mgl.rotation.y = Math.PI; mgl.position.set(sx * 0.44, 0.7, zOf(0.6) - 0.027); body.add(mgl); }
  // wishbones
  for (const az of [S.zf, S.zr]) for (const sx of [-1, 1]) { const hubX = sx * (S.track / 2 - S.ww / 2 - 0.02); const tB = (az + L / 2) / L; const bx = sx * Math.max(0.12, plan(tB) * 0.85);
    for (const dy of [-0.08, 0.09]) for (const dz of [-0.2, 0.2]) body.add(rod(new THREE.Vector3(bx, S.wr + dy, az + dz), new THREE.Vector3(hubX, S.wr + dy * 0.8, az), 0.014, black, 6)); }
  // number
  decal('front', 0, 0.42, 0.16, 0.12, { map: textCanvas(128, 96, (x, w, h) => { x.fillStyle = '#fff'; x.font = '900 72px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('7', w / 2, h / 2 + 4); }) }, null, 4, 3, { alphaTest: 0.3, metalness: 0.1 });
}
function buildBusInterior(spec, k) {
  const { zOf, shoulder, cabH, C, S } = k; const I = spec.inter; const M = shared(); const g = new THREE.Group(); const L = S.L;
  const xi = S.W / 2 - 0.12; const floorY = S.clear + 0.08; const roofY = shoulder(0.5, C.base).y + cabH(0.5) - 0.05; const zFront = zOf(0.99);
  const seatM = new THREE.MeshStandardMaterial({ map: TEX.leather(I.leather, I.stitch), roughness: 0.8 }); const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 0.8, roughness: 0.3 }); const yellow = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.4, metalness: 0.3 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: I.accent, emissiveIntensity: 0.5 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(xi * 2, L - 0.4), new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, floorY, 0); g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(xi * 2, L - 0.4), new THREE.MeshStandardMaterial({ color: 0xdfe2e6, roughness: 0.9, side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, roofY, 0); g.add(ceil);
  for (const sx of [-0.45, 0.45]) { const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, L - 1.4), accent); strip.position.set(sx, roofY - 0.02, -0.2); g.add(strip); }
  const seatGeo = new THREE.BoxGeometry(0.44, 0.1, 0.42), backGeo = new THREE.BoxGeometry(0.44, 0.5, 0.08);
  for (let z = zFront - 3.0; z > zOf(0.04); z -= 0.82) for (const sx of [1, -1]) for (const k2 of [0, 1]) { const x = sx * (xi - 0.24 - k2 * 0.46); const s1 = new THREE.Mesh(seatGeo, seatM); s1.position.set(x, floorY + 0.45, z); g.add(s1); const b1 = new THREE.Mesh(backGeo, seatM); b1.position.set(x, floorY + 0.75, z - 0.22); b1.rotation.x = -0.12; g.add(b1); const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), metal); leg.position.set(x, floorY + 0.2, z); g.add(leg); }
  for (let z = zFront - 1.4; z > zOf(0.06); z -= 1.65) for (const sx of [-0.42, 0.42]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, roofY - floorY, 8), yellow); pole.position.set(sx, (roofY + floorY) / 2, z); g.add(pole); }
  for (const sx of [-0.42, 0.42]) { const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, L - 2, 8), metal); rail.rotation.x = Math.PI / 2; rail.position.set(sx, roofY - 0.18, -0.4); g.add(rail); }
  // driver area (left)
  const drvX = xi - 0.45; const eyeY = floorY + 1.55; const eyeZ = zFront - 1.05;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(xi * 2, 0.7, 0.55), M.dash); dash.position.set(0, floorY + 0.55, zFront - 0.3); g.add(dash);
  const plat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 1.3), new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.9 })); plat.position.set(drvX, floorY + 0.15, eyeZ + 0.05); g.add(plat);
  const ds = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.65, 0.6), seatM); ds.position.set(drvX, floorY + 0.55, eyeZ - 0.1); g.add(ds); const db = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.75, 0.12), seatM); db.position.set(drvX, floorY + 1.15, eyeZ - 0.4); db.rotation.x = -0.2; g.add(db);
  const cl = canvasScreen(512, 200); const clm = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); clm.position.set(drvX, floorY + 0.93, zFront - 0.56); clm.rotation.set(0.5, Math.PI, 0); g.add(clm);
  const sc = canvasScreen(448, 256); const scm = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.15), new THREE.MeshBasicMaterial({ map: sc.tex, toneMapped: false })); scm.position.set(drvX - 0.55, floorY + 0.95, zFront - 0.56); scm.rotation.set(0.4, Math.PI, 0); g.add(scm);
  const sw0 = new THREE.Group(); sw0.position.set(drvX, floorY + 1.05, eyeZ + 0.44); sw0.rotation.x = 1.0; g.add(sw0); const steer = new THREE.Group(); sw0.add(steer);
  steer.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 10, 48), new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.6 }))); for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.015), M.dash); sp.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, -0.01); sp.rotation.z = a; steer.add(sp); }
  const hubM = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 20), M.dash); hubM.rotation.x = Math.PI / 2; steer.add(hubM);
  const rv = new THREE.Group(); const rvg = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.1), new THREE.MeshBasicMaterial({ color: 0x8899aa })); rvg.rotation.y = Math.PI; rv.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.03), M.dash)); rvg.position.z = -0.016; rv.add(rvg); rv.position.set(0.3, roofY - 0.12, zFront - 0.25); rv.rotation.y = -0.2; g.add(rv);
  flattenByMaterial(g, new Set([sw0, clm, scm, rv]));
  const drv = { hip: new THREE.Vector3(drvX, floorY + 0.95, eyeZ - 0.05), head: new THREE.Vector3(drvX, eyeY + 0.01, eyeZ + 0.02), sw0, R: 0.232, hz: -0.02, suit: 0x9fc4e8, suit2: 0x1f2a44, shoe: 0x1a1a1a, feet: [new THREE.Vector3(drvX + 0.13, floorY + 0.36, zFront - 0.72), new THREE.Vector3(drvX - 0.11, floorY + 0.36, zFront - 0.7)] };
  return { group: g, steer, cluster: cl, screen: sc, eye: new THREE.Vector3(drvX, eyeY, eyeZ), mirrorMat: rvg.material, mirrorMesh: rvg, mirrorPos: rv.position.clone(), accent, drv };
}
function buildFormulaInterior(spec, k) {
  const { zOf, S, yTop } = k; const I = spec.inter; const M = shared(); const g = new THREE.Group(); const accent = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: I.accent, emissiveIntensity: 0.5 });
  const tc = 0.555; const yc = yTop(tc); const eye = new THREE.Vector3(0, yc + 0.3, zOf(0.53)); // eyes just above the cockpit rim, not inside the bodywork
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.7), M.dash); seat.position.set(0, 0.16, zOf(0.53)); g.add(seat);
  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 1.0), new THREE.MeshStandardMaterial({ map: TEX.carbon(), roughness: 0.3, metalness: 0.3, side: THREE.BackSide })); tub.position.set(0, 0.4, zOf(0.57)); g.add(tub);
  const sw0 = new THREE.Group(); sw0.position.set(0, eye.y - 0.2, eye.z + 0.42); sw0.rotation.x = 0.15; g.add(sw0); const steer = new THREE.Group(); sw0.add(steer);
  const shp = roundRectShapeW(0.28, 0.14, 0.05); const wg = new THREE.ExtrudeGeometry(shp, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }); steer.add(new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ map: TEX.carbon(), roughness: 0.3 })));
  for (const sx of [-1, 1]) { const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.08, 4, 8), M.dash); grip.position.set(sx * 0.15, -0.01, 0.015); steer.add(grip); }
  const cl = canvasScreen(512, 200); const clm = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.05), new THREE.MeshBasicMaterial({ map: cl.tex, toneMapped: false })); clm.position.set(0, 0.0, -0.002); clm.rotation.y = Math.PI; steer.add(clm);
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 8), new THREE.MeshStandardMaterial({ color: [0xff3030, 0x30ff60, 0x3080ff, 0xffd000, 0xffffff, 0xff8000][i] })); b.rotation.x = Math.PI / 2; b.position.set((i % 3 - 1) * 0.06 + (i < 3 ? 0 : 0), i < 3 ? 0.045 : -0.045, -0.004); steer.add(b); }
  const sc = canvasScreen(64, 64); const dummy = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial()); dummy.visible = false; g.add(dummy);
  const drv = { kind: 'moto', suit: 0x1a1d22, suit2: 0xd40d1f, helmet: 0xf5d90a, hip: new THREE.Vector3(0, 0.3, eye.z + 0.22), head: new THREE.Vector3(0, eye.y, eye.z - 0.03), sw0, R: 0.15, hz: -0.012, feet: [new THREE.Vector3(0.1, 0.32, eye.z + 1.03), new THREE.Vector3(-0.1, 0.32, eye.z + 1.03)], knee: [0.05, 1, 0], elbow: [0.9, -0.5, 0], footPitch: -0.9 };
  return { group: g, steer, cluster: cl, screen: sc, eye, mirrorMat: dummy.material, mirrorMesh: dummy, mirrorPos: eye.clone(), accent, noMirror: true, drv };
}
function roundRectShapeW(w, h, r) { return roundRectShape(w, h, r); }

// ------------------------------------------------------------------ deformation
function hashN(x, y, z) { return Math.sin(x * 37.1 + y * 11.7 + z * 23.3) * Math.cos(y * 41.3 - z * 17.9 + x * 7.7); }
// smooth 3D value noise (stable crease pattern for crumpled sheet metal)
function h3(i, j, k) { let n = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) & 0xffff) / 32767.5 - 1; }
function vnoise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(i, j, k), h3(i + 1, j, k), u), l(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), l(l(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), l(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}
// Push sheet metal in around P along D (both in the car's local space).
// s: extra depth for this hit (m), R: dent radius (m), total: accumulated dent depth of that zone (m).
export function crumpleGeometry(list, P, D, s, R, maxD = 0.7) {
  const R2 = R * R * 1.9; let moved = 0;
  // two tangents for buckling folds
  const tx = Math.abs(D.y) < 0.9 ? -D.z : 1, ty = Math.abs(D.y) < 0.9 ? 0 : 0, tz = Math.abs(D.y) < 0.9 ? D.x : 0; const tl = Math.hypot(tx, ty, tz) || 1;
  const T1x = tx / tl, T1y = ty / tl, T1z = tz / tl; const T2x = D.y * T1z - D.z * T1y, T2y = D.z * T1x - D.x * T1z, T2z = D.x * T1y - D.y * T1x;
  for (const d of list) {
    const a = d.pa.array, o = d.orig; let any = false;
    for (let i = 0; i < a.length; i += 3) {
      const dx = a[i] - P.x, dy = (a[i + 1] - P.y) * 0.8, dz = a[i + 2] - P.z; const r2 = dx * dx + dy * dy + dz * dz; if (r2 > R2) continue;
      const r = Math.sqrt(r2) / R; const ox0 = o[i], oy0 = o[i + 1], oz0 = o[i + 2];
      let px = 0, py = 0, pz = 0;
      if (r < 1) {
        const f = (1 - r * r) * (1 - r * r); // smooth bowl
        const n1 = vnoise(ox0 * 6.5, oy0 * 6.5, oz0 * 6.5), n2 = vnoise(ox0 * 13 + 7, oy0 * 13, oz0 * 13 + 3);
        const crease = 0.8 + 0.3 * n1 + 0.12 * n2; // uneven depth = folds
        const push = s * f * crease; px += D.x * push; py += D.y * push - s * f * 0.07; pz += D.z * push;
        const buck = s * f * (1 - f) * 0.6; const b1 = vnoise(ox0 * 9 + 2, oy0 * 9, oz0 * 9) * buck, b2 = vnoise(ox0 * 9, oy0 * 9 + 5, oz0 * 9) * buck * 0.6; // sideways buckling
        px += T1x * b1 + T2x * b2; py += T1y * b1 + T2y * b2; pz += T1z * b1 + T2z * b2;
      } else { const t = (r - 1) / 0.38; if (t < 1) { const bump = Math.sin(t * Math.PI) * s * 0.1; px -= D.x * bump; py -= D.y * bump; pz -= D.z * bump; } } // metal bulges around the dent rim
      let ox = a[i] + px - ox0, oy = a[i + 1] + py - oy0, oz = a[i + 2] + pz - oz0; const m = Math.hypot(ox, oy, oz); if (m > maxD) { const k = maxD / m; ox *= k; oy *= k; oz *= k; }
      a[i] = ox0 + ox; a[i + 1] = oy0 + oy; a[i + 2] = oz0 + oz; any = true; moved++;
    }
    if (any) { d.pa.needsUpdate = true; d.mesh.geometry.computeVertexNormals(); d.mesh.geometry.computeBoundingSphere(); }
  }
  return moved;
}
export function deformCar(car, P, D, s, R, total) {
  // P: local point, D: local unit vector pointing INTO the car
  if (R === undefined) R = 0.38 + s * 1.05; if (total === undefined) total = s;
  const moved = s > 0.0005 ? crumpleGeometry(car.deformables, P, D, s, R) : 0;
  // lamps / mirrors break once the dent there is real
  for (const lg of car.lampGroups) {
    if (lg.broken) continue; const wp = lg.c || lg.g.position; const dist = Math.hypot(wp.x - P.x, wp.y - P.y, wp.z - P.z);
    if (dist < R * 0.8 && total > 0.09) {
      lg.broken = true; for (const m of lg.mats) { m.userData.broken = true; m.emissiveIntensity = 0; m.color.set(0x2a2a2a); }
      if (lg.kind === 'mirror') { lg.g.rotation.x += 0.9; lg.g.position.y -= 0.08; }
    }
  }
  // glass cracks
  for (const gm of car.glassParts) {
    if (gm.userData.cracked || !gm.userData.crack) continue; gm.geometry.computeBoundingSphere(); const c = gm.geometry.boundingSphere.center;
    if (Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z) < R + gm.geometry.boundingSphere.radius * 0.5 && total > 0.16) { gm.userData.cracked = true; gm.userData.crack.visible = true; }
  }
  for (const w of car.wheels) { const dd = Math.hypot(w.x - P.x, w.z - P.z); if (dd < R && total > 0.22 && s > 0.01) w.misalign = clamp(w.misalign + (Math.random() - 0.5) * s * 0.5, -0.1, 0.1); }
  return moved;
}
// parked (baked) cars share geometry: give the hit one its own copy, then dent it
export function deformStatic(obj, Pw, Dw, s, R) {
  if (!obj.userData.own) { obj.userData.own = []; obj.traverse(m => { if (!m.isMesh || !m.geometry.attributes.position) return; m.geometry = m.geometry.clone(); const pa = m.geometry.attributes.position; obj.userData.own.push({ mesh: m, pa, orig: Float32Array.from(pa.array) }); }); }
  for (const d of obj.userData.own) {
    const inv = d.mesh.matrixWorld.clone().invert(); const P = Pw.clone().applyMatrix4(inv); const D = Dw.clone().transformDirection(inv);
    crumpleGeometry([d], P, D, s, R);
  }
}
export function repairCar(car) {
  for (const d of car.deformables) { d.pa.array.set(d.orig); d.pa.needsUpdate = true; d.mesh.geometry.computeVertexNormals(); }
  for (const lg of car.lampGroups) { if (!lg.broken) continue; lg.broken = false; for (const m of lg.mats) { m.userData.broken = false; m.color.setHex(m.userData.c0 ?? 0xffffff); } if (lg.home) { lg.g.position.copy(lg.home.p); lg.g.quaternion.copy(lg.home.q); } }
  for (const gm of car.glassParts) { gm.userData.cracked = false; if (gm.userData.crack) gm.userData.crack.visible = false; }
  for (const w of car.wheels) w.misalign = 0;
  Object.assign(car.damage, { front: 0, rear: 0, left: 0, right: 0, top: 0, total: 0 }); car.dmgE = null;
}
export function snapshotHomes(car) { for (const lg of car.lampGroups) lg.home = { p: lg.g.position.clone(), q: lg.g.quaternion.clone() }; }

// merge a static (lod) car into few meshes for parked traffic
export function bakeStatic(car) {
  car.root.updateMatrixWorld(true); const byMat = new Map();
  car.root.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.index) { const idx = []; for (let i = 0; i < g.attributes.position.count; i++) idx.push(i); g.setIndex(idx); } const arr = byMat.get(o.material) || []; arr.push(g); byMat.set(o.material, arr); });
  const grp = new THREE.Group();
  for (const [mat, geos] of byMat) { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; m.receiveShadow = true; grp.add(m); }
  return grp;
}
