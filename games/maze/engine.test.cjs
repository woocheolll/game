const test = require('node:test'), assert = require('node:assert/strict');
const G = require('./engine.js'), bot = require('./bot.cjs');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const start = (level = 1, first = 0) => G.act(G.newGame(undefined, Math.random, first), { type: 'level', level }, first);
const base = (o = {}) => { const g = start(); g.walls = []; g.target = 35 - 7; g.bag = G.SIGNS.filter((p) => p !== g.target); return Object.assign(g, o); };
const rolled = (g, n, seat = 0) => { const s = G.act(g, { type: 'roll' }, seat, () => 0); s.die = s.left = n; return s; };
const step = (g, to, seat = 0) => G.act(g, { type: 'step', to }, seat);

test('난이도마다 300개: 벽 12, 20, 24개, 모든 칸이 이어지고, 문양 24칸은 모서리와 그 옆에 없다', () => {
  assert.equal(G.SIGNS.length, 24); assert.ok(G.SIGNS.every((p) => ![0, 1, 6, 5, 4, 11, 30, 31, 24, 35, 34, 29].includes(p)));
  for (let i = 0; i < 900; i++) { const g = start(i % 3); assert.equal(new Set(g.walls).size, [12, 20, 24][i % 3]); assert.ok(G.whole(new Set(g.walls))); assert.equal(g.bag.length, 23); }
});
test('주사위는 1, 2, 2, 3, 3, 4', () => assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => G.act(start(), { type: 'roll' }, 0, () => i / 6).left), [1, 2, 2, 3, 3, 4]));
test('걸음을 다 쓰거나 멈추면 차례가 넘어간다', () => {
  let g = rolled(base(), 2); g = step(g, 31); assert.equal(g.turn, 0); assert.equal(g.left, 1); g = step(g, 25); assert.equal(g.turn, 1); assert.equal(g.phase, 'roll'); assert.equal(g.players[0].pos, 25);
  g = G.act(rolled(g, 3, 1), { type: 'stop' }, 1); assert.equal(g.turn, 0); assert.equal(g.players[1].pos, 5);
});
test('벽에 부딪히면 출발 칸으로 돌아가고, 그 벽은 상대 차례가 끝나면 사라진다', () => {
  let g = rolled(base({ walls: [G.edge(25, 26)] }), 4); g = step(step(step(g, 31), 25), 26);
  assert.equal(g.players[0].pos, 30); assert.equal(g.turn, 1); assert.deepEqual(G.view(g, 1).bump, { seat: 0, from: 25, to: 26 });
  g = rolled(g, 1, 1); assert.ok(g.bump); g = step(g, 4, 1); assert.equal(g.bump, null);
});
test('상대를 지나갈 수는 있지만 상대 칸과 상대 출발 칸에는 멈출 수 없다', () => {
  let g = base(); g.players[1].pos = 31; g = rolled(g, 2); const on = step(g, 31);
  assert.throws(() => G.act(on, { type: 'stop' }, 0)); assert.equal(step(on, 32).players[0].pos, 32);
  assert.throws(() => step(rolled({ ...g, phase: 'roll' }, 1), 31));
  const late = G.act(on, { type: 'timeout' }, 0); assert.equal(late.players[0].pos, 30); assert.equal(late.turn, 1);
  const h = base(); h.players[0].pos = 4; h.players[1].pos = 20; assert.throws(() => step(rolled(h, 1), 5)); assert.equal(step(rolled(h, 2), 5).players[0].pos, 5);
});
test('문양에 닿으면 걸음이 남아도 차례가 끝나고, 새 문양 위의 상대는 바로 갖는다. 5개면 승리', () => {
  let g = base({ target: 26, bag: [8, 14, 20] }); g.players[0].pos = 25; g.players[1].pos = 20; const w = step(rolled(g, 4), 26);
  assert.deepEqual(w.players[0].got, [26]); assert.deepEqual(w.players[1].got, [20]); assert.equal(w.target, 14); assert.equal(w.turn, 1);
  g.players[0].got = [1, 2, 3, 4]; const o = step(rolled(g, 4), 26); assert.equal(o.phase, 'over'); assert.equal(o.winner, 0);
  g.players[0].got = []; g.players[1].got = [1, 2, 3, 4]; assert.equal(step(rolled(g, 4), 26).winner, 1);
});
test('난이도: 고르기 전에는 못 굴리고, 시간이 지나면 직전 난이도, 자리를 바꾸면 난이도를 유지한다', () => {
  const g = G.newGame(); for (const a of [{ type: 'roll' }, { type: 'level', level: 3 }, { type: 'level', level: '0' }, { type: 'level' }]) assert.throws(() => G.act(g, a, 0));
  assert.equal(G.act(g, { type: 'timeout' }, 0).level, 1); const hard = start(2), again = G.newGame(undefined, Math.random, 1, false, hard); assert.equal(again.phase, 'pick'); assert.equal(G.act(again, { type: 'timeout' }, 1).walls.length, 24);
  const s = G.newGame(undefined, Math.random, 1, true, hard); assert.deepEqual([s.phase, s.level, s.walls.length, s.turn], ['roll', 2, 24, 1]);
  const solo = { ...G.newGame(undefined, Math.random, 1), turn: 0 }; assert.equal(G.act(solo, { type: 'level', level: 0 }, 0).turn, 1, '고른 사람과 먼저 하는 사람은 다를 수 있다');
});
test('잘못된 행동 거부', () => {
  const g = base(), r = rolled(g, 3); assert.throws(() => step(g, 31)); assert.throws(() => G.act(r, { type: 'roll' }, 0)); assert.throws(() => G.act(g, { type: 'roll' }, 1));
  for (const to of [30, 29, 36, 25, -1, '31', null, undefined]) assert.throws(() => step(r, to));
  const x = base(); x.players[0].pos = 11; assert.throws(() => step(rolled(x, 3), 12), '줄이 바뀌는 칸으로는 못 간다');
});
test('무작위와 컴퓨터 300판(난이도 섞어서): 끝까지 가고, 벽은 화면에 새지 않는다', () => {
  for (let r = 0; r < 300; r++) {
    let g = start(r % 3, r % 2), n = 0;
    while (g.phase !== 'over') {
      assert.ok(n++ < 5000); const s = g.turn, v = G.view(g, s); for (const k of ['walls', 'bag', 'seen']) assert.ok(!(k in v));
      const p = g.players[s].pos, ways = G.near(p).filter((q) => g.left > 1 || !G.closed(g, s, q)); if (g.phase === 'move') assert.ok(ways.length);
      g = G.act(g, s ? bot(G.view(g, s, true), s) : g.phase === 'roll' ? { type: 'roll' } : { type: 'step', to: pick(ways) }, s);
      assert.notEqual(g.players[0].pos === g.players[1].pos && g.phase === 'roll', true);
    }
    assert.ok(G.view(g, 0).walls);
  }
});
