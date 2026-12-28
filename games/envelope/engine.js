// 비밀 봉투 규칙. 두 색 봉투에 1~12와 백지(0)가 한 장씩, 모두 26장.
// 백지가 있다는 사실은 view()를 거친 상대 화면에 어떤 형태로도 드러나면 안 된다.
(function (root) {
  const COLORS = ['남색', '살구색'], MAX = 12, BLANK = 0;
  const meta = { title: '비밀 봉투', desc: '상대가 숨긴 봉투 속 숫자를 먼저 모두 맞히는 2인용 추리 게임' };
  const key = (t) => t.n * 2 + t.c;
  const label = (n) => (n === BLANK ? '백지' : String(n));
  const sorted = (tiles) => { const k = tiles.filter((t) => t.n !== BLANK).map(key); return k.every((x, i) => !i || k[i - 1] < x); };
  /** 봉투 t를 끼울 수 있는 자리. 백지 옆에서는 숫자도 자리가 여러 곳일 수 있다. */
  const slots = (tiles, t) => Array.from({ length: tiles.length + 1 }, (_, i) => i).filter((i) => sorted([...tiles.slice(0, i), t, ...tiles.slice(i)]));

  function newGame(names = ['1번', '2번'], rnd = Math.random, first = 0) {
    const deck = [0, 1].flatMap((c) => Array.from({ length: MAX + 1 }, (_, n) => ({ c, n, up: false, miss: [] })));
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const players = names.map((name) => {
      const tiles = [], got = deck.splice(0, 4).sort((a, b) => (a.n === BLANK) - (b.n === BLANK));
      // 백지는 처음부터 무작위 자리에 둔다. 늘 끝에 있으면 바로 들킨다.
      for (const t of got) { const s = slots(tiles, t); tiles.splice(s[Math.floor(rnd() * s.length)], 0, t); }
      return { name, ready: false, tiles };
    });
    return { v: 1, phase: 'setup', turn: first, first, players, deck, drawn: null, hit: false, fresh: null, log: [], winner: null };
  }

  const canAct = (g, seat) => (g.phase === 'setup' ? !g.players[seat].ready : g.phase !== 'over' && g.turn === seat);

  function act(state, a, seat = state.turn) {
    const g = JSON.parse(JSON.stringify(state)), need = (ok, why) => { if (!ok) throw new Error(why); };
    need(canAct(g, seat), '지금은 할 수 없습니다');
    const p = g.players[seat], foe = g.players[1 - seat];
    const say = (t) => { g.log.unshift(t); g.log.length = Math.min(g.log.length, 20); };
    const begin = () => { g.hit = false; g.phase = g.deck.length ? 'draw' : 'guess'; };
    const next = () => { g.turn = 1 - g.turn; begin(); };
    const place = (slot, up) => { if (g.drawn) { p.tiles.splice(slot, 0, { ...g.drawn, up }); g.fresh = { seat, i: slot }; g.drawn = null; } };
    const okSlot = (s) => !g.drawn || (Number.isInteger(s) && slots(p.tiles, g.drawn).includes(s));

    if (g.phase === 'setup') {
      need(a.type === 'ready', '준비를 눌러 주세요');
      const o = a.order; need(Array.isArray(o) && o.length === p.tiles.length && o.every((x) => Number.isInteger(x) && p.tiles[x]) && new Set(o).size === o.length, '잘못된 순서입니다');
      const t = o.map((i) => p.tiles[i]); need(sorted(t), '숫자는 작은 것부터 놓아야 합니다');
      p.tiles = t; p.ready = true;
      if (g.players.every((x) => x.ready)) begin();
    } else if (g.phase === 'draw') {
      need(a.type === 'draw', '봉투를 먼저 뽑으세요');
      const i = g.deck.findIndex((t) => t.c === a.color); need(i >= 0, '그 색 봉투는 남지 않았습니다');
      g.drawn = g.deck.splice(i, 1)[0]; g.fresh = null; g.phase = 'guess';
    } else if (g.phase === 'guess' && a.type === 'guess') {
      const t = Number.isInteger(a.i) ? foe.tiles[a.i] : null;
      need(t && !t.up, '상대의 닫힌 봉투를 고르세요'); need(Number.isInteger(a.n) && a.n >= 0 && a.n <= MAX, '숫자를 고르세요'); need(okSlot(a.slot), '봉투를 놓을 자리를 다시 고르세요');
      const what = `${a.i + 1}번째 봉투는 ${label(a.n)}`;
      if (t.n === a.n) {
        t.up = true; g.hit = true; say(`${p.name}: "${what}" 정답!`);
        if (foe.tiles.every((x) => x.up)) { place(a.slot, false); g.phase = 'over'; g.winner = seat; }
      } else {
        if (!t.miss.includes(a.n)) t.miss.push(a.n);
        say(`${p.name}: "${what}" 틀림`);
        if (g.drawn) { place(a.slot, true); next(); } else g.phase = 'expose';
      }
    } else if (g.phase === 'guess' && a.type === 'stop') {
      need(g.hit, '한 번은 맞혀야 멈출 수 있습니다'); need(okSlot(a.slot), '봉투를 놓을 자리를 다시 고르세요');
      place(a.slot, false); say(`${p.name}: 여기서 멈춤`); next();
    } else if (g.phase === 'expose') {
      const t = a.type === 'expose' && Number.isInteger(a.i) ? p.tiles[a.i] : null; need(t && !t.up, '공개할 내 봉투를 고르세요');
      t.up = true; say(`${p.name}: ${a.i + 1}번째 봉투 공개`);
      if (p.tiles.every((x) => x.up)) { g.phase = 'over'; g.winner = 1 - seat; } else next();
    } else throw new Error('알 수 없는 행동');
    return g;
  }

  /** 한 사람에게 보여줄 상태. 숨은 숫자, 남은 더미의 순서, 백지 여부는 담지 않는다. */
  function view(g, seat) {
    const over = g.phase === 'over';
    return {
      phase: g.phase, turn: g.turn, first: g.first, hit: g.hit, fresh: g.fresh, log: g.log, winner: g.winner,
      left: [0, 1].map((c) => g.deck.filter((t) => t.c === c).length),
      players: g.players.map((p, i) => ({
        name: p.name, ready: p.ready,
        // 준비 중에는 색도 가린다. 색 순서가 바뀌면 백지를 옮긴 것이 드러난다.
        tiles: p.tiles.map((t) => (i === seat || t.up || over ? { c: t.c, up: t.up, miss: t.miss, n: t.n } : { c: g.phase === 'setup' ? null : t.c, up: false, miss: t.miss })),
      })),
      drawn: g.drawn && (seat === g.turn ? { c: g.drawn.c, n: g.drawn.n, slots: slots(g.players[seat].tiles, g.drawn) } : { c: g.drawn.c }),
    };
  }
  const api = { meta, COLORS, MAX, BLANK, label, sorted, slots, newGame, act, view, canAct, anytime: ['ready'] };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(globalThis);
