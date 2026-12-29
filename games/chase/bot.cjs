// 도망자와 수사관 컴퓨터: view()로 받은 정보만 쓴다. 수사관은 가능한 도주 경로를 모두 세어 가장 그럴듯한 숫자를 짚고,
// 도망자는 같은 계산으로 수사관에게 덜 들킬 수를 고른다.
const G = require('./engine.js');
const { END, STEP, HIGH } = G;
/** 도약 카드 s장으로 발자국이 need개 이상 나올 확률 */
const enough = (s, need) => { if (need <= s) return 1; if (need > 2 * s) return 0; let p = 0, c = 1; for (let k = 0; k <= s; k++) { if (s + k >= need) p += c; c = (c * (s - k)) / (k + 1); } return p / 2 ** s; };
const jump = (d, s) => (d < 1 ? 0 : d <= STEP ? (s ? 0.3 : 1) : enough(s, d - STEP));
/** 숨은 은신처가 각 숫자일 확률. trail의 숨은 칸은 n을 보지 않는다. */
function odds(trail, tries, seen) {
  const L = trail.length, size = [11, 14, 13];
  const can = trail.map((t, i) => {
    const w = new Array(END + 1).fill(0); if (t.up) { w[t.n] = 1; return w; }
    for (let n = 1; n < END; n++) { const d = G.deckOf(n); if (!seen.has(n)) w[n] = d < 0 ? 1 : Math.min(1, t.at[d] / size[d]); }
    for (const x of tries) if (!x.ok && x.ns.length === 1 && i < x.len) w[x.ns[0]] = 0;
    return w;
  });
  const f = [can[0]], b = []; b[L - 1] = new Array(END + 1).fill(1);
  for (let i = 1; i < L; i++) { f[i] = can[i].map((c, n) => { let s = 0; if (c) for (let m = 0; m < n; m++) if (f[i - 1][m]) s += f[i - 1][m] * jump(n - m, trail[i].s); return s * c; }); }
  for (let i = L - 2; i >= 0; i--) { b[i] = can[i].map((c, m) => { let s = 0; if (c) for (let n = m + 1; n <= END; n++) if (can[i + 1][n]) s += can[i + 1][n] * b[i + 1][n] * jump(n - m, trail[i + 1].s); return s; }); }
  const total = f[L - 1].reduce((x, y) => x + y, 0), p = new Array(END + 1).fill(0);
  if (total) trail.forEach((t, i) => { if (!t.up) for (let n = 1; n < END; n++) p[n] += (f[i][n] * b[i][n]) / total; });
  return p;
}
const known = (trail) => new Set(trail.filter((t) => t.up).flatMap((t) => [t.n, ...(t.sprint ?? [])]));

function hunter(v, seat, rnd) {
  const own = v.players[seat].hand, seen = known(v.trail); own.forEach((n) => seen.add(n));
  const p = odds(v.trail, v.tries, seen);
  if (v.phase === 'draw') {
    // 도망자가 곧 지나갈 구간을 먼저 뽑아 길을 막는다.
    let front = 0; const i = v.trail.length - 1; if (v.trail[i].up) front = v.trail[i].n; else { let s = 0, w = 0; p.forEach((q, n) => { if (n > 0) { s += q * q * n; w += q * q; } }); front = w ? s / w : 5; }
    const open = [0, 1, 2].filter((d) => v.left[d]), want = G.deckOf(Math.min(41, Math.max(4, Math.round(front + 3 + rnd() * 12))));
    return { type: 'draw', deck: open.reduce((x, y) => (Math.abs(y - want) < Math.abs(x - want) ? y : x)) };
  }
  const list = p.map((q, n) => ({ n, q })).filter((x) => x.q > 0).sort((x, y) => y.q - x.q), sure = list.filter((x) => x.q > 0.97);
  if (sure.length) return { type: 'guess', ns: sure.map((x) => x.n) };
  if (list.length) { const top = list.filter((x) => x.q > list[0].q * 0.97); return { type: 'guess', ns: [top[Math.floor(rnd() * top.length)].n] }; }
  const rest = Array.from({ length: END - 1 }, (_, i) => i + 1).filter((n) => !seen.has(n) && !v.trail.some((t) => t.up && t.n === n)); return { type: 'guess', ns: [rest[Math.floor(rnd() * rest.length)] ?? own[0]] };
}

/** n까지 갈 수 있는 가장 싼 도약. 이미 지나온 낮은 카드부터 쓴다. */
function sprintFor(hand, last, n) {
  let need = n - last - STEP; if (need <= 0) return [];
  const pool = hand.filter((x) => x !== n && x !== END).sort((x, y) => (x > last) - (y > last) || G.feet(y) - G.feet(x) || x - y), out = [];
  for (const x of pool) { if (need <= 0) break; if (need === 1) { const one = pool.find((y) => !out.includes(y) && G.feet(y) === 1 && y <= last); if (one) { out.push(one); need = 0; break; } } out.push(x); need -= G.feet(x); }
  return need <= 0 ? out : null;
}
function runner(v, seat, rnd) {
  const hand = v.players[seat].hand, last = v.trail.at(-1).n, open = [0, 1, 2].filter((d) => v.left[d]);
  if (v.phase === 'draw') {
    const mine = new Set([...hand, ...v.trail.flatMap((t) => [t.n, ...t.sprint])]), far = last + STEP + hand.filter((x) => x <= last).reduce((s, x) => s + G.feet(x), 0);
    const worth = (d) => { const [a, b] = G.DECKS[d]; let s = 0, c = 0; for (let n = a; n <= b; n++) if (!mine.has(n)) { c++; s += n <= last ? 0.25 : n <= last + STEP ? 0.8 : n <= far + 2 ? 1 : 0.45; } return c ? s / c : 0; };
    return { type: 'draw', deck: open.map((d) => ({ d, w: worth(d) + rnd() * 0.12 })).sort((x, y) => y.w - x.w)[0].d };
  }
  const pub = v.trail.map((t) => ({ ...t, s: t.sprint.length })), high = v.trail.some((t) => t.up && t.n > HIGH);
  // 수사관 눈으로 본 확률에서, 다음 수사에 들킬 정도를 구한다.
  const danger = (trail) => {
    const hid = trail.filter((t) => !t.up).map((t) => t.n); if (!hid.length) return 1;
    const p = odds(trail, v.tries, known(trail)), w = p.map((q) => q ** 5), all = w.reduce((x, y) => x + y, 0) || 1;
    return (hid.reduce((s, n) => s + w[n] / all, 0)) * (hid.length === 1 ? 3 : 1);
  };
  const extra = (n, s) => [...pub, { n, sprint: s, s: s.length, up: false, at: [...v.drawn] }];
  const out = sprintFor(hand, last, END), hide = pub.filter((t) => !t.up).length;
  if (out && (high || hide >= 2 || (hide && danger(pub) < 0.5))) return { type: 'place', n: END, sprint: out };
  const plans = [];
  for (const n of hand) {
    if (n <= last || n === END) continue; const s = sprintFor(hand, last, n); if (!s) continue;
    const ways = [s], spare = hand.find((x) => x < last && !s.includes(x)); if (!s.length && spare !== undefined && hand.length > 6) ways.push([spare]); // 가끔은 속임수 도약
    for (const w of ways) plans.push({ a: { type: 'place', n, sprint: w }, v: 0.07 * Math.min(9, n - last) - 0.16 * w.length - 0.12 * w.filter((x) => x > last).length - danger(extra(n, w)) + 0.25 });
  }
  if (v.phase === 'start' ? v.trail.length > 1 : true) plans.push({ a: { type: v.phase === 'start' ? 'end' : 'more' }, v: (open.length ? 0.1 : -0.5) - danger(pub) - (hand.length > 11 ? 0.3 : 0) });
  for (const x of plans) x.v += rnd() * 0.15;
  return plans.sort((x, y) => y.v - x.v)[0].a;
}
module.exports = (v, seat, rnd = Math.random) => (v.phase === 'pick' ? { type: 'role', run: rnd() < 0.5 } : (seat === v.first ? runner : hunter)(v, seat, rnd));
module.exports.odds = odds;
