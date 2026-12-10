/* 내 취향 맞히기 — 공용 도우미 (앱팩 스낵 시리즈) */
window.TQ = (function () {
  'use strict';
  var T = window.TASTE || {};
  var KEY = T.storageKey || 'ap_taste_quiz_v1';

  function b64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(str) {
    var s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    var pad = s.length % 4 ? new Array(5 - (s.length % 4)).join('=') : '';
    var bin = atob(s + pad);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* 출제자 정보(닉네임 + 20개 정답)를 링크에 담는 payload */
  function encode(payload) {
    var json = JSON.stringify({ v: 1, n: payload.n, a: payload.a });
    return b64url(new TextEncoder().encode(json));
  }
  function decode(str) {
    if (!str || typeof str !== 'string' || !/^[A-Za-z0-9_-]{16,600}$/.test(str)) return null;
    try {
      var obj = JSON.parse(new TextDecoder().decode(unb64url(str)));
      if (!obj || obj.v !== 1) return null;
      if (typeof obj.n !== 'string' || !obj.n.trim() || obj.n.length > 12) return null;
      if (!Array.isArray(obj.a) || obj.a.length !== (T.total || 20)) return null;
      for (var i = 0; i < obj.a.length; i++) {
        if (!(obj.a[i] >= 0 && obj.a[i] <= 3)) return null;
      }
      return { n: obj.n.trim(), a: obj.a.slice() };
    } catch (e) { return null; }
  }

  function link(payloadStr) {
    return location.origin + '/play/?q=' + payloadStr;
  }
  function boardLink(payloadStr) {
    return location.origin + '/board/?q=' + payloadStr;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fetchJSON(path, opts) {
    var base = T.apiBase || '';
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 9000);
    var init = { method: (opts && opts.method) || 'GET' };
    if (opts && opts.body) {
      init.method = 'POST';
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(opts.body);
    }
    if (ctrl) init.signal = ctrl.signal;
    return fetch(base + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        clearTimeout(timer);
        if (!r.ok) {
          var e = new Error(j.error || ('HTTP ' + r.status));
          e.code = j.error || 'http_' + r.status;
          throw e;
        }
        return j;
      });
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function save(result) { fetchJSON('/api/result', { body: result }); }

  function tier(score) {
    var of = (T.total || 20);
    if (score === of) return { key: 'perfect', label: '완벽 텔레파시', line: '스무 개를 다 맞혔어요. 이건 거의 한 사람이에요.' };
    if (score >= of - 2) return { key: 'best', label: '거의 다 안다', line: '몇 개만 틀렸어요. 꽤 오래 봤다는 뜻이죠.' };
    if (score >= of - 5) return { key: 'good', label: '꽤 잘 아는 사이', line: '좋은 부분은 잘 맞고, 다른 부분도 흥미롭게 다를 거예요.' };
    if (score >= of - 9) return { key: 'mid', label: '아는 듯 모르는 사이', line: '알고 있다고 생각한 부분이 조금 어긋났어요.' };
    if (score >= of - 13) return { key: 'low', label: '더 알아가야 함', line: '서로 다른 점이 많아요. 그래서 더 재미있을지도요.' };
    return { key: 'new', label: '이건 거의 첫 만남', line: '취향이 꽤 다르네요. 이제부터 알아가면 됩니다.' };
  }

  function store(data) {
    try {
      var cur = {},
        raw = localStorage.getItem(KEY);
      if (raw) { try { cur = JSON.parse(raw) || {}; } catch (e) {} }
      for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k)) cur[k] = data[k];
      localStorage.setItem(KEY, JSON.stringify(cur));
    } catch (e) {}
  }
  function recall() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }
  function qs(name) {
    try { return new URLSearchParams(location.search).get(name) || ''; } catch (e) { return ''; }
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); resolve(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  return {
    encode: encode, decode: decode, link: link, boardLink: boardLink, esc: esc,
    fetchJSON: fetchJSON, tier: tier, store: store, recall: recall, clear: clear,
    qs: qs, copyText: copyText
  };
})();
