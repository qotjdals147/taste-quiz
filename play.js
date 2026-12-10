/* 취향 시험지 풀기 + 결과 등록 */
(function () {
  'use strict';
  var T = window.TASTE, Q = window.TQ;
  if (!T || !Q) return;
  var TOTAL = T.total;
  var $ = function (id) { return document.getElementById(id); };

  var raw = Q.qs('q');
  var quiz = Q.decode(raw);
  if (!quiz) {
    $('badlink').hidden = false;
    return;
  }

  var state = {
    nick: '',
    a: new Array(TOTAL).fill(-1),
    i: 0,
    registered: false,
    myT: 0,
    myScore: -1,
    cdTimer: 0,
    pendingNotice: false
  };

  function show(id) {
    ['badlink', 'nickStep', 'playStep', 'resultStep'].forEach(function (k) { $(k).hidden = k !== id; });
    window.scrollTo(0, 0);
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ── 닉네임 ── */
  $('creatorName').textContent = quiz.n;
  $('nickFrom').textContent = quiz.n + '님이 보낸 시험지';
  document.title = quiz.n + '의 취향 시험지 — 내 취향 맞히기';
  var saved = Q.recall();
  if (saved && saved.player && saved.player.n && saved.player.q === raw) {
    $('nickInput').value = saved.player.n;
  }

  $('startBtn').addEventListener('click', function () {
    var v = ($('nickInput').value || '').trim();
    if (v.length < 2) { $('nickErr').textContent = '이름을 2자 이상 적어 주세요.'; $('nickErr').hidden = false; return; }
    if (v.length > 10) { $('nickErr').textContent = '이름은 10자까지 됩니다.'; $('nickErr').hidden = false; return; }
    $('nickErr').hidden = true;
    state.nick = v;
    state.a = new Array(TOTAL).fill(-1);
    state.i = 0;
    state.registered = false;
    Q.store({ player: { n: v, q: raw } });
    show('playStep');
    render();
  });
  $('nickInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('startBtn').click(); }
  });

  /* ── 풀이 ── */
  function render() {
    var q = T.questions[state.i];
    $('playWho').textContent = quiz.n + '님의 시험지';
    $('playCount').textContent = (state.i + 1) + ' / ' + TOTAL;
    $('playBar').style.width = (((state.i + 1) / TOTAL) * 100).toFixed(1) + '%';
    $('playTag').textContent = q.tag;
    $('playQ').textContent = q.q;
    var box = $('playOpts');
    box.innerHTML = '';
    q.opts.forEach(function (o, k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';
      b.setAttribute('aria-pressed', String(state.a[state.i] === k));
      b.innerHTML = '<span class="num">' + (k + 1) + '</span><span>' + Q.esc(o) + '</span>';
      b.addEventListener('click', function () { pick(k); });
      box.appendChild(b);
    });
    $('prevBtn').disabled = state.i === 0;
    $('nextBtn').textContent = state.i === TOTAL - 1 ? '채점하고 결과 보기' : '다음';
    $('nextBtn').disabled = state.a[state.i] < 0;
    $('playHint').textContent = state.a[state.i] < 0
      ? quiz.n + '님이라면 뭘 골랐을지 생각해 보세요.'
      : '이전으로 돌아가 고칠 수 있어요.';
  }

  function pick(k) {
    state.a[state.i] = k;
    var opts = $('playOpts').querySelectorAll('.opt');
    for (var i = 0; i < opts.length; i++) opts[i].setAttribute('aria-pressed', String(i === k));
    $('nextBtn').disabled = false;
    if (state.i < TOTAL - 1) {
      $('playHint').textContent = '이전으로 돌아가 고칠 수 있어요.';
      setTimeout(function () {
        if (state.a[state.i] !== k) return;
        state.i++;
        render();
      }, 260);
    } else {
      $('playHint').textContent = '다 골랐어요. 채점하면 결과가 나옵니다.';
    }
  }

  $('prevBtn').addEventListener('click', function () {
    if (state.i === 0) return;
    state.i--;
    render();
  });
  $('nextBtn').addEventListener('click', function () {
    if (state.a[state.i] < 0) { toast('답을 하나 골라 주세요.'); return; }
    if (state.i < TOTAL - 1) { state.i++; render(); return; }
    var missing = state.a.indexOf(-1);
    if (missing !== -1) { state.i = missing; render(); toast('아직 안 고른 문항이 있어요.'); return; }
    openPay();
  });

  /* ── 10초 카운트다운 모달 ── */
  function openPay() {
    if (state.cdTimer) return;
    $('payModal').hidden = false;
    $('cdNum').textContent = '10';
    $('cdBar').style.width = '100%';
    var end = Date.now() + 10000;
    state.cdTimer = setInterval(function () {
      var left = end - Date.now();
      if (left <= 0) {
        closePay();
        registerAndShow('timeout');
        return;
      }
      $('cdNum').textContent = String(Math.ceil(left / 1000));
      $('cdBar').style.width = (left / 100).toFixed(1) + '%';
    }, 100);
  }
  function closePay() {
    if (state.cdTimer) { clearInterval(state.cdTimer); state.cdTimer = 0; }
    $('payModal').hidden = true;
  }
  $('cancelBtn').addEventListener('click', function () {
    closePay();
    registerAndShow('cancel');
  });
  $('payBtn').addEventListener('click', function () {
    closePay();
    state.pendingNotice = true;
    $('noticeModal').hidden = false;
  });
  $('noticeOk').addEventListener('click', function () {
    $('noticeModal').hidden = true;
    if (state.pendingNotice) {
      state.pendingNotice = false;
      registerAndShow('notice');
    }
  });

  /* ── 결과 ── */
  function scoreOf() {
    var s = 0;
    for (var i = 0; i < TOTAL; i++) if (state.a[i] === quiz.a[i]) s++;
    return s;
  }

  function registerAndShow(reason) {
    if (state.registered) return;
    state.registered = true;
    var score = scoreOf();
    state.myScore = score;
    var tier = Q.tier(score);

    $('resKicker').textContent = quiz.n + '님의 시험지 · ' + state.nick;
    $('resScore').textContent = String(score);
    $('scoreRing').style.setProperty('--p', String((score / TOTAL) * 100));
    $('resTier').textContent = tier.label;
    $('resLine').textContent = tier.line;
    $('boardLink').href = '/board/?q=' + encodeURIComponent(raw);

    var bd = $('breakdown');
    bd.innerHTML = '';
    T.questions.forEach(function (q, i) {
      var ok = state.a[i] === quiz.a[i];
      var li = document.createElement('li');
      li.className = ok ? 'ok' : 'no';
      li.innerHTML =
        '<span class="ic">' + (ok ? '✓' : '✕') + '</span>' +
        '<span class="bq">' + Q.esc(q.q) +
        '<small>내 답: ' + Q.esc(q.opts[state.a[i]]) + '</small>' +
        (ok ? '' : '<small>' + Q.esc(quiz.n) + '님: ' + Q.esc(q.opts[quiz.a[i]]) + '</small>') +
        '</span>' +
        '<span class="bx">' + (ok ? '일치' : '다름') + '</span>';
      bd.appendChild(li);
    });

    show('resultStep');
    $('saveNote').hidden = true;

    Q.fetchJSON('/api/result', {
      body: { quiz: raw, nick: state.nick, answers: state.a, total: TOTAL, reason: reason }
    }).then(function (res) {
      if (res && res.t) state.myT = res.t;
      // KV 목록 반영에는 잠깐 시간이 걸리므로 내 기록을 먼저 보여 준다.
      renderRank([{ n: state.nick, s: state.myScore, t: state.myT }]);
      setTimeout(loadRank, 2000);
    }).catch(function () {
      $('saveNote').textContent = '지금은 순위표에 저장하지 못했어요. 결과는 화면에 그대로 남아 있고, 아래 “순위 새로고침”을 누르면 다시 시도합니다.';
      $('saveNote').hidden = false;
      $('rankList').innerHTML = '<li><span class="r-no">–</span><span class="r-nm">순위표를 불러오지 못했어요</span><span class="r-sc">–</span></li>';
    });
  }

  function loadRank() {
    var list = $('rankList');
    Q.fetchJSON('/api/results?q=' + encodeURIComponent(raw)).then(function (res) {
      var items = (res && res.items) || [];
      renderRank(items);
    }).catch(function () {
      list.innerHTML = '<li><span class="r-no">–</span><span class="r-nm">순위표를 불러오지 못했어요</span><span class="r-sc">–</span></li>';
      $('rankHint').textContent = '잠시 후 “순위 새로고침”을 눌러 주세요.';
    });
  }

  function renderRank(items) {
    var list = $('rankList');
    list.innerHTML = '';
    items = items.slice();
    if (state.myT && !items.some(function (it) { return it.t === state.myT; }) && state.myScore >= 0) {
      items.push({ n: state.nick, s: state.myScore, t: state.myT });
    }
    items.sort(function (a, b) { return (b.s - a.s) || (a.t - b.t); });
    if (!items.length) {
      list.innerHTML = '<li><span class="r-no">–</span><span class="r-nm">아직 아무도 등록하지 않았어요</span><span class="r-sc">–</span></li>';
      return;
    }
    var myRank = 0;
    for (var i = 0; i < items.length; i++) {
      if (state.myT && items[i].t === state.myT) { myRank = i + 1; break; }
    }
    if (!myRank) {
      for (var j = 0; j < items.length; j++) {
        if (items[j].n === state.nick && items[j].s === state.myScore) { myRank = j + 1; break; }
      }
    }
    var top = items.slice(0, 5);
    var mine = myRank > 5 ? items[myRank - 1] : null;
    function row(it, rank, isMe) {
      var li = document.createElement('li');
      if (isMe) li.className = 'me';
      li.innerHTML = '<span class="r-no">' + (rank > 0 ? rank : '·') + '</span>' +
        '<span class="r-nm">' + Q.esc(it.n) + (isMe ? '<em>(나)</em>' : '') + '</span>' +
        '<span class="r-sc">' + it.s + '</span>';
      return li;
    }
    top.forEach(function (it, idx) { list.appendChild(row(it, idx + 1, idx + 1 === myRank)); });
    if (mine) list.appendChild(row(mine, myRank, true));
    $('rankHint').textContent = '참가자 ' + items.length + '명 · 점수가 같으면 먼저 푼 사람이 위입니다.';
  }

  $('refreshRank').addEventListener('click', function () {
    if (!state.myT) {
      Q.fetchJSON('/api/result', {
        body: { quiz: raw, nick: state.nick, answers: state.a, total: TOTAL, reason: 'retry' }
      }).then(function (res) {
        if (res && res.t) state.myT = res.t;
        $('saveNote').hidden = true;
        loadRank();
      }).catch(function () { toast('아직 저장이 안 됩니다. 잠시 후 다시 시도해 주세요.'); });
      return;
    }
    loadRank();
  });

  $('retryBtn').addEventListener('click', function () {
    toast('200원 재도전은 나이스페이 실결제 심사가 끝나면 열립니다.');
  });

  show('nickStep');
})();
