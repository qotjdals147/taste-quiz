/* 취향 시험지 순위표 */
(function () {
  'use strict';
  var T = window.TASTE, Q = window.TQ;
  if (!T || !Q) return;
  var $ = function (id) { return document.getElementById(id); };

  var raw = Q.qs('q');
  var quiz = Q.decode(raw);
  if (!quiz) {
    $('boardPanel').hidden = true;
    $('noq').hidden = false;
    $('boardName').textContent = '?';
    return;
  }

  $('boardName').textContent = quiz.n;
  $('playLink').href = '/play/?q=' + encodeURIComponent(raw);
  document.title = quiz.n + '의 취향 시험지 순위표 — 내 취향 맞히기';
  $('boardLede').textContent = quiz.n + '님이 만든 20문항 시험지입니다. 점수가 같으면 먼저 푼 사람이 위로 갑니다.';

  function fmt(t) {
    try {
      var d = new Date(t);
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return (d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    } catch (e) { return ''; }
  }

  function load() {
    $('boardErr').hidden = true;
    Q.fetchJSON('/api/results?q=' + encodeURIComponent(raw)).then(function (res) {
      var items = (res && res.items) || [];
      $('boardCount').textContent = '참가자 ' + items.length + '명';
      var list = $('rankList');
      list.innerHTML = '';
      if (!items.length) {
        list.innerHTML = '<li><span class="r-no">–</span><span class="r-nm">아직 아무도 등록하지 않았어요</span><span class="r-sc">–</span></li>';
        return;
      }
      items.forEach(function (it, i) {
        var li = document.createElement('li');
        li.innerHTML = '<span class="r-no">' + (i + 1) + '</span>' +
          '<span class="r-nm">' + Q.esc(it.n) + '</span>' +
          '<span class="r-sc" title="' + fmt(it.t) + '">' + it.s + '</span>';
        list.appendChild(li);
      });
    }).catch(function () {
      $('boardErr').textContent = '순위표를 불러오지 못했어요. 잠시 후 새로고침을 눌러 주세요.';
      $('boardErr').hidden = false;
      $('boardCount').textContent = '불러오기 실패';
    });
  }

  $('reloadBtn').addEventListener('click', function () {
    $('boardCount').textContent = '불러오는 중…';
    load();
  });

  load();
})();
