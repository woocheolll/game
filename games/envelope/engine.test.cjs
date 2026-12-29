const test = require('node:test'), assert = require('node:assert/strict');
const G = require('./engine.js');
const B = G.BLANK;
const T = (n, c = 0, up = false) => ({ n, c, up, miss: [] });
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const ready = (g) => [0, 1].reduce((s, i) => G.act(s, { type: 'ready', order: s.players[i].tiles.map((_, k) => k) }, i), g);
function base(mine, foe, deck = [T(9, 1), T(10, 1)]) { const g = ready(G.newGame()); g.players[0].tiles = mine; g.players[1].tiles = foe; g.deck = deck; g.phase = 'draw'; return g; }

test('놓을 자리: 숫자는 순서대로, 백지는 어디든, 백지 옆 숫자는 양쪽 모두', () => {
  const h = [T(3), T(B, 1), T(7)];
  assert.deepEqual(G.slots(h, T(5)), [1, 2]); assert.deepEqual(G.slots(h, T(B)), [0, 1, 2, 3]); assert.deepEqual(G.slots(h, T(3, 1)), [1, 2]); assert.deepEqual(G.slots(h, T(1)), [0]);
});
test('상대 화면은 백지를 가졌을 때와 숫자를 가졌을 때 완전히 같다', () => {
  const foe = [T(2), T(8)], same = (a, b, m) => { for (const s of [1, -1]) assert.deepEqual(G.view(a, s), G.view(b, s), m); };
  const steps = [{ type: 'draw', color: 1 }, { type: 'guess', i: 0, n: 2, slot: 1 }, { type: 'stop', slot: 1 }];
  let a = base([T(3), T(11)], foe, [T(B, 1), T(10, 1)]), b = base([T(3), T(11)], foe, [T(9, 1), T(10, 1)]);
  same(a, b, '시작'); for (const s of steps) { a = G.act(a, s, 0); b = G.act(b, s, 0); same(a, b, s.type); }
  let x = G.newGame(), y = JSON.parse(JSON.stringify(x));
  x.players[0].tiles = [T(B, 1), T(3), T(5), T(8)]; y.players[0].tiles = [T(1, 0), T(3), T(5), T(8)]; y.players[1] = JSON.parse(JSON.stringify(x.players[1])); y.deck = x.deck;
  x = G.act(x, { type: 'ready', order: [1, 0, 2, 3] }, 0); y = G.act(y, { type: 'ready', order: [0, 1, 2, 3] }, 0);
  same(x, y, '준비 중 백지를 옮겨도 모른다');
});
test('백지의 첫 자리는 고르게 흩어진다', () => {
  const n = [0, 0, 0, 0]; for (let i = 0; i < 20000; i++) for (const p of G.newGame().players) { const b = p.tiles.filter((t) => t.n === B); if (b.length === 1) n[p.tiles.indexOf(b[0])]++; }
  const s = n.reduce((a, b) => a + b); n.forEach((x) => assert.ok(Math.abs(x / s - 0.25) < 0.03, n.join()));
});
test('틀리면 뽑은 봉투 공개, 더미가 없으면 내 봉투 하나 공개', () => {
  let g = G.act(base([T(3)], [T(2), T(8)]), { type: 'draw', color: 1 }, 0); g = G.act(g, { type: 'guess', i: 0, n: 5, slot: 1 }, 0);
  assert.equal(g.players[0].tiles[1].up, true); assert.equal(g.turn, 1); assert.deepEqual(g.players[1].tiles[0].miss, [5]);
  let e = base([T(3)], [T(2), T(8)], []); e.phase = 'guess'; e = G.act(e, { type: 'guess', i: 0, n: 5 }, 0);
  assert.equal(e.phase, 'expose'); e = G.act(e, { type: 'expose', i: 0 }, 0); assert.equal(e.winner, 1);
});
test('숫자는 색마다 0~11과 백지, 0은 늘 맨 왼쪽 숫자', () => {
  const g = G.newGame(), all = [...g.deck, ...g.players.flatMap((p) => p.tiles)];
  for (const c of [0, 1]) assert.deepEqual(all.filter((t) => t.c === c).map((t) => G.label(t.n)).sort(), [...Array(12).keys()].map(String).concat('백지').sort());
  assert.deepEqual(G.slots([T(1), T(4)], T(0)), [0]); assert.deepEqual(G.slots([T(0), T(4)], T(0, 1)), [1]);
  const w = G.act(G.act(base([T(3)], [T(0), T(B)]), { type: 'draw', color: 1 }, 0), { type: 'guess', i: 0, n: 0, slot: 1 }, 0);
  assert.equal(w.players[1].tiles[0].up, true); assert.equal(G.act(w, { type: 'guess', i: 1, n: B, slot: 1 }, 0).winner, 0);
});
test('잘못된 행동 거부', () => {
  const g = G.act(base([T(3), T(9)], [T(2), T(8, 0, true)]), { type: 'draw', color: 1 }, 0);
  for (const a of [{ type: 'stop', slot: 1 }, { type: 'guess', i: 1, n: 8, slot: 1 }, { type: 'guess', i: 0, n: 2, slot: 0 }, { type: 'guess', i: 0, n: 13, slot: 2 }, { type: 'guess', i: 'x', n: 2, slot: 2 }]) assert.throws(() => G.act(g, a, 0));
  assert.throws(() => G.act(g, { type: 'draw', color: 0 }, 1));
});
test('무작위 1000판: 끝까지 진행, 26장 유지, 순서 유지, 숨은 숫자 미노출', () => {
  for (let r = 0; r < 1000; r++) {
    let g = ready(G.newGame()), n = 0;
    while (g.phase !== 'over' && n++ < 2000) {
      const s = g.turn, v = G.view(g, s), foe = v.players[1 - s].tiles, slot = v.drawn ? pick(v.drawn.slots) : undefined;
      foe.forEach((t) => assert.equal('n' in t, t.up));
      const o = G.view(g, 1 - s).drawn; if (o) assert.deepEqual(Object.keys(o), ['c']);
      const hid = (t) => t.map((x, i) => (x.up ? -1 : i)).filter((i) => i >= 0);
      const i = pick(hid(foe));
      const a = g.phase === 'draw' ? { type: 'draw', color: pick([0, 1].filter((c) => v.left[c])) } : g.phase === 'expose' ? { type: 'expose', i: pick(hid(v.players[s].tiles)) }
        : g.hit && Math.random() < 0.5 ? { type: 'stop', slot } : { type: 'guess', i, slot, n: pick(Array.from({ length: 13 }, (_, k) => k).filter((k) => !foe[i].miss.includes(k))) };
      g = G.act(g, a, s);
      assert.equal(g.deck.length + (g.drawn ? 1 : 0) + g.players[0].tiles.length + g.players[1].tiles.length, 26);
      assert.ok(g.players.every((p) => G.sorted(p.tiles)));
    }
    assert.equal(g.phase, 'over');
  }
});
test('시간 초과: 뽑기 전, 뽑은 뒤, 맞힌 뒤, 공개할 때 모두 차례가 넘어간다', () => {
  const E = require('./engine.js'), out = (g) => E.act(g, { type: 'timeout' }, 0);
  for (let k = 0; k < 200; k++) {
    let g = E.newGame(); for (const s of [0, 1]) g = E.act(g, { type: 'ready', order: [0, 1, 2, 3] }, s);
    assert.equal(out(g).turn, 1); assert.equal(out(g).players[0].tiles.length, 4);
    const d = E.act(g, { type: 'draw', color: k % 2 }, 0), a = out(d); assert.equal(a.turn, 1); assert.equal(a.drawn, null);
    assert.equal(a.players[0].tiles.length, 5); assert.equal(a.players[0].tiles.filter((t) => t.up).length, 1); assert.ok(E.sorted(a.players[0].tiles));
    const slot = E.slots(d.players[0].tiles, d.drawn)[0], h = E.act(d, { type: 'guess', i: 0, n: d.players[1].tiles[0].n, slot }, 0);
    assert.notEqual(E.lap(h), E.lap(d)); assert.equal(out(h).players[0].tiles.filter((t) => t.up).length, 0); assert.equal(out(h).turn, 1);
    const x = { ...g, deck: [], phase: 'expose' }; assert.equal(out(x).players[0].tiles.filter((t) => t.up).length, 1); assert.equal(out(x).turn, 1);
  }
});
