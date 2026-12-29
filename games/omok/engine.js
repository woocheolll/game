// 오목 규칙. 15x15, 다섯 개 이상 이으면 승리, 흑백 모두 삼삼 금지.
(function (root) {
  const N = 15, DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]], EMPTY = -1;
  const meta = { title: '오목', desc: '다섯 개를 먼저 한 줄로 잇기', limit: 30 };
  const at = (b, x, y) => (x < 0 || y < 0 || x >= N || y >= N ? null : b[y * N + x]);

  /** (x, y)를 지나는 같은 색 줄과, 줄 양 끝이 비었는지 */
  function run(b, x, y, [dx, dy]) {
    const c = at(b, x, y), cells = [y * N + x]; let open = 0;
    for (const s of [1, -1]) {
      let i = 1; while (at(b, x + dx * s * i, y + dy * s * i) === c) { cells.push((y + dy * s * i) * N + x + dx * s * i); i++; }
      if (at(b, x + dx * s * i, y + dy * s * i) === EMPTY) open++;
    }
    return { cells, open };
  }
  const five = (b, x, y) => DIRS.map((d) => run(b, x, y, d).cells).find((c) => c.length >= 5) ?? null;

  /** 열린 삼: 한 수를 더하면 양 끝이 빈 넷이 되는 줄 */
  function openThree(b, x, y, d) {
    if (run(b, x, y, d).cells.length > 3) return false;
    const c = at(b, x, y);
    for (let i = -3; i <= 3; i++) {
      const qx = x + d[0] * i, qy = y + d[1] * i;
      if (at(b, qx, qy) !== EMPTY) continue;
      b[qy * N + qx] = c;
      const r = run(b, x, y, d), ok = r.cells.length === 4 && r.open === 2 && r.cells.includes(qy * N + qx);
      b[qy * N + qx] = EMPTY;
      if (ok) return true;
    }
    return false;
  }
  /** 둘 수 없으면 이유를, 둘 수 있으면 null을 돌려준다. */
  function blocked(g, p) {
    if (g.phase !== 'play') return '끝난 판입니다';
    if (!Number.isInteger(p) || p < 0 || p >= N * N) return '판 밖입니다';
    if (g.board[p] !== EMPTY) return '이미 돌이 있습니다';
    const b = [...g.board], x = p % N, y = Math.floor(p / N); b[p] = g.turn;
    if (five(b, x, y)) return null;
    return DIRS.filter((d) => openThree(b, x, y, d)).length >= 2 ? '삼삼이라 둘 수 없습니다' : null;
  }
  // first가 흑이다.
  const newGame = (names = ['흑', '백'], rnd = Math.random, first = 0) => ({
    v: 1, board: Array(N * N).fill(EMPTY), turn: first, first, phase: 'play', last: null, line: null, moves: 0, winner: null, players: names.map((name) => ({ name })),
  });
  function act(state, a) {
    const g = JSON.parse(JSON.stringify(state));
    if (a.type === 'timeout') { if (g.phase !== 'play') throw new Error('끝난 판입니다'); g.turn = 1 - g.turn; return g; }
    if (a.type !== 'put') throw new Error('알 수 없는 행동');
    const why = blocked(g, a.at); if (why) throw new Error(why);
    g.board[a.at] = g.turn; g.last = a.at; g.moves++;
    g.line = five(g.board, a.at % N, Math.floor(a.at / N));
    if (g.line) { g.phase = 'over'; g.winner = g.turn; } else if (g.moves === N * N) { g.phase = 'over'; g.winner = 'draw'; }
    g.turn = 1 - g.turn;
    return g;
  }
  const api = { meta, N, EMPTY, newGame, act, blocked };
  if (typeof module !== 'undefined') module.exports = api; else root.Game = api;
})(globalThis);
