// 비밀 봉투 컴퓨터: view()로 받은 정보, 즉 사람이 볼 수 있는 것만으로 확률을 계산한다.
const G = require('./engine.js');
/** 숨은 봉투마다 각 숫자일 확률. 순서와 색, 틀린 기록에 맞는 모든 경우를 센다. */
function odds(v, seat) {
  const foe = v.players[1 - seat].tiles, seen = new Set(), id = (c, n) => c * 100 + n;
  for (const p of v.players) for (const t of p.tiles) if (t.n !== undefined) seen.add(id(t.c, t.n));
  if (v.drawn?.n !== undefined) seen.add(id(v.drawn.c, v.drawn.n));
  const can = foe.map((t) => (t.up ? [t.n] : Array.from({ length: G.BLANK + 1 }, (_, n) => n).filter((n) => !seen.has(id(t.c, n)) && !t.miss.includes(n))));
  const count = (opts) => {
    const memo = new Map();
    const f = (i, last, used) => {
      if (i === foe.length) return 1;
      const k = i * 1000 + (last + 1) * 4 + used; if (memo.has(k)) return memo.get(k);
      const c = foe[i].c; let s = 0;
      for (const n of opts[i]) { if (n === G.BLANK) { if (!(used & (1 << c))) s += f(i + 1, last, used | (1 << c)); } else if (n * 2 + c > last) s += f(i + 1, n * 2 + c, used); }
      memo.set(k, s); return s;
    };
    return f(0, -1, 0);
  };
  const total = count(can), out = [];
  foe.forEach((t, i) => { if (!t.up) for (const n of can[i]) { const ways = count(can.map((o, j) => (j === i ? [n] : o))); if (ways) out.push({ i, n, p: ways / total }); } });
  return out;
}
module.exports = function bot(v, seat, rnd = Math.random) {
  const pick = (a) => a[Math.floor(rnd() * a.length)], own = v.players[seat].tiles;
  if (v.phase === 'setup') return { type: 'ready', order: own.map((_, i) => i) };
  if (v.phase === 'draw') return { type: 'draw', color: pick([0, 1].filter((c) => v.left[c])) };
  if (v.phase === 'expose') return { type: 'expose', i: pick(own.map((t, i) => (t.up ? -1 : i)).filter((i) => i >= 0)) };
  const slot = v.drawn ? pick(v.drawn.slots) : undefined, all = odds(v, seat), top = Math.max(...all.map((x) => x.p));
  if (v.hit && top < 0.45) return { type: 'stop', slot };
  const g = pick(all.filter((x) => x.p > top - 1e-9));
  return { type: 'guess', i: g.i, n: g.n, slot };
};
module.exports.odds = odds;
