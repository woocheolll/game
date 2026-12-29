const test = require('node:test'), assert = require('node:assert/strict');
const G = require('./engine.js');
const sum = (a) => a.reduce((x, y) => x + y, 0), pick = (a) => a[Math.floor(Math.random() * a.length)];
const takes = (g) => { const o = []; for (let m = 1; m < 32; m++) o.push([0, 1, 2, 3, 4].map((i) => (m >> i) & 1)); for (let i = 0; i < 5; i++) { const s = [0, 0, 0, 0, 0]; s[i] = 2; o.push(s); } return o.filter((s) => G.checkTake(g, s).ok); };
test('구성: 12장 공개, 90장, 재료 4개씩, 의뢰 3개', () => {
  const g = G.newGame(); assert.deepEqual(g.rows.map((r) => r.length), [4, 4, 4]); assert.deepEqual(G.ALL.map((d) => d.length), [20, 30, 40]);
  assert.deepEqual(g.supply, [4, 4, 4, 4, 4, 7]); assert.equal(g.jobs.length, 3);
  const all = G.ALL.flat(); assert.equal(new Set(all.map((c) => c.id)).size, 90); assert.equal(new Set(all.map((c) => c.name)).size, 90);
  for (let k = 0; k < 5; k++) { assert.equal(sum(all.map((c) => c.cost[k])), sum(all.map((c) => c.cost[0]))); assert.equal(all.filter((c) => c.kind === k).length, 18); }
});
test('모으기: 다른 3개, 같은 2개는 4개 남았을 때만', () => {
  const g = G.newGame(); assert.ok(G.checkTake(g, [1, 1, 1, 0, 0]).ok); assert.ok(G.checkTake(g, [2, 0, 0, 0, 0]).ok);
  for (const s of [[1, 1, 0, 0, 0], [2, 1, 0, 0, 0], [1, 1, 1, 1, 0]]) assert.ok(!G.checkTake(g, s).ok);
  g.supply[0] = 3; assert.ok(!G.checkTake(g, [2, 0, 0, 0, 0]).ok); g.supply = [1, 1, 0, 0, 0, 7]; assert.ok(G.checkTake(g, [1, 1, 0, 0, 0]).ok);
});
test('찜: 공개 카드는 바로 채워지고, 더미 카드는 상대에게 안 보인다', () => {
  let g = G.newGame(); const id = g.rows[0][1].id; g = G.act(g, { type: 'hold', id });
  assert.equal(g.rows[0].filter(Boolean).length, 4); assert.equal(g.players[0].mats[5], 1); assert.equal(G.view(g, 1).players[0].held[0].id, id);
  g = G.act(g, { type: 'hold', deck: 2 }); const c = g.players[1].held[0];
  assert.deepEqual(G.view(g, 0).players[1].held, [{ back: true, tier: 2 }]); assert.equal(G.view(g, 1).players[1].held[0].id, c.id);
  assert.ok(!JSON.stringify(G.view(g, 0)).includes(`"${c.id}"`)); assert.equal(G.view(g, 0).decks, undefined); assert.ok(!g.log.join().includes(c.name));
  g.players[0].held = [c, c, c]; assert.throws(() => G.act(g, { type: 'hold', deck: 0 }), /3장/);
  g.players[0].held = []; g.supply[5] = 0; assert.equal(G.act(g, { type: 'hold', deck: 0 }).players[0].mats[5], 1, '달조각이 없어도 찜은 된다');
});
test('할인과 달조각 결제, 10개 제한', () => {
  const p = { mats: [1, 0, 0, 0, 0, 1], tools: [1, 0, 0, 0, 0] };
  assert.deepEqual(G.payment(p, { cost: [2, 1, 0, 0, 0] }), { pay: [1, 0, 0, 0, 0, 1], short: 0 }); assert.equal(G.payment(p, { cost: [2, 3, 0, 0, 0] }).short, 2);
  let g = G.newGame(); g.players[0].mats = [2, 2, 2, 2, 0, 0]; g = G.act(g, { type: 'take', sel: [1, 1, 1, 0, 0] }); assert.equal(g.phase, 'return'); assert.equal(g.turn, 0);
  g = G.act(g, { type: 'return', kind: 0 }); assert.equal(g.turn, 1);
});
test('의뢰는 한 차례에 하나만', () => {
  let g = G.newGame(); g.players[0].tools = [9, 9, 9, 9, 9]; g = G.act(g, { type: 'take', sel: [1, 1, 1, 0, 0] });
  assert.equal(g.players[0].jobs.length, 1); assert.equal(g.jobs.length, 2); assert.equal(G.score(g.players[0]), 3);
});
test('15점이면 차례 수를 맞춰 끝내고, 동점은 작품이 적은 쪽', () => {
  const g = G.newGame(), c = (pts) => ({ pts, kind: 0 }); g.players[0].made = [c(5), c(5), c(5)]; g.players[1].made = [c(5), c(5), c(4), c(1)];
  const a = G.act(g, { type: 'take', sel: [1, 1, 1, 0, 0] }); assert.equal(a.phase, 'play');
  const b = G.act(a, { type: 'take', sel: [0, 0, 1, 1, 1] }); assert.equal(b.phase, 'over'); assert.equal(b.winner, 0);
});
test('무작위 300판에서 재료와 카드 수가 유지된다', () => {
  for (let r = 0; r < 300; r++) {
    let g = G.newGame();
    for (let n = 0; n < 400 && g.phase !== 'over'; n++) {
      const p = g.players[g.turn], t = takes(g), buy = [...g.rows.flat(), ...p.held].filter((c) => c && !G.payment(p, c).short), d = [0, 1, 2].filter((i) => g.decks[i].length);
      const a = g.phase === 'return' ? { type: 'return', kind: pick(p.mats.map((x, i) => (x ? i : -1)).filter((i) => i >= 0)) } : buy.length && Math.random() < 0.6 ? { type: 'make', id: pick(buy).id }
        : p.held.length < 3 && d.length && (!t.length || Math.random() < 0.15) ? { type: 'hold', deck: pick(d) } : t.length ? { type: 'take', sel: pick(t) } : buy.length ? { type: 'make', id: buy[0].id } : { type: 'pass' };
      g = G.act(g, a);
      for (let i = 0; i < 6; i++) { assert.ok(g.supply[i] >= 0); assert.equal(g.supply[i] + g.players[0].mats[i] + g.players[1].mats[i], i === 5 ? 7 : 4); }
      assert.equal(sum(g.players.map((x) => x.made.length + x.held.length)) + g.rows.flat().filter(Boolean).length + sum(g.decks.map((x) => x.length)), 90);
      if (g.phase === 'play') assert.ok(g.players.every((x) => sum(x.mats) <= 10));
    }
  }
});
test('시간 초과: 차례가 넘어가고, 반납하던 중이면 10개로 맞춘다', () => {
  const E = require('./engine.js'), g = E.newGame(), t = E.act(g, { type: 'timeout' }); assert.equal(t.turn, 1); assert.deepEqual(t.players[0].mats, g.players[0].mats);
  g.phase = 'return'; g.players[0].mats = [4, 3, 2, 1, 0, 2]; const r = E.act(g, { type: 'timeout' });
  assert.deepEqual(r.players[0].mats, [2, 3, 2, 1, 0, 2]); assert.equal(r.supply[0], g.supply[0] + 2); assert.equal(r.turn, 1); assert.equal(r.phase, 'play');
});
