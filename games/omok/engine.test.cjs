const test = require('node:test'), assert = require('node:assert/strict');
const G = require('./engine.js');
const P = (x, y) => y * G.N + x;
const set = (mine, theirs = []) => { const g = G.newGame(); mine.forEach(([x, y]) => (g.board[P(x, y)] = 0)); theirs.forEach(([x, y]) => (g.board[P(x, y)] = 1)); return g; };
const put = (g, x, y) => G.act(g, { type: 'put', at: P(x, y) });

test('네 방향 모두 다섯이면 이기고, 넷은 아니다', () => {
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const c = [0, 1, 2, 3].map((i) => [5 + dx * i, 7 + dy * i]);
    const w = put(set(c), 5 + dx * 4, 7 + dy * 4);
    assert.equal(w.winner, 0); assert.equal(w.line.length, 5);
    assert.equal(put(set(c.slice(0, 3)), 5 + dx * 3, 7 + dy * 3).phase, 'play');
  }
});
test('판 끝에서 다음 줄로 이어지지 않는다', () => { assert.equal(put(set([[12, 3], [13, 3], [14, 3], [0, 4]]), 1, 4).phase, 'play'); });
test('6목도 승리', () => { assert.equal(put(set([[2, 2], [3, 2], [4, 2], [6, 2], [7, 2]]), 5, 2).line.length, 6); });
test('삼삼 금지: 붙은 삼과 한 칸 띈 삼', () => {
  assert.match(G.blocked(set([[6, 7], [8, 7], [7, 6], [7, 8]]), P(7, 7)), /삼삼/);
  assert.match(G.blocked(set([[8, 7], [10, 7], [7, 6], [7, 8]]), P(7, 7)), /삼삼/);
});
test('막힌 삼, 사삼, 다섯이 되는 수는 허용', () => {
  assert.equal(G.blocked(set([[6, 7], [8, 7], [7, 6], [7, 8]], [[5, 7]]), P(7, 7)), null);
  assert.equal(G.blocked(set([[4, 7], [5, 7], [6, 7], [7, 6], [7, 8]]), P(7, 7)), null);
  assert.equal(G.blocked(set([[3, 7], [4, 7], [5, 7], [6, 7], [7, 6], [7, 8], [8, 8], [6, 6]]), P(7, 7)), null);
});
test('잘못된 수 거부와 원본 보존', () => {
  const g = G.newGame(), h = put(g, 7, 7);
  assert.equal(g.moves, 0); assert.equal(h.turn, 1);
  for (const at of [P(7, 7), -1, 225, 1.5, '3', null]) assert.throws(() => G.act(h, { type: 'put', at }));
});
test('무작위 500판에서 돌 수가 맞는다', () => {
  for (let i = 0; i < 500; i++) {
    let g = G.newGame(); const o = Array.from({ length: 225 }, (_, k) => k).sort(() => Math.random() - 0.5);
    for (const at of o) if (g.phase === 'play' && !G.blocked(g, at)) g = G.act(g, { type: 'put', at });
    assert.equal(g.board.filter((c) => c !== -1).length, g.moves);
  }
});
test('시간 초과: 돌 없이 차례만 넘어간다', () => {
  const g = put(G.newGame(), 7, 7), h = G.act(g, { type: 'timeout' }); assert.equal(h.turn, 0); assert.deepEqual(h.board, g.board); assert.equal(h.moves, 1);
});
