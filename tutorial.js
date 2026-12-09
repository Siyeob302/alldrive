// Practice-ground tutorial: optional, started from the glowing pad. Subtitles appear only here.
// Basics first (gas, steering, brake, reverse, camera), then techniques (hard stop, slalom, drift, jump, loop, parking).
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
  const ui = { sub: $('tutSub'), text: $('tutText'), step: $('tutStep'), bar: $('tutBar'), ask: $('tutAsk'), fade: $('tutFade') };

  // ---------------------------------------------------------------- 3D guide markers
  function clearMarks() { for (const m of T.marks) { W.scene.remove(m.g); m.g.traverse(o => { if (o.geometry && o.geometry !== ARROW_G) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } T.marks = []; }
  function addArrow(g, y) { const a = new THREE.Mesh(arrowGeo(), new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, fog: false, toneMapped: false })); a.position.y = y; g.add(a); return a; }
  function gate(x, z, yaw, R = 3.2, col = 0x40c8ff) { // an upright ring to drive through
    const g = new THREE.Group(); const y = W.map.height(x, z); g.position.set(x, y, z); g.rotation.y = yaw;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.2, 10, 48), glowMat(col, 0.95)); ring.position.y = R + 0.2; g.add(ring);
    const disk = new THREE.Mesh(new THREE.CircleGeometry(R, 40), glowMat(col, 0.12)); disk.position.y = R + 0.2; g.add(disk);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 30, 8, 1, true), glowMat(col, 0.35)); beam.position.y = R * 2 + 15; g.add(beam);
    const a = addArrow(g, R * 2 + 1.6); W.scene.add(g); const m = { g, ring, a, x, z, base: R * 2 + 1.6 }; T.marks.push(m); return m;
  }
  function box(x, z, yaw, w, d, col = 0xffd23f) { // a glowing rectangle on the ground
    const g = new THREE.Group(); g.position.set(x, W.map.height(x, z) + 0.04, z); g.rotation.y = yaw; const mat = glowMat(col, 0.95);
    for (const [px, pz, sx, sz] of [[0, d / 2, w, 0.22], [0, -d / 2, w, 0.22], [w / 2, 0, 0.22, d], [-w / 2, 0, 0.22, d]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat); p.rotation.x = -Math.PI / 2; p.position.set(px, 0, pz); g.add(p); }
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(w, d), glowMat(col, 0.16)); fill.rotation.x = -Math.PI / 2; g.add(fill);
    const a = addArrow(g, 4.2); W.scene.add(g); const m = { g, a, x, z, base: 4.2, fill }; T.marks.push(m); return m;
  }
  function line(x, z, yaw, w, col = 0xff3b2f) { // a stop line across the lane
    const g = new THREE.Group(); g.position.set(x, W.map.height(x, z) + 0.04, z); g.rotation.y = yaw;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.7), glowMat(col, 0.95)); p.rotation.x = -Math.PI / 2; g.add(p);
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), glowMat(col, 0.9)); post.position.set(s * w / 2, 1.2, 0); g.add(post); }
    W.scene.add(g); const m = { g, x, z }; T.marks.push(m); return m;
  }
  function animMarks(t) { for (const m of T.marks) { if (m.a) { m.a.position.y = m.base + Math.sin(t * 3) * 0.45; m.a.rotation.y = t * 1.6; } if (m.ring) m.ring.rotation.z = t * 0.8; if (m.fill) m.fill.material.opacity = 0.12 + 0.08 * Math.sin(t * 4); } }

  // ---------------------------------------------------------------- helpers
  const v = () => W.veh; const kmh = () => Math.abs(v().vLong || 0) * 3.6;
  const dist = (x, z) => Math.hypot(v().x - x, v().z - z);
  function say(html, ok = false) { ui.text.innerHTML = html; ui.sub.classList.toggle('ok', ok); }
  function bar(f) { ui.bar.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; }
  function chime(up = true) { const A = ctx.audio; if (!A || !A.ctx || !A.fx) return; const c = A.ctx, t = c.currentTime; (up ? [880, 1320] : [520, 390]).forEach((f, k) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + k * 0.11); g.gain.linearRampToValueAtTime(0.16, t + k * 0.11 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + k * 0.11 + 0.45); o.connect(g).connect(A.fx); o.start(t + k * 0.11); o.stop(t + k * 0.11 + 0.5); }); }
  function jump(x, z, yaw, after) { ui.fade.classList.add('on'); setTimeout(() => { if (!T.active) { ui.fade.classList.remove('on'); return; } ctx.resetProps(); ctx.teleport(x, z, yaw); after && after(); setTimeout(() => ui.fade.classList.remove('on'), 60); }, 260); }
  function insideRect(px, pz, b, tol = 0) { const dx = px - b.x, dz = pz - b.z; const c = Math.cos(b.yaw), s = Math.sin(b.yaw); const u = dx * c - dz * s, w = dx * s + dz * c; return Math.abs(u) <= b.w / 2 + tol && Math.abs(w) <= b.d / 2 + tol; }
  function carCorners() { const V = v(), d = V.d; const hw = d.W / 2, hl = d.L / 2, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw); return [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => [V.x + cy * a * hw + sy * b * hl, V.z - sy * a * hw + cy * b * hl]); }
  function parkedIn(b) { const V = v(); const tol = 0.35 + Math.max(0, V.d.W - b.w) / 2 + Math.max(0, V.d.L - b.d) / 2; if (!carCorners().every(([x, z]) => insideRect(x, z, b, tol))) return false; const da = Math.abs(wrapA(V.yaw - b.yaw)); return Math.min(da, Math.PI - da) < 0.2 && V.speed < 0.25; }

  // ---------------------------------------------------------------- the lesson plan
  const P = () => W.map.tutorial; const PK = () => W.map.parking; const LOOP = () => (W.map.loops || [])[0];
  const STEPS = [
    { sec: '시작', n: '', text: '튜토리얼을 시작할게요! 🙂<br>아래 <em>자막</em>을 보고 따라 해 보세요.', start: () => [P().x, P().z, 0], auto: 3 },
    // --- basics
    { sec: '기본', n: 1, start: () => [P().x, P().z, 0], text: '오른쪽 아래 <em>엑셀</em> 페달을 꾹 누르면 앞으로 가요.<br>앞에 있는 <em>파란 고리</em>를 지나가 보세요! <small>(PC: W 또는 ↑)</small>',
      init(s) { s.m = gate(18, -74, 0); }, check(s) { bar(1 - Math.min(1, dist(s.m.x, s.m.z) / 34)); if (dist(s.m.x, s.m.z) < 3.6) return true; if (dist(18, -90) > 70) return '고리에서 너무 멀어졌어요. 다시 해 봐요!'; } },
    { sec: '기본', n: 2, start: () => [18, -84, 0], text: '왼쪽 아래 <em>핸들</em>을 돌리면 방향이 바뀌어요.<br>살짝 <em>왼쪽</em>에 있는 고리를 지나가요! <small>(PC: A D 또는 ← →)</small>',
      init(s) { s.m = gate(36, -48, 0.4); }, check(s) { bar(1 - Math.min(1, dist(s.m.x, s.m.z) / 30)); if (dist(s.m.x, s.m.z) < 3.6) return true; if (dist(s.m.x, s.m.z) > 60) return '고리를 놓쳤어요. 다시 해 봐요!'; } },
    { sec: '기본', n: 3, start: () => [33, -56, 0.4], text: '왼쪽 <em>브레이크</em> 페달로 속도를 줄여요.<br><em>노란 칸</em> 안에서 딱 멈춰 보세요! <small>(PC: S 또는 ↓)</small>',
      init(s) { s.b = { x: 46, z: -20, yaw: 0.4, w: 5, d: 9 }; box(s.b.x, s.b.z, s.b.yaw, s.b.w, s.b.d); s.t = 0; },
      check(s, dt) { const inn = insideRect(v().x, v().z, s.b); s.t = inn && v().speed < 0.3 ? s.t + dt : 0; bar(inn ? 0.6 + s.t : 1 - Math.min(1, dist(s.b.x, s.b.z) / 40) * 0.6); if (s.t > 0.4) return true; if (dist(s.b.x, s.b.z) > 32) return '칸을 지나쳤어요! 조금 더 일찍 브레이크를 밟아요.'; } },
    { sec: '기본', n: 4, text: '브레이크를 <em>계속 누르고 있으면 후진</em>해요.<br>뒤로 <em>6 m</em> 가 보세요!',
      init(s) { s.x0 = v().x; s.z0 = v().z; }, check(s) { const d = Math.hypot(v().x - s.x0, v().z - s.z0); const back = v().gear < 0 ? d : 0; bar(back / 6); if (back >= 6) return true; } },
    { sec: '기본', n: 5, text: '오른쪽 위 <em>1인칭 · 3인칭</em> 버튼을 눌러 보세요.<br>운전석 시점과 뒤에서 보는 시점이 바뀌어요.',
      init(s) { s.cam = S.cam; s.t = 0; }, check(s, dt) { s.t += dt; bar(S.cam !== s.cam ? 1 : Math.min(0.9, s.t / 20)); if (S.cam !== s.cam) return true; if (s.t > 20) return true; } },
    { sec: '기술', n: '', text: '기본 끝! 잘했어요 👏<br>이제 여러 가지 <em>기술</em>을 배워 볼까요?', auto: 3.2 },
    // --- techniques
    { sec: '기술', n: 1, name: '급정거', start: () => [96, -90, 0], text: '<b>급정거</b> · 속도를 <em>60 km/h</em> 넘게 올린 다음,<br><em>빨간 선</em> 앞에서 브레이크를 꽉 밟아 멈춰요!',
      init(s) { line(96, 8, 0, 12); s.top = 0; },
      check(s) { s.top = Math.max(s.top, kmh()); const front = v().z + Math.cos(v().yaw) * v().d.L / 2; bar(Math.min(1, s.top / 60) * 0.6 + (s.top >= 60 ? 0.4 * (1 - Math.min(1, kmh() / 60)) : 0));
        if (front > 8.4) return s.top >= 60 ? '선을 넘었어요! 조금 더 일찍 브레이크를 밟아요.' : '60 km/h 넘게 달린 다음에 멈춰야 해요. 다시!';
        if (s.top >= 60 && v().speed < 0.3) return true; if (Math.abs(v().x - 96) > 30) return '길에서 벗어났어요. 다시 해 봐요!'; } },
    { sec: '기술', n: 2, name: '슬라럼', start: () => [70, -64, 0], text: '<b>슬라럼</b> · 콘 사이를 <em>지그재그</em>로 빠져나가요.<br>파란 고리를 차례대로 지나가요!',
      init(s) { s.pts = []; for (let i = 0; i < 6; i++) s.pts.push([70 + (i % 2 ? -3.4 : 3.4), -40 + i * 11]); s.k = 0; s.m = gate(s.pts[0][0], s.pts[0][1], 0, 2.2); },
      check(s) { const [px, pz] = s.pts[s.k]; bar(s.k / s.pts.length); if (Math.hypot(v().x - px, v().z - pz) < 2.8) { s.k++; chime(); clearMarks(); if (s.k >= s.pts.length) return true; s.m = gate(s.pts[s.k][0], s.pts[s.k][1], 0, 2.2); }
        else if (v().z > pz + 5) return '고리를 놓쳤어요! 천천히 다시 해 봐요.'; } },
    { sec: '기술', n: 3, name: '드리프트', start: () => [150, 151, Math.PI / 2], text: '<b>드리프트</b> · 노란 원을 따라 돌면서 <em>핸들을 크게 꺾어</em><br>차 뒤가 옆으로 미끄러지게 해요. <em>3초</em> 버티기!',
      init(s) { s.acc = 0; const g = new THREE.Group(); g.position.set(150, 0.05, 170); const a = addArrow(g, 6); W.scene.add(g); T.marks.push({ g, a, base: 6 }); },
      check(s, dt) { const V = v(); const slip = Math.abs(Math.atan2(V.vLat, Math.max(Math.abs(V.vLong), 0.5))); if (slip > 0.18 && slip < 1.35 && V.speed > 5 && dist(150, 170) < 36) s.acc += dt; bar(s.acc / 3); if (s.acc >= 3) return true; if (dist(150, 170) > 70) return '원에서 너무 멀어졌어요. 다시 해 봐요!'; } },
    { sec: '기술', n: 4, name: '점프', start: () => [-90, -178, 0], text: '<b>점프</b> · 앞에 있는 <em>40+</em> 점프대로 쭉 달려서 날아올라요!<br>40 km/h 넘게 달려야 멀리 날아요.',
      init(s) { s.air = 0; s.flew = false; const g = new THREE.Group(); g.position.set(-90, 0, -116); const a = addArrow(g, 6.5); W.scene.add(g); T.marks.push({ g, a, base: 6.5 }); },
      check(s, dt) { if (v().airborne) s.air += dt; else { if (s.air > 0.35) s.flew = true; s.air = 0; } bar(s.flew ? 1 : Math.min(0.95, Math.max(s.air / 0.35, 1 - Math.min(1, dist(-90, -116) / 60)))); if (s.flew && !v().airborne) return true; if (v().z > -50 || Math.abs(v().x + 90) > 30) return '점프대를 놓쳤어요. 다시 해 봐요!'; } },
    { sec: '기술', n: 5, name: '루프', start: () => { const L = LOOP(); return [L.cx - L.Wsh / 2, -80, 0]; }, text: '<b>루프</b> · <em>90 km/h</em> 넘게 쭉 달려서<br>앞에 있는 루프를 한 바퀴 돌아요!',
      init(s) { s.lp = null; s.fellT = 0; const L = LOOP(); const g = new THREE.Group(); g.position.set(L.cx - L.Wsh / 2, 0, L.cz - 14); const a = addArrow(g, 5); W.scene.add(g); T.marks.push({ g, a, base: 5 }); },
      check(s, dt) { const V = v(); if (V.loop) { s.lp = V.loop; bar(0.5 + 0.5 * Math.min(1, (V.loop.th || 0) / (Math.PI * 2))); if (V.loop.fall) { s.fellT += dt; if (s.fellT > 1.4) return '속도가 모자랐어요! 더 빨리 달려 봐요.'; } return; }
        if (s.lp) { if (s.lp.fall) return '속도가 모자랐어요! 더 빨리 달려 봐요.'; return true; } bar(Math.min(0.5, kmh() / 180)); const L = LOOP(); if (V.z > L.cz + 20) return '루프를 놓쳤어요. 다시 해 봐요!'; } },
    { sec: '기술', n: 6, name: '주차', start: () => [206, 32, Math.PI / 2], text: '<b>주차</b> · 주차장에 왔어요! <em>초록 칸</em>에 차를 쏙 넣고 멈춰요.<br>앞으로 넣어도, <em>후진</em>으로 넣어도 돼요.',
      init(s) { s.b = PK().bays[PK().target]; s.t = 0; box(s.b.x, s.b.z, s.b.yaw, s.b.w, s.b.d, 0x3ddc84); },
      check(s, dt) { const ok = parkedIn(s.b); s.t = ok ? s.t + dt : 0; bar(ok ? 0.7 + s.t / 2 : (1 - Math.min(1, dist(s.b.x, s.b.z) / 40)) * 0.7); if (s.t > 0.6) return true; if (!PK() || dist(244, 66) > 90) return '주차장에서 너무 멀어졌어요. 다시 해 봐요!'; } },
    { sec: '완료', n: '', text: '🎉 <em>튜토리얼 완료!</em><br>이제 연습장을 자유롭게 달려 봐요. 주차장에서 주차 연습도 할 수 있어요.', auto: 4.5, last: true },
  ];
  const NB = STEPS.filter(s => s.sec === '기본' && s.n).length, NT = STEPS.filter(s => s.sec === '기술' && s.n).length;

  function enter(i, retry = false) {
    clearMarks(); T.i = i; const step = STEPS[i]; T.st = { t: 0, okT: -1 }; bar(0);
    ui.step.textContent = step.n ? `${step.sec} ${step.n}/${step.sec === '기본' ? NB : NT}${step.name ? ' · ' + step.name : ''}` : step.sec;
    const st = T.st; const go = () => { if (T.st !== st) return; say(step.text); if (step.init) step.init(st); st.ready = true; };
    const needJump = step.start && (retry || i === 0 || (step.sec === '기술' && step.n));
    if (needJump) { const [x, z, yaw] = step.start(); jump(x, z, yaw, go); } else go();
  }
  function start() {
    if (T.active || !(W.veh instanceof Vehicle)) return; T.active = true; T.ask = false; ui.ask.classList.add('hidden'); ui.sub.classList.remove('hidden'); document.body.classList.add('tut-on'); enter(0);
  }
  function stop(done = false) {
    if (!T.active) { ui.ask.classList.add('hidden'); T.ask = false; return; } T.active = false; clearMarks(); ui.sub.classList.add('hidden'); ui.fade.classList.remove('on'); document.body.classList.remove('tut-on');
    if (done) { S.tutDone = true; ctx.save(); }
  }
  function update(dt) {
    const map = W.map; if (!map || !W.veh) return; const t = performance.now() / 1000; animMarks(t);
    if (!T.active) { askLogic(map); parkLogic(map, dt); return; }
    if (ctx.net.on || !(W.veh instanceof Vehicle)) { stop(); return; }
    const step = STEPS[T.i], s = T.st; s.t += dt;
    if (s.okT >= 0) { s.okT += dt; if (s.okT > 1.1) { if (step.last) stop(true); else enter(T.i + 1); } return; }
    if (s.fail) { s.fail -= dt; if (s.fail <= 0) { s.fail = 0; enter(T.i, true); } return; }
    if (!s.ready) { s.t = 0; return; }
    if (step.auto) { bar(s.t / step.auto); if (s.t >= step.auto) { if (step.last) stop(true); else enter(T.i + 1); } return; }
    if (!step.check || !s.ready) return; const r = step.check(s, dt);
    if (r === true) { s.okT = 0; bar(1); chime(true); say('잘했어요! ✔', true); }
    else if (typeof r === 'string') { chime(false); say(r); s.fail = 1.6; clearMarks(); }
  }
  function askLogic(map) {
    const P0 = map.tutorial; if (!P0 || ctx.net.on || !(W.veh instanceof Vehicle)) { if (T.ask) { ui.ask.classList.add('hidden'); T.ask = false; } return; }
    const d = dist(P0.x, P0.z);
    if (d < P0.r && !T.ask && !T.declined) { T.ask = true; ui.ask.classList.remove('hidden'); }
    if (d > P0.r + 6) { if (T.ask) { ui.ask.classList.add('hidden'); T.ask = false; } T.declined = false; }
  }
  function parkLogic(map, dt) { // free practice in the parking lot: a short note when a car sits neatly in a bay
    const PKm = map.parking; if (!PKm) return; const V = W.veh, A = PKm.area; if (V.x < A.x0 - 5 || V.x > A.x1 + 5 || V.z < A.z0 - 5 || V.z > A.z1 + 5) { T.park.done = -1; return; }
    let idx = -1; for (let i = 0; i < PKm.bays.length; i++) if (!PKm.taken.has(i) && insideRect(V.x, V.z, PKm.bays[i])) { idx = i; break; }
    if (idx !== T.park.idx) { T.park.idx = idx; T.park.t = 0; if (idx < 0) T.park.done = -1; }
    if (idx < 0 || T.park.done === idx) return; T.park.t = parkedIn(PKm.bays[idx]) ? T.park.t + dt : 0;
    if (T.park.t > 0.8) { T.park.done = idx; chime(true); flash(PKm.bays[idx]); } // no caption outside the tutorial: a chime and a green flash on the bay
  }
  function flash(b) { const n0 = T.marks.length; box(b.x, b.z, b.yaw, b.w, b.d, 0x3ddc84); const m = T.marks.splice(n0)[0]; if (!m) return; m.a.visible = false; setTimeout(() => { W.scene.remove(m.g); m.g.traverse(o => { if (o.geometry && o.geometry !== ARROW_G) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }, 1500);
  }
  function onRespawn() { if (T.active) enter(T.i, !!STEPS[T.i].start); }
  $('tutGo').addEventListener('click', () => start());
  $('tutNo').addEventListener('click', () => { T.declined = true; T.ask = false; ui.ask.classList.add('hidden'); });
  $('tutQuit').addEventListener('click', () => stop());
  return { update, start, stop, onRespawn, goto: (i) => { if (T.active) enter(i, true); }, get active() { return T.active; }, get info() { return { i: T.i, n: STEPS.length, st: T.st, ask: T.ask, text: ui.text.textContent, head: ui.step.textContent }; } };
}
