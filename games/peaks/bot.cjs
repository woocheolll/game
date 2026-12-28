// 다섯 봉우리 컴퓨터: 안 보이는 카드를 무작위로 짐작해 라운드 끝까지 여러 번 두어 보고, 감보다 확실히 나은 수가 있으면 그것을 고른다.
const G = require('./engine.js');
const sum = (a) => a.reduce((x, y) => x + y, 0);
const top = (r) => (r.length ? r.at(-1).n : -1);
/** 감으로 두는 빠른 판단. 가상 대국의 양쪽이 모두 이렇게 둔다. */
function rate(g, seat) {
  const p = g.players[seat], foe = g.players[1 - seat], turns = Math.ceil(g.deck.length / 2), out = [], luck = Math.min(1, turns / 18);
  const plans = p.routes.map((r, s) => {
    const mine = p.hand.filter((c) => c.s === s && G.fits(r, c)).sort((a, b) => a.n - b.n), gear = r.filter((c) => !c.n).length;
    const held = sum(mine.map((c) => c.n)) + sum(r.map((c) => c.n));
    return { mine, mult: 1 + gear, gain: held + (54 - held) * 0.22 * luck - G.COST, on: r.length > 0 };
  });
  const load = sum(plans.map((x) => (x.on ? x.mine.length : 0)));
  for (const c of p.hand) {
    const q = plans[c.s], r = p.routes[c.s], f = foe.routes[c.s], ok = G.fits(r, c);
    if (ok) {
      let v;
      const lower = q.mine.filter((x) => x.n < c.n), skip = sum(lower.map((x) => x.n)) + (c.n ? Math.max(0, c.n - Math.max(1, top(r)) - 1) * 1.6 * luck : 0);
      if (!q.on) v = q.gain * (c.n ? 1 : 1.35) * (turns < q.mine.length ? 0.3 : 1) - 3 - skip * 1.2; else v = c.n * 0.9 * q.mult - skip * q.mult + (load >= turns ? 8 : 0) + (c.n ? 2 : q.gain > 8 ? 12 : -8);
      out.push({ a: { type: 'play', id: c.id }, v });
    }
    const give = f.length ? (G.fits(f, c) ? (c.n + 3) * (1 + f.filter((x) => !x.n).length) * 0.9 : 0) : c.n * 0.35 + 1;
    const keep = ok ? (q.on ? (c.n + 3) * q.mult : Math.max(0, q.gain + 14) * 0.35 + c.n * 0.2) : 0;
    out.push({ a: { type: 'discard', id: c.id }, v: 4 - give - keep });
  }
  return out.sort((x, y) => y.v - x.v);
}
function pulls(g, seat) {
  const p = g.players[seat], out = [{ a: { type: 'draw', from: 'deck' }, v: 5 }];
  for (const s of G.drawable(g)) {
    const c = g.piles[s].at(-1), r = p.routes[s], near = p.hand.filter((x) => x.s === s).length;
    out.push({ a: { type: 'draw', from: s }, v: !G.fits(r, c) ? -5 : r.length ? (c.n + 1) * (1 + r.filter((x) => !x.n).length) : near >= 3 ? c.n * 0.8 : 0 });
  }
  return out.sort((x, y) => y.v - x.v);
}
const quick = (g) => (g.phase === 'place' ? rate(g, g.turn) : pulls(g, g.turn))[0].a;
function guessed(v, seat, rnd) {
  const seen = new Set([...v.players[seat].hand, ...v.piles.flat(), ...v.players.flatMap((p) => p.routes.flat())].map((c) => c.id));
  const d = G.CARDS.filter((c) => !seen.has(c.id)); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  const hand = d.splice(0, v.players[1 - seat].count);
  return { ...v, round: 1, log: [], deck: d, players: v.players.map((p, i) => (i === seat ? p : { ...p, hand })) };
}
function playout(start, a, seat) {
  let g = G.act(start, a, seat), i = 0; while ((g.phase === 'place' || g.phase === 'draw') && i++ < 200) g = G.act(g, quick(g), g.turn);
  return G.scoreOf(g.players[seat]) - G.scoreOf(g.players[1 - seat]);
}
module.exports = function bot(v, seat, rnd = Math.random, budget = 600) {
  if (v.phase === 'between') return { type: 'ready' };
  const s0 = guessed(v, seat, rnd), list = (v.phase === 'place' ? rate(s0, seat).slice(0, 5) : pulls(s0, seat).slice(0, 4)).map((x) => ({ a: x.a, d: 0, q: 0 }));
  if (list.length === 1 || !budget) return list[0].a;
  // 후보를 모두 같은 카드 배치에서 비교한다. 감으로 고른 첫 수보다 확실히 나을 때만 바꾼다.
  const end = Date.now() + budget; let n = 0;
  while (Date.now() < end) {
    const g = guessed(v, seat, rnd), base = playout(g, list[0].a, seat);
    for (const c of list.slice(1)) { const d = playout(g, c.a, seat) - base; c.d += d; c.q += d * d; }
    n++;
  }
  if (n < 12) return list[0].a;
  let best = list[0], top = 0;
  for (const c of list.slice(1)) { const m = c.d / n, low = m - 1.6 * Math.sqrt(Math.max(1, c.q / n - m * m) / n); if (low > top) { top = low; best = c; } }
  return best.a;
};
