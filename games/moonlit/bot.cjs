// 달빛 공방 컴퓨터: 후보 행동마다 게임을 끝까지 가상으로 여러 번 두어 보고 승률이 높은 것을 고른다.
// 보이지 않는 카드(더미, 상대가 몰래 찜한 카드)는 매번 무작위로 짐작하므로 미리 알지 못한다.
const G = require('./engine.js');
const sum = (a) => a.reduce((x, y) => x + y, 0);
const PTS = 1.2, JOB = 0.35;
function jobGain(jobs, tools, kind) {
  let v = 0;
  for (const j of jobs) {
    if (tools[kind] < j.need[kind]) v += j.pts / sum(j.need.map((n, i) => Math.max(0, n - tools[i])));
  }
  return v;
}
const visible = (g, p) => [...g.rows.flat(), ...p.held].filter(Boolean);
const takes = (g) => {
  const out = [];
  for (let m = 1; m < 32; m++) { const s = [0, 1, 2, 3, 4].map((i) => (m >> i) & 1); if (G.checkTake(g, s).ok) out.push(s); }
  for (let i = 0; i < 5; i++) { const s = [0, 0, 0, 0, 0]; s[i] = 2; if (G.checkTake(g, s).ok) out.push(s); }
  return out;
};
const gap = (p, mats, c) => { let n = 0; for (let i = 0; i < 5; i++) n += Math.max(0, c.cost[i] - p.tools[i] - mats[i]); return Math.max(0, n - mats[G.SHARD]); };
/** 규칙에 따라 괜찮은 순서로 늘어놓은 후보 행동 */
function ranked(g, rnd) {
  const p = g.players[g.turn], cards = visible(g, p);
  if (g.phase === 'return') {
    const goal = cards.map((c) => [gap(p, p.mats, c) - c.pts * PTS, c]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((x) => x[1]);
    return p.mats.map((n, kind) => ({ n, kind })).filter((x) => x.n).map(({ n, kind }) => { const m = [...p.mats]; m[kind]--; return [goal.reduce((s, c, i) => s + gap(p, m, c) / (i + 1), 0) + (kind === G.SHARD ? 3 : 0) - n * 0.1, { type: 'return', kind }]; }).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  const val = new Map(cards.map((c) => [c, c.pts * PTS + jobGain(g.jobs, p.tools, c.kind) * JOB]));
  const buys = cards.filter((c) => !gap(p, p.mats, c)).sort((a, b) => val.get(b) - val.get(a)).map((c) => ({ type: 'make', id: c.id }));
  const goals = cards.map((c) => [gap(p, p.mats, c) - val.get(c), c]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((x) => x[1]);
  const all = takes(g).map((s) => {
    const m = [...p.mats]; for (let i = 0; i < 5; i++) m[i] += s[i];
    return [goals.reduce((t, c, i) => t + gap(p, m, c) / (1 + i * 1.5), 0) + Math.max(0, sum(m) - G.LIMIT) * 0.4 - sum(m) * 0.05 + rnd() * 0.3, { type: 'take', sel: s }];
  }).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const hold = p.held.length < G.HOLD ? goals.filter((c) => !p.held.includes(c)).slice(0, 2).map((c) => ({ type: 'hold', id: c.id })) : [];
  const full = sum(p.mats) >= G.LIMIT - 1;
  return { buys, takes: all, hold, first: buys[0] ?? (full && hold[0]) ?? undefined };
}
function quick(g, rnd) { const r = ranked(g, rnd); return Array.isArray(r) ? r[0] : r.first || r.takes[0] || r.hold[0] || { type: 'pass' }; }
function guessed(v, rnd) {
  const seen = new Set(); for (const c of v.rows.flat()) if (c) seen.add(c.id);
  for (const p of v.players) for (const c of [...p.made, ...p.held]) if (!c.back) seen.add(c.id);
  const decks = G.ALL.map((d) => { const a = d.filter((c) => !seen.has(c.id)); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; });
  return { ...v, log: [], players: v.players.map((p) => ({ ...p, held: p.held.map((c) => (c.back ? { ...decks[c.tier].pop(), hidden: true } : c)) })), decks };
}
module.exports = function bot(g, seat, rnd = Math.random, budget = 500) {
  const r = ranked(g, rnd); if (Array.isArray(r)) return r[0];
  const list = [...r.buys.slice(0, 4), ...r.takes.slice(0, 4), ...r.hold].map((a) => ({ a, n: 0, w: 0 }));
  if (list.length < 2 || !budget) return quick(g, rnd);
  const end = Date.now() + budget;
  for (let k = 0; Date.now() < end; k++) {
    // 승률이 높은 후보에 가상 대국을 더 많이 준다.
    const c = k < list.length ? list[k] : list.reduce((x, y) => (y.w / y.n + 0.5 * Math.sqrt(Math.log(k) / y.n) > x.w / x.n + 0.5 * Math.sqrt(Math.log(k) / x.n) ? y : x));
    let s = G.act(guessed(g, rnd), c.a), i = 0; while (s.phase !== 'over' && i++ < 70) s = G.act(s, quick(s, rnd));
    const d = G.score(s.players[seat]) - G.score(s.players[1 - seat]);
    c.n++; c.w += s.phase === 'over' ? (s.winner === seat ? 0.9 : s.winner === 'draw' ? 0.45 : 0) + Math.max(-1, Math.min(1, d / 16)) * 0.05 + 0.05 : 0.5 + Math.max(-1, Math.min(1, d / 10)) * 0.4;
  }
  return list.reduce((x, y) => (y.n > x.n ? y : x)).a;
};
