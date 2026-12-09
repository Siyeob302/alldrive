// Online multiplayer: WebRTC data channels through PeerJS (works on static hosting such as GitHub Pages).
// The room host relays everything, so every player only needs one connection.
const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'rdrive-k7-';
const MAX = 6;

let LIBP = null;
function loadLib() {
  if (window.peerjs && window.peerjs.Peer) return Promise.resolve(window.peerjs.Peer); if (LIBP) return LIBP;
  LIBP = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = LIB; s.async = true;
    s.onload = () => (window.peerjs && window.peerjs.Peer ? res(window.peerjs.Peer) : rej(new Error('lib')));
    s.onerror = () => rej(new Error('lib')); document.head.appendChild(s);
  }); LIBP.catch(() => { LIBP = null; }); return LIBP;
}
// fetch the PeerJS library in the background so pressing 멀티 doesn't wait for it
export function preloadNet() { loadLib().catch(() => { }); }
const rand4 = () => String(1000 + Math.floor(Math.random() * 9000));
function peerOpts() {
  const o = { debug: 0, config: { iceCandidatePoolSize: 4, iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] } };
  const dbg = new URLSearchParams(location.search).get('peer'); // local test server, e.g. ?peer=127.0.0.1:9000
  if (dbg) { const [host, port] = dbg.split(':'); Object.assign(o, { host, port: +port || 9000, path: '/', secure: false, key: 'peerjs' }); }
  return o;
}
const ERR = { 'unavailable-id': '이미 쓰고 있는 방 번호예요', 'peer-unavailable': '그 번호의 방을 찾지 못했어요', network: '인터넷 연결을 확인해 주세요', 'server-error': '연결 서버에 문제가 있어요. 잠시 후 다시 해 보세요', 'socket-error': '연결 서버에 닿지 못했어요', 'socket-closed': '연결 서버와 끊어졌어요', 'browser-incompatible': '이 브라우저는 멀티를 지원하지 않아요', 'webrtc': '상대와 직접 연결하지 못했어요. 다른 네트워크(와이파이)로 해 보세요' };

export const net = {
  on: false, host: false, code: '', id: '', me: null, players: new Map(), room: {},
  peer: null, conns: new Map(), hostConn: null, status: '',
  onMessage: null, onPlayers: null, onClose: null, onStatus: null,
  setStatus(s) { this.status = s; this.onStatus && this.onStatus(s); },
  // open a signalling connection as soon as the multiplayer menu opens; 방 만들기 / 참가 then reuse it (saves 1~3 s)
  async warm() {
    if (this.on || this.spare) return; const sp = { code: rand4() }; this.spare = sp;
    sp.ready = loadLib().then(Peer => this.mkPeer(Peer, PREFIX + sp.code)); sp.ready.catch(() => { if (this.spare === sp) this.spare = null; });
    sp.t = setTimeout(() => { if (this.spare === sp) { this.spare = null; sp.ready.then(p => p.destroy()).catch(() => { }); } }, 240000);
  },
  async takeSpare() { const sp = this.spare; this.spare = null; if (!sp) return null; clearTimeout(sp.t); try { const p = await sp.ready; if (p.destroyed || p.disconnected) { try { p.destroy(); } catch (_) { } return null; } return { p, code: sp.code }; } catch (_) { return null; } },
  async create(me) {
    this.leave(true); const Peer = await loadLib().catch(() => { throw new Error('멀티 기능을 불러오지 못했어요 (인터넷 확인)'); });
    const sp = await this.takeSpare(); if (sp) { this.adopt(sp.p); this.code = sp.code; }
    for (let tries = 0; tries < 4 && !this.code; tries++) {
      const code = rand4();
      try { await this.openPeer(Peer, PREFIX + code); this.code = code; break; } catch (e) { if (e.type !== 'unavailable-id' || tries === 3) throw new Error(ERR[e.type] || '방을 만들지 못했어요'); }
    }
    this.on = true; this.host = true; this.me = { ...me, id: this.id }; this.players.clear(); this.players.set(this.id, this.me);
    this.peer.on('connection', (c) => this.accept(c));
    this.setStatus('방 번호 ' + this.code); this.changed(); return this.code;
  },
  async join(code, me) {
    this.leave(true); code = String(code).replace(/\D/g, ''); if (code.length !== 4) throw new Error('방 번호 4자리를 입력해 주세요');
    const Peer = await loadLib().catch(() => { throw new Error('멀티 기능을 불러오지 못했어요 (인터넷 확인)'); });
    const sp = await this.takeSpare();
    if (sp && sp.code !== code) { this.adopt(sp.p); this.peer.on('connection', (x) => { try { x.close(); } catch (_) { } }); }
    else { if (sp) sp.p.destroy(); try { await this.openPeer(Peer, PREFIX + 'g' + Math.random().toString(36).slice(2, 10)); } catch (e) { throw new Error(ERR[e.type] || '연결하지 못했어요'); } }
    this.setStatus('방에 연결하는 중…');
    const c = await new Promise((res, rej) => {
      let done = false; const tries = [], timers = [];
      const end = (err, conn) => { if (done) return; done = true; for (const t of timers) clearTimeout(t); this.peer.off('error', fail); for (const o of tries) if (o !== conn) { try { o.close(); } catch (_) { } } if (err) rej(err); else res(conn); };
      const fail = (e) => end(new Error(ERR[e && e.type] || '그 번호의 방을 찾지 못했어요'));
      const attempt = () => { if (done) return; const x = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { name: me.name } }); tries.push(x); x.on('open', () => end(null, x)); x.on('error', () => { }); };
      this.peer.on('error', fail); attempt(); timers.push(setTimeout(attempt, 2000), setTimeout(attempt, 4500), setTimeout(attempt, 7500), setTimeout(() => end(new Error('응답이 없어요. 방 번호를 확인하거나 다른 네트워크로 해 보세요')), 14000));
    });
    this.hostConn = c; this.code = code; this.on = true; this.host = false; this.me = { ...me, id: this.id };
    c.on('data', (d) => this.fromHost(d));
    c.on('close', () => this.lost('방을 만든 친구가 나가서 방이 닫혔어요'));
    this.peer.on('error', (e) => { if (e.type === 'network' || e.type === 'disconnected') this.setStatus('연결이 불안정해요…'); });
    c.send({ t: 'hello', p: this.me });
    this.setStatus('방 ' + code + ' 참가 중'); return code;
  },
  mkPeer(Peer, id) {
    return new Promise((res, rej) => {
      const p = id ? new Peer(id, peerOpts()) : new Peer(peerOpts());
      const to = setTimeout(() => { p.destroy(); rej({ type: 'socket-error' }); }, 12000);
      p.once('open', () => { clearTimeout(to); res(p); });
      p.once('error', (e) => { clearTimeout(to); p.destroy(); rej(e); });
    });
  },
  adopt(p) { this.peer = p; this.id = p.id; p.on('disconnected', () => { if (this.on && !p.destroyed) { try { p.reconnect(); } catch (_) { } } }); },
  async openPeer(Peer, id) { this.adopt(await this.mkPeer(Peer, id)); },
  // ---- host side
  accept(c) {
    c.on('data', (d) => this.fromClient(c.peer, d, c));
    c.on('close', () => { if (this.conns.get(c.peer) === c) this.drop(c.peer); });
    c.on('error', () => { if (this.conns.get(c.peer) === c) this.drop(c.peer); });
  },
  drop(id) { if (!this.conns.has(id) && !this.players.has(id)) return; this.conns.delete(id); if (this.players.delete(id)) { this.broadcast({ t: 'leave', id }); this.onMessage && this.onMessage(id, 'leave', {}); this.changed(); } },
  fromClient(id, d, conn) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hello') { const cap = Math.min(MAX, this.room.size || MAX); const busy = (this.room.mode === 'race' || this.room.mode === 'tag') && this.room.state && this.room.state !== 'lobby'; if (this.players.size >= cap || busy) { try { conn.send({ t: busy ? 'busy' : 'full' }); } catch (_) { } setTimeout(() => conn.close(), 300); return; } this.conns.set(id, conn); const p = { ...(d.p || {}), id }; p.name = String(p.name || '드라이버').slice(0, 12); this.players.set(id, p); const c = conn; if (c) c.send({ t: 'welcome', you: id, players: [...this.players.values()], room: this.room }); this.broadcast({ t: 'join', p }, id); this.changed(); return; }
    if (!this.players.has(id)) return;
    if (d.t === 'info') { Object.assign(this.players.get(id), d.p || {}, { id }); this.broadcast({ t: 'info', p: this.players.get(id) }, id); this.changed(); this.onMessage && this.onMessage(id, 'info', this.players.get(id)); return; }
    if (d.t === 'ping') { const c = this.conns.get(id); if (c) c.send({ t: 'pong', ts: d.ts }); return; }
    d.i = id; this.broadcast(d, id); this.onMessage && this.onMessage(id, d.t, d);
  },
  broadcast(msg, except) { for (const [id, c] of this.conns) if (id !== except && c.open) { try { c.send(msg); } catch (_) { } } },
  // ---- client side
  fromHost(d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'welcome') { this.id = d.you; this.players.clear(); for (const p of d.players) this.players.set(p.id, p); this.room = d.room || this.room; this.changed(); this.onMessage && this.onMessage('host', 'welcome', this.room); return; }
    if (d.t === 'full') { this.lost('방이 꽉 찼어요'); return; }
    if (d.t === 'busy') { this.lost('지금 대결 중인 방이에요 · 끝나면 다시 들어와 주세요'); return; }
    if (d.t === 'join' || d.t === 'info') { this.players.set(d.p.id, d.p); this.changed(); if (d.t === 'info') this.onMessage && this.onMessage(d.p.id, 'info', d.p); return; }
    if (d.t === 'leave') { this.players.delete(d.id); this.changed(); this.onMessage && this.onMessage(d.id, 'leave', {}); return; }
    if (d.t === 'room') { this.room = d; this.onMessage && this.onMessage('host', 'room', d); return; }
    if (d.t === 'pong') { this.ping = performance.now() - d.ts; return; }
    this.onMessage && this.onMessage(d.i, d.t, d);
  },
  // ---- common
  send(t, data = {}) {
    if (!this.on) return; const msg = Object.assign({ t }, data);
    if (this.host) { msg.i = this.id; this.broadcast(msg); } else if (this.hostConn && this.hostConn.open) { try { this.hostConn.send(msg); } catch (_) { } }
  },
  setRoom(room) { if (!this.on || !this.host) return; this.room = { t: 'room', ...room }; this.broadcast(this.room); },
  updateMe(p) { if (!this.on) return; Object.assign(this.me, p); if (this.host) { this.players.set(this.id, this.me); this.broadcast({ t: 'info', p: this.me }); this.changed(); } else this.send('info', { p }); },
  pingHost() { if (this.on && !this.host) this.send('ping', { ts: performance.now() }); },
  changed() { this.onPlayers && this.onPlayers([...this.players.values()]); },
  lost(reason) { const was = this.on; this.leave(true); this.status = reason || this.status; if (was) this.onClose && this.onClose(reason); },
  leave(silent) {
    const was = this.on; this.on = false; this.host = false; this.code = '';
    try { if (this.hostConn) this.hostConn.close(); } catch (_) { } for (const c of this.conns.values()) { try { c.close(); } catch (_) { } }
    this.conns.clear(); this.hostConn = null; this.players.clear(); this.room = {};
    if (this.peer) { try { this.peer.destroy(); } catch (_) { } this.peer = null; } this.id = '';
    if (was && !silent) this.changed(); this.setStatus('');
  },
};
