// 안개 미로 컴퓨터: 벽은 모르고, 두 사람이 지나가거나 부딪혀 밝혀진 곳 가운데 최근 것만 기억한다. 부딪힌 벽은 더 오래 기억한다.
const G = require('./engine.js');
// 난이도마다 기억하는 길과 벽의 수. '상'은 거의 잊지 않는다.
const KEEP = [[8, 8], [16, 17], [40, 24]], EDGES = 60;
module.exports = function bot(v, seat, rnd = Math.random) {
  if (v.phase === 'pick') return { type: 'level', level: 1 };
  const level = v.level ?? 1, [OPEN, WALL] = KEEP[level];
  if (v.phase === 'roll') return { type: 'roll' };
  const me = v.players[seat].pos, old = v.seen ?? [];
  const seen = new Map([...old.filter((x) => !x.wall).slice(-OPEN), ...old.filter((x) => x.wall).slice(-WALL)].map((x) => [x.e, x.wall]));
  if (v.bump) seen.set(G.edge(v.bump.from, v.bump.to), true);
  const known = [...seen.values()].filter(Boolean).length, risk = (G.LEVELS[level].walls - known) / (EDGES - seen.size), home = G.START[seat];
  const away = (p) => Math.abs((p % G.N) - (home % G.N)) + Math.abs(Math.floor(p / G.N) - Math.floor(home / G.N));
  // 모르는 곳은 부딪혔을 때 잃는 거리만큼 비싸게 친다.
  // 조금씩 다르게 어림해서, 잊은 벽에 똑같이 되풀이해 부딪히지 않게 한다.
  const guess = new Map(), hunch = (e) => { if (!guess.has(e)) guess.set(e, 0.6 + 0.8 * rnd()); return guess.get(e); };
  const cost = (a, b) => { const e = G.edge(a, b), s = seen.get(e); return s === true ? 1e6 : s === false ? 1 : 1 + risk * hunch(e) * (2 + away(a)); };
  const dist = Array(G.N * G.N).fill(Infinity), todo = new Set(dist.keys()); dist[v.target] = 0;
  while (todo.size) { let p = null; for (const q of todo) if (p === null || dist[q] < dist[p]) p = q; todo.delete(p); for (const q of G.near(p)) dist[q] = Math.min(dist[q], dist[p] + cost(q, p)); }
  const ways = G.near(me).filter((q) => v.left > 1 || !G.closed(v, seat, q)).sort((a, b) => cost(me, a) + dist[a] - cost(me, b) - dist[b]);
  // 목표 길이 상대에게 막혀 돌아가야 하면 제자리에서 기다린다.
  if (!G.closed(v, seat, me) && (!ways.length || (v.left === 1 && dist[ways[0]] >= dist[me]))) return { type: 'stop' };
  return { type: 'step', to: ways[0] };
};
