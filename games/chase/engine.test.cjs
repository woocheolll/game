const test = require('node:test'), assert = require('node:assert/strict');
const G = require('./engine.js');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const start = (first = 0) => G.newGame(undefined, Math.random, first, true);
const T = (n, up = false, sprint = []) => ({ n, sprint, up, at: [3, 2, 0] });
/** 도망자(0번) 손패와 은신처를 정해 둔 판 */
const set = (hand, trail, over = {}) => ({ ...start(), phase: 'place', players: [{ name: '가', hand }, { name: '나', hand: [] }], trail: [T(0, true), ...trail], ...over });

test('준비: 도망자는 1, 2, 3, 42와 낮은 더미 3장, 가운데 더미 2장', () => {
  const g = start(), h = g.players[0].hand; assert.equal(h.length, 9); assert.deepEqual(h.slice(0, 4), [1, 2, 3, 42]);
  assert.deepEqual(h.slice(4).map(G.deckOf), [0, 0, 0, 1, 1]); assert.deepEqual(g.decks.map((d) => d.length), [8, 12, 13]); assert.equal(g.players[1].hand.length, 0);
  assert.equal(start(1).players[1].hand.length, 9);
});
test('첫 차례: 도망자는 뽑지 않고 1~2장 놓고, 수사관은 2장 뽑는다. 이후에는 1장씩', () => {
  let g = start(); assert.throws(() => G.act(g, { type: 'draw', deck: 0 })); assert.throws(() => G.act(g, { type: 'end' }));
  g = G.act(g, { type: 'place', n: 1, sprint: [] }); assert.equal(g.turn, 0); assert.equal(G.act(g, { type: 'end' }).turn, 1);
  g = G.act(g, { type: 'place', n: 3, sprint: [] }); assert.equal(g.turn, 1);
  g = G.act(g, { type: 'draw', deck: 2 }); assert.equal(g.phase, 'draw'); assert.throws(() => G.act(g, { type: 'guess', ns: [1] })); g = G.act(g, { type: 'draw', deck: 0 }); assert.equal(g.phase, 'guess');
  g = G.act(g, { type: 'guess', ns: [2] }); assert.equal(g.turn, 0); g = G.act(g, { type: 'draw', deck: 1 }); g = G.act(g, { type: 'more' }); assert.equal(g.players[0].hand.length, 9); assert.equal(g.decks[0].length, 6);
  g = G.act(g, { type: 'draw', deck: 1 }); assert.equal(g.phase, 'guess');
});
test('은신처는 3까지, 도약 카드의 발자국(홀수 1, 짝수 2)만큼 더', () => {
  const h = [1, 2, 4, 5, 6, 7, 42]; assert.equal(G.blocked(h, 1, 4, []), null); assert.match(G.blocked(h, 1, 5, []), /1개/);
  assert.equal(G.blocked(h, 1, 6, [2]), null); assert.match(G.blocked(h, 1, 7, [2]), /1개/); assert.equal(G.blocked(h, 1, 7, [2, 5]), null);
  assert.equal(G.blocked(h, 1, 4, [2, 5]), null, '속임수 도약'); assert.ok(G.blocked(h, 4, 4, [])); assert.ok(G.blocked(h, 1, 4, [4])); assert.ok(G.blocked(h, 1, 4, [2, 2])); assert.ok(G.blocked(h, 1, 4, [42])); assert.ok(G.blocked(h, 1, 3, []));
});
test('수사: 여러 개는 모두 맞아야 열리고, 도약 카드 숫자는 틀린 것이다', () => {
  const g = set([], [T(3), T(8, false, [2]), T(10)], { phase: 'guess', turn: 1 }), go = (...ns) => G.act(g, { type: 'guess', ns });
  assert.equal(go(2).trail.filter((t) => t.up).length, 1); assert.equal(go(3, 9).trail.filter((t) => t.up).length, 1);
  assert.deepEqual(go(8, 3).trail.map((t) => t.up), [true, true, true, false]); assert.equal(go(8, 3).turn, 0);
  const w = go(10, 3, 8); assert.equal(w.phase, 'over'); assert.equal(w.winner, 1); for (const ns of [[], [0], [42], [3, 3], '3', [1.5]]) assert.throws(() => G.act(g, { type: 'guess', ns }));
});
test('42번: 29보다 높은 은신처가 공개돼 있으면 바로 탈출, 아니면 마지막 추적', () => {
  const end = { type: 'place', n: 42, sprint: [] };
  assert.equal(G.act(set([42], [T(30, true), T(39)]), end).winner, 0);
  const h = G.act(set([42], [T(29, true), T(33), T(39)]), end); assert.equal(h.phase, 'hunt'); assert.equal(h.turn, 1);
  const a = G.act(h, { type: 'guess', ns: [33] }); assert.equal(a.phase, 'hunt'); assert.equal(a.turn, 1); assert.notEqual(G.lap(a), G.lap(h));
  assert.equal(G.act(a, { type: 'guess', ns: [39] }).winner, 1); assert.equal(G.act(a, { type: 'guess', ns: [38] }).winner, 0); assert.equal(G.act(a, { type: 'timeout' }).winner, 0);
});
test('시간 초과: 차례만 넘어간다', () => {
  const g = start(), a = G.act(g, { type: 'timeout' }); assert.equal(a.turn, 1); assert.equal(a.phase, 'draw'); const b = G.act(a, { type: 'timeout' }); assert.equal(b.turn, 0); assert.equal(b.phase, 'draw'); assert.equal(b.players[1].hand.length, 0);
});
test('무작위 500판: 43장 유지, 상대에게 숨은 숫자가 새지 않는다', () => {
  for (let k = 0; k < 500; k++) {
    let g = start(k % 2), i = 0;
    while (g.phase !== 'over' && i++ < 400) {
      const p = g.players[g.turn], last = g.trail.at(-1).n; let a;
      const can = p.hand.flatMap((n) => [[], ...p.hand.map((x) => [x]), p.hand.filter((x) => x !== n && x !== 42).slice(0, 4)].map((s) => ({ n, sprint: s }))).filter((x) => !G.blocked(p.hand, last, x.n, x.sprint));
      if (Math.random() < 0.05) a = { type: 'timeout' }; else if (g.phase === 'draw') a = { type: 'draw', deck: pick([0, 1, 2].filter((d) => g.decks[d].length)) };
      else if (g.phase === 'guess' || g.phase === 'hunt') a = { type: 'guess', ns: [pick([...Array(41).keys()].map((x) => x + 1).filter((n) => !g.trail.some((t) => t.up && t.n === n)))] };
      else a = can.length ? { type: 'place', ...pick(can) } : g.phase === 'start' ? { type: 'end' } : { type: 'more' };
      g = G.act(g, a);
      const all = [...g.decks.flat(), ...g.players.flatMap((x) => x.hand), ...g.trail.flatMap((t) => [t.n, ...t.sprint])]; assert.equal(all.length, 43); assert.equal(new Set(all).size, 43);
      if (g.phase !== 'over') for (const s of [1 - g.first, -1]) {
        const v = G.view(g, s); assert.equal(v.decks, undefined); assert.equal(v.players[g.first].hand, undefined);
        v.trail.forEach((t) => { if (!t.up) assert.deepEqual(Object.keys(t).sort(), ['at', 's', 'up']); });
      }
      if (g.phase !== 'over') assert.equal(G.view(g, g.first).players[1 - g.first].hand, undefined);
    }
  }
});
test('컴퓨터 수사관: 확률이 실제 은신처를 배제하지 않는다', () => {
  const bot = require('./bot.cjs');
  for (let k = 0; k < 60; k++) {
    let g = start(); while (g.phase !== 'over') {
      if (g.turn === 1) { const v = G.view(g, 1), seen = new Set([...v.players[1].hand, ...v.trail.filter((t) => t.up).flatMap((t) => [t.n, ...t.sprint])]), p = bot.odds(v.trail, v.tries, seen); g.trail.forEach((t) => { if (!t.up) assert.ok(p[t.n] > 0); }); }
      g = G.act(g, bot(G.view(g, g.turn), g.turn));
    }
  }
});
test('역할 고르기: 고르기 전에는 카드를 받지 않고, 고른 대로 정해진다', () => {
  const g = G.newGame(undefined, Math.random, 1); assert.equal(g.phase, 'pick'); assert.equal(g.turn, 1); assert.ok(g.players.every((p) => !p.hand.length));
  assert.throws(() => G.act(g, { type: 'role', run: true }, 0)); assert.throws(() => G.act(g, { type: 'draw', deck: 0 }, 1)); assert.throws(() => G.act(g, { type: 'role' }, 1));
  for (const [a, first] of [[{ type: 'role', run: true }, 1], [{ type: 'role', run: false }, 0], [{ type: 'timeout' }, 1]]) { const h = G.act(g, a, 1); assert.equal(h.first, first); assert.equal(h.turn, first); assert.equal(h.phase, 'start'); assert.equal(h.players[first].hand.length, 9); assert.equal(h.players[1 - first].hand.length, 0); }
});
