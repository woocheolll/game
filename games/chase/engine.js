// 도망자와 수사관 규칙. 0번에서 출발해 은신처를 이어 42번에 닿으면 탈출한다. first 자리가 도망자다. (역할을 고르는 pick 단계에서는 고르는 사람)
(function (root) {
  const meta = { title: '도망자와 수사관', desc: '은신처를 숨기며 달아나고 쫓기', limit: 90 };
  const END = 42, STEP = 3, HIGH = 29, DECKS = [[4, 14], [15, 28], [29, 41]];
  const deckOf = (n) => DECKS.findIndex(([a, b]) => n >= a && n <= b);
  const range = (d) => DECKS[d].join('~');
  /** 도약 카드로 쓸 때의 발자국 수. 42번은 도약에 쓸 수 없다. */
  const feet = (n) => (n >= END ? 0 : n % 2 ? 1 : 2);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const reach = (last, sprint) => last + STEP + sum(sprint.map(feet));
  /** 놓을 수 없으면 이유를, 놓을 수 있으면 null을 돌려준다. */
  function blocked(hand, last, n, sprint) {
    if (!hand.includes(n)) return '손에 있는 카드를 고르세요';
    if (!Array.isArray(sprint) || new Set(sprint).size !== sprint.length || sprint.some((x) => x === n || !hand.includes(x))) return '도약 카드를 다시 고르세요';
    if (sprint.includes(END)) return '42번은 도약에 쓸 수 없습니다';
    if (n <= last) return `${last}보다 큰 카드를 놓아야 합니다`;
    return n > reach(last, sprint) ? `발자국이 ${n - reach(last, sprint)}개 더 필요합니다` : null;
  }
  function newGame(names = ['도망자', '수사관'], rnd = Math.random, first = 0, settled = false) {
    const decks = DECKS.map(([a, b]) => { const d = Array.from({ length: b - a + 1 }, (_, i) => a + i); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; });
    const players = names.map((name) => ({ name, hand: [] }));
    // drawn: 도망자가 더미마다 가져간 장수, tries: 수사 기록(len은 그때의 은신처 수), draws: 수사관이 더 뽑을 장수
    const g = { v: 1, id: Math.floor(rnd() * 1e9), phase: 'pick', turn: first, first, players, decks, trail: [{ n: 0, sprint: [], up: true, at: [0, 0, 0] }], drawn: [0, 0, 0], tries: [], draws: 2, log: [], winner: null, how: null };
    if (settled) begin(g, first); return g;
  }
  /** 역할이 정해지면 도망자에게 시작 카드를 준다. */
  function begin(g, seat) { g.first = g.turn = seat; g.phase = 'start'; g.drawn = [3, 2, 0]; g.players[seat].hand = [1, 2, 3, END, ...g.decks[0].splice(-3), ...g.decks[1].splice(-2)]; }
  const lowest = (left) => left.findIndex((n) => n > 0);
  const hidden = (g) => g.trail.filter((t) => !t.up).length;
  const copy = (g) => ({ ...g, decks: g.decks.map((d) => [...d]), trail: g.trail.map((t) => ({ ...t })), drawn: [...g.drawn], tries: [...g.tries], log: [...g.log], players: g.players.map((p) => ({ ...p, hand: [...p.hand] })) });

  function act(state, a, seat = state.turn) {
    const g = copy(state), need = (ok, why) => { if (!ok) throw new Error(why); };
    need(g.phase !== 'over' && g.turn === seat, '지금은 할 수 없습니다');
    const p = g.players[seat], run = seat === g.first, left = g.decks.map((d) => d.length), last = g.trail.at(-1).n;
    const say = (t) => { g.log.unshift(`${p.name}: ${t}`); g.log.length = Math.min(g.log.length, 30); };
    const finish = (w, how) => { g.phase = 'over'; g.winner = w; g.how = how; };
    const any = () => g.decks.some((d) => d.length);
    const next = () => { g.turn = 1 - g.turn; if (g.turn === g.first) g.phase = any() ? 'draw' : 'place'; else if (any()) g.phase = 'draw'; else { g.phase = 'guess'; g.draws = 1; } };
    const pull = (d) => { need([0, 1, 2].includes(d) && left[d], '남은 카드가 없는 더미입니다'); p.hand.push(g.decks[d].pop()); if (run) g.drawn[d]++; say(`${range(d)} 더미에서 1장`); };

    if (g.phase === 'pick') {
      need(a.type === 'timeout' || (a.type === 'role' && typeof a.run === 'boolean'), '역할을 먼저 고르세요');
      const r = a.type === 'timeout' || a.run; say(`${a.type === 'timeout' ? '시간 초과, ' : ''}${r ? '도망자' : '수사관'} 맡음`); begin(g, r ? seat : 1 - seat);
    } else if (a.type === 'timeout') {
      say('시간 초과');
      if (g.phase === 'hunt') finish(g.first, 'hunt'); else { if (!run) g.draws = 1; next(); }
    } else if (a.type === 'draw') {
      need(g.phase === 'draw', '지금은 뽑을 수 없습니다'); pull(a.deck);
      if (run) g.phase = 'place'; else if (--g.draws <= 0 || !any()) { g.phase = 'guess'; g.draws = 1; }
    } else if (a.type === 'more') {
      // 은신처를 놓는 대신 가장 낮은 더미에서 한 장 더 뽑는다. 더미가 모두 비었으면 그냥 쉰다.
      need(run && g.phase === 'place', '지금은 할 수 없습니다'); const d = lowest(left); if (d >= 0) pull(d); else say('쉼'); next();
    } else if (a.type === 'end') {
      need(g.phase === 'start' && g.trail.length > 1, '은신처를 먼저 놓으세요'); next();
    } else if (a.type === 'place') {
      need(run && (g.phase === 'place' || g.phase === 'start'), '지금은 놓을 수 없습니다');
      const sprint = a.sprint ?? [], why = blocked(p.hand, last, a.n, sprint); need(!why, why);
      p.hand = p.hand.filter((x) => x !== a.n && !sprint.includes(x));
      g.trail.push({ n: a.n, sprint: [...sprint], up: a.n === END, at: [...g.drawn] });
      say(`${g.trail.length - 1}번째 은신처${a.n === END ? '는 42번' : ''}${sprint.length ? `, 도약 ${sprint.length}장` : ''}`);
      if (a.n === END) {
        if (g.trail.some((t) => t.up && t.n > HIGH && t.n < END)) finish(seat, 'escape'); else { g.turn = 1 - seat; g.phase = 'hunt'; g.log.unshift('마지막 추적 시작'); }
      } else if (g.phase !== 'start' || g.trail.length > 2) next();
    } else if (a.type === 'guess') {
      need(g.phase === 'guess' || g.phase === 'hunt', g.phase === 'draw' && !run ? '카드를 먼저 뽑으세요' : '지금은 할 수 없습니다');
      const ns = a.ns; need(Array.isArray(ns) && ns.length && new Set(ns).size === ns.length && ns.every((n) => Number.isInteger(n) && n > 0 && n < END), '수사할 숫자를 고르세요');
      need(!g.trail.some((t) => t.up && ns.includes(t.n)), '이미 찾은 은신처입니다');
      const hit = ns.map((n) => g.trail.find((t) => !t.up && t.n === n)), ok = hit.every(Boolean);
      g.tries.push({ ns: [...ns].sort((x, y) => x - y), ok, len: g.trail.length }); say(`${[...ns].sort((x, y) => x - y).join(', ')} 수사, ${ok ? '찾음' : ns.length > 1 ? '실패 (모두 맞지는 않음)' : '실패'}`);
      if (ok) { for (const t of hit) t.up = true; if (g.trail.length > 1 && !hidden(g)) finish(seat, 'caught'); else if (g.phase !== 'hunt') next(); }
      else if (g.phase === 'hunt') finish(g.first, 'hunt'); else next();
    } else throw new Error('알 수 없는 행동');
    return g;
  }
  /** 마지막 추적에서는 맞힐 때마다 시간을 새로 준다. */
  const lap = (g) => (g.phase === 'hunt' ? hidden(g) : g.phase === 'pick');
  /** 손패, 더미 순서, 숨은 은신처와 도약 카드의 숫자는 상대에게 보내지 않는다. */
  function view(g, seat) {
    const { decks, ...rest } = g, all = g.phase === 'over' || seat === g.first;
    return { ...rest, left: decks.map((d) => d.length), players: g.players.map(({ hand, ...p }, i) => (i === seat ? { ...p, hand, count: hand.length } : { ...p, count: hand.length })),
      trail: g.trail.map((t) => (t.up || all ? { ...t, s: t.sprint.length } : { up: false, s: t.sprint.length, at: t.at })) };
  }
  const api = { meta, END, STEP, HIGH, DECKS, deckOf, range, feet, reach, blocked, lowest, newGame, act, view, lap };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(globalThis);
