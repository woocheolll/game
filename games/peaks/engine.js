// 다섯 봉우리 규칙. 산마다 고도 2~10과 장비 3장, 모두 60장. 장비는 n이 0이다.
(function (root) {
  const meta = { title: '다섯 봉우리', desc: '낮은 카드부터 놓아 산 오르기', limit: 45 };
  const PEAKS = ['눈산', '숲산', '불산', '모래산', '수정산'], HAND = 8, ROUNDS = 3, COST = 20;
  const CARDS = PEAKS.flatMap((_, s) => Array.from({ length: 12 }, (_, i) => ({ id: s * 12 + i, s, n: i < 3 ? 0 : i - 1 })));
  const label = (c) => `${PEAKS[c.s]} ${c.n || '장비'}`;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  /** 산 하나의 점수. 오르지 않은 산은 0점이다. */
  const worth = (r) => (r.length ? (sum(r.map((c) => c.n)) - COST) * (1 + r.filter((c) => !c.n).length) : 0);
  const scoreOf = (p) => sum(p.routes.map(worth));
  const fits = (r, c) => !r.length || c.n > r.at(-1).n || (!c.n && !r.at(-1).n);

  function deal(g, rnd) {
    const d = [...CARDS]; for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    for (const p of g.players) { p.hand = d.splice(0, HAND); p.routes = PEAKS.map(() => []); p.ready = false; }
    g.deck = d; g.piles = PEAKS.map(() => []); g.phase = 'place'; g.barred = null; g.last = null;
  }
  function newGame(names = ['1번', '2번'], rnd = Math.random, first = 0) {
    const g = { v: 1, first, turn: first, starter: first, round: 1, players: names.map((name) => ({ name, scores: [], total: 0 })), log: [], winner: null };
    deal(g, rnd); return g;
  }
  const canAct = (g, seat) => (g.phase === 'between' ? !g.players[seat].ready : g.phase !== 'over' && g.turn === seat);
  const drawable = (g) => g.piles.map((p, s) => (p.length && s !== g.barred ? s : -1)).filter((s) => s >= 0);
  // 카드는 바뀌지 않으므로 목록만 복사한다. 컴퓨터가 매우 자주 부른다.
  const copy = (g) => ({ ...g, deck: [...g.deck], piles: g.piles.map((p) => [...p]), log: [...g.log], players: g.players.map((p) => ({ ...p, hand: [...p.hand], routes: p.routes.map((r) => [...r]), scores: [...p.scores] })) });

  function finish(g) {
    for (const p of g.players) { const s = scoreOf(p); p.scores.push(s); p.total += s; p.ready = false; }
    const [a, b] = g.players; g.log.unshift(`${g.round}라운드 끝: ${a.name} ${a.scores.at(-1)}점, ${b.name} ${b.scores.at(-1)}점`);
    if (g.round === ROUNDS) { g.phase = 'over'; g.winner = a.total > b.total ? 0 : a.total < b.total ? 1 : 'draw'; } else g.phase = 'between';
  }
  function act(state, a, seat = state.turn, rnd = Math.random) {
    const g = copy(state), need = (ok, why) => { if (!ok) throw new Error(why); };
    need(canAct(g, seat), '지금은 할 수 없습니다');
    const p = g.players[seat], say = (t) => g.log.unshift(`${p.name}: ${t}`);
    if (a.type === 'timeout') {
      need(g.phase !== 'between', '지금은 할 수 없습니다'); say('시간 초과');
      if (g.phase === 'place') { g.barred = null; g.turn = 1 - g.turn; g.log.length = Math.min(g.log.length, 20); return g; }
      a = { type: 'draw', from: 'deck' }; // 카드를 이미 냈으면 손패 수가 맞도록 더미에서 뽑아 준다
    }
    if (g.phase === 'between') {
      need(a.type === 'ready', '다음 라운드를 눌러 주세요'); p.ready = true;
      if (g.players.every((x) => x.ready)) {
        const d = g.players[0].total - g.players[1].total; // 앞선 사람이 먼저, 동점이면 번갈아
        g.starter = d > 0 ? 0 : d < 0 ? 1 : 1 - g.starter; g.turn = g.starter; g.round++; deal(g, rnd);
      }
    } else if (g.phase === 'place') {
      const i = p.hand.findIndex((c) => c.id === a.id); need(i >= 0 && ['play', 'discard'].includes(a.type), '손에 있는 카드를 고르세요');
      const c = p.hand[i];
      if (a.type === 'play') { need(fits(p.routes[c.s], c), c.n ? '더 높은 카드만 놓을 수 있습니다' : '장비는 숫자보다 먼저 놓아야 합니다'); p.routes[c.s].push(c); g.barred = null; say(`${label(c)} 놓음`); }
      else { g.piles[c.s].push(c); g.barred = c.s; say(`${label(c)} 버림`); }
      p.hand.splice(i, 1); g.last = { seat, id: c.id }; g.phase = 'draw';
    } else {
      need(a.type === 'draw', '카드를 한 장 가져오세요');
      if (a.from === 'deck') { p.hand.push(g.deck.pop()); }
      else { need(drawable(g).includes(a.from), a.from === g.barred ? '방금 버린 카드는 가져올 수 없습니다' : '가져올 카드가 없습니다'); const c = g.piles[a.from].pop(); p.hand.push(c); say(`버린 ${label(c)} 가져감`); }
      g.barred = null; g.phase = 'place'; g.turn = 1 - g.turn;
      if (!g.deck.length) finish(g);
    }
    g.log.length = Math.min(g.log.length, 20); return g;
  }
  /** 상대의 손패와 더미는 장수만 보여준다. */
  function view(g, seat) {
    const { deck, ...rest } = g;
    return { ...rest, left: deck.length, players: g.players.map(({ hand, ...p }, i) => (i === seat ? { ...p, hand, count: hand.length } : { ...p, count: hand.length })) };
  }
  const api = { meta, PEAKS, CARDS, ROUNDS, COST, label, worth, scoreOf, fits, drawable, newGame, act, view, canAct, anytime: ['ready'] };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(globalThis);
