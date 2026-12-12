/* 내 시험지 만들기 */
(function () {
  'use strict';
  var T = window.TASTE, Q = window.TQ;
  if (!T || !Q) return;
  var TOTAL = T.total;

  var $ = function (id) { return document.getElementById(id); };
  var state = { n: '', a: new Array(TOTAL).fill(-1), i: 0 };

  var saved = Q.recall();
  if (saved && saved.creator) {
    var c = saved.creator;
    if (c && typeof c.n === 'string' && Array.isArray(c.a) && c.a.length === TOTAL) {
      state.n = c.n.slice(0, 10);
      state.a = c.a.map(function (v) { return v >= 0 && v <= 3 ? v : -1; });
      state.i = Math.max(0, Math.min(TOTAL - 1, +c.i || 0));
      $('nickInput').value = state.n;
      if (state.n && state.a.indexOf(-1) === -1) {
        showDone();
        return;
      }
    }
  }

  function save() {
    Q.store({ creator: { n: state.n, a: state.a, i: state.i } });
  }

  function show(id) {
    ['intro', 'quiz', 'done'].forEach(function (k) { $(k).hidden = k !== id; });
    window.scrollTo(0, 0);
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 2400);
  }

  function validNick(v) {
    var s = (v || '').trim();
    if (s.length < 2) return '이름을 2자 이상 적어 주세요.';
    if (s.length > 10) return '이름은 10자까지 됩니다.';
    if (/[<>]/.test(s)) return '쓸 수 없는 문자가 들어 있어요.';
    return '';
  }

  $('introNext').addEventListener('click', function () {
    var err = validNick($('nickInput').value);
    if (err) { $('introErr').textContent = err; $('introErr').hidden = false; return; }
    $('introErr').hidden = true;
    state.n = $('nickInput').value.trim();
    save();
    show('quiz');
    render();
  });
  $('nickInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('introNext').click(); }
  });

  function render() {
    var q = T.questions[state.i];
    $('quizWho').textContent = state.n + '님의 시험지';
    $('quizCount').textContent = (state.i + 1) + ' / ' + TOTAL;
    $('quizBar').style.width = (((state.i + 1) / TOTAL) * 100).toFixed(1) + '%';
    $('quizTag').textContent = q.tag;
    $('quizQ').textContent = q.q;
    var box = $('quizOpts');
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
    $('nextBtn').textContent = state.i === TOTAL - 1 ? '시험지 완성' : '다음';
    $('nextBtn').disabled = state.a[state.i] < 0;
    $('quizHint').textContent = state.a[state.i] < 0
      ? '답을 고르면 다음 문항으로 넘어갑니다.'
      : '다음으로 넘어가거나, 이전으로 돌아가 고칠 수 있어요.';
  }

  function pick(k) {
    state.a[state.i] = k;
    save();
    // 선택 표시
    var opts = $('quizOpts').querySelectorAll('.opt');
    for (var i = 0; i < opts.length; i++) opts[i].setAttribute('aria-pressed', String(i === k));
    $('nextBtn').disabled = false;
    setTimeout(function () {
      if (state.a[state.i] !== k) return;
      if (state.i < TOTAL - 1) { state.i++; save(); render(); }
      else { render(); }
    }, 260);
  }

  $('prevBtn').addEventListener('click', function () {
    if (state.i === 0) return;
    state.i--;
    save();
    render();
  });
  $('nextBtn').addEventListener('click', function () {
    if (state.a[state.i] < 0) { toast('답을 하나 골라 주세요.'); return; }
    if (state.i < TOTAL - 1) { state.i++; save(); render(); return; }
    var missing = state.a.indexOf(-1);
    if (missing !== -1) { state.i = missing; save(); render(); toast('아직 안 고른 문항이 있어요.'); return; }
    showDone();
  });

  function payload() { return Q.encode({ n: state.n, a: state.a }); }

  function showDone() {
    var p = payload();
    var url = Q.link(p);
    $('shareInput').value = url;
    $('openPlay').href = '/play/?q=' + p;
    $('openBoard').href = '/board/?q=' + p;
    drawQR(url);
    show('done');
    save();
  }

  /* 입장 QR — 브라우저에서 직접 만든다(서버·외부 API 없음) */
  function drawQR(url) {
    var cv = $('qrCanvas'), fb = $('qrFallback');
    if (!cv || !fb) return;
    try {
      if (!window.TQ_QR) throw new Error('no_qr');
      window.TQ_QR.draw(cv, url, { size: 220, quiet: 4 });
      cv.hidden = false;
      fb.hidden = true;
      cv.setAttribute('aria-label', state.n + '님의 취향 시험지 입장 QR 코드');
    } catch (e) {
      cv.hidden = true;
      fb.hidden = false;
    }
  }

  function copyLink(btn, doneText) {
    var original = btn.textContent;
    Q.copyText($('shareInput').value).then(function () {
      btn.textContent = doneText || '복사됨!';
      setTimeout(function () { btn.textContent = original; }, 1600);
    }, function () { toast('복사가 안 되면 주소를 길게 눌러 선택하세요.'); });
  }

  $('copyBtn').addEventListener('click', function () {
    copyLink($('copyBtn'), '복사됨!');
  });
  $('copyBtn2').addEventListener('click', function () {
    copyLink($('copyBtn2'), '링크 복사했어요!');
  });

  $('shareBtn').addEventListener('click', function () {
    var url = $('shareInput').value;
    var text = state.n + '의 취향 시험지 — 나를 얼마나 아는지 20문항으로 확인해 봐!';
    if (navigator.share) {
      navigator.share({ title: '내 취향 맞히기', text: text, url: url }).catch(function () {});
    } else {
      Q.copyText(url).then(function () { toast('링크를 복사했어요. 카카오톡에 붙여 넣으세요.'); },
        function () { toast('주소를 길게 눌러 복사해 주세요.'); });
    }
  });

  $('editBtn').addEventListener('click', function () {
    state.i = 0;
    show('quiz');
    render();
  });
  $('resetBtn').addEventListener('click', function () {
    if (!window.confirm('답을 모두 지우고 처음부터 시작할까요?')) return;
    state.n = '';
    state.a = new Array(TOTAL).fill(-1);
    state.i = 0;
    $('nickInput').value = '';
    Q.clear();
    show('intro');
  });
})();
