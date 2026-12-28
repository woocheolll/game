// 오목 컴퓨터: 모양 점수로 후보를 추린 뒤 몇 수 앞까지 읽는다.
const G = require('./engine.js');
const N = G.N, DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]], WIN = 1e7;
const OPEN3 = /_XXX__|__XXX_|_XX_X_|_X_XX_/, OPEN2 = /__XX__|_X_X__|__X_X_|_X__X_/;
const memo = new Map();
function shape(s) {
  let v = memo.get(s); if (v !== undefined) return v;
  let best = 0; for (let i = 0; i <= 4; i++) { const w = s.slice(i, i + 5); if (!w.includes('O')) best = Math.max(best, w.split('X').length - 1); }
  v = best >= 5 ? 5 : s.includes('_XXXX_') ? 4.5 : best === 4 ? 4 : OPEN3.test(s) ? 3.5 : best === 3 ? 3 : OPEN2.test(s) ? 2.5 : best === 2 ? 2 : 0;
  memo.set(s, v); return v;
}
const VALUE = { 5: 1e6, 4.5: 1e5, 4: 1300, 3.5: 1100, 3: 120, 2.5: 100, 2: 12, 0: 0 };
function value(b, p, c) {
  const x = p % N, y = (p - x) / N; let sum = 0, four = 0, three = 0;
  for (const [dx, dy] of DIRS) {
    let s = '';
    for (let i = -4; i <= 4; i++) { const a = x + dx * i, d = y + dy * i, t = i === 0 ? c : a < 0 || d < 0 || a >= N || d >= N ? 9 : b[d * N + a]; s += t === c ? 'X' : t === -1 ? '_' : 'O'; }
    const k = shape(s); sum += VALUE[k]; if (k === 4) four++; if (k === 3.5) three++;
  }
  if (four > 1 || (four && three)) sum += 5e4;
  return sum;
}
function moves(b, c) {
  const out = [];
  for (let p = 0; p < N * N; p++) {
    if (b[p] !== -1) continue;
    const x = p % N, y = (p - x) / N; let near = false;
    for (let j = Math.max(0, y - 2); j <= Math.min(N - 1, y + 2) && !near; j++) for (let i = Math.max(0, x - 2); i <= Math.min(N - 1, x + 2); i++) if (b[j * N + i] !== -1) { near = true; break; }
    if (near) { const a = value(b, p, c), d = value(b, p, 1 - c); out.push({ p, a, d, s: a * 1.1 + d }); }
  }
  return out.sort((m, n) => n.s - m.s);
}
module.exports = function bot(g, seat, rnd = Math.random) {
  if (!g.moves) return { type: 'put', at: 112 };
  const b = [...g.board], end = Date.now() + 350;
  const legal = (p, c) => !G.blocked({ phase: 'play', board: b, turn: c }, p);
  const late = () => { if (Date.now() > end) throw new Error('time'); };
  // 이길 자리, 막아야 할 자리가 있으면 그것만 본다.
  function choose(c, width) {
    const all = moves(b, c), win = all.filter((m) => m.a >= 1e6); if (win.length) return { win: win[0].p };
    const must = all.filter((m) => m.d >= 1e6), list = [];
    for (const m of must.length ? must : all) { if (legal(m.p, c)) list.push(m); if (list.length >= width) break; }
    return { list, all };
  }
  function search(c, depth, alpha, beta, ply) {
    late();
    const o = choose(c, 7); if (o.win !== undefined) return WIN - ply;
    if (!o.list.length) return o.all.length ? -WIN + ply + 1 : 0;
    if (depth <= 0) { let a = 0, d = 0; for (const m of o.all) { a = Math.max(a, m.a); d = Math.max(d, m.d); } return a - d * 0.7; }
    let best = -Infinity;
    for (const m of o.list) {
      b[m.p] = c; let v; try { v = -search(1 - c, depth - 1, -beta, -alpha, ply + 1); } finally { b[m.p] = -1; }
      if (v > best) best = v; if (v > alpha) alpha = v; if (alpha >= beta) break;
    }
    return best;
  }
  const root = choose(seat, 10); if (root.win !== undefined) return { type: 'put', at: root.win };
  let list = root.list;
  if (!list.length) { const p = b.findIndex((_, i) => b[i] === -1 && legal(i, seat)); return { type: 'put', at: p }; }
  if (g.moves < 4) list = list.slice(0, 4).sort(() => rnd() - 0.5);
  let pick = list[0];
  try {
    for (const depth of [1, 3, 5]) {
      let alpha = -Infinity, best = null; const scored = [];
      for (const m of list) { b[m.p] = seat; let v; try { v = -search(1 - seat, depth - 1, -Infinity, -alpha, 1); } finally { b[m.p] = -1; } scored.push([v, m]); if (v > alpha) { alpha = v; best = m; } }
      pick = best; list = scored.sort((x, y) => y[0] - x[0]).map((x) => x[1]);
      if (Math.abs(alpha) > WIN / 2) break;
    }
  } catch (e) { if (e.message !== 'time') throw e; }
  return { type: 'put', at: pick.p };
};
