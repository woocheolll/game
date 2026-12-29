// 안개 미로 규칙. 6x6 미로의 벽은 서버만 알고, 부딪힌 벽은 잠깐만 보인다.
(function (root) {
  // 난이도. 24개면 길이 거의 한 갈래뿐이다.
  const LEVELS = [{ name: '하', walls: 12 }, { name: '중', walls: 20 }, { name: '상', walls: 24 }];
  const N = 6, GOAL = 5, DIE = [1, 2, 2, 3, 3, 4], START = [30, 5];
  const meta = { title: '안개 미로', desc: '안 보이는 벽을 외워 문양 모으기', limit: 45 };
  const near = (p) => [p % N ? p - 1 : -1, p % N < N - 1 ? p + 1 : -1, p - N, p + N].filter((q) => q >= 0 && q < N * N);
  const edge = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`;
  const CORNERS = [0, N - 1, N * N - N, N * N - 1];
  /** 문양이 그려진 24칸. 모서리와 그 옆 칸에는 없다. */
  const SIGNS = Array.from({ length: N * N }, (_, p) => p).filter((p) => !CORNERS.some((c) => c === p || near(c).includes(p)));
  const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /** 벽 세우기. 어느 칸에서든 모든 칸으로 갈 수 있게, 길을 끊는 벽은 세우지 않는다. */
  function build(rnd, count) {
    const all = Array.from({ length: N * N }, (_, p) => near(p).filter((q) => q > p).map((q) => edge(p, q))).flat(), walls = new Set();
    for (const e of shuffle(all, rnd)) { if (walls.size === count) break; walls.add(e); if (!whole(walls)) walls.delete(e); }
    return [...walls];
  }
  function whole(walls) {
    const seen = new Set([0]), q = [0];
    while (q.length) { const p = q.pop(); for (const n of near(p)) if (!seen.has(n) && !walls.has(edge(p, n))) { seen.add(n); q.push(n); } }
    return seen.size === N * N;
  }

  // 난이도를 고르면 시작한다. settled면(자리 바꾸기) 직전 판 prev의 난이도를 그대로 쓴다.
  function newGame(names = ['1번', '2번'], rnd = Math.random, first = 0, settled = false, prev = null) {
    const g = {
      v: 1, phase: 'pick', level: prev?.level ?? 1, turn: first, first, die: 0, left: 0, target: null, bag: [], walls: [], path: [], bump: null, seen: [], log: [], winner: null,
      players: names.map((name, i) => ({ name, pos: START[i], got: [] })),
    };
    if (settled) begin(g, g.level, rnd); return g;
  }
  function begin(g, level, rnd) {
    g.level = level; g.walls = build(rnd, LEVELS[level].walls); g.bag = shuffle([...SIGNS], rnd); g.target = g.bag.pop();
    g.turn = g.first; g.phase = 'roll'; g.log = [`난이도 ${LEVELS[level].name}: 벽 ${LEVELS[level].walls}개`];
  }
  /** 멈출 수 없는 칸: 상대가 있는 칸과 상대의 출발 칸. 지나가는 것은 된다. */
  const closed = (g, seat, p) => p === g.players[1 - seat].pos || p === START[1 - seat];

  function act(state, a, seat = state.turn, rnd = Math.random) {
    const g = JSON.parse(JSON.stringify(state)), need = (ok, why) => { if (!ok) throw new Error(why); };
    need(g.phase !== 'over' && g.turn === seat, '지금은 할 수 없습니다');
    const p = g.players[seat], foe = g.players[1 - seat];
    const say = (t) => { g.log.unshift(t); g.log.length = Math.min(g.log.length, 20); };
    // 부딪힌 벽은 상대의 다음 차례가 끝날 때까지만 보인다.
    const next = () => { if (g.bump && g.bump.seat !== seat) g.bump = null; g.turn = 1 - seat; g.phase = 'roll'; g.left = 0; };
    const learn = (e, wall) => { g.seen = g.seen.filter((x) => x.e !== e); g.seen.push({ e, wall }); };
    const win = (i) => { if (g.players[i].got.length < GOAL) return false; g.phase = 'over'; g.winner = i; g.left = 0; return true; };

    if (g.phase === 'pick') {
      need(a.type === 'timeout' || (a.type === 'level' && [0, 1, 2].includes(a.level)), '난이도를 먼저 고르세요');
      begin(g, a.type === 'timeout' ? g.level : a.level, rnd); return g;
    }
    if (a.type === 'timeout') {
      say(`${p.name}: 시간 초과`);
      while (closed(g, seat, p.pos) && g.path.length > 1) { g.path.pop(); p.pos = g.path.at(-1); }
      next(); return g;
    }
    if (g.phase === 'roll') {
      need(a.type === 'roll', '주사위를 먼저 굴리세요');
      g.die = g.left = DIE[Math.floor(rnd() * 6)]; g.path = [p.pos]; g.phase = 'move'; say(`${p.name}: 주사위 ${g.die}`);
    } else if (a.type === 'stop') {
      need(!closed(g, seat, p.pos), '이 칸에는 멈출 수 없습니다'); next();
    } else {
      need(a.type === 'step', '알 수 없는 행동'); need(Number.isInteger(a.to) && near(p.pos).includes(a.to), '바로 옆 칸으로만 갈 수 있습니다');
      need(g.left > 1 || !closed(g, seat, a.to), '이 칸에는 멈출 수 없습니다');
      const e = edge(p.pos, a.to), wall = g.walls.includes(e); learn(e, wall);
      if (wall) {
        g.bump = { seat, from: p.pos, to: a.to }; p.pos = START[seat]; g.path = []; say(`${p.name}: 벽에 부딪혀 출발 칸으로`); next(); return g;
      }
      p.pos = a.to; g.path.push(a.to); g.left--;
      if (a.to === g.target) {
        p.got.push(g.target); say(`${p.name}: 문양 획득 (${p.got.length}/${GOAL})`); if (win(seat)) return g;
        // 새 문양 위에 이미 상대가 서 있으면 상대가 바로 갖고 하나를 더 뽑는다.
        while ((g.target = g.bag.pop()) === foe.pos) { foe.got.push(g.target); say(`${foe.name}: 새 문양 위에 있어 바로 획득 (${foe.got.length}/${GOAL})`); if (win(1 - seat)) return g; }
        next();
      } else if (!g.left) next();
    }
    return g;
  }

  /** 화면에는 벽과 남은 문양을 보내지 않는다. 지금까지 밝혀진 길(seen)은 사람이 외울 몫이라 컴퓨터에게만 준다. */
  function view(g, seat, memory = false) {
    const { walls, bag, seen, ...v } = g;
    if (g.phase === 'over') v.walls = walls;
    if (memory) v.seen = seen;
    return v;
  }
  const lap = (g) => g.phase === 'pick';
  const api = { meta, N, LEVELS, GOAL, DIE, START, SIGNS, near, edge, whole, closed, newGame, act, view, lap };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(globalThis);
