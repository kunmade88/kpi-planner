/* 소리책 — 구형 웹뷰 고려: 옵셔널 체이닝 등 최신 문법은 쓰지 않는다. */
'use strict';
(function () {
var LANG = {ko:['한국어','ko-KR'],en:['영어','en-US'],ja:['일본어','ja-JP'],zh:['중국어','zh-CN'],yue:['광둥어','zh-HK'],es:['스페인어','es-ES'],fr:['프랑스어','fr-FR'],de:['독일어','de-DE'],it:['이탈리아어','it-IT'],pt:['포르투갈어','pt-BR'],ar:['아랍어','ar-SA'],fa:['페르시아어','fa-IR'],tr:['튀르키예어','tr-TR'],uk:['우크라이나어','uk-UA'],pl:['폴란드어','pl-PL'],nb:['노르웨이어','nb-NO'],tl:['타갈로그어','fil-PH'],sw:['스와힐리어','sw-KE'],bn:['벵골어','bn-BD'],ur:['우르두어','ur-PK'],pa:['펀자브어','pa-IN'],so:['소말리어','so-SO'],am:['암하라어','am-ET'],vi:['베트남어','vi-VN'],hi:['힌디어','hi-IN'],ru:['러시아어','ru-RU'],nl:['네덜란드어','nl-NL'],sv:['스웨덴어','sv-SE'],da:['덴마크어','da-DK'],el:['그리스어','el-GR'],hu:['헝가리어','hu-HU'],ro:['루마니아어','ro-RO'],ca:['카탈루냐어','ca-ES'],eo:['에스페란토','eo'],my:['미얀마어','my-MM'],ti:['티그리냐어','ti-ET']};
var RTL = {ar:1,fa:1,ur:1}, GT = {yue:'zh-TW',zh:'zh-CN',nb:'no'};
var DAY = 864e5, STEP = [1,3,7,14,30];
var app = document.getElementById('app'), sheet = document.getElementById('sheet');
var S = load('reader.set', {learn:'en', base:'ko', fs:26, rate:1, tr:'below', hide:false, rep:'one'});
var P = load('reader.pos', {}), W = load('reader.words', []);
var data = {}, listPage = {}, level = 0, cur = null;
var KIND = {both:'글+음성', text:'글만', audio:'음성만'}, F = {cl:'', ck:'', sk:'', sg:''}; // 분류 필터
function tag(k) { return '<span class="tag' + (k === 'both' ? ' b' : '') + '">' + KIND[k] + '</span>'; }
function chips(key, o) { return '<div class="row">' + o.map(function (x) { return '<button data-a="filter" data-k="' + key + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (F[key] === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); if (Array.isArray(d)) return Array.isArray(v) ? v : d; return Object.assign(d, v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function $(q) { return document.querySelector(q); }
function json(u) {
  if (!data[u]) data[u] = fetch('./data/' + u).then(function (r) { if (!r.ok) throw Error(r.status); return r.json(); })['catch'](function (e) { delete data[u]; throw e; });
  return data[u];
}
function lattr(l) { return ' lang="' + LANG[l][1] + '"' + (RTL[l] ? ' dir="rtl"' : ''); }
function pct(p) { return p ? (p.done ? '다 읽음' : p.i + 1 + '/' + p.n + '쪽') : ''; }

/* ---------- 화면 틀 ---------- */
var TABS = [['home','서재'],['stories','동화'],['classics','고전'],['words','단어장'],['sources','자료실']];
function frame(tab, title, body) {
  app.innerHTML = '<header><h1>' + esc(title) + '</h1><button data-a="settings">설정</button></header><main>' + body + '</main><nav>' +
    TABS.map(function (t) { return '<a href="#/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</nav>';
}
function paged(key, arr, per, fn) {
  var n = Math.max(1, Math.ceil(arr.length / per)), i = listPage[key] = Math.min(listPage[key] || 0, n - 1);
  return arr.slice(i * per, i * per + per).map(fn).join('') + (n > 1 ? '<div class="pager"><button data-a="list" data-k="' + key + '" data-d="-1"' + (i ? '' : ' disabled') + '>이전</button><span>' + (i + 1) + ' / ' + n + '</span><button data-a="list" data-k="' + key + '" data-d="1"' + (i < n - 1 ? '' : ' disabled') + '>다음</button></div>' : '');
}
function perPage(h) { return Math.max(3, Math.floor((window.innerHeight - (h || 270)) / 82)); }
function storyItem(b, L, B) {
  return '<a class="item" href="#/story/' + b.id + '"><span class="g"><b' + lattr(S.learn) + '>' + esc(L[b.id].t) + '</b>' + tag(L[b.id].a.indexOf('1') < 0 ? 'text' : 'both') + '<small>' + esc(S.learn === S.base || !B[b.id] ? '' : B[b.id].t) + '</small></span><span class="r">' + b.lv + '단계 · ' + b.n + '쪽<br>' + pct(P['s:' + S.learn + ':' + b.id]) + '</span></a>';
}
function stories() { return Promise.all([json('index.json'), json('stories/' + S.learn + '.json'), json('stories/' + S.base + '.json')]).then(function (r) {
  return [{stories: r[0].stories.filter(function (b) { return r[1][b.id]; })}, r[1], r[2]]; }); }

/* ---------- 목록 화면 ---------- */
var V = {};
V.home = function () {
  return Promise.all([stories(), json('classics/index.json')]).then(function (r) {
    var idx = r[0][0].stories, L = r[0][1], B = r[0][2], cl = r[1];
    var recent = Object.keys(P).filter(function (k) { return !P[k].done; }).sort(function (a, b) { return P[b].at - P[a].at; }).slice(0, 3).map(function (k) {
      var a = k.split(':');
      if (a[0] === 's') { if (a[1] !== S.learn || !L[a[2]]) return ''; return storyItem(idx.filter(function (b) { return b.id === a[2]; })[0], L, B); }
      var c = cl.filter(function (b) { return b.id === a[1]; })[0];
      return c ? '<a class="item" href="#/classic/' + c.id + '"><span class="g"><b' + lattr(c.l) + '>' + esc(c.t) + '</b><small>' + esc(c.ko) + '</small></span><span class="r">' + (P[k].c + 1) + '/' + c.ch.length + '장</span></a>' : '';
    }).join('');
    var next = idx.filter(function (b) { return !P['s:' + S.learn + ':' + b.id]; }).slice(0, 3);
    var due = W.filter(isDue).length;
    frame('home', '소리책', '<p class="note">' + LANG[S.learn][0] + ' 공부 중 · 번역은 ' + LANG[S.base][0] + '</p>' +
      (due ? '<div class="row"><button data-a="review">오늘 복습할 단어 ' + due + '개</button></div>' : '') +
      (recent ? '<h2>이어 읽기</h2>' + recent : '') + (next.length ? '<h2>쉬운 것부터</h2>' + next.map(function (b) { return storyItem(b, L, B); }).join('') : ''));
  });
};
V.stories = function () {
  return stories().then(function (r) {
    var a = r[0].stories.filter(function (b) { return !level || b.lv === level; });
    frame('stories', '동화 · ' + LANG[S.learn][0], '<div class="row">' + [0,1,2,3,4,5].map(function (n) { return '<button data-a="level" data-n="' + n + '" aria-pressed="' + (n === level) + '">' + (n ? n + '단계' : '전체') + '</button>'; }).join('') + '</div>' +
      paged('stories', a, perPage(), function (b) { return storyItem(b, r[1], r[2]); }));
  });
};
V.classics = function () {
  return json('classics/index.json').then(function (all) {
    var kind = function (c) { return c.au ? 'both' : 'text'; };
    var ks = uniq(all.map(kind)), a = all.filter(function (c) { return (!F.cl || c.l === F.cl) && (!F.ck || kind(c) === F.ck); });
    frame('classics', '고전 · 원문', chips('cl', [['', '전체']].concat(uniq(all.map(function (c) { return c.l; })).map(function (l) { return [l, LANG[l][0]]; }))) +
      (ks.length > 1 ? chips('ck', [['', '전체'], ['both', KIND.both], ['text', KIND.text]]) : '') +
      (a.length ? paged('classics', a, perPage(ks.length > 1 ? 330 : 270), function (c) {
        var p = P['c:' + c.id];
        return '<a class="item" href="#/classic/' + c.id + '"><span class="g"><b' + lattr(c.l) + '>' + esc(c.t) + '</b>' + tag(kind(c)) + '<small>' + esc(c.ko) + ' · ' + esc(c.by) + '</small></span><span class="r">' + LANG[c.l][0] + '<br>' + (p ? (p.done ? '다 읽음' : (p.c + 1) + '/' + c.ch.length + '장') : c.ch.length + '장') + '</span></a>';
      }) : '<p>이 조건에 맞는 책이 없습니다. 다른 분류를 골라 보세요.</p>'));
  });
};
V.words = function () {
  var a = W.slice().reverse();
  frame('words', '단어장', a.length ? '<div class="row"><button data-a="review"' + (W.some(isDue) ? '' : ' disabled') + '>복습 ' + W.filter(isDue).length + '개</button><button data-a="export">내보내기</button></div>' +
    paged('words', a, perPage(), function (w) { return '<div class="item"><span class="g"><b' + lattr(w.l) + '>' + esc(w.w) + '</b><small' + lattr(w.l) + '>' + esc(w.s.slice(0, 90)) + '</small></span><button data-a="del" data-id="' + w.id + '" aria-label="' + esc(w.w) + ' 삭제">삭제</button></div>'; })
    : '<p>아직 저장한 단어가 없습니다.</p><p class="note">책을 읽다가 모르는 단어를 누르고 ‘단어장에 담기’를 누르세요. 문장까지 함께 저장됩니다.</p>');
  return Promise.resolve();
};
V.sources = function () {
  return json('sources.json').then(function (all) {
    var a = all.filter(function (s) { return (!F.sk || s.t === F.sk) && (!F.sg || s.g === F.sg); });
    frame('sources', '자료실', chips('sk', [['', '전체'], ['both', KIND.both], ['audio', KIND.audio], ['text', KIND.text]]) +
      chips('sg', [['', '모든 언어']].concat(uniq(all.map(function (s) { return s.g; })).map(function (g) { return [g, g]; }))) +
      (a.length ? paged('sources', a, Math.max(2, Math.floor((window.innerHeight - 380) / 150)), function (s) {
        return '<a class="item" target="_blank" rel="noopener noreferrer" href="' + esc(s.u) + '"><span class="g"><b>' + esc(s.n) + '</b>' + tag(s.t) + '<small>' + esc(s.l) + '</small><br><small>' + esc(s.d) + '</small><br><small>이용 조건: ' + esc(s.c) + '</small></span></a>';
      }) : '<p>이 조건에 맞는 곳이 없습니다. 다른 분류를 골라 보세요.</p>') + '<p class="note">누르면 해당 사이트로 이동합니다.</p>');
  });
};
V.settings = function () { return json('index.json').then(function (idx) {
  function op(k, x) { return '<option value="' + x[0] + '"' + (String(S[k]) === String(x[0]) ? ' selected' : '') + '>' + x[1] + '</option>'; }
  function sel(k, o) { return '<select data-s="' + k + '">' + o.map(function (x) { return op(k, x); }).join('') + '</select>'; }
  function lsel(k) { // 언어를 음성 유무로 묶어 보여준다
    var all = Object.keys(LANG).filter(function (l) { return idx.langs[l]; });
    var g = function (t, f) { return '<optgroup label="' + t + '">' + all.filter(f).map(function (l) { var n = idx.langs[l][0]; return op(k, [l, LANG[l][0] + (n < 40 ? ' (' + n + '편)' : '')]); }).join('') + '</optgroup>'; };
    return '<select data-s="' + k + '">' + g(KIND.both, function (l) { return idx.langs[l][1]; }) + g(KIND.text, function (l) { return !idx.langs[l][1]; }) + '</select>';
  }
  frame('', '설정', '<label class="f">배울 언어' + lsel('learn') + '</label><label class="f">번역으로 볼 언어' + lsel('base') + '</label>' +
    '<label class="f">번역 보기' + sel('tr', [['below','원문 아래에 항상'],['tap','눌러야 보임'],['off','보지 않음']]) + '</label>' +
    '<label class="f">원문 보기' + sel('hide', [['false','바로 보임'],['true','먼저 듣고 눌러서 확인 (듣기 연습)']]) + '</label>' +
    '<label class="f">글자 크기' + sel('fs', [[20,'작게'],[26,'보통'],[32,'크게'],[40,'아주 크게']]) + '</label>' +
    '<p class="note">진도와 단어장은 이 기기에만 저장됩니다. 동화 음성은 인터넷 연결이 필요하고, 한 번 본 글과 그림은 연결 없이도 볼 수 있습니다.</p>');
}); };

/* ---------- 복습 (간격 반복) ---------- */
function isDue(w) { return w.due <= Date.now(); }
V.review = function () {
  var w = W.filter(isDue)[0];
  frame('words', '단어 복습', w ? '<p class="note">남은 단어 ' + W.filter(isDue).length + '개</p><div class="card"><b' + lattr(w.l) + '>' + esc(w.w) + '</b><span' + lattr(w.l) + '>' + esc(w.s) + '</span></div><div id="ans"><div class="row"><button data-a="say" data-id="' + w.id + '">듣기</button><button data-a="ans" data-id="' + w.id + '">뜻 확인</button></div></div>'
    : '<p>오늘 복습을 마쳤습니다.</p><div class="row"><button data-a="go" data-h="words">단어장으로</button></div>');
  return Promise.resolve();
};
function links(word, l) {
  var g = 'https://translate.google.com/?sl=' + (GT[l] || l) + '&tl=' + (GT[S.base] || S.base) + '&op=translate&text=' + encodeURIComponent(word);
  var nv = {en:1,ja:1,zh:1}[l] && S.base === 'ko' ? '<a target="_blank" rel="noopener noreferrer" href="https://' + l + '.dict.naver.com/#/search?query=' + encodeURIComponent(word) + '">네이버 사전</a>' : '';
  return nv + '<a target="_blank" rel="noopener noreferrer" href="' + esc(g) + '">구글 번역</a>';
}

/* ---------- 음성 ---------- */
var au = new Audio(), ttsOn = false, ttsId = 0;
au.preload = 'none';
function msg(t) { var m = $('.msg'); if (m) m.textContent = t; }
function playing() { return ttsOn || (!au.paused && !au.ended); }
function paintPlay() { var b = $('[data-a=play]'); if (b) { b.textContent = playing() ? '멈춤' : '듣기'; b.className = 'big' + (playing() ? ' on' : ''); } }
function stop() { ttsId++; if (ttsOn && window.speechSynthesis) speechSynthesis.cancel(); ttsOn = false; if (!au.paused) au.pause(); paintPlay(); }
function start(url, at) {
  stop(); msg('');
  if (au.dataset.u !== url) { au.dataset.u = url; au.src = url; }
  try { au.currentTime = at || 0; } catch (e) {}
  if (at && !au.readyState) { var once = function () { au.removeEventListener('loadedmetadata', once); if (au.dataset.u === url) au.currentTime = at; }; au.addEventListener('loadedmetadata', once); }
  au.defaultPlaybackRate = au.playbackRate = S.rate;
  var p = au.play();
  if (p) p['catch'](function (e) { if (e.name === 'NotAllowedError') msg('듣기를 눌러 주세요.'); });
}
function speak(text, l, done) {
  stop(); msg('');
  var sy = window.speechSynthesis;
  if (!sy || !window.SpeechSynthesisUtterance) { msg('이 기기에는 읽어주기 음성이 없습니다.'); return; }
  var code = LANG[l][1], vs = sy.getVoices(), v = vs.filter(function (x) { return x.lang.replace('_', '-').toLowerCase().indexOf(code.split('-')[0]) === 0; });
  if (vs.length && !v.length) { msg('이 기기에 ' + LANG[l][0] + ' 음성이 설치되어 있지 않습니다.'); return; }
  var parts = sentences(text, l), my = ++ttsId, i = 0;
  ttsOn = true; paintPlay();
  (function next() {
    if (my !== ttsId) return;
    if (i >= parts.length) { ttsOn = false; paintPlay(); if (done) done(); return; }
    var u = new SpeechSynthesisUtterance(parts[i++]);
    u.lang = code; u.rate = S.rate; if (v[0]) u.voice = v[0];
    u.onend = next;
    u.onerror = function () { if (my === ttsId) { ttsOn = false; paintPlay(); msg('기기 음성을 재생하지 못했습니다.'); } };
    sy.speak(u);
  })();
}
au.addEventListener('playing', function () { msg(''); paintPlay(); });
au.addEventListener('pause', paintPlay);
au.addEventListener('waiting', function () { if (!au.paused) msg('음성 불러오는 중…'); });
au.addEventListener('error', function () { paintPlay(); if (cur) { msg('음성을 불러오지 못했습니다. 인터넷 연결을 확인하거나 ‘기기 음성’을 누르세요.'); var b = $('[data-a=tts]'); if (b) b.hidden = false; } });
au.addEventListener('ended', function () { paintPlay(); if (cur) cur.ended(); });
au.addEventListener('timeupdate', function () { if (cur && cur.time) cur.time(); });

/* ---------- 단어 찾기 ---------- */
function sentences(t, l) {
  if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter(LANG[l][1], {granularity:'sentence'}).segment(t)).map(function (x) { return x.segment; }).filter(function (x) { return x.trim(); });
  return (t.match(/[^.!?。！？؟۔\n]+[.!?。！？؟۔]*["”’」]*\s*/g) || [t]).filter(function (x) { return x.trim(); });
}
function wordAt(x, y, l) {
  var n, o, r;
  if (document.caretRangeFromPoint) { r = document.caretRangeFromPoint(x, y); if (r) { n = r.startContainer; o = r.startOffset; } }
  else if (document.caretPositionFromPoint) { r = document.caretPositionFromPoint(x, y); if (r) { n = r.offsetNode; o = r.offset; } }
  if (!n || n.nodeType !== 3) return null;
  var t = n.data, w = '', a = 0, isW;
  if (window.Intl && Intl.Segmenter) {
    Array.from(new Intl.Segmenter(LANG[l][1], {granularity:'word'}).segment(t)).forEach(function (s) { if (s.isWordLike && s.index <= o && o <= s.index + s.segment.length && !w) { w = s.segment; a = s.index; } });
  } else {
    try { isW = new RegExp("[\\p{L}\\p{M}\\p{N}'’-]", 'u'); } catch (e) { isW = /[^\s.,!?;:"“”()]/; }
    if (l === 'zh' || l === 'yue' || l === 'ja') { a = Math.min(o, t.length - 1); w = isW.test(t[a]) ? t[a] : ''; }
    else { var s = o, e = o; while (s > 0 && isW.test(t[s - 1])) s--; while (e < t.length && isW.test(t[e])) e++; w = t.slice(s, e); a = s; }
  }
  w = w.replace(/^['’-]+|['’-]+$/g, '');
  if (!w) return null;
  // 누른 자리가 실제 글자 위인지 확인 (여백을 눌렀을 때 오작동 방지)
  var g = document.createRange(); g.setStart(n, a); g.setEnd(n, Math.min(t.length, a + w.length));
  var hit = Array.from(g.getClientRects()).some(function (q) { return x >= q.left - 6 && x <= q.right + 6 && y >= q.top - 8 && y <= q.bottom + 8; });
  if (!hit) return null;
  var pos = 0, sent = t;
  sentences(t, l).some(function (q) { var i = t.indexOf(q, pos); pos = i + q.length; if (a >= i && a < pos) { sent = q; return true; } });
  return {w: w, s: sent.trim()};
}
function openWord(h) {
  stop();
  var tr = cur.trans ? cur.trans() : '';
  sheet.innerHTML = '<div class="in"><h3' + lattr(cur.l) + '>' + esc(h.w) + '</h3><p' + lattr(cur.l) + '>' + esc(h.s) + '</p>' + (tr ? '<p class="note">' + esc(tr) + '</p>' : '') +
    '<div class="row"><button data-a="addword">' + (has(h.w, cur.l) ? '담겨 있음' : '단어장에 담기') + '</button><button data-a="sayword">단어 듣기</button>' + links(h.w, cur.l) + '<button data-a="close">닫기</button></div><p class="msg2 note"></p></div>';
  sheet.word = {w: h.w, s: h.s, l: cur.l, t: tr}; sheet.hidden = false;
}
function has(w, l) { return W.some(function (x) { return x.w.toLowerCase() === w.toLowerCase() && x.l === l; }); }

/* ---------- 읽기 화면 ---------- */
function reader(title, back) {
  app.style.setProperty('--fs', S.fs + 'px');
  app.innerHTML = '<header><button class="back" data-a="go" data-h="' + back + '">나가기</button><h1>' + esc(title) + '</h1><button data-a="opts">보기</button></header><main class="read"></main><div class="bar"><p class="msg" role="status"></p>' +
    '<div class="line"><button data-a="turn" data-d="-1">이전</button><button class="big" data-a="play">듣기</button><button data-a="turn" data-d="1">다음</button></div>' +
    '<div class="line"><button data-a="rate">속도 ' + S.rate + '배</button><span class="x"></span><button data-a="tts" hidden>기기 음성</button><span class="pos"></span></div></div>';
}
var REP = {one:'한 번 듣기', loop:'이 쪽 반복', auto:'이어 듣기'};

function openStory(id, page) {
  return stories().then(function (r) {
    var b = r[0].stories.filter(function (x) { return x.id === id; })[0]; if (!b) { location.hash = '#/stories'; return; }
    var L = r[1][id], B = r[2][id] || {p: []}, l = S.learn, key = 's:' + l + ':' + id, showT, showS;
    var i = page != null ? page : (P[key] && !P[key].done ? P[key].i : 0);
    reader(L.t, 'stories');
    $('.x').outerHTML = '<button data-a="rep">' + REP[S.rep] + '</button>';
    function url() { return 'https://globalstorybooks.net/media/audio/' + l + '/' + id + '/mp3/' + (i < 9 ? '0' : '') + (i + 1) + '.mp3'; }
    function snd() { return L.a[i] === '1'; }
    function go() { if (snd()) start(url()); else speak(L.p[i], l, cur.ended); }
    function draw() {
      var hid = S.hide && !showS, end = i === b.n;
      var h = '<div class="story' + (i && !end ? ' pic' : '') + '">';
      if (end) {
        h += '<p class="txt cover">끝까지 읽었습니다</p><p class="credit">글 ' + esc(b.by) + '<br>그림 ' + esc(b.il) + (L.tr ? '<br>' + LANG[l][0] + ' 번역 ' + esc(L.tr) : '') + (L.rd ? '<br>낭독 ' + esc(L.rd) : '') + (B.tr && l !== S.base ? '<br>' + LANG[S.base][0] + ' 번역 ' + esc(B.tr) : '') +
          '<br><br>원본: <a target="_blank" rel="noopener noreferrer" href="' + esc(b.src) + '">African Storybook</a>, <a target="_blank" rel="noopener noreferrer" href="https://globalstorybooks.net">Global Storybooks</a><br>이용 조건: <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/' + b.lic + '/">CC ' + b.lic.replace('/', ' ').toUpperCase() + '</a> (화면 구성만 바꿈)</p><div class="row"><button data-a="again">처음부터 다시</button><button data-a="go" data-h="stories">다른 동화</button></div>';
      } else {
        h += '<img alt="" src="https://raw.githubusercontent.com/global-asp/gsn-imagebank/master/' + id + '/' + (i < 9 ? '0' : '') + (i + 1) + '.jpg">';
        h += '<div>' + (hid ? '<button class="mask" data-a="showS">먼저 들어보세요. 눌러서 원문 확인</button>' : '<p class="txt' + (i ? '' : ' cover') + '" data-w="1"' + lattr(l) + '>' + esc(L.p[i]) + '</p>');
        if (l !== S.base && B.p[i] && S.tr !== 'off') h += S.tr === 'tap' && !showT ? '<button class="mask" data-a="showT">번역 보기</button>' : '<p class="tr"' + lattr(S.base) + '>' + esc(B.p[i]) + '</p>';
        h += '</div>';
      }
      $('.read').innerHTML = h + '</div>';
      var im = $('.read img'); if (im) im.onerror = function () { im.remove(); };
      $('.pos').textContent = end ? '끝' : (i + 1) + ' / ' + b.n + '쪽';
      $('[data-a=turn][data-d="-1"]').disabled = !i; $('[data-a=turn][data-d="1"]').disabled = end; $('[data-a=play]').disabled = $('[data-a=tts]').disabled = end;
      $('[data-a=play]').hidden = !end && !snd(); $('[data-a=tts]').hidden = end || snd();
    }
    cur = {
      l: l, trans: function () { return l === S.base ? '' : B.p[i] || ''; }, redraw: draw,
      show: function (k) { if (k === 'T') showT = 1; else showS = 1; draw(); },
      turn: function (d, keep) {
        var n = i + d; if (n < 0 || n > b.n) return;
        var was = keep || (S.rep === 'auto' && playing());
        stop(); msg(''); i = n; showT = showS = 0;
        P[key] = {i: Math.min(i, b.n - 1), n: b.n, at: Date.now(), done: i === b.n ? 1 : 0}; save('reader.pos', P);
        draw(); if (was && i < b.n) go();
      },
      play: function () { if (playing()) stop(); else if (!au.ended && au.currentTime > 0 && au.dataset.u === url()) start(url(), au.currentTime); else start(url()); },
      tts: function () { speak(L.p[i], l, cur.ended); },
      ended: function () { if (S.rep === 'loop') go(); else if (S.rep === 'auto' && i < b.n) cur.turn(1, true); },
      again: function () { i = 1; cur.turn(-1); }
    };
    if (!P[key] || P[key].done) { P[key] = {i: i, n: b.n, at: Date.now()}; save('reader.pos', P); }
    draw();
  });
}

function openClassic(id) {
  return Promise.all([json('classics/index.json'), json('classics/' + id + '.json')]).then(function (r) {
    var m = r[0].filter(function (x) { return x.id === id; })[0], ch = r[1].ch, key = 'c:' + id, pos = P[key] || {c: 0, q: 0}, pg = 0, n = 1, step = 1, last = 0;
    reader(m.t, 'classics');
    $('.x').outerHTML = '<button data-a="toc">차례</button><button data-a="skip" data-d="-10">10초 뒤로</button>';
    var track = function () { return m.au && m.au[pos.c]; };
    function put() { pos.at = Date.now(); pos.done = pos.c === ch.length - 1 && pg === n - 1 ? 1 : 0; P[key] = pos; save('reader.pos', P); }
    function layout() {
      var c = $('.cols'), f = $('.flow'), w = Math.floor(f.clientWidth);
      c.style.width = w + 'px'; c.style.columnWidth = w + 'px'; c.style.columnGap = '40px'; step = w + 40;
      n = Math.max(1, Math.round((c.scrollWidth + 40) / step));
    }
    function go(k) { pg = Math.max(0, Math.min(n - 1, k)); $('.cols').style.marginLeft = -pg * step + 'px'; $('.pos').textContent = (pos.c + 1) + '장 ' + (pg + 1) + '/' + n; $('[data-a=turn][data-d="-1"]').disabled = !pg && !pos.c; $('[data-a=turn][data-d="1"]').disabled = pg === n - 1 && pos.c === ch.length - 1; }
    // 화면 첫 문단 번호를 저장해 글자 크기가 바뀌어도 자리를 지킨다
    function mark() { var ps = $('.cols').children, x0 = $('.flow').getBoundingClientRect().left, q = 0; for (var k = 0; k < ps.length; k++) { if (ps[k].getClientRects()[0].left <= x0 + 2) q = k; else break; } var first = Math.round((ps[q].getClientRects()[0].left - x0) / step) + pg; pos.q = q; pos.o = pg - first; put(); }
    function draw(end) {
      var c = ch[pos.c];
      $('.read').innerHTML = '<div class="flow"><div class="cols txt" data-w="1" ' + lattr(m.l).trim() + ' style="white-space:normal"><h2>' + esc(c.t) + '</h2>' + c.p.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div></div>';
      layout();
      if (end) go(n - 1); else { var e = $('.cols').children[pos.q || 0] || $('.cols').children[0]; go(Math.round((e.getClientRects()[0].left - $('.flow').getBoundingClientRect().left) / step) + (pos.o || 0)); }
      var tb = $('[data-a=skip]'); if (tb) tb.hidden = !track(); $('[data-a=tts]').hidden = !!track();
      $('[data-a=play]').hidden = !track();
    }
    cur = {
      l: m.l, redraw: function () { draw(); },
      turn: function (d) {
        if (pg + d < 0) { if (!pos.c) return; stop(); pos.c--; pos.q = pos.o = pos.s = 0; draw(true); }
        else if (pg + d >= n) { if (pos.c === ch.length - 1) return; stop(); pos.c++; pos.q = pos.o = pos.s = 0; draw(); }
        else go(pg + d);
        mark();
      },
      play: function () { if (playing()) stop(); else if (track()) start(track(), pos.s || 0); },
      tts: function () { if (ttsOn) { stop(); return; } speak(ch[pos.c].p.slice(Math.max(0, (pos.q || 0) - 1)).join('\n'), m.l); },
      time: function () { if (au.dataset.u !== track() || au.paused) return; pos.s = au.currentTime; if (Date.now() - last > 5000) { last = Date.now(); put(); } },
      skip: function (d) { if (au.dataset.u === track()) au.currentTime = Math.max(0, au.currentTime + d); },
      ended: function () { pos.s = 0; put(); },
      toc: function () { sheet.innerHTML = '<div class="in"><h3>차례</h3>' + ch.map(function (c, k) { return '<button class="item" data-a="chap" data-n="' + k + '"><span class="g">' + esc(c.t) + '</span>' + (k === pos.c ? '<span class="r">읽는 중</span>' : '') + '</button>'; }).join('') + '<p class="note">본문 출처: ' + esc(m.src) + (m.au ? ' · 낭독: ' + esc(m.rd) + ' (LibriVox, 퍼블릭 도메인)' : '') + '</p>' + '<div class="row"><button data-a="close">닫기</button></div></div>'; sheet.hidden = false; },
      chap: function (k) { stop(); pos.c = k; pos.q = pos.o = pos.s = 0; draw(); put(); }
    };
    draw(); put();
  });
}

/* ---------- 경로와 입력 ---------- */
function route() {
  stop(); cur = null; sheet.hidden = true;
  var a = location.hash.replace(/^#\/?/, '').split('/'), k = a[0] || 'home';
  var p = k === 'story' ? openStory(a[1]) : k === 'classic' ? openClassic(a[1]) : (V[k] || V.home)();
  p['catch'](function () { frame('', '소리책', '<p>자료를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p><div class="row"><button data-a="retry">다시 시도</button></div>'); });
}
function rerender() { if (cur) { app.style.setProperty('--fs', S.fs + 'px'); cur.redraw(); } else route(); }
function opts() {
  function b(k, v, t) { return '<button data-a="set" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (String(S[k]) === String(v)) + '">' + t + '</button>'; }
  sheet.innerHTML = '<div class="in"><p><strong>글자 크기</strong></p><div class="row">' + b('fs', 20, '작게') + b('fs', 26, '보통') + b('fs', 32, '크게') + b('fs', 40, '아주 크게') + '</div>' +
    (location.hash.indexOf('story') > 0 ? '<p><strong>번역</strong></p><div class="row">' + b('tr', 'below', '항상') + b('tr', 'tap', '눌러서') + b('tr', 'off', '끄기') + '</div><p><strong>원문</strong></p><div class="row">' + b('hide', false, '바로 보기') + b('hide', true, '먼저 듣기') + '</div>' : '') + '<div class="row"><button data-a="close">닫기</button></div></div>';
  sheet.hidden = false;
}
var A = {
  settings: function () { location.hash = '#/settings'; }, go: function (d) { location.hash = '#/' + d.h; }, retry: route,
  list: function (d) { listPage[d.k] += +d.d; route(); }, filter: function (d) { F[d.k] = d.v; listPage.classics = listPage.sources = 0; route(); }, level: function (d) { level = +d.n; listPage.stories = 0; route(); },
  turn: function (d) { cur.turn(+d.d); }, play: function () { cur.play(); }, tts: function () { if (ttsOn) stop(); else cur.tts(); },
  rate: function (d, e) { var r = [0.6, 0.8, 1, 1.2]; S.rate = r[(r.indexOf(S.rate) + 1) % 4]; au.defaultPlaybackRate = au.playbackRate = S.rate; e.textContent = '속도 ' + S.rate + '배'; save('reader.set', S); },
  rep: function (d, e) { var k = ['one', 'loop', 'auto']; S.rep = k[(k.indexOf(S.rep) + 1) % 3]; e.textContent = REP[S.rep]; save('reader.set', S); },
  showT: function () { cur.show('T'); }, showS: function () { cur.show('S'); }, again: function () { cur.again(); },
  toc: function () { cur.toc(); }, chap: function (d) { sheet.hidden = true; cur.chap(+d.n); }, skip: function (d) { cur.skip(+d.d); },
  opts: opts, close: function () { sheet.hidden = true; },
  set: function (d) { S[d.k] = d.k === 'fs' ? +d.v : d.k === 'hide' ? d.v === 'true' : d.v; save('reader.set', S); rerender(); opts(); },
  sayword: function () { speak(sheet.word.w, sheet.word.l); var m = $('.msg'), q = $('.msg2'); if (m && m.textContent && q) q.textContent = m.textContent; },
  addword: function (d, e) { var w = sheet.word; if (!has(w.w, w.l)) { W.push({id: Date.now().toString(36), w: w.w, s: w.s, l: w.l, t: w.t, box: 0, due: Date.now() + DAY}); save('reader.words', W); } e.textContent = '담겨 있음'; },
  del: function (d) { W = W.filter(function (w) { return w.id !== d.id; }); save('reader.words', W); route(); },
  review: function () { location.hash = '#/review'; },
  say: function (d) { var w = W.filter(function (x) { return x.id === d.id; })[0]; speak(w.w, w.l); },
  ans: function (d) { var w = W.filter(function (x) { return x.id === d.id; })[0]; $('#ans').innerHTML = (w.t ? '<p>' + esc(w.t) + '</p>' : '') + '<div class="row">' + links(w.w, w.l) + '</div><div class="row"><button data-a="grade" data-id="' + w.id + '" data-ok="0">다시 볼게요</button><button data-a="grade" data-id="' + w.id + '" data-ok="1">알아요</button></div>'; },
  grade: function (d) { W.forEach(function (w) { if (w.id === d.id) { if (d.ok === '1') { w.due = Date.now() + STEP[Math.min(w.box + 1, 4)] * DAY; w.box = Math.min(w.box + 1, 4); } else { w.box = 0; w.due = Date.now() + DAY; } } }); save('reader.words', W); route(); },
  export: function () { // Anki 등에서 바로 읽는 탭 구분 파일
    var c = function (x) { return String(x || '').replace(/[\t\r\n]+/g, ' '); }, a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + W.map(function (w) { return [w.w, w.s, w.t, LANG[w.l][0]].map(c).join('\t'); }).join('\n')], {type: 'text/tab-separated-values'}));
    a.download = '소리책_단어장.tsv'; document.body.appendChild(a); a.click(); a.remove();
  }
};
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-a]');
  if (t) { if (!t.disabled) A[t.dataset.a](t.dataset, t); return; }
  if (!sheet.hidden && !sheet.contains(e.target)) { sheet.hidden = true; return; }
  if (cur && e.target.closest('[data-w]')) { var h = wordAt(e.clientX, e.clientY, cur.l); if (h) openWord(h); }
});
document.addEventListener('change', function (e) {
  var k = e.target.dataset.s; if (!k) return;
  S[k] = k === 'fs' ? +e.target.value : k === 'hide' ? e.target.value === 'true' : e.target.value; save('reader.set', S);
});
document.addEventListener('keydown', function (e) { // 리더기 물리 페이지 키
  if (/SELECT|INPUT/.test(e.target.tagName)) return;
  var next = {PageDown:1, ArrowRight:1, AudioVolumeDown:1}[e.key], prev = {PageUp:1, ArrowLeft:1, AudioVolumeUp:1}[e.key];
  if (e.key === 'Escape') { sheet.hidden = true; return; }
  if (!next && !prev) return;
  if (cur) { e.preventDefault(); sheet.hidden = true; cur.turn(next ? 1 : -1); }
  else { var b = $('.pager button[data-d="' + (next ? 1 : -1) + '"]'); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
});
var tx = null, ty;
app.addEventListener('touchstart', function (e) { tx = e.touches.length === 1 && cur && e.target.closest('.read') ? e.touches[0].clientX : null; ty = e.touches[0].clientY; }, {passive: true});
app.addEventListener('touchend', function (e) { if (tx === null || !cur) return; var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) cur.turn(dx < 0 ? 1 : -1); }, {passive: true});
var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (cur) cur.redraw(); else if (!/settings|review/.test(location.hash)) route(); }, 250); });
window.addEventListener('hashchange', route);
if (window.speechSynthesis) speechSynthesis.getVoices();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')['catch'](function () {});
route();
})();
