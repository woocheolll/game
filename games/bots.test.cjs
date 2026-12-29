const test = require('node:test'), assert = require('node:assert/strict');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const load = (id) => [require(`./${id}/engine.js`), require(`./${id}/bot.cjs`)];
/** 컴퓨터(0번)와 상대를 n판 붙인다. */
function duel(id, foe, n, budget = 80) {
  const [G, bot] = load(id), r = { win: 0, draw: 0, slow: 0 };
  for (let k = 0; k < n; k++) {
    let g = G.newGame(undefined, Math.random, k % 2), i = 0;
    while (g.phase !== 'over') {
      assert.ok(i++ < 3000, '끝나지 않음');
      const s = G.canAct ? (G.canAct(g, 0) ? 0 : 1) : g.turn, v = G.view ? G.view(g, s, s === 0) : g, t = Date.now();
      const a = s === 0 ? bot(v, 0, Math.random, budget) : foe(v, 1, G); if (s === 0) r.slow = Math.max(r.slow, Date.now() - t);
      g = G.act(g, a, s);
    }
    if (g.winner === 0) r.win++; else if (g.winner === 'draw') r.draw++;
  }
  return r;
}
const near = (g, s, G) => { // 바로 이기거나 막고, 아니면 돌 옆에 두는 초보
  const ok = g.board.map((_, p) => p).filter((p) => !G.blocked(g, p));
  const five = (c) => ok.find((p) => { if (G.blocked({ ...g, turn: c }, p)) return false; const x = G.act({ ...g, turn: c }, { type: 'put', at: p }); return x.phase === 'over'; });
  const m = five(s) ?? five(1 - s); if (m !== undefined && ok.includes(m)) return { type: 'put', at: m };
  const q = ok.filter((p) => [-16, -15, -14, -1, 1, 14, 15, 16].some((d) => g.board[p + d] === s)); return { type: 'put', at: pick(q.length ? q : ok) };
};
const greedy = (g, s, G) => { // 살 수 있으면 비싼 것부터 사고, 아니면 무작위로 모은다
  const p = g.players[s]; if (g.phase === 'return') return { type: 'return', kind: pick(p.mats.map((n, i) => (n ? i : -1)).filter((i) => i >= 0)) };
  const b = [...g.rows.flat(), ...p.held].filter((c) => c && !G.payment(p, c).short).sort((x, y) => y.pts - x.pts); if (b.length) return { type: 'make', id: b[0].id };
  const t = []; for (let m = 1; m < 32; m++) { const sel = [0, 1, 2, 3, 4].map((i) => (m >> i) & 1); if (G.checkTake(g, sel).ok) t.push(sel); }
  if (t.length) return { type: 'take', sel: pick(t) }; return p.held.length < 3 ? { type: 'hold', id: pick(g.rows.flat().filter(Boolean)).id } : { type: 'pass' };
};
const guesser = (v, s) => { // 기록만 피해서 무작위로 찍는 사람
  const own = v.players[s].tiles, foe = v.players[1 - s].tiles, hid = (t) => t.map((x, i) => (x.up ? -1 : i)).filter((i) => i >= 0);
  if (v.phase === 'setup') return { type: 'ready', order: own.map((_, i) => i) }; if (v.phase === 'draw') return { type: 'draw', color: pick([0, 1].filter((c) => v.left[c])) };
  if (v.phase === 'expose') return { type: 'expose', i: pick(hid(own)) }; const slot = v.drawn?.slots[0]; if (v.hit) return { type: 'stop', slot };
  const i = pick(hid(foe)); return { type: 'guess', i, slot, n: pick([...Array(13).keys()].filter((n) => !foe[i].miss.includes(n))) };
};
const hiker = (v, s, G) => { // 놓을 수 있는 낮은 카드부터, 3장 이상 모인 산만 오르는 사람
  if (v.phase === 'between') return { type: 'ready' }; if (v.phase === 'draw') return { type: 'draw', from: 'deck' };
  const p = v.players[s], h = [...p.hand].sort((a, b) => a.n - b.n), ok = h.find((c) => G.fits(p.routes[c.s], c) && (p.routes[c.s].length || h.filter((x) => x.s === c.s).length >= 3));
  return ok ? { type: 'play', id: ok.id } : { type: 'discard', id: h[0].id };
};
const rookie = (v, s, G) => { // 도망자면 낮은 카드를 모두 도약에 쓰고, 수사관이면 안 해 본 숫자를 아무거나 찍는 초보
  if (v.phase === 'pick') return { type: 'role', run: Math.random() < 0.5 };
  const h = v.players[s].hand, last = v.trail.at(-1).n; if (v.phase === 'draw') return { type: 'draw', deck: pick([0, 1, 2].filter((d) => v.left[d])) };
  if (s !== v.first) { const open = v.trail.filter((t) => t.up).flatMap((t) => [t.n, ...t.sprint]); return { type: 'guess', ns: [pick([...Array(41).keys()].map((x) => x + 1).filter((n) => n < v.trail.length * 5 + 2 && !h.includes(n) && !open.includes(n)))] }; }
  const low = h.filter((x) => x <= last), go = (sp) => h.filter((n) => !sp.includes(n) && !G.blocked(h, last, n, sp)), a = go([]), b = go(low);
  return a.length ? { type: 'place', n: pick(a), sprint: [] } : b.length ? { type: 'place', n: b.at(-1), sprint: low } : { type: v.phase === 'start' ? 'end' : 'more' };
};
const wanderer = (v, s, G) => { // 벽을 외우지 않고 목표 쪽으로만 가 보는 사람
  if (v.phase === 'pick') return { type: 'level', level: pick([0, 1, 2]) }; if (v.phase === 'roll') return { type: 'roll' };
  const p = v.players[s].pos, far = (q) => Math.abs((q % G.N) - (v.target % G.N)) + Math.abs(Math.floor(q / G.N) - Math.floor(v.target / G.N)), ok = G.near(p).filter((q) => v.left > 1 || !G.closed(v, s, q)), to = ok.filter((q) => far(q) < far(p));
  return { type: 'step', to: pick(to.length && Math.random() < 0.85 ? to : ok) };
};
for (const [id, foe, n, min, budget] of [['maze', wanderer, 60, 42], ['chase', rookie, 60, 38], ['peaks', hiker, 60, 38, 0], ['peaks', hiker, 2, 0, 15], ['omok', near, 12, 10], ['moonlit', greedy, 8, 4], ['envelope', guesser, 60, 45]]) {
  test(`${id}: 규칙을 지키며 끝까지 두고 초보를 이긴다`, (t) => { const r = duel(id, foe, n, budget); t.diagnostic(`${id} ${n}판 ${r.win}승 ${r.draw}무, 가장 오래 걸린 수 ${r.slow}ms`); assert.ok(r.win >= min); assert.ok(r.slow < 1500); });
}
test('omok: 이길 수 있으면 이기고, 넷은 막는다', () => {
  const [G, bot] = load('omok'), g = G.newGame(); g.moves = 8; [3, 4, 5, 6].forEach((x) => (g.board[7 * 15 + x] = 1)); [1, 2, 3].forEach((x) => (g.board[x] = 0)); g.board[7 * 15 + 2] = 0;
  assert.equal(bot(g, 0).at, 7 * 15 + 7); g.board[4] = 0; assert.ok([0, 5].includes(bot(g, 0).at));
});
test('envelope: 확률은 봉투마다 합이 1이고 실제 숫자를 늘 후보에 둔다', () => {
  const [G, bot] = load('envelope');
  for (let k = 0; k < 100; k++) {
    let g = G.newGame(); for (const s of [0, 1]) g = G.act(g, { type: 'ready', order: [0, 1, 2, 3] }, s);
    const o = bot.odds(G.view(g, 0), 0);
    g.players[1].tiles.forEach((t, i) => { const q = o.filter((x) => x.i === i); assert.ok(Math.abs(q.reduce((a, x) => a + x.p, 0) - 1) < 1e-9); assert.ok(q.some((x) => x.n === t.n)); });
  }
});
