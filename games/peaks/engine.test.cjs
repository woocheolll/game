const test = require('node:test'), assert = require('node:assert/strict');
const G = require('./engine.js');
const C = (s, n, k = 0) => G.CARDS.find((c) => c.s === s && c.n === n && (n || c.id % 12 === k)), pick = (a) => a[Math.floor(Math.random() * a.length)];
test('구성: 60장, 손패 8장, 더미 44장', () => { const g = G.newGame(); assert.equal(G.CARDS.length, 60); assert.equal(g.deck.length, 44); assert.ok(g.players.every((p) => p.hand.length === 8)); });
test('점수: 20을 먼저 빼고 장비 배수를 곱한다', () => {
  const r = (gear, ...n) => [...Array(gear).keys()].map((k) => C(0, 0, k)).concat(n.map((x) => C(0, x)));
  assert.equal(G.worth([]), 0); assert.equal(G.worth(r(0, 5, 8, 10)), 3); assert.equal(G.worth(r(1, 4, 6)), -20); assert.equal(G.worth(r(3)), -80);
  assert.equal(G.worth(r(2, 6, 7, 8, 9)), 30); assert.equal(G.worth(r(1, 2, 3, 4, 5, 6, 7, 8)), 30); assert.equal(G.worth(r(3, 2, 3, 4, 5, 6, 7, 8, 9, 10)), 136);
});
test('오름차순과 장비 순서', () => {
  assert.ok(G.fits([C(0, 0)], C(0, 0, 1))); assert.ok(G.fits([C(0, 4)], C(0, 5))); assert.ok(!G.fits([C(0, 4)], C(0, 3))); assert.ok(!G.fits([C(0, 4)], C(0, 0)));
});
test('방금 버린 카드는 못 가져오고, 다음 사람은 가져올 수 있다', () => {
  let g = G.newGame(); const c = g.players[0].hand[0]; g = G.act(g, { type: 'discard', id: c.id }, 0);
  assert.throws(() => G.act(g, { type: 'draw', from: c.s }, 0), /방금/); assert.throws(() => G.act(g, { type: 'draw', from: 'x' }, 0)); assert.throws(() => G.act(g, { type: 'draw', from: 'deck' }, 1));
  g = G.act(g, { type: 'draw', from: 'deck' }, 0); g = G.act(g, { type: 'discard', id: g.players[1].hand.find((x) => x.s !== c.s).id }, 1);
  g = G.act(g, { type: 'draw', from: c.s }, 1); assert.ok(g.players[1].hand.some((x) => x.id === c.id));
});
test('앞선 사람이 다음 라운드를 먼저 시작한다', () => {
  let g = G.newGame(); g.deck = g.deck.slice(0, 1); g.players[1].routes[0] = [C(0, 9), C(0, 10), C(0, 8)]; g.phase = 'draw'; g = G.act(g, { type: 'draw', from: 'deck' }, 0);
  assert.equal(g.phase, 'between'); assert.deepEqual(g.players.map((p) => p.total), [0, 7]);
  g = G.act(g, { type: 'ready' }, 0); assert.throws(() => G.act(g, { type: 'ready' }, 0)); g = G.act(g, { type: 'ready' }, 1); assert.equal(g.round, 2); assert.equal(g.turn, 1);
});
test('무작위 300판: 3라운드로 끝나고, 60장이 유지되고, 상대 손패는 새지 않는다', () => {
  for (let k = 0; k < 300; k++) {
    let g = G.newGame(), n = 0;
    while (g.phase !== 'over' && n++ < 5000) {
      const s = G.canAct(g, 0) ? 0 : 1, v = G.view(g, s), o = v.players[1 - s]; assert.equal(o.hand, undefined); assert.equal(v.deck, undefined);
      const p = g.players[s], c = g.phase === 'place' && pick(p.hand);
      g = G.act(g, g.phase === 'between' ? { type: 'ready' } : c ? { type: G.fits(p.routes[c.s], c) && Math.random() < 0.5 ? 'play' : 'discard', id: c.id } : { type: 'draw', from: pick(['deck', 'deck', ...G.drawable(g)]) }, s);
      assert.equal(g.deck.length + g.piles.flat().length + g.players.reduce((a, x) => a + x.hand.length + x.routes.flat().length, 0), 60);
    }
    assert.equal(g.round, 3); assert.ok(g.players.every((p) => p.scores.length === 3 && p.total === p.scores.reduce((a, b) => a + b)));
  }
});
test('시간 초과: 카드를 내기 전이면 넘기고, 낸 뒤면 더미에서 뽑아 준다', () => {
  const E = require('./engine.js'), g = E.newGame(), t = E.act(g, { type: 'timeout' }, 0);
  assert.equal(t.turn, 1); assert.equal(t.deck.length, g.deck.length); assert.equal(t.players[0].hand.length, 8);
  const d = E.act(g, { type: 'discard', id: g.players[0].hand[0].id }, 0), u = E.act(d, { type: 'timeout' }, 0);
  assert.equal(u.turn, 1); assert.equal(u.phase, 'place'); assert.equal(u.players[0].hand.length, 8); assert.equal(u.deck.length, g.deck.length - 1);
  d.deck.length = 1; assert.equal(E.act(d, { type: 'timeout' }, 0).phase, 'between');
});
