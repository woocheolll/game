// 달빛 공방 규칙. 화면과 분리되어 있어 브라우저와 Node에서 모두 쓴다.
(function (root) {
  const meta = { title: '달빛 공방', desc: '재료를 모아 먼저 15점 내기', limit: 60 };
  const KINDS = ['나무', '유리', '실', '구리', '먹'], TIERS = ['대작', '작품', '소품'];
  const GOAL = 15, LIMIT = 10, HOLD = 3, SHARD = 5, OPEN = 4, V = 2;
  // [점수, 비용]. 비용의 키는 작품 종류로부터의 거리(0~4)라서 다섯 종류가 똑같은 조건을 갖는다.
  const COSTS = [
    [[3, { 1: 4, 2: 2, 3: 4, 4: 2 }], [4, { 0: 2, 2: 6 }], [4, { 1: 4, 3: 3, 4: 4 }], [5, { 0: 4, 4: 6 }]],
    [[1, { 0: 2, 2: 1, 3: 3 }], [1, { 1: 3, 2: 2, 4: 1 }], [2, { 2: 4, 3: 2 }], [2, { 1: 2, 2: 3, 4: 2 }], [2, { 0: 1, 1: 5 }], [3, { 1: 3, 3: 5 }]],
    [[0, { 1: 1, 2: 1, 3: 1 }], [0, { 2: 2, 4: 1 }], [0, { 1: 2, 3: 2 }], [0, { 3: 3 }], [0, { 0: 1, 1: 1, 4: 2 }], [0, { 1: 1, 2: 2, 4: 1 }], [1, { 4: 4 }], [1, { 0: 1, 2: 3, 3: 1 }]],
  ];
  const NAMES = [
    [['책장', '물레방아', '하늘다리', '숲의 문'], ['찻상', '돛단배', '그네', '흔들의자', '사다리', '새집'], ['연', '나막신', '새장', '팽이', '지팡이', '반짇고리', '빗', '숟가락']],
    [['색유리 창', '별자리 구', '유리 정원', '빛의 탑'], ['모래시계', '온실', '등대 렌즈', '풍경', '어항', '꽃병'], ['구슬', '향수병', '돋보기', '손거울', '잉크병', '단추알', '물잔', '등잔']],
    [['무대 막', '축제 깃발', '구름 이불', '은하수 융단'], ['그물', '돛', '방석', '해먹', '커튼', '망토'], ['매듭', '주머니', '목도리', '리본', '장갑', '모자', '양말', '책끈']],
    [['풍향계', '천문의', '태엽 고래', '시계탑'], ['나침반', '벽시계', '분수', '피리', '화로', '저울'], ['단추', '종', '주전자', '열쇠', '촛대', '방울', '자물쇠', '국자']],
    [['항해 일지', '달 그림', '백 년 이야기', '밤의 지도'], ['지도', '그림자 인형', '달력', '병풍', '악보집', '초상화'], ['편지', '부채', '도장', '책갈피', '이름표', '엽서', '수첩', '봉인']],
  ];
  const ALL = COSTS.map((list, tier) => KINDS.flatMap((_, kind) => list.map(([pts, c], n) => {
    const cost = [0, 0, 0, 0, 0]; for (const d in c) cost[(kind + +d) % 5] = c[d];
    return { id: `${tier}${kind}${n}`, tier, kind, pts, cost, name: NAMES[kind][tier][n] };
  })));
  const JOBS = KINDS.flatMap((_, k) => [{ [k]: 4, [(k + 2) % 5]: 3 }, { [k]: 3, [(k + 1) % 5]: 2, [(k + 3) % 5]: 3 }]).map((o, id) => {
    const need = KINDS.map((_, i) => o[i] ?? 0);
    return { id, need, pts: 3, text: need.map((n, i) => (n ? `${KINDS[i]} ${n}` : '')).filter(Boolean).join(', ') };
  });

  const sum = (a) => a.reduce((x, y) => x + y, 0);
  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const player = (name) => ({ name, mats: [0, 0, 0, 0, 0, 0], tools: [0, 0, 0, 0, 0], made: [], held: [], jobs: [] });
  function newGame(names = ['1번 장인', '2번 장인'], rnd = Math.random, first = 0) {
    const decks = ALL.map((d) => shuffle([...d], rnd));
    return { v: V, turn: first, first, phase: 'play', supply: [4, 4, 4, 4, 4, 7], rows: decks.map((d) => d.splice(0, OPEN)), decks, jobs: shuffle([...JOBS], rnd).slice(0, 3), players: names.map(player), log: [], winner: null };
  }
  const score = (p) => sum(p.made.map((c) => c.pts)) + sum(p.jobs.map((j) => j.pts));

  function payment(p, card) {
    const pay = [0, 0, 0, 0, 0, 0];
    card.cost.forEach((c, i) => { const need = Math.max(0, c - p.tools[i]); pay[i] = Math.min(need, p.mats[i]); pay[SHARD] += need - pay[i]; });
    return { pay, short: Math.max(0, pay[SHARD] - p.mats[SHARD]) };
  }
  /** 재료 선택이 규칙에 맞는지. ok가 아니면 why를 보여준다. */
  function checkTake(g, sel) {
    const n = sum(sel), kinds = sel.filter(Boolean).length;
    if (!n) return { ok: false, why: '재료를 고르세요' };
    if (sel.some((c, i) => c > g.supply[i])) return { ok: false, why: '남은 재료가 부족합니다' };
    if (n === 2 && kinds === 1) return g.supply[sel.indexOf(2)] >= 4 ? { ok: true } : { ok: false, why: '같은 재료 2개는 4개가 모두 남았을 때만 됩니다' };
    if (n !== kinds || n > 3) return { ok: false, why: '서로 다른 3개 또는 같은 것 2개만 됩니다' };
    const most = Math.min(3, g.supply.slice(0, 5).filter(Boolean).length);
    return n === most ? { ok: true } : { ok: false, why: `서로 다른 재료를 ${most}개 고르세요` };
  }
  const canPass = (g) => {
    const p = g.players[g.turn], cards = [...g.rows.flat(), ...p.held].filter(Boolean);
    return !g.supply.slice(0, 5).some(Boolean) && p.held.length >= HOLD && !cards.some((c) => !payment(p, c).short);
  };

  function endTurn(g) {
    const p = g.players[g.turn];
    if (sum(p.mats) > LIMIT) { g.phase = 'return'; return; }
    // 의뢰는 차례 끝에 자동으로, 한 번에 하나만 완수한다.
    const j = g.jobs.findIndex((x) => x.need.every((n, i) => p.tools[i] >= n));
    if (j >= 0) { const [job] = g.jobs.splice(j, 1); p.jobs.push(job); g.log.unshift(`${p.name}: 의뢰 "${job.text}" 완수, ${job.pts}점`); }
    g.phase = 'play'; g.turn = 1 - g.turn;
    if (g.turn === g.first && g.players.some((x) => score(x) >= GOAL)) {
      const [a, b] = g.players, d = score(a) - score(b) || b.made.length - a.made.length;
      g.phase = 'over'; g.winner = d > 0 ? 0 : d < 0 ? 1 : 'draw';
    }
  }
  // 카드는 바뀌지 않으므로 목록만 복사한다. 컴퓨터가 수천 번 불러 쓰기 때문에 빨라야 한다.
  const copy = (g) => ({
    ...g, supply: [...g.supply], rows: g.rows.map((r) => [...r]), decks: g.decks.map((d) => [...d]), jobs: [...g.jobs], log: [...g.log],
    players: g.players.map((p) => ({ ...p, mats: [...p.mats], tools: [...p.tools], made: [...p.made], held: [...p.held], jobs: [...p.jobs] })),
  });

  /** 원본을 바꾸지 않고 새 상태를 돌려준다. 규칙에 어긋나면 예외. */
  function act(state, a) {
    const g = copy(state), p = g.players[g.turn], need = (ok, why) => { if (!ok) throw new Error(why); };
    if (a.type === 'timeout') {
      need(g.phase !== 'over', '끝난 판입니다'); g.log.unshift(`${p.name}: 시간 초과`); g.log.length = Math.min(g.log.length, 30);
      // 반납하던 중이면 많이 가진 재료부터 돌려놓는다. 달조각은 마지막이다.
      while (sum(p.mats) > LIMIT) { const m = p.mats.slice(0, SHARD), k = m.some(Boolean) ? m.indexOf(Math.max(...m)) : SHARD; p.mats[k]--; g.supply[k]++; }
      endTurn(g); return g;
    }
    if (a.type === 'return') {
      need(g.phase === 'return' && Number.isInteger(a.kind) && p.mats[a.kind] > 0, '돌려놓을 수 없습니다');
      p.mats[a.kind]--; g.supply[a.kind]++; endTurn(g); return g;
    }
    need(g.phase === 'play', '지금은 할 수 없습니다');
    const say = (t) => g.log.unshift(`${p.name}: ${t}`);
    const spot = () => { for (let r = 0; r < 3; r++) { const i = g.rows[r].findIndex((c) => c?.id === a.id); if (i >= 0) return { r, i }; } return null; };
    const lift = ({ r, i }) => { const c = g.rows[r][i]; g.rows[r][i] = g.decks[r].pop() ?? null; return c; };
    if (a.type === 'take') {
      need(Array.isArray(a.sel) && a.sel.length === 5 && a.sel.every((n) => Number.isInteger(n) && n >= 0 && n <= 2), '잘못된 선택입니다');
      const c = checkTake(g, a.sel); need(c.ok, c.why);
      a.sel.forEach((n, i) => { g.supply[i] -= n; p.mats[i] += n; });
      say(`${a.sel.map((n, i) => (n ? `${KINDS[i]} ${n}` : '')).filter(Boolean).join(', ')} 모음`);
    } else if (a.type === 'make') {
      const h = p.held.findIndex((c) => c.id === a.id), s = h < 0 ? spot() : null; need(h >= 0 || s, '없는 작품입니다');
      const { hidden, ...card } = h >= 0 ? p.held[h] : g.rows[s.r][s.i], { pay, short } = payment(p, card); need(!short, `재료가 ${short}개 부족합니다`);
      pay.forEach((n, i) => { p.mats[i] -= n; g.supply[i] += n; });
      if (h >= 0) p.held.splice(h, 1); else lift(s);
      p.made.push(card); p.tools[card.kind]++; say(`${card.name} 완성${card.pts ? `, ${card.pts}점` : ''}`);
    } else if (a.type === 'hold') {
      need(p.held.length < HOLD, `찜은 ${HOLD}장까지입니다`); let what;
      if (a.deck !== undefined) {
        need([0, 1, 2].includes(a.deck) && g.decks[a.deck].length, '남은 카드가 없습니다');
        p.held.push({ ...g.decks[a.deck].pop(), hidden: true }); what = `${TIERS[a.deck]} 더미에서 몰래`;
      } else { const s = spot(); need(s, '찜할 수 없습니다'); const c = lift(s); p.held.push(c); what = c.name; }
      const s = g.supply[SHARD] > 0; if (s) { g.supply[SHARD]--; p.mats[SHARD]++; }
      say(`${what} 찜${s ? ', 달조각 1개 받음' : ''}`);
    } else if (a.type === 'pass') { need(canPass(g), '할 수 있는 행동이 있습니다'); say('쉼'); } else throw new Error('알 수 없는 행동');
    g.log.length = Math.min(g.log.length, 30); endTurn(g); return g;
  }
  /** 더미의 순서와, 상대가 더미에서 몰래 찜한 카드는 보여주지 않는다. */
  function view(g, seat) {
    const { decks, ...rest } = g;
    return { ...rest, left: decks.map((d) => d.length), players: g.players.map((p, i) => ({ ...p, held: p.held.map((c) => (c.hidden && i !== seat && g.phase !== 'over' ? { back: true, tier: c.tier } : c)) })) };
  }
  const api = { meta, KINDS, TIERS, ALL, GOAL, LIMIT, HOLD, SHARD, V, newGame, act, view, score, payment, checkTake, canPass };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(globalThis);
