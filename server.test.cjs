const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 10_000) => { const end = Date.now() + ms; while (!f() && Date.now() < end) await wait(20); };
async function boot(t, port, limit = 1) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'room-')), U = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: port, DATA_DIR: dir, TURN_LIMIT: limit, BOT_DELAY: 20 }, stdio: 'ignore' });
  t.after(() => { srv.kill(); });
  const post = async (p, v) => { const r = await fetch(`${U}/api/${p}`, { method: 'POST', body: JSON.stringify(v) }); return { status: r.status, ...(await r.json()) }; };
  for (let i = 0; i < 200; i++) { try { await fetch(U); break; } catch { await wait(100); } }
  const watch = async (p, token) => {
    const c = new AbortController(), w = { all: [], stop: () => c.abort() }, r = await fetch(`${U}/api/${p}/events?token=${token}`, { signal: c.signal }); t.after(w.stop);
    (async () => { let s = ''; for await (const x of r.body.pipeThrough(new TextDecoderStream())) { s += x; let i; while ((i = s.indexOf('\n\n')) >= 0) { if (s.startsWith('data: ')) w.all.push(JSON.parse(s.slice(6, i))); s = s.slice(i + 2); } } })().catch(() => {});
    while (!w.all.length) await wait(20); return w;
  };
  return { post, watch, join: async (p, name) => { const { token } = await post('name', { name }); await post(`${p}/join`, { token }); return token; } };
}
test('친구 대전: 둘이 앉아야 시간이 흐르고, 지나면 넘어가며, 아무도 없으면 멈춘다', async (t) => {
  const s = await boot(t, 4781), a = await s.join('g/omok', '하나'), wa = await s.watch('g/omok', a);
  await wait(1800); assert.equal(wa.all.at(-1).clock, null); assert.equal(wa.all.at(-1).g.turn, 0);
  await s.join('g/omok', '두리'); await until(() => wa.all.at(-1).clock !== null);
  const x = wa.all.at(-1); assert.ok(x.clock > 0 && x.clock <= 1000); assert.equal(x.late, null);
  assert.equal((await s.post('g/omok/act', { token: a, rev: x.rev, action: { type: 'timeout' } })).status, 400);
  await until(() => wa.all.at(-1).g.turn === 1); const y = wa.all.at(-1); assert.equal(y.g.turn, 1); assert.equal(y.late, 0); assert.equal(y.g.moves, 0);
  assert.equal((await s.post('g/omok/act', { token: a, rev: y.rev, action: { type: 'put', at: 0 } })).status, 409);
  wa.stop(); await wait(2200); const wb = await s.watch('g/omok', a); assert.equal(wb.all[0].rev, y.rev);
});
test('컴퓨터 대전: 내 차례에만 시간이 흐른다', async (t) => {
  const s = await boot(t, 4782), a = await s.join('s/omok', '하나'), w = await s.watch('s/omok', a);
  await until(() => w.all.at(-1).g.moves === 1 && w.all.at(-1).g.turn === 0); const bot = w.all.filter((x) => x.g.turn === 1), mine = w.all.at(-1);
  assert.ok(bot.length && bot.every((x) => x.clock === null)); assert.equal(mine.g.turn, 0); assert.ok(mine.clock > 0); assert.equal(mine.g.moves, 1);
});
test('새 판은 진 사람이 먼저, 자리 바꾸기는 상대가 수락해야 된다', async (t) => {
  const s = await boot(t, 4783, 600), a = await s.join('g/omok', '하나'), b = await s.join('g/omok', '두리'), w = await s.watch('g/omok', a), now = () => w.all.at(-1);
  const go = async (token, p, v = {}) => { const r = await s.post(`g/omok/${p}`, { token, rev: now().rev, ...v }); await wait(60); return r; };
  const win = async (first, second) => { for (let i = 0; i < 5; i++) { await go(first, 'act', { action: { type: 'put', at: i } }); if (i < 4) await go(second, 'act', { action: { type: 'put', at: 30 + i } }); } };
  await win(a, b); assert.equal(now().g.winner, 0); await go(a, 'new'); assert.equal(now().g.first, 1);
  await win(b, a); assert.equal(now().g.winner, 1); await go(b, 'new'); assert.equal(now().g.first, 0);
  await go(a, 'swap'); assert.equal(now().ask, 0); assert.equal(now().g.first, 0); await go(a, 'swap'); assert.equal(now().g.first, 0, '혼자 두 번 눌러도 안 바뀐다');
  await go(b, 'unswap'); assert.equal(now().ask, null); assert.equal(now().g.first, 0);
  await go(a, 'swap'); await go(b, 'swap'); assert.equal(now().g.first, 1); assert.equal(now().ask, null);
});
test('도망자: 컴퓨터 대전은 늘 사람이 고르고, 자리를 바꾸면 역할이 바뀐다', async (t) => {
  const s = await boot(t, 4784, 600), a = await s.join('s/chase', '하나'), w = await s.watch('s/chase', a), now = () => w.all.at(-1);
  for (let k = 0; k < 2; k++) {
    assert.equal(now().g.phase, 'pick'); assert.equal(now().g.turn, 0); assert.equal((await s.post('s/chase/swap', { token: a })).status, 409);
    await s.post('s/chase/act', { token: a, rev: now().rev, action: { type: 'role', run: false } }); await until(() => now().g.first === 1); assert.equal(now().g.players[0].hand.length, 0);
    await s.post('s/chase/swap', { token: a }); await until(() => now().g.first === 0); assert.equal(now().g.players[0].hand.length, 9); await s.post('s/chase/new', { token: a }); await until(() => now().g.phase === 'pick');
  }
});
test('초기화: 비밀번호가 맞아야 하고, 친구 대전과 내 컴퓨터 대전만 지우며 닉네임은 남는다', async (t) => {
  const s = await boot(t, 4785, 600), a = await s.join('g/omok', '하나'), b = await s.join('g/omok', '두리'), w = await s.watch('g/omok', a);
  await s.post('g/omok/act', { token: a, rev: w.all.at(-1).rev, action: { type: 'put', at: 0 } }); await until(() => w.all.at(-1).g.moves === 1);
  for (const token of [a, b]) await s.post('s/peaks/join', { token }); const me = await s.watch('s/peaks', a), get = async (token) => { const h = await s.post('home', { token }); return { name: h.name, ...h.games.find((g) => g.id === 'omok'), solo: h.games.find((g) => g.id === 'peaks').solo }; };
  for (const password of ['1234', '', undefined, 0, null]) assert.equal((await s.post('reset', { token: a, password })).status, 403);
  assert.equal((await get(a)).mine, true); assert.equal((await get(a)).solo, 'resume');
  assert.equal((await s.post('reset', { token: a, password: '0000' })).status, 200);
  await until(() => w.all.at(-1).seat === -1 && me.all.at(-1).seat === -1);
  for (const x of [w.all.at(-1), me.all.at(-1)]) assert.deepEqual([x.seat, x.seats.some((q) => q.taken)], [-1, false]);
  assert.equal(w.all.at(-1).g.moves, 0); const A = await get(a), B = await get(b);
  assert.deepEqual([A.name, A.mine, A.solo], ['하나', false, 'new']); assert.deepEqual([B.name, B.mine, B.solo], ['두리', false, 'resume']);
  assert.equal((await s.post('g/omok/join', { token: b })).seat, 0);
});
test('안개 미로: 컴퓨터 대전은 사람이 난이도를 고르고, 먼저 할 차례와 난이도는 따로 지켜진다', async (t) => {
  const s = await boot(t, 4786, 600), a = await s.join('s/maze', '하나'), w = await s.watch('s/maze', a), now = () => w.all.at(-1);
  const level = (n) => s.post('s/maze/act', { token: a, rev: now().rev, action: { type: 'level', level: n } });
  assert.equal(now().g.phase, 'pick'); await level(2); await until(() => now().g.phase === 'roll'); assert.equal(now().g.level, 2); assert.equal(now().g.turn, 0); assert.ok(!('walls' in now().g));
  await s.post('s/maze/new', { token: a }); await until(() => now().g.phase === 'pick'); assert.deepEqual([now().g.turn, now().g.first, now().g.level], [0, 1, 2]);
  const n = w.all.length; await level(0); await until(() => w.all.length > n + 1); assert.equal(w.all[n].g.turn, 1, '진행은 컴퓨터 먼저'); assert.equal(w.all[n].g.level, 0);
  await s.post('s/maze/swap', { token: a }); await until(() => now().g.first === 0); assert.equal(now().g.phase, 'roll'); assert.equal(now().g.level, 0);
});
