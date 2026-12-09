// Practice-ground tutorial: optional, started from the glowing pad. Subtitles appear only here.
// Basics first (gas, steering, brake, reverse, camera), then techniques (drift, spin, jump, loop, parking).
// Made forgiving: a speed limit while learning, big targets, and no restart when you overshoot - just come back.
import * as THREE from 'three';
import { Vehicle } from './physics.js';

// same flags as the practice pad's glow materials, so these reuse shader programs compiled at load (no hitch when a marker appears)
const glowMat = (c, o = 0.85) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
let ARROW_G = null;
function arrowGeo() {
  if (ARROW_G) return ARROW_G; const sh = new THREE.Shape(); sh.moveTo(-0.55, 0.9); sh.lineTo(0.55, 0.9); sh.lineTo(0.55, 0.15); sh.lineTo(1.1, 0.15); sh.lineTo(0, -1); sh.lineTo(-1.1, 0.15); sh.lineTo(-0.55, 0.15); sh.closePath();
  return (ARROW_G = new THREE.ShapeGeometry(sh));
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function makeTutorial(ctx) {
  const { W, S, $ } = ctx;
  const T = { active: false, i: 0, st: null, marks: [], ask: false, declined: false, park: { idx: -1, t: 0, done: -1 } };
  const ui = { sub: $('tutSub'), text: $('tutText'), step: $('tutStep'), bar: $('tutBar'), ask: $('tutAsk'), fade: $('tutFade'), dim: $('tutDim'), dir: $('tutDir'), dirA: $('tutDirA'), dirD: $('tutDirD') };

  // ---------------------------------------------------------------- 3D guide markers
  const disposeG = (g) => g.traverse(o => { if (o.geometry && o.geometry !== ARROW_G) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  function clearMarks() { for (const m of T.marks) { W.scene.remove(m.g); disposeG(m.g); } T.marks = []; }
  function addArrow(g, y, s = 1) { const a = new THREE.Mesh(arrowGeo(), new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, fog: false, toneMapped: false })); a.position.y = y; a.scale.setScalar(s); g.add(a); return a; }
  function gate(x, z, yaw, R = 4.2, col = 0x40c8ff) { // an upright ring to drive through
    const g = new THREE.Group(); g.position.set(x, W.map.height(x, z), z); g.rotation.y = yaw;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.22, 10, 48), glowMat(col, 0.95)); ring.position.y = R + 0.1; g.add(ring);
    const disk = new THREE.Mesh(new THREE.CircleGeometry(R, 40), glowMat(col, 0.12)); disk.position.y = R + 0.1; g.add(disk);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 40, 8, 1, true), glowMat(col, 0.35)); beam.position.y = R * 2 + 20; g.add(beam);
    const a = addArrow(g, R * 2 + 2, 1.4); W.scene.add(g); const m = { g, ring, a, x, z, base: R * 2 + 2 }; T.marks.push(m); return m;
  }
  function box(x, z, yaw, w, d, col = 0xffd23f) { // a glowing rectangle on the ground
    const g = new THREE.Group(); g.position.set(x, W.map.height(x, z) + 0.04, z); g.rotation.y = yaw; const mat = glowMat(col, 0.95);
    for (const [px, pz, sx, sz] of [[0, d / 2, w, 0.25], [0, -d / 2, w, 0.25], [w / 2, 0, 0.25, d], [-w / 2, 0, 0.25, d]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat); p.rotation.x = -Math.PI / 2; p.position.set(px, 0, pz); g.add(p); }
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(w, d), glowMat(col, 0.16)); fill.rotation.x = -Math.PI / 2; g.add(fill);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 40, 8, 1, true), glowMat(col, 0.3)); beam.position.y = 26; g.add(beam);
    const a = addArrow(g, 4.6, 1.3); W.scene.add(g); const m = { g, a, x, z, base: 4.6, fill }; T.marks.push(m); return m;
  }
  function circle(x, z, R, col = 0xffd23f) { // a glowing ring on the ground (spin / drift zone)
    const g = new THREE.Group(); g.position.set(x, W.map.height(x, z) + 0.05, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.35, R, 64), glowMat(col, 0.9)); ring.rotation.x = -Math.PI / 2; g.add(ring);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(R - 0.35, 48), glowMat(col, 0.1)); fill.rotation.x = -Math.PI / 2; g.add(fill);
    const a = addArrow(g, 6, 1.4); W.scene.add(g); const m = { g, a, x, z, base: 6, fill }; T.marks.push(m); return m;
  }
  function animMarks(t) { const c = W.cam.position; for (const m of T.marks) { if (m.a) { m.a.position.y = m.base + Math.sin(t * 3) * 0.5; m.a.rotation.y = Math.atan2(c.x - m.g.position.x, c.z - m.g.position.z) - m.g.rotation.y; } if (m.ring && m.ring.geometry.type === 'TorusGeometry') m.ring.rotation.z = t * 0.8; if (m.fill) m.fill.material.opacity = 0.1 + 0.08 * Math.sin(t * 4); } }

  // ---------------------------------------------------------------- helpers
  const v = () => W.veh; const kmh = () => Math.abs(v().vLong || 0) * 3.6;
  const dist = (x, z) => Math.hypot(v().x - x, v().z - z);
  function say(html, ok = false) { ui.text.innerHTML = html; ui.sub.classList.toggle('ok', ok); }
  function bar(f) { ui.bar.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; }
  function chime(up = true) { const A = ctx.audio; if (!A || !A.ctx || !A.fx) return; const c = A.ctx, t = c.currentTime; (up ? [880, 1320] : [520, 390]).forEach((f, k) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + k * 0.11); g.gain.linearRampToValueAtTime(0.16, t + k * 0.11 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + k * 0.11 + 0.45); o.connect(g).connect(A.fx); o.start(t + k * 0.11); o.stop(t + k * 0.11 + 0.5); }); }
  function jump(x, z, yaw, after) { ui.fade.classList.add('on'); setTimeout(() => { if (!T.active) { ui.fade.classList.remove('on'); return; } ctx.resetProps(); ctx.teleport(x, z, yaw); after && after(); setTimeout(() => ui.fade.classList.remove('on'), 60); }, 260); }
  function insideRect(px, pz, b, tol = 0) { const dx = px - b.x, dz = pz - b.z; const c = Math.cos(b.yaw), s = Math.sin(b.yaw); const u = dx * c - dz * s, w = dx * s + dz * c; return Math.abs(u) <= b.w / 2 + tol && Math.abs(w) <= b.d / 2 + tol; }
  function carCorners() { const V = v(), d = V.d; const hw = d.W / 2, hl = d.L / 2, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw); return [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => [V.x + cy * a * hw + sy * b * hl, V.z - sy * a * hw + cy * b * hl]); }
  function parkedIn(b, tol0 = 0.35, ang = 0.2) { const V = v(); const tol = tol0 + Math.max(0, V.d.W - b.w) / 2 + Math.max(0, V.d.L - b.d) / 2; if (!carCorners().every(([x, z]) => insideRect(x, z, b, tol))) return false; const da = Math.abs(wrapA(V.yaw - b.yaw)); return Math.min(da, Math.PI - da) < ang && V.speed < 0.3; }
  const ahead = (x, z, yaw) => (v().x - x) * Math.sin(yaw) + (v().z - z) * Math.cos(yaw); // + = beyond the point, along yaw
  function aim(x, z) { const s = T.st; if (s) { s.tx = x; s.tz = z; } }

  // ---------------------------------------------------------------- the lesson plan
  const P = () => W.map.tutorial; const PK = () => W.map.parking; const LOOP = () => (W.map.loops || [])[0];
  const STEPS = [
    { sec: '시작', n: '', text: '튜토리얼 시작! 위 <em>자막</em>을 보고 따라 해요 🙂', start: () => [P().x, P().z, 0], auto: 2.6 },
    // --- basics (speed limited so the targets are easy to hit)
    { sec: '버튼', n: '', spot: () => $('gas'), keys: ['KeyW', 'ArrowUp'], text: '초록색으로 반짝이는 게 <em>엑셀</em>이에요. 누르면 앞으로 가요! 눌러 보세요' },
    { sec: '기본', n: 1, cap: 22, start: () => [P().x, P().z, 0], text: '<em>엑셀</em>(오른쪽 페달)을 눌러 앞으로! 파란 고리를 지나가요',
      init(s) { s.m = gate(18, -80, 0); aim(18, -80); }, check(s) { bar(1 - Math.min(1, dist(18, -80) / 28)); if (dist(18, -80) < 5) return true; if (ahead(18, -80, 0) > 3 || Math.abs(v().x - 18) > 22) return '지나쳤어요! 다시 해 볼게요'; } },
    { sec: '버튼', n: '', spot: () => { const b = $('btnSteer'); return b && !b.classList.contains('hidden') ? b : $('steerZone'); }, keys: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], text: '이건 <em>핸들</em>이에요. 돌리면 방향이 바뀌어요! 눌러 보세요' },
    { sec: '기본', n: 2, cap: 22, start: () => [18, -84, 0], text: '<em>핸들</em>을 돌려서 왼쪽 고리로 가요',
      init(s) { s.m = gate(30, -56, 0.45); aim(30, -56); }, check(s) { bar(1 - Math.min(1, dist(30, -56) / 28)); if (dist(30, -56) < 5) return true; if (ahead(30, -56, 0.45) > 3 || dist(30, -56) > 45) return '지나쳤어요! 다시 해 볼게요'; } },
    { sec: '버튼', n: '', spot: () => $('brake'), keys: ['KeyS', 'ArrowDown'], text: '이건 <em>브레이크</em>예요. 누르면 멈추고, 계속 누르면 뒤로 가요! 눌러 보세요' },
    { sec: '기본', n: 3, cap: 22, start: () => [27, -62, 0.45], text: '<em>브레이크</em>(왼쪽 페달)로 노란 칸 안에 멈춰요',
      init(s) { s.b = { x: 38, z: -33, yaw: 0.4, w: 6.5, d: 12 }; box(s.b.x, s.b.z, s.b.yaw, s.b.w, s.b.d); s.t = 0; aim(s.b.x, s.b.z); },
      check(s, dt) { const inn = insideRect(v().x, v().z, s.b, 0.3); s.t = inn && v().speed < 0.25 ? s.t + dt : 0; bar(inn ? 0.6 + s.t : 0.6 * (1 - Math.min(1, dist(s.b.x, s.b.z) / 30)));
        if (s.t > 0.3) return true; if (ahead(s.b.x, s.b.z, s.b.yaw) > s.b.d / 2 + 1 || dist(s.b.x, s.b.z) > 40) return '지나쳤어요! 조금 일찍 브레이크! 다시 해 볼게요'; } },
    { sec: '기본', n: 4, cap: 15, text: '<em>브레이크를 계속</em> 누르면 후진해요. 뒤로 가 봐요',
      init(s) { s.x0 = v().x; s.z0 = v().z; }, check(s) { const d = Math.hypot(v().x - s.x0, v().z - s.z0); const back = v().gear < 0 ? d : 0; bar(back / 4); if (back >= 4) return true; } },
    { sec: '버튼', n: '', spot: () => $('camSeg'), keys: ['KeyC'], text: '이 버튼으로 <em>시점</em>을 바꿔요 (1인칭 · 3인칭). 눌러 보세요' },
    { sec: '버튼', n: '', spot: () => $('hReset'), keys: ['KeyR'], text: '막히면 <em>다시하기</em>! 출발 자리로 돌아가요. 눌러 보세요' },
    { sec: '기술', n: '', text: '기본 끝! 👏 이제 <em>드리프트 · 회전</em> 같은 기술을 배워요', auto: 2.8 },
    // --- techniques
    { sec: '기술', n: 1, name: '드리프트', drift: true, start: () => [150, 151, Math.PI / 2], text: '<b>드리프트</b> · 엑셀을 밟고 <em>핸들을 끝까지!</em> 차 뒤가 미끄러지면 OK',
      init(s) { s.acc = 0; circle(150, 170, 24); aim(150, 170); },
      check(s, dt) { const V = v(); const slip = Math.abs(Math.atan2(V.vLat, Math.max(Math.abs(V.vLong), 0.5))); if (slip > 0.15 && V.speed > 3.5) s.acc += dt; bar(s.acc / 2); if (s.acc >= 2) return true; if (dist(150, 170) > 45) return '원에서 벗어났어요! 다시 갈게요'; } },
    { sec: '기술', n: 2, name: '회전', cap: 20, start: () => [-80, -24, 0], text: '<b>회전</b> · 핸들을 끝까지 꺾고 엑셀! 빙글 <em>한 바퀴</em> 돌아요',
      init(s) { s.acc = 0; s.y0 = v().yaw; circle(-80, -16, 12, 0x40c8ff); aim(-80, -16); },
      check(s) { const V = v(); const d = wrapA(V.yaw - s.y0); s.y0 = V.yaw; if (V.speed > 0.8) s.acc += Math.abs(d); bar(s.acc / (Math.PI * 2)); if (s.acc >= Math.PI * 2) return true; if (dist(-80, -16) > 40) return '너무 멀리 갔어요! 다시 갈게요'; } },
    { sec: '기술', n: 3, name: '점프', start: () => [-90, -172, 0], text: '<b>점프</b> · 엑셀을 꾹! 앞에 있는 점프대를 타고 날아올라요',
      init(s) { s.air = 0; s.flew = false; const g = new THREE.Group(); g.position.set(-90, 0, -116); const a = addArrow(g, 6.5, 1.4); W.scene.add(g); T.marks.push({ g, a, base: 6.5 }); aim(-90, -116); },
      check(s, dt) { if (v().airborne) s.air += dt; else { if (s.air > 0.25) s.flew = true; s.air = 0; } bar(s.flew ? 1 : Math.min(0.9, 1 - Math.min(1, dist(-90, -116) / 56))); if (s.flew && !v().airborne) return true; if (Math.abs(v().x + 90) > 14) return '점프대를 놓쳤어요! 다시 갈게요'; if (!s.flew && !v().airborne && v().z > -104) return '조금 더 빨리 달려요! 다시 갈게요'; } },
    { sec: '기술', n: 4, name: '루프', loop: true, start: () => { const L = LOOP(); return [L.cx - L.Wsh / 2, -80, 0]; }, text: '<b>루프</b> · 엑셀을 꾹 누르고 루프로 쭉! (속도는 도와줄게요)',
      init(s) { s.lp = null; s.fellT = 0; const L = LOOP(); const g = new THREE.Group(); g.position.set(L.cx - L.Wsh / 2, 0, L.cz - 14); const a = addArrow(g, 5, 1.4); W.scene.add(g); T.marks.push({ g, a, base: 5 }); aim(L.cx - L.Wsh / 2, L.cz); },
      check(s, dt) { const V = v(); if (V.loop) { s.lp = V.loop; bar(0.5 + 0.5 * Math.min(1, (V.loop.th || 0) / (Math.PI * 2))); if (V.loop.fall) { s.fellT += dt; if (s.fellT > 1.4) return '앗, 떨어졌어요! 다시 해 볼게요'; } return; }
        if (s.lp) { if (s.lp.fall) return '앗, 떨어졌어요! 다시 해 볼게요'; return true; } bar(Math.min(0.5, (v().z + 80) / 400)); const L = LOOP(); if (V.z > L.cz + 4 || Math.abs(V.x - (L.cx - L.Wsh / 2)) > 12) return '루프를 놓쳤어요! 다시 갈게요'; } },
    { sec: '기술', n: 5, name: '주차', cap: 12, start: () => { const b = PK().bays[PK().target]; return [b.x - 17, 32, Math.PI / 2]; }, text: '<b>주차</b> · 천천히! <em>초록 칸</em>에 넣고 멈춰요 (후진도 OK)',
      init(s) { s.b = PK().bays[PK().target]; s.t = 0; box(s.b.x, s.b.z, s.b.yaw, s.b.w, s.b.d, 0x3ddc84); aim(s.b.x, s.b.z); },
      check(s, dt) { const ok = parkedIn(s.b, 0.6, 0.35); s.t = ok ? s.t + dt : 0; bar(ok ? 0.7 + s.t / 1.5 : (1 - Math.min(1, dist(s.b.x, s.b.z) / 25)) * 0.7); if (s.t > 0.5) return true; if (!PK() || v().x > s.b.x + 9 || dist(s.b.x, s.b.z) > 30) return '지나쳤어요! 다시 해 볼게요'; } },
    { sec: '완료', n: '', text: '🎉 <em>튜토리얼 완료!</em> 이제 자유롭게 달려 봐요', auto: 3.5, last: true },
  ];
  const NB = STEPS.filter(s => s.sec === '기본' && s.n).length, NT = STEPS.filter(s => s.sec === '기술' && s.n).length;

  // spotlight: dim the screen, the explained button glows green above the dim, pressing it moves on
  let spotEl = null, spotOff = null;
  function spotClear() { if (spotEl) spotEl.classList.remove('tut-focus'); if (spotOff) spotOff(); spotEl = null; spotOff = null; ui.dim.classList.remove('on'); }
  function spotOn(step) {
    const el = step.spot(); if (!el) return; spotEl = el; el.classList.add('tut-focus'); ui.dim.classList.add('on'); const idx = T.i;
    const next = () => { if (!T.active || T.i !== idx || T.st.okT >= 0) return; chime(true); spotClear(); T.st.okT = 0.6; say('좋아요! ✔', true); bar(1); };
    const onKey = (e) => { if (step.keys.includes(e.code)) next(); }; el.addEventListener('pointerdown', next); addEventListener('keydown', onKey);
    spotOff = () => { el.removeEventListener('pointerdown', next); removeEventListener('keydown', onKey); };
  }
  function setAssist(step) { const V = v(); if (!V) return; V.cap = step && step.cap ? step.cap : 0; V.loopAssist = !!(step && step.loop); const dr = !!(step && step.drift); V.driftHelp = dr; V.assist = dr ? false : S.assist !== 'off'; }
  function enter(i, retry = false) {
    clearMarks(); spotClear(); T.i = i; const step = STEPS[i]; T.st = { t: 0, okT: -1 }; bar(0); setAssist(step); ui.dir.classList.add('hidden');
    ui.step.textContent = step.n ? `${step.sec} ${step.n}/${step.sec === '기본' ? NB : NT}${step.name ? ' · ' + step.name : ''}` : step.spot ? '버튼 알아보기' : step.sec;
    const st = T.st; const go = () => { if (T.st !== st) return; say(step.text); if (step.init) step.init(st); if (step.spot) spotOn(step); st.ready = true; };
    const needJump = step.start && (retry || i === 0 || (step.sec === '기술' && step.n));
    if (needJump) { const [x, z, yaw] = step.start(); jump(x, z, yaw, go); } else go();
  }
  function start() {
    if (T.active || !(W.veh instanceof Vehicle)) return; T.active = true; T.ask = false; ui.ask.classList.add('hidden'); ui.sub.classList.remove('hidden'); document.body.classList.add('tut-on'); enter(0);
  }
  function stop(done = false) {
    if (!T.active) { ui.ask.classList.add('hidden'); T.ask = false; return; } T.active = false; clearMarks(); spotClear(); setAssist(null); ui.sub.classList.add('hidden'); ui.fade.classList.remove('on'); document.body.classList.remove('tut-on');
    if (done) { S.tutDone = true; ctx.save(); }
  }
  function compass(s) { // small arrow in the subtitle pointing at the current target, with the distance
    if (!s || s.tx === undefined || s.okT >= 0) { ui.dir.classList.add('hidden'); return; } const V = v(); const d = Math.hypot(s.tx - V.x, s.tz - V.z);
    if (d < 6) { ui.dir.classList.add('hidden'); return; } ui.dir.classList.remove('hidden'); const rel = wrapA(Math.atan2(s.tx - V.x, s.tz - V.z) - V.yaw);
    ui.dirA.style.transform = `rotate(${(-rel).toFixed(3)}rad)`; ui.dirD.textContent = Math.round(d) + 'm';
  }
  function update(dt) {
    const map = W.map; if (!map || !W.veh) return; const t = performance.now() / 1000; animMarks(t);
    if (!T.active) { askLogic(map); parkLogic(map, dt); return; }
    if (ctx.net.on || !(W.veh instanceof Vehicle)) { stop(); return; }
    const step = STEPS[T.i], s = T.st; s.t += dt; compass(s);
    if (s.okT >= 0) { s.okT += dt; if (s.okT > 1.0) { if (step.last) stop(true); else enter(T.i + 1); } return; }
    if (s.fail) { s.fail -= dt; if (s.fail <= 0) { s.fail = 0; enter(T.i, true); } return; }
    if (!s.ready) { s.t = 0; return; }
    if (step.spot) { const V = v(); V.vx = V.vz = 0; V.yawRate = 0; return; }
    if (step.auto) { bar(s.t / step.auto); if (s.t >= step.auto) { if (step.last) stop(true); else enter(T.i + 1); } return; }
    if (!step.check) return; const r = step.check(s, dt);
    if (r === true) { s.okT = 0; bar(1); chime(true); say('잘했어요! ✔', true); }
    else if (typeof r === 'string') { chime(false); say(r); s.fail = 0.7; clearMarks(); const V = v(); V.cap = 0.01; }
  }
  function askLogic(map) {
    const P0 = map.tutorial; if (!P0 || ctx.net.on || !(W.veh instanceof Vehicle)) { if (T.ask) { ui.ask.classList.add('hidden'); T.ask = false; } return; }
    const d = dist(P0.x, P0.z);
    if (d < P0.r && !T.ask && !T.declined) { T.ask = true; ui.ask.classList.remove('hidden'); }
    if (d > P0.r + 6) { if (T.ask) { ui.ask.classList.add('hidden'); T.ask = false; } T.declined = false; }
  }
  function parkLogic(map, dt) { // free practice in the parking lot: no caption outside the tutorial, a chime and a green flash on the bay
    const PKm = map.parking; if (!PKm) return; const V = W.veh, A = PKm.area; if (V.x < A.x0 - 5 || V.x > A.x1 + 5 || V.z < A.z0 - 5 || V.z > A.z1 + 5) { T.park.done = -1; return; }
    let idx = -1; for (let i = 0; i < PKm.bays.length; i++) if (!PKm.taken.has(i) && insideRect(V.x, V.z, PKm.bays[i])) { idx = i; break; }
    if (idx !== T.park.idx) { T.park.idx = idx; T.park.t = 0; if (idx < 0) T.park.done = -1; }
    if (idx < 0 || T.park.done === idx) return; T.park.t = parkedIn(PKm.bays[idx]) ? T.park.t + dt : 0;
    if (T.park.t > 0.8) { T.park.done = idx; chime(true); flash(PKm.bays[idx]); }
  }
  function flash(b) { const n0 = T.marks.length; box(b.x, b.z, b.yaw, b.w, b.d, 0x3ddc84); const m = T.marks.splice(n0)[0]; if (!m) return; m.a.visible = false; setTimeout(() => { W.scene.remove(m.g); disposeG(m.g); }, 1500); }
  function onRespawn() { if (T.active && !STEPS[T.i].spot) enter(T.i, !!STEPS[T.i].start); } // the reset button lesson just moves on
  $('tutGo').addEventListener('click', () => start());
  $('tutNo').addEventListener('click', () => { T.declined = true; T.ask = false; ui.ask.classList.add('hidden'); });
  $('tutQuit').addEventListener('click', () => stop());
  return { update, start, stop, onRespawn, goto: (i) => { if (T.active) enter(i, true); }, get active() { return T.active; }, get info() { return { i: T.i, n: STEPS.length, st: T.st, ask: T.ask, text: ui.text.textContent, head: ui.step.textContent }; } };
}
