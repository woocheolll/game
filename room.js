// 모든 게임이 함께 쓰는 차례 시간 표시와 자리 바꾸기. 시간은 서버가 재고, 여기서는 받은 남은 시간을 줄여 보여주기만 한다.
(function () {
  let end = 0, rev = null, hide, ask = null, now = null;
  const SOLO = location.search === '?solo', API = `/api/${SOLO ? 's' : 'g'}/${location.pathname.split('/')[2]}/`;
  const css = document.createElement('style');
  css.textContent = `#bar[data-clock]::before{content:attr(data-clock);content:attr(data-clock)/"";flex:none;min-width:58px;padding:4px 10px;border-radius:9px;background:var(--sky);color:var(--navy);font-weight:800;text-align:center}
#bar[data-hurry]::before{background:#9c2f22;color:#fff}
#late{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9;width:max-content;max-width:calc(100% - 24px);padding:11px 18px;border-radius:10px;background:var(--navy);color:var(--cream);font-weight:700;text-align:center;box-shadow:0 8px 24px #22324166}
@media(max-width:620px){#swap span{display:none}}`;
  const note = document.createElement('div'); note.id = 'late'; note.hidden = true; note.setAttribute('role', 'status');
  document.head.append(css); document.body.append(note);
  const say = (t) => { note.textContent = t; note.hidden = false; clearTimeout(hide); hide = setTimeout(() => { note.hidden = true; }, 3500); };
  const post = async (p) => {
    try {
      const r = await fetch(API + p, { method: 'POST', body: JSON.stringify({ token: localStorage.getItem('gameroom-token'), rev }) });
      if (!r.ok) say((await r.json()).error);
    } catch { say('연결이 끊겼습니다. 잠시 후 다시 해 주세요.'); }
  };
  const btn = document.createElement('button'); btn.id = 'swap'; btn.hidden = true; document.querySelector('#new').before(btn);
  const box = document.createElement('dialog'); document.body.append(box);
  box.innerHTML = '<h2>자리 바꾸기</h2><p></p><div class="acts"><button data-no>거절</button><button class="go" data-ok>바꾸기</button></div>';
  box.querySelector('[data-ok]').onclick = () => { box.close(); post('swap'); };
  box.querySelector('[data-no]').onclick = () => { box.close(); post('unswap'); };
  box.addEventListener('cancel', () => post('unswap'));
  btn.onclick = () => {
    if (ask === now.seat) { ask = null; return post('unswap'); }
    const wait = !SOLO && now.seats[1 - now.seat].taken;
    if (confirm(`순서를 바꿔 새 판을 시작할까요?${now.g.phase === 'over' ? '' : ' 지금 판은 끝납니다.'}${wait ? ' 상대가 수락하면 바뀝니다.' : ''}`)) post('swap');
  };
  function seats(x) {
    const mine = x.seat >= 0, asked = mine && x.ask === 1 - x.seat;
    if (mine && ask === x.seat && x.ask === null && x.rev === rev) say('상대가 자리 바꾸기를 거절했습니다');
    ask = x.ask; now = x; btn.hidden = !mine; btn.disabled = x.g.phase === 'pick';
    btn.innerHTML = ask === x.seat && mine ? '요청 취소' : '자리<span> 바꾸기</span>'; btn.setAttribute('aria-label', ask === x.seat && mine ? '자리 바꾸기 요청 취소' : '자리 바꾸기');
    if (asked) { box.querySelector('p').textContent = `${x.g.players[x.ask].name} 님이 자리를 바꾸자고 합니다. 바꾸면 순서를 바꿔 새 판을 시작합니다.`; if (!box.open) box.showModal(); } else if (box.open) box.close();
  }
  function show() {
    const d = document.querySelector('#bar').dataset, s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    if (!end || d.off) { delete d.clock; delete d.hurry; return; }
    d.clock = `${s}초`; if (s <= 10) d.hurry = 1; else delete d.hurry;
  }
  setInterval(show, 250);
  /** 서버가 보낸 상태를 받을 때마다 부른다. x가 없으면(연결 끊김) 시계를 감춘다. */
  window.roomUpdate = (x) => {
    end = x?.clock == null ? 0 : Date.now() + x.clock; show(); if (!x) return;
    // 앉아 있던 판의 두 자리가 모두 비면 첫 화면에서 초기화한 것이다.
    if (now?.seat >= 0 && x.seat < 0 && !x.seats.some((s) => s.taken)) return location.replace('/#reset');
    seats(x);
    if (rev !== null && x.rev !== rev && x.late != null) {
      say(`${x.g.players[x.late].name}: 시간이 다 되어 자동으로 넘어갔습니다`);
    }
    rev = x.rev;
  };
})();
