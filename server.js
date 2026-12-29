// 게임방 서버. games/<이름>/ 폴더 하나가 게임 하나다.
// engine.js는 meta, newGame(names, rnd, first, settled, prev), act(state, action)을 내보내고
// bot.cjs가 있으면 컴퓨터 대전이 열린다. (보이는 상태, 자리)를 받아 행동 하나를 돌려준다.
// 숨길 정보가 있으면 view(state, seat, memory)(컴퓨터에게 줄 때만 memory가 참), 차례가 따로 없는 단계가 있으면 canAct(state, seat)와 anytime을 더한다.
// 차례마다 meta.limit초가 지나면 서버가 act(state, { type: 'timeout' })을 부른다. 차례 도중 시간을 새로 줄 때는 lap(state) 값이 바뀌게 한다.
// 시작할 때 역할이나 난이도를 고르는 게임은 phase 'pick'으로 시작한다. settled가 참이면 고르지 않고 first대로 시작한다. prev는 직전 판이다.
// 상태에는 players[].name, turn, first, phase('over'면 끝)가 있어야 한다.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { randomUUID } = require('node:crypto'), { spawn } = require('node:child_process');
const PORT = Number(process.env.PORT ?? 4700), DATA = process.env.DATA_DIR ?? path.join(__dirname, 'data'), GAMES = path.join(__dirname, 'games');
const BOT = 'bot', BOT_DELAY = Number(process.env.BOT_DELAY ?? 900);
const RESET_PASSWORD = '0000'; // 첫 화면의 초기화 버튼
const EMPTY = '빈 자리', TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
fs.mkdirSync(DATA, { recursive: true });
const read = (n, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, n), 'utf8')); } catch { return d; } };
const write = (n, v) => { const f = path.join(DATA, n); fs.writeFileSync(`${f}.tmp`, JSON.stringify(v)); fs.renameSync(`${f}.tmp`, f); };
const fail = (status, m) => { throw Object.assign(new Error(m), { status }); };

const people = new Map(Object.entries(read('people.json', {}))); // 기기 토큰 -> 닉네임
const rooms = new Map();
for (const id of fs.readdirSync(GAMES)) {
  if (!/^[\w-]+$/.test(id) || !fs.existsSync(path.join(GAMES, id, 'engine.js'))) continue;
  const engine = require(path.join(GAMES, id, 'engine.js'));
  const file = `room-${id}.json`, saved = restore(read(file, null), engine), b = path.join(GAMES, id, 'bot.cjs');
  rooms.set(id, { id, engine, file, bot: fs.existsSync(b) ? require(b) : null, streams: new Set(), ...(saved ?? { g: engine.newGame([EMPTY, EMPTY]), rev: 1, seats: [null, null] }) });
}

const nameOf = (t) => (t === BOT ? '컴퓨터' : people.get(t) ?? EMPTY);
// 'bot'을 토큰으로 보내 컴퓨터의 패를 보는 일이 없게 막는다.
// 규칙이 바뀌어 저장 형식(v)이 달라진 판은 자리만 남기고 새로 시작한다.
function restore(saved, engine) {
  if (saved && saved.g.v !== engine.newGame().v) { saved.g = engine.newGame(saved.g.players.map((p) => p.name)); saved.rev++; }
  return saved;
}
const seatOf = (r, token) => (token && token !== BOT ? r.seats.indexOf(token) : -1);
const viewOf = (r, seat, memory) => (r.engine.view ? r.engine.view(r.g, seat, memory) : r.g);
const canAct = (r, seat) => r.g.phase !== 'over' && (r.engine.canAct ? r.engine.canAct(r.g, seat) : seat === r.g.turn);
const online = (r, i) => r.seats[i] === BOT || [...r.streams].some((x) => r.seats[i] && x.token === r.seats[i]);
// 주소 조회는 윈도에서 느려서(수십 ms) 잠시 기억해 둔다.
let found = [], foundAt = -Infinity;
function addresses() {
  if (performance.now() - foundAt < 10_000) return found;
  const virtual = /vethernet|virtual|vmware|wsl|hyper-v|tailscale|zerotier|vpn|loopback/i;
  found = Object.entries(os.networkInterfaces()).filter(([n]) => !virtual.test(n)).flatMap(([, a]) => a)
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => `${a.address}:${PORT}`).sort((a, b) => b.startsWith('192.168.') - a.startsWith('192.168.'));
  foundAt = performance.now(); return found;
}
// 토큰은 다른 사람에게 내려보내지 않는다.
const seats = (r) => r.seats.map((t, i) => ({ taken: !!t, online: online(r, i), name: t ? r.g.players[i].name : null }));
const push = (r) => { tick(r); const clock = r.end ? Math.max(0, r.end - Date.now()) : null; for (const x of r.streams) x.res.write(`data: ${JSON.stringify({ g: viewOf(r, seatOf(r, x.token)), rev: r.rev, seat: seatOf(r, x.token), seats: seats(r), urls: addresses(), clock, late: r.late ?? null, ask: r.ask ?? null })}\n\n`); };
// 차례 시간. 두 자리가 차고 한 사람이라도 보고 있을 때만 흐른다. 모두 나가면 멈췄다가, 돌아오면 적어도 GRACE만큼은 준다.
const GRACE = 10_000, limitOf = (r) => (Number(process.env.TURN_LIMIT) || r.engine.meta.limit) * 1000;
function tick(r) {
  const { g, engine } = r, now = Date.now(); clearTimeout(r.alarm);
  const timed = !['setup', 'between', 'over'].includes(g.phase) && r.seats.every(Boolean) && r.seats[g.turn] !== BOT;
  const key = timed ? `${g.turn}/${engine.lap?.(g) ?? 0}` : null;
  if (key !== r.key) { r.key = key; r.left = limitOf(r); r.end = 0; }
  if (!timed || !r.seats.some((t, i) => t !== BOT && online(r, i))) {
    if (r.end) { r.left = Math.max(Math.min(GRACE, limitOf(r)), r.end - now); r.end = 0; }
    return;
  }
  r.end ||= now + r.left;
  // 끝나기 직전에 보낸 행동이 도착할 틈을 조금 준다.
  r.alarm = setTimeout(() => {
    if (r.gone) return;
    const seat = r.g.turn; try { r.g = engine.act(r.g, { type: 'timeout' }, seat); } catch (e) { return console.error(r.id, e); }
    commit(r, seat);
  }, r.end - now + 500);
}
function commit(r, late = null) { r.late = late; r.rev++; write(r.file, { g: r.g, rev: r.rev, seats: r.seats }); push(r); wake(r); }

// 컴퓨터 대전은 사람마다 따로 둔다. 친구와 두는 자리를 차지하지 않는다.
const solos = new Map();
function solo(id, token, create) {
  const base = rooms.get(id), k = `${id}-${token}`; if (!base?.bot || !people.has(token)) return null;
  let r = solos.get(k); if (r) return r;
  const file = `solo-${k}.json`, saved = restore(read(file, null), base.engine); if (!saved && !create) return null;
  r = { id, engine: base.engine, bot: base.bot, file, solo: true, streams: new Set(), ...(saved ?? { g: base.engine.newGame([nameOf(token), nameOf(BOT)]), rev: 1, seats: [token, BOT] }) };
  r.g.players[0].name = nameOf(token); solos.set(k, r); wake(r); return r;
}
function wake(r) {
  const i = r.seats.indexOf(BOT); if (i < 0 || r.timer || !canAct(r, i)) return;
  r.timer = setTimeout(() => {
    r.timer = null; if (r.gone || !canAct(r, i)) return;
    try { r.g = r.engine.act(r.g, r.bot(viewOf(r, i, true), i), i); } catch (e) { return console.error(r.id, e); }
    commit(r);
  }, BOT_DELAY * (0.8 + Math.random() * 0.4));
}

// 순서를 정해 새 판을 연다.
function restart(r, first, settled) {
  r.g = r.engine.newGame(r.seats.map(nameOf), Math.random, first, settled, r.g);
  if (r.solo && r.g.phase === 'pick') r.g.turn = 1 - r.seats.indexOf(BOT); // 컴퓨터 대전에서는 늘 사람이 고른다.
  r.key = undefined; r.ask = null; commit(r);
}

// 친구 대전은 모두 비우고, 컴퓨터 대전은 누른 사람 것만 지운다. 보던 화면은 빈자리를 받고 첫 화면으로 돌아간다.
function reset(token) {
  for (const r of rooms.values()) { r.seats = [null, null]; r.g = r.engine.newGame([EMPTY, EMPTY]); r.key = undefined; r.ask = null; commit(r); }
  for (const id of rooms.keys()) {
    const r = solo(id, token, false); if (!r) continue;
    r.seats = [null, null]; r.gone = true; push(r); solos.delete(`${id}-${token}`); fs.rmSync(path.join(DATA, r.file), { force: true }); for (const x of r.streams) x.res.end();
  }
}

async function body(req) {
  let t = ''; for await (const c of req) { t += c; if (t.length > 5000) fail(413, '요청이 너무 큽니다'); }
  try { return JSON.parse(t || '{}') ?? {}; } catch { return fail(400, '잘못된 요청입니다'); }
}
function post(p, b, req) {
  if (p === '/api/quit') {
    if (!/^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress)) fail(403, '이 컴퓨터에서만 끌 수 있습니다');
    setTimeout(() => process.exit(0), 200); return { ok: true };
  }
  if (p === '/api/home') {
    return { name: people.get(b.token) ?? null, urls: addresses(), games: [...rooms.values()].map((r) => ({ id: r.id, ...r.engine.meta, seats: seats(r), mine: seatOf(r, b.token) >= 0, solo: r.bot ? ((solo(r.id, b.token, false)?.g.phase ?? 'over') === 'over' ? 'new' : 'resume') : null })) };
  }
  if (p === '/api/reset') {
    if (b.password !== RESET_PASSWORD) fail(403, '비밀번호가 다릅니다');
    reset(b.token); return { ok: true };
  }
  if (p === '/api/name') {
    const name = String(b.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 10); if (!name) fail(400, '닉네임을 입력하세요');
    const token = people.has(b.token) ? b.token : randomUUID();
    people.set(token, name); write('people.json', Object.fromEntries(people));
    for (const r of [...rooms.values(), ...solos.values()]) { const i = seatOf(r, token); if (i >= 0 && r.g.players[i].name !== name) { r.g.players[i].name = name; commit(r); } }
    return { token, name };
  }
  const m = p.match(/^\/api\/([gs])\/([\w-]+)\/(\w+)$/); if (!m || !rooms.has(m[2])) fail(404, '없는 주소입니다');
  if (!people.has(b.token)) fail(401, '첫 화면에서 닉네임을 먼저 정하세요');
  const r = m[1] === 's' ? solo(m[2], b.token, true) : rooms.get(m[2]); if (!r) fail(404, '컴퓨터 대전이 없는 게임입니다');
  const seat = seatOf(r, b.token), { engine } = r;
  if (m[3] === 'join') {
    if (seat >= 0) { if (r.solo && r.rev === 1) commit(r); return { seat }; }
    // 자리를 지정하지 않으면 빈자리에 앉고, 없으면 구경한다.
    const i = b.seat ?? r.seats.indexOf(null); if (i === -1) return { seat: -1 };
    if (i !== 0 && i !== 1) fail(400, '자리를 고르세요');
    if (r.seats[i] && online(r, i)) fail(409, '이미 다른 사람이 앉은 자리입니다');
    if (!r.seats.some(Boolean)) r.g = engine.newGame([EMPTY, EMPTY]); // 모두 떠난 판은 새로 시작
    r.seats[i] = b.token; r.g.players[i].name = people.get(b.token); r.key = undefined; r.ask = null; commit(r); return { seat: i };
  }
  if (seat < 0) fail(403, '먼저 자리에 앉으세요');
  if (m[3] === 'leave' && r.solo) { r.gone = true; solos.delete(`${r.id}-${b.token}`); fs.rmSync(path.join(DATA, r.file), { force: true }); for (const x of r.streams) x.res.end(); return { ok: true }; }
  if (m[3] === 'leave') { r.seats[seat] = null; r.ask = null; commit(r); return { ok: true }; }
  if (m[3] === 'new') {
    // 진 사람이 먼저 한다. 비겼거나 끝나지 않은 판이면 번갈아 한다.
    const w = r.g.phase === 'over' && typeof r.g.winner === 'number' ? 1 - r.g.winner : 1 - r.g.first;
    restart(r, w); return { ok: true };
  }
  if (m[3] === 'swap') {
    // 상대가 앉아 있으면 둘 다 원할 때만 바꾼다.
    if (r.g.phase === 'pick') fail(409, '먼저 고른 뒤에 바꿀 수 있습니다');
    if (r.solo || !r.seats[1 - seat] || r.ask === 1 - seat) restart(r, 1 - r.g.first, true); else { r.ask = seat; push(r); }
    return { ok: true };
  }
  if (m[3] === 'unswap') { r.ask = null; push(r); return { ok: true }; }
  if (m[3] === 'act') {
    if (!canAct(r, seat)) fail(409, r.g.phase === 'over' ? '끝난 판입니다' : '상대 차례입니다');
    if (b.rev !== r.rev && !engine.anytime?.includes(b.action?.type)) fail(409, '화면이 바뀌었습니다. 다시 골라 주세요');
    if (b.action?.type === 'timeout') fail(400, '알 수 없는 행동');
    try { r.g = engine.act(r.g, b.action ?? {}, seat); } catch (e) { fail(400, e.message); }
    commit(r); return { ok: true };
  }
  return fail(404, '없는 주소입니다');
}

const server = http.createServer(async (req, res) => {
  const json = (c, v) => { res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); };
  const file = (f) => { if (!fs.existsSync(f)) fail(404, '없는 주소입니다'); res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] + (f.endsWith('.jpg') ? '' : '; charset=utf-8'), 'Cache-Control': f.endsWith('.jpg') ? 'max-age=86400' : 'no-cache' }); res.end(fs.readFileSync(f)); };
  try {
    // 주소로 직접 들어온 요청만 받는다(외부 웹사이트를 통한 조작 차단).
    const host = req.headers.host ?? '', origin = req.headers.origin;
    if (!/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?$/.test(host) || (origin && origin !== `http://${host}`)) fail(403, '허용되지 않은 접근입니다');
    const url = new URL(req.url, 'http://x'), p = url.pathname;
    if (req.method === 'POST') return json(200, post(p, await body(req), req));
    if (p === '/') return file(path.join(__dirname, 'home.html'));
    if (p === '/theme.css' || p === '/room.js' || /^\/img\/[\w-]+\.jpg$/.test(p)) return file(path.join(__dirname, p));
    const ev = p.match(/^\/api\/([gs])\/([\w-]+)\/events$/), r = ev && (ev[1] === 's' ? solo(ev[2], url.searchParams.get('token'), false) : rooms.get(ev[2]));
    if (r) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      const x = { res, token: url.searchParams.get('token') }; r.streams.add(x);
      req.on('close', () => { r.streams.delete(x); push(r); });
      return push(r);
    }
    const g = p.match(/^\/g\/([\w-]+)(?:\/([\w-]+\.(?:html|js|css|svg))?)?$/);
    if (!g || !rooms.has(g[1])) fail(404, '없는 주소입니다');
    if (!p.slice(3).includes('/')) { res.writeHead(302, { Location: `${p}/` }); return res.end(); }
    file(path.join(GAMES, g[1], g[2] ?? 'index.html'));
  } catch (e) { json(e.status ?? 500, { error: e.status ? e.message : '서버 오류' }); if (!e.status) console.error(e); }
});
const open = () => process.argv.includes('--open') && process.platform === 'win32' && spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}`], { stdio: 'ignore', detached: true, windowsHide: true }).unref();
server.on('error', (e) => { console.error(e.message); if (e.code === 'EADDRINUSE') open(); process.exitCode = 1; });
server.listen(PORT, '0.0.0.0', () => { console.log(`휴대폰 접속 주소: ${addresses().map((a) => `http://${a}`).join('  ') || '네트워크 없음'}`); open(); });
setInterval(() => { for (const r of [...rooms.values(), ...solos.values()]) for (const x of r.streams) x.res.write(': ping\n\n'); }, 20_000).unref();
