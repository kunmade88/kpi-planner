/* 소리책 — 구형 웹뷰 고려: 옵셔널 체이닝 등 최신 문법은 쓰지 않는다. */
'use strict';
(function () {
var LANG = {ko:['한국어','ko-KR'],en:['영어','en-US'],ja:['일본어','ja-JP'],zh:['중국어','zh-CN'],yue:['광둥어','zh-HK'],es:['스페인어','es-ES'],fr:['프랑스어','fr-FR'],de:['독일어','de-DE'],it:['이탈리아어','it-IT'],pt:['포르투갈어','pt-BR'],ar:['아랍어','ar-SA'],fa:['페르시아어','fa-IR'],tr:['튀르키예어','tr-TR'],uk:['우크라이나어','uk-UA'],pl:['폴란드어','pl-PL'],nb:['노르웨이어','nb-NO'],tl:['타갈로그어','fil-PH'],sw:['스와힐리어','sw-KE'],bn:['벵골어','bn-BD'],ur:['우르두어','ur-PK'],pa:['펀자브어','pa-IN'],so:['소말리어','so-SO'],am:['암하라어','am-ET'],vi:['베트남어','vi-VN'],hi:['힌디어','hi-IN'],ru:['러시아어','ru-RU'],nl:['네덜란드어','nl-NL'],sv:['스웨덴어','sv-SE'],da:['덴마크어','da-DK'],el:['그리스어','el-GR'],hu:['헝가리어','hu-HU'],ro:['루마니아어','ro-RO'],ca:['카탈루냐어','ca-ES'],eo:['에스페란토','eo'],my:['미얀마어','my-MM'],ti:['티그리냐어','ti-ET']};
var RTL = {ar:1,fa:1,ur:1}, GT = {yue:'zh-TW',zh:'zh-CN',nb:'no'};
var DAY = 864e5, STEP = [1,3,7,14,30];
var app = document.getElementById('app'), sheet = document.getElementById('sheet');
var S = load('reader.set', {learn:'en', base:'ko', fs:26, rate:1, tr:'below', hide:false, rep:'one', sync:true});
var P = load('reader.pos', {}), W = load('reader.words', []), TR = load('reader.tr', {});
var data = {}, listPage = {}, level = 0, cur = null;
var KIND = {both:'글+음성', text:'글만', audio:'음성만'}, F = {cl:'', ck:'', sk:'', sg:'', wk:'', wl:'', bl:'', ba:'', bg:'', bq:'', al:'', aq:'', gl:'', gq:'', wq:''}; // 분류 필터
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
var got = {};
function remote(u, type) { // 다른 사이트의 자료. 같은 주소는 한 번만 받는다
  if (!got[u]) got[u] = fetch(u).then(function (r) { if (!r.ok) throw Error(r.status); return type === 'text' ? r.text() : r.json(); })['catch'](function (e) { delete got[u]; throw e; });
  return got[u];
}
function plain(x) { x = String(x).toLowerCase(); return x.normalize ? x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').normalize('NFC') : x; }
function find(a, q, f) { q = plain(q).split(/\s+/).filter(Boolean); return q.length ? a.filter(function (x) { var t = plain(f(x)); return q.every(function (w) { return t.indexOf(w) >= 0; }); }) : a; }
function lattr(l) { return ' lang="' + LANG[l][1] + '"' + (RTL[l] ? ' dir="rtl"' : ''); }
function pct(p) { return p ? (p.done ? '다 읽음' : p.i + 1 + '/' + p.n + '쪽') : ''; }

/* ---------- 화면 틀 ---------- */
var TABS = [['home','서재'],['stories','동화'],['classics','책'],['words','스크랩'],['sources','자료실']];
function frame(tab, title, body) {
  app.innerHTML = '<header><h1>' + esc(title) + '</h1><button data-a="settings">설정</button></header><main>' + body + '</main><nav>' +
    TABS.map(function (t) { return '<a href="#/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[1] + '</a>'; }).join('') + '</nav>';
}
function paged(key, arr, per, fn) {
  var n = Math.max(1, Math.ceil(arr.length / per)), i = listPage[key] = Math.min(listPage[key] || 0, n - 1);
  return arr.slice(i * per, i * per + per).map(fn).join('') + (n > 1 ? '<div class="pager"><button data-a="list" data-k="' + key + '" data-d="-1"' + (i ? '' : ' disabled') + '>이전</button><span>' + (i + 1) + ' / ' + n + '</span><button data-a="list" data-k="' + key + '" data-d="1"' + (i < n - 1 ? '' : ' disabled') + '>다음</button></div>' : '');
}
var SUB = [['classics','추천 고전'],['books','영어 원서'],['audio','오디오북'],['gut','구텐베르크'],['wiki','쉬운 위키']];
function sub(k) { return '<div class="row subs">' + SUB.map(function (x) { return '<button data-a="go" data-h="' + x[0] + '" aria-pressed="' + (x[0] === k) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
function searchBox(k, ph) { return '<div class="row find"><input type="search" data-q="' + k + '" value="' + esc(F[k]) + '" placeholder="' + ph + '" aria-label="' + ph + '" enterkeyhint="search"><button data-a="search" data-k="' + k + '">찾기</button></div>'; }
function pickSel(k, label, o) { return '<select data-f="' + k + '" aria-label="' + label + '">' + o.map(function (x) { return '<option value="' + x[0] + '"' + (String(F[k]) === String(x[0]) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>'; }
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
      if (a[0] !== 'c') { var o = P[k], x = o.m || {}; return '<a class="item" href="#/' + {b:'book', w:'wiki', l:'listen'}[a[0]] + '/' + encodeURIComponent(a.slice(1).join(':')) + (a[0] === 'b' ? '/read' : '') + '"><span class="g"><b' + lattr(x.l || 'en') + '>' + esc(x.t) + '</b><small>' + esc(x.by || '') + '</small></span><span class="r">' + (a[0] === 'w' ? '읽는 중' : (o.c + 1) + '/' + x.n + '장') + '</span></a>'; }
      var c = cl.filter(function (b) { return b.id === a[1]; })[0];
      return c ? '<a class="item" href="#/classic/' + c.id + '"><span class="g"><b' + lattr(c.l) + '>' + esc(c.t) + '</b><small>' + esc(c.ko) + '</small></span><span class="r">' + (P[k].c + 1) + '/' + c.ch.length + '장</span></a>' : '';
    }).join('');
    var next = idx.filter(function (b) { return !P['s:' + S.learn + ':' + b.id]; }).slice(0, 3);
    var due = W.filter(isDue).length;
    frame('home', '소리책', '<p class="note">' + LANG[S.learn][0] + ' 공부 중 · 번역은 ' + LANG[S.base][0] + '</p>' +
      (due ? '<div class="row"><button data-a="review">오늘 복습할 스크랩 ' + due + '개</button></div>' : '') +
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
    frame('classics', '추천 고전', sub('classics') + chips('cl', [['', '전체']].concat(uniq(all.map(function (c) { return c.l; })).map(function (l) { return [l, LANG[l][0]]; }))) +
      (ks.length > 1 ? chips('ck', [['', '전체'], ['both', KIND.both], ['text', KIND.text]]) : '') +
      (a.length ? paged('classics', a, perPage(ks.length > 1 ? 450 : 390), function (c) {
        var p = P['c:' + c.id];
        return '<a class="item" href="#/classic/' + c.id + '"><span class="g"><b' + lattr(c.l) + '>' + esc(c.t) + '</b>' + tag(kind(c)) + '<small>' + esc(c.ko) + ' · ' + esc(c.by) + '</small></span><span class="r">' + LANG[c.l][0] + '<br>' + (p ? (p.done ? '다 읽음' : (p.c + 1) + '/' + c.ch.length + '장') : c.ch.length + '장') + '</span></a>';
      }) : '<p>이 조건에 맞는 책이 없습니다. 다른 분류를 골라 보세요.</p>'));
  });
};
/* ---------- 바깥 목록: 원서, 오디오북, 구텐베르크, 쉬운 위키 ---------- */
function ease(e) { return e >= 78 ? '쉬움' : e >= 68 ? '보통' : '어려움'; }
function hours(m) { return m < 60 ? m + '분' : Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + m % 60 + '분' : ''); }
function length(w) { return w < 1000 ? w * 1000 >= 10000 ? Math.round(w / 10) + '만 단어' : w + '천 단어' : Math.round(w / 10) + '만 단어'; }
var NONE = '<p>찾는 책이 없습니다. 검색어를 줄이거나 다른 분류를 골라 보세요.</p>';
V.books = function () { return json('se/index.json').then(function (d) {
  var a = find(d.b.filter(function (x) { return (!F.bl || ease(x[3]) === F.bl) && (!F.ba || x[8]) && (F.bg === '' || x[6].indexOf(+F.bg) >= 0); }), F.bq, function (x) { return x[1] + ' ' + x[2] + ' ' + x[7]; });
  frame('classics', '영어 원서 ' + d.b.length + '권', sub('books') + searchBox('bq', '제목, 지은이 (한글 제목도 가능)') +
    '<div class="row">' + pickSel('bl', '난이도', [['', '모든 난이도'], ['쉬움', '쉬움'], ['보통', '보통'], ['어려움', '어려움']]) + pickSel('ba', '음성', [['', '음성 전체'], ['1', '글+음성만']]) + pickSel('bg', '분야', [['', '모든 분야']].concat(d.g.map(function (g, i) { return [i, g]; }))) + '</div>' +
    (a.length ? paged('books', a, perPage(400), function (x) { return '<a class="item" href="#/book/' + x[0] + '"><span class="g"><b lang="en">' + esc(x[1]) + '</b>' + tag(x[8] ? 'both' : 'text') + '<small>' + (x[7] ? esc(x[7]) + ' · ' : '') + esc(x[2]) + '</small></span><span class="r">' + ease(x[3]) + '<br>' + length(x[4]) + '</span></a>'; }) : NONE));
}); };
function bookInfo(id) { return Promise.all([json('se/index.json'), json('se/b/' + id + '.json')]).then(function (r) {
  var x = r[0].b.filter(function (b) { return b[0] === id; })[0], b = r[1], p = P['b:' + id];
  var tr = TR['en>' + S.base + ':' + x[9]];
  frame('classics', x[1], '<p class="big1" lang="en">' + esc(x[1]) + '</p><p>' + (x[7] ? esc(x[7]) + '<br>' : '') + esc(x[2]) + '</p><p>' + tag(x[8] ? 'both' : 'text') + '<span class="tag">' + ease(x[3]) + '</span>' + x[6].map(function (g) { return '<span class="tag">' + r[0].g[g] + '</span>'; }).join('') + '</p><p class="note">' + b.f.length + '장 · ' + length(x[4]) + (b.d ? ' · 낭독 ' + hours(Math.round(b.d.reduce(function (s, y) { return s + y; }, 0) / 60)) : '') + '</p>' +
    '<div class="row"><button class="on" data-a="go" data-h="book/' + id + '/read">' + (p ? (p.done ? '다시 읽기' : '이어 읽기 (' + (p.c + 1) + '장)') : '읽기') + '</button><button data-a="keep" data-id="' + id + '">글을 기기에 저장</button><button data-a="go" data-h="books">목록</button></div><p class="msg note" role="status"></p>' +
    (x[9] ? '<h2>어떤 책인가요</h2><p lang="en">' + esc(x[9]) + '</p><p id="abs">' + (tr ? esc(tr) : S.base === 'en' ? '' : '<button data-a="abs" data-id="' + id + '">' + LANG[S.base][0] + ' 번역</button>') + '</p>' : ''));
}); }
V.audio = function () { return json('catalog.json').then(function (c) {
  var l = F.al || (c.lv[S.learn] ? S.learn : 'en');
  return json('lv/' + l + '.json').then(function (all) {
    var a = find(all, F.aq, function (x) { return x[0] + ' ' + x[1]; });
    frame('classics', '오디오북 · LibriVox', sub('audio') + searchBox('aq', '제목, 지은이 (원어로)') + '<div class="row">' + pickSel('al', '언어', Object.keys(c.lv).sort(function (p, q) { return c.lv[q] - c.lv[p]; }).map(function (k) { return [k, LANG[k][0] + ' ' + c.lv[k] + '편']; })).replace('value="' + l + '"', 'value="' + l + '" selected') + '<span class="note">' + a.length + '편</span></div>' +
      (a.length ? paged('audio', a, perPage(400), function (x) { return '<a class="item" href="#/listen/' + encodeURIComponent(x[4]) + '"><span class="g"><b' + lattr(l) + '>' + esc(x[0]) + '</b>' + tag('audio') + '<small>' + esc(x[1]) + '</small></span><span class="r">' + x[2] + '개<br>' + hours(x[3]) + '</span></a>'; }) : NONE));
  });
}); };
V.gut = function () { return json('catalog.json').then(function (c) {
  var l = F.gl || (c.pg[S.learn] ? S.learn : 'en'), op = [['en', '영어 (사이트에서 검색)']].concat(Object.keys(c.pg).sort(function (p, q) { return c.pg[q] - c.pg[p]; }).map(function (k) { return [k, LANG[k][0] + ' ' + c.pg[k] + '권']; }));
  var top = sub('gut') + searchBox('gq', '제목, 지은이 (원어로)') + '<div class="row">' + pickSel('gl', '언어', op).replace('value="' + l + '"', 'value="' + l + '" selected') + '</div>';
  if (l === 'en') { frame('classics', '구텐베르크', top + '<div class="row"><a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.gutenberg.org/ebooks/search/?query=' + encodeURIComponent(F.gq ? F.gq + ' l.en' : 'l.en') + '">' + (F.gq ? '‘' + esc(F.gq) + '’ 구텐베르크에서 찾기' : '구텐베르크 인기 영어책 보기') + '</a></div><p>영어책은 수가 많아 구텐베르크 사이트에서 찾습니다. 앱 안에서 바로 읽으려면 <strong>영어 원서</strong>를 이용하세요.</p>'); return; }
  return json('pg/' + l + '.json').then(function (all) {
    var a = find(all, F.gq, function (x) { return x[1] + ' ' + x[2]; });
    frame('classics', '구텐베르크', top + (a.length ? paged('gut', a, perPage(410), function (x) { return '<div class="item"><span class="g"><b' + lattr(l) + '>' + esc(x[1].length > 80 ? x[1].slice(0, 80) + '…' : x[1]) + '</b><small>' + esc(x[2]) + '</small></span><a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.gutenberg.org/ebooks/' + x[0] + '">보기</a><a class="btn" href="https://www.gutenberg.org/ebooks/' + x[0] + '.epub3.images">EPUB</a></div>'; }) : NONE) + '<p class="note">EPUB을 누르면 리더기에 책 파일이 저장됩니다. 저자가 1963년 이후 사망한 책은 한국에서 저작권이 남아 있을 수 있습니다.</p>');
  });
}); };
var WAPI = 'https://simple.wikipedia.org/w/api.php?origin=*&format=json&formatversion=2&action=query', SKIP = /^(references|other websites|external links|related pages|see also|notes|further reading|sources|bibliography|footnotes|citations|more reading|gallery)$/i;
V.wiki = function () {
  var good = !F.wq, u = WAPI + (good ? '&list=categorymembers&cmtitle=Category:Very_good_articles&cmnamespace=0&cmlimit=500' : '&list=search&srnamespace=0&srlimit=30&srsearch=' + encodeURIComponent(F.wq));
  return remote(u).then(function (j) { return good ? j.query.categorymembers : j.query.search; }, function () { return null; }).then(function (a) {
    frame('classics', '쉬운 영어 위키백과', sub('wiki') + searchBox('wq', '영어로 주제 찾기 (예: skin, Seoul)') + '<div class="row"><button data-a="random">아무 글이나 읽기</button></div>' +
      (!a ? '<p>위키백과에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p><div class="row"><button data-a="retry">다시 시도</button></div>' : (good ? '<h2>잘 쓰인 글</h2>' : '') + (a.length ? paged('wiki', a, perPage(430), function (x) { return '<a class="item" href="#/wiki/' + encodeURIComponent(x.title) + '"><span class="g"><b lang="en">' + esc(x.title) + '</b>' + (x.snippet ? '<small lang="en">' + esc(x.snippet.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').slice(0, 90)) + '</small>' : '') + '</span></a>'; }) : '<p>찾는 글이 없습니다. 더 쉬운 영어 단어로 찾아보세요.</p>')));
  });
};
var WK = {w:'단어', p:'표현', s:'문장'};
function kindOf(w) { return w.k || 'w'; }
V.words = function () {
  var ls = uniq(W.map(function (w) { return w.l; })), a = W.filter(function (w) { return (!F.wk || kindOf(w) === F.wk) && (!F.wl || w.l === F.wl); }).reverse(), due = W.filter(isDue).length;
  frame('words', '스크랩', W.length ? '<div class="row"><button data-a="review"' + (due ? '' : ' disabled') + '>복습 ' + due + '개</button><button data-a="export">내보내기</button></div>' +
    chips('wk', [['', '전체'], ['w', '단어'], ['p', '표현'], ['s', '문장']]) + (ls.length > 1 ? chips('wl', [['', '모든 언어']].concat(ls.map(function (l) { return [l, LANG[l][0]]; }))) : '') +
    (a.length ? paged('words', a, Math.max(2, Math.floor((window.innerHeight - (ls.length > 1 ? 420 : 350)) / 105)), function (w) {
      var k = kindOf(w);
      return '<div class="item"><span class="g"><span class="tag">' + WK[k] + '</span><b class="' + (k === 's' ? 'sent' : '') + '"' + lattr(w.l) + '>' + esc(w.w) + '</b><small>' + esc(w.m || '') + '</small>' + (k === 's' ? '' : '<small class="ctx"' + lattr(w.l) + '>' + esc(w.s.length > 90 ? w.s.slice(0, 90) + '…' : w.s) + '</small>') + '</span><button data-a="del" data-id="' + w.id + '" aria-label="' + esc(w.w) + ' 삭제">삭제</button></div>'; }) : '<p>이 분류에는 스크랩이 없습니다.</p>')
    : '<p>아직 스크랩이 없습니다.</p><p class="note">책을 읽다가 모르는 단어를 누르세요. 한국어 뜻을 보고 단어, 표현, 문장 단위로 스크랩할 수 있습니다.</p>');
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
    '<p class="note">진도와 스크랩은 이 기기에만 저장됩니다. 동화 음성은 인터넷 연결이 필요하고, 한 번 본 글과 그림은 연결 없이도 볼 수 있습니다.</p><p class="note">단어 뜻: 위키낱말사전 (CC BY-SA 4.0). 문장 번역을 누르면 고른 글이 MyMemory 번역 서비스로 전송됩니다.</p>');
}); };

/* ---------- 복습 (간격 반복) ---------- */
function isDue(w) { return w.due <= Date.now(); }
V.review = function () {
  var w = W.filter(isDue)[0];
  frame('words', '스크랩 복습', w ? '<p class="note">남은 항목 ' + W.filter(isDue).length + '개</p><div class="card"><b class="' + (kindOf(w) === 's' ? 'sent' : '') + '"' + lattr(w.l) + '>' + esc(w.w) + '</b>' + (kindOf(w) === 's' ? '' : '<span' + lattr(w.l) + '>' + esc(w.s) + '</span>') + '</div><div id="ans"><div class="row"><button data-a="say" data-id="' + w.id + '">듣기</button><button data-a="ans" data-id="' + w.id + '">뜻 확인</button></div></div>'
    : '<p>오늘 복습을 마쳤습니다.</p><div class="row"><button data-a="go" data-h="words">스크랩으로</button></div>');
  return Promise.resolve();
};
function links(word, l) {
  var g = 'https://translate.google.com/?sl=' + (GT[l] || l) + '&tl=' + (GT[S.base] || S.base) + '&op=translate&text=' + encodeURIComponent(word);
  var nv = {en:1,ja:1,zh:1}[l] && S.base === 'ko' ? '<a target="_blank" rel="noopener noreferrer" href="https://' + l + '.dict.naver.com/#/search?query=' + encodeURIComponent(word) + '">네이버 사전</a>' : '';
  return nv + '<a target="_blank" rel="noopener noreferrer" href="' + esc(g) + '">구글 번역</a>';
}

/* ---------- 음성 ---------- */
/* 따라 읽기: 지금 읽는 문장에 밑줄을 긋는다 */
function cutBy(t, lens) { if (!lens) return [t]; var a = 0; return lens.map(function (n) { var x = t.slice(a, a + n); a += n; return x; }); }
function spans(parts, from) { return parts.map(function (x, k) { return '<span class="s" data-n="' + (from + k) + '">' + esc(x) + '</span>'; }).join(''); }
function guess(parts, dur) { var n = 0, all = parts.join('').length || 1; return parts.map(function (x) { var t = n / all * dur; n += x.length; return t; }); }
function nth(times, t) { var a = 0, b = times.length - 1, k = -1; while (a <= b) { var m = (a + b) >> 1; if (times[m] <= t + 0.05) { k = m; a = m + 1; } else b = m - 1; } return k; }
var onN = -1;
function setOn(n) {
  var o = $('.s.on') || $('.pon'); if (o && (n !== onN || !S.sync)) o.className = o.tagName === 'P' ? '' : 's';
  onN = n; if (n < 0 || !S.sync) return null;
  var e = $('.s[data-n="' + n + '"]'); if (e) { if (cur && cur.ap && !ttsOn) e.parentNode.className = 'pon'; else e.className = 's on'; } return e;
}
setInterval(function () { if (cur && cur.time && !au.paused) cur.time(); }, 250);
var au = new Audio(), ttsOn = false, ttsId = 0;
au.preload = 'none';
function msg(t) { var m = $('.msg'); if (m) m.textContent = t; }
function playing() { return ttsOn || (!au.paused && !au.ended); }
function paintPlay() { var b = $('[data-a=play]'); if (b) { b.textContent = playing() ? '멈춤' : '듣기'; b.className = 'big' + (playing() ? ' on' : ''); } }
function stop() { ttsId++; setOn(-1); if (ttsOn && window.speechSynthesis) speechSynthesis.cancel(); ttsOn = false; if (!au.paused) au.pause(); paintPlay(); }
function start(url, at) {
  stop(); msg('');
  if (au.dataset.u !== url) { au.dataset.u = url; au.src = url; }
  try { au.currentTime = at || 0; } catch (e) {}
  if (at && !au.readyState) { var once = function () { au.removeEventListener('loadedmetadata', once); if (au.dataset.u === url) au.currentTime = at; }; au.addEventListener('loadedmetadata', once); }
  au.defaultPlaybackRate = au.playbackRate = S.rate;
  var p = au.play();
  if (p) p['catch'](function (e) { if (e.name === 'NotAllowedError') msg('듣기를 눌러 주세요.'); });
}
function speak(text, l, done, onPart) {
  stop(); msg('');
  var sy = window.speechSynthesis;
  if (!sy || !window.SpeechSynthesisUtterance) { msg('이 기기에는 읽어주기 음성이 없습니다.'); return; }
  var code = LANG[l][1], vs = sy.getVoices(), v = vs.filter(function (x) { return x.lang.replace('_', '-').toLowerCase().indexOf(code.split('-')[0]) === 0; });
  if (vs.length && !v.length) { msg('이 기기에 ' + LANG[l][0] + ' 음성이 설치되어 있지 않습니다.'); return; }
  var parts = Array.isArray(text) ? text : sentences(text, l), my = ++ttsId, i = 0;
  ttsOn = true; paintPlay();
  (function next() {
    if (my !== ttsId) return;
    if (i >= parts.length) { ttsOn = false; paintPlay(); if (done) done(); return; }
    if (onPart) onPart(i);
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
  var sp = n.parentNode.closest('.s');
  return {w: w, a: a, s: t, n: sp ? +sp.dataset.n : -1};
}
/* ---------- 한국어 뜻과 스크랩 ---------- */
function tokens(t, l) { // [글자, 단어 여부]
  if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter(LANG[l][1], {granularity:'word'}).segment(t)).map(function (x) { return [x.segment, x.isWordLike]; });
  if (/^(zh|yue|ja)$/.test(l)) return t.split('').map(function (c) { return [c, !/[\s，。、！？「」“”：；（）]/.test(c)]; });
  return (t.match(/[\s.,!?;:"“”«»()¿¡—…]+|[^\s.,!?;:"“”«»()¿¡—…]+/g) || []).map(function (x) { return [x, !/^[\s.,!?;:"“”«»()¿¡—…]/.test(x)]; });
}
function lookup(w, l) { // 내장 사전: [한국어, 영어, 원형]
  return json('dict/' + l + '.json').then(function (d) {
    var k = [w, w.toLowerCase(), w.toLowerCase().replace(/[’']s$/, ''), w.toLowerCase().replace(/’/g, "'")].filter(function (x) { return d[x]; })[0];
    if (!k) return l === 'en' ? lookup(w, 'en-more') : null;
    var e = d[k], b = e[2] && d[e[2]];
    return {ko: e[0] || (b && b[0]) || '', en: e[1] || (b && b[1]) || '', base: e[2] || ''};
  })['catch'](function () { return null; });
}
function bytes(x) { return unescape(encodeURIComponent(x)).length; }
function translate(text, l) { // MyMemory 무료 번역. 책 문장만 보내며 결과는 기기에 저장해 다시 묻지 않는다
  var key = l + '>' + S.base + ':' + text;
  if (TR[key]) return Promise.resolve(TR[key]);
  var out = [], c = '';
  (text.match(/[^,;:.!?，。；：、]*[,;:.!?，。；：、]*/g) || [text]).forEach(function (x) { if (c && bytes(c + x) > 460) { out.push(c); c = ''; } c += x; }); out.push(c);
  var G = {zh:'zh-CN', yue:'zh-TW', nb:'no'};
  return Promise.all(out.map(function (x) {
    return fetch('https://api.mymemory.translated.net/get?langpair=' + (G[l] || l) + '%7C' + (G[S.base] || S.base) + '&q=' + encodeURIComponent(x.trim())).then(function (r) { return r.json(); }).then(function (j) {
      if (+j.responseStatus === 429 || /MYMEMORY WARNING/.test(j.responseData.translatedText || '')) throw Error('limit');
      if (+j.responseStatus !== 200) throw Error('fail');
      return j.responseData.translatedText;
    });
  })).then(function (a) {
    var ks = Object.keys(TR); if (ks.length > 500) ks.slice(0, 100).forEach(function (k) { delete TR[k]; });
    TR[key] = a.join(' '); save('reader.tr', TR); return TR[key];
  });
}
var pick = null;
function openWord(h) {
  stop();
  var lead = h.s.length - h.s.replace(/^\s+/, '').length, tk = tokens(h.s.trim(), cur.l), at = 0, i = 0;
  tk.some(function (x, k) { i = k; at += x[0].length; return at > h.a - lead; });
  pick = {l: cur.l, s: h.s.trim(), tk: tk, a: i, b: i, n: h.n, t: cur.trans ? cur.trans() : '', m: '', fix: cur.fix && cur.canFix()};
  drawPick();
}
function picked() { return pick.tk.slice(pick.a, pick.b + 1).map(function (x) { return x[0]; }).join('').trim(); }
function pickKind() { var c = pick.tk.slice(pick.a, pick.b + 1).filter(function (x) { return x[1]; }).length; return c >= pick.tk.filter(function (x) { return x[1]; }).length && c > 1 ? 's' : c > 1 ? 'p' : 'w'; }
function drawPick() {
  var w = picked(), k = pickKind(), p = pick;
  sheet.innerHTML = '<div class="in"><p class="pick"' + lattr(p.l) + '>' + p.tk.map(function (x, i) { return '<span' + (x[1] ? ' data-a="tok" data-i="' + i + '"' : '') + ' class="' + (i >= p.a && i <= p.b ? 'sel' : '') + '">' + esc(x[0]) + '</span>'; }).join('') + '</p>' +
    '<p class="note">옆 단어를 누르면 표현으로 넓어집니다.</p><div class="mean" role="status"></div>' +
    '<div class="row"><button class="scrap" data-a="addword"></button><button data-a="whole">문장 전체 선택</button><button data-a="trans">' + LANG[S.base][0] + ' 번역</button>' + (p.n >= 0 ? '<button data-a="from">여기부터 듣기</button>' : '') + (p.fix ? '<button data-a="fix">방금 들은 문장이 여기</button>' : '') + '<button data-a="sayword">기기 음성</button>' + links(w, p.l) + '<button data-a="close">닫기</button></div><p class="msg2 note"></p></div>';
  sheet.hidden = false; paintScrap(); p.m = '';
  var had = TR[p.l + '>' + S.base + ':' + w];
  if (had) { showMean(had, '번역: MyMemory'); return; }
  if (p.t && k === 's') { showMean(p.t, '이 쪽 전체의 번역'); return; }
  if (k !== 'w') { showMean('', '번역을 누르면 한국어로 볼 수 있습니다.'); return; }
  if (S.base !== 'ko' || p.l === 'ko') return;
  lookup(w, p.l).then(function (d) {
    if (pick !== p || picked() !== w) return;
    if (d && (d.ko || d.en)) showMean(d.ko || d.en, (d.base ? '원형: ' + d.base + ' · ' : '') + (d.ko ? '위키낱말사전' : '위키낱말사전 (영어 뜻만 있음)'));
    else showMean('', '내장 사전에 없는 단어입니다. 번역을 눌러 보세요.');
  });
}
function showMean(m, src) { pick.m = m; $('.mean').innerHTML = (m ? '<strong>' + esc(m) + '</strong>' : '') + '<small>' + esc(src) + '</small>'; }
function paintScrap() { var b = $('.scrap'); b.textContent = has(picked(), pick.l) ? '스크랩됨' : WK[pickKind()] + ' 스크랩'; }
function askTrans() {
  var p = pick, w = picked(), id = w + p.a;
  showMean('', '번역하는 중…');
  return translate(w, p.l).then(function (m) { if (pick === p && picked() + p.a === id && !sheet.hidden) showMean(m, '번역: MyMemory (자동 번역이라 틀릴 수 있음)'); return m; })['catch'](function (e) {
    if (pick === p && !sheet.hidden) showMean('', e.message === 'limit' ? '오늘의 무료 번역 한도를 다 썼습니다. 구글 번역을 눌러 주세요.' : '번역을 불러오지 못했습니다. 인터넷 연결을 확인하거나 구글 번역을 눌러 주세요.');
    return '';
  });
}
function has(w, l) { return W.some(function (x) { return x.w.toLowerCase() === w.toLowerCase() && x.l === l; }); }

/* ---------- 읽기 화면 ---------- */
function reader(title, back) {
  setTimeout(function () { if (cur && S.base === 'ko' && cur.l !== 'ko') { json('dict/' + cur.l + '.json')['catch'](function () {}); if (cur.more) json('dict/en-more.json')['catch'](function () {}); } }, 1500); // 사전을 미리 받아 오프라인에서도 쓰게 한다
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
    function parts() { return cutBy(L.p[i], L.q && L.q[i] && L.q[i][0]); }
    function times() { var q = L.q && L.q[i]; return q && q[1] ? q[1] : guess(parts(), au.duration || 0); }
    function tts(k) { var a = parts().slice(k || 0); speak(a, l, cur.ended, function (x) { setOn(x + (k || 0)); }); }
    function go() { if (snd()) start(url()); else tts(); }
    function draw() {
      var hid = S.hide && !showS, end = i === b.n;
      var h = '<div class="story' + (i && !end ? ' pic' : '') + '">';
      if (end) {
        h += '<p class="txt cover">끝까지 읽었습니다</p><p class="credit">글 ' + esc(b.by) + '<br>그림 ' + esc(b.il) + (L.tr ? '<br>' + LANG[l][0] + ' 번역 ' + esc(L.tr) : '') + (L.rd ? '<br>낭독 ' + esc(L.rd) : '') + (B.tr && l !== S.base ? '<br>' + LANG[S.base][0] + ' 번역 ' + esc(B.tr) : '') +
          '<br><br>원본: <a target="_blank" rel="noopener noreferrer" href="' + esc(b.src) + '">African Storybook</a>, <a target="_blank" rel="noopener noreferrer" href="https://globalstorybooks.net">Global Storybooks</a><br>이용 조건: <a target="_blank" rel="noopener noreferrer" href="https://creativecommons.org/licenses/' + b.lic + '/">CC ' + b.lic.replace('/', ' ').toUpperCase() + '</a> (화면 구성만 바꿈)</p><div class="row"><button data-a="again">처음부터 다시</button><button data-a="go" data-h="stories">다른 동화</button></div>';
      } else {
        h += '<img alt="" src="https://raw.githubusercontent.com/global-asp/gsn-imagebank/master/' + id + '/' + (i < 9 ? '0' : '') + (i + 1) + '.jpg">';
        h += '<div>' + (hid ? '<button class="mask" data-a="showS">먼저 들어보세요. 눌러서 원문 확인</button>' : '<p class="txt' + (i ? '' : ' cover') + '" data-w="1"' + lattr(l) + '>' + spans(parts(), 0) + '</p>');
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
      tts: function () { tts(); },
      from: function (n) { if (snd()) start(url(), Math.max(0, times()[n] || 0)); else tts(n); },
      time: function () { if (au.dataset.u === url() && !au.paused && au.duration) setOn(nth(times(), au.currentTime)); },
      ended: function () { setOn(-1); if (S.rep === 'loop') go(); else if (S.rep === 'auto' && i < b.n) cur.turn(1, true); },
      again: function () { i = 1; cur.turn(-1); }
    };
    if (!P[key] || P[key].done) { P[key] = {i: i, n: b.n, at: Date.now()}; save('reader.pos', P); }
    draw();
  });
}

function lens(t, l) { // 문장 길이 목록. Mr. 같은 줄임말에서는 끊지 않는다
  var a = sentences(t, l), o = [], c = '', sum = 0;
  a.forEach(function (x, i) { c += x; if (i === a.length - 1 || !/(^|[\s“"(‘—])(Mr|Mrs|Ms|Dr|St|Prof|Capt|Col|Gen|Lt|Rev|Hon|Esq|Jr|Sr|vs|No|[A-Z])\.\s*$/.test(c)) { o.push(c.length); sum += c.length; c = ''; } });
  if (!o.length) return [t.length]; o[o.length - 1] += t.length - sum; return o;
}
function parseSE(x) { // Standard Ebooks 본문 -> 문단
  var d = new DOMParser().parseFromString(x, 'application/xhtml+xml'), out = [], c = '';
  if (d.getElementsByTagName('parsererror').length || !d.body && !d.getElementsByTagName('body')[0]) d = new DOMParser().parseFromString(x, 'text/html');
  function flush() { var t = c.replace(/[\u2060\ufeff\u00ad]/g, '').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/[ \t]+/g, ' ').trim(); if (t) out.push(t); c = ''; }
  (function walk(e) {
    for (var n = e.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) { c += n.data.replace(/\s+/g, ' '); continue; } if (n.nodeType !== 1) continue;
      var t = n.localName.toLowerCase(), y = (n.getAttribute('epub:type') || '');
      if (t === 'figure' || t === 'img' || t === 'svg' || (t === 'a' && /noteref/.test(y)) || (/^(h1|h2|hgroup)$/.test(t) && !out.length)) continue;
      if (t === 'br') { c += '\n'; continue; }
      var bl = /^(p|h[1-6]|li|tr|header|footer|blockquote|section|article|hgroup|hr|table|ol|ul|dt|dd)$/.test(t); if (bl) flush();
      if (t === 'td' && c.trim()) c += ' ';
      walk(n); if (t === 'td' && /persona/.test(y) && c.trim()) c = c.trim() + ':';
      if (bl) flush();
    }
  })(d.body || d.getElementsByTagName('body')[0]);
  flush(); if (out.length > 1 && /^[IVXLC]+\.?$/.test(out[0])) out.shift(); return out;
}
function withLens(p, l) { return {p: p, q: p.map(function (x) { return lens(x, l); })}; }
function openClassic(id) {
  return Promise.all([json('classics/index.json'), json('classics/' + id + '.json')]).then(function (r) { openBook(r[0].filter(function (x) { return x.id === id; })[0], r[1].ch, 'c:' + id, 'classics'); });
}
function openSE(id) { return Promise.all([json('se/index.json'), json('se/b/' + id + '.json')]).then(function (r) {
  var x = r[0].b.filter(function (b) { return b[0] === id; })[0], b = r[1];
  openBook({t: x[1], by: x[2], l: 'en', src: 'Standard Ebooks (CC0)', au: b.u, d: b.d, rd: b.rd, ap: !!b.u, more: 1}, b.t.map(function (t) { return {t: t}; }), 'b:' + id, 'book/' + id, function (k) { return remote(seUrl(id, b.f[k]), 'text').then(function (t) { return withLens(parseSE(t), 'en'); }); });
}); }
function seUrl(id, f) { return 'https://raw.githubusercontent.com/standardebooks/' + id + '/master/src/epub/text/' + f + '.xhtml'; }
function openWiki(title) { return remote(WAPI + '&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&titles=' + encodeURIComponent(title)).then(function (j) {
  var g = j.query.pages[0], p = [], skip = 0; if (!g || !g.extract) throw Error('empty');
  g.extract.split(/\n+/).forEach(function (x) { var h = /^(=+)\s*(.+?)\s*=+$/.exec(x); if (h) { var lv = h[1].length; if (skip && lv > skip) return; skip = SKIP.test(h[2]) ? lv : 0; if (!skip) p.push(h[2]); } else if (!skip && x.trim()) p.push(x.trim()); });
  var c = withLens(p, 'en'); c.t = g.title;
  openBook({t: g.title, by: '쉬운 영어 위키백과', l: 'en', src: 'Simple English Wikipedia (CC BY-SA 4.0)', url: 'https://simple.wikipedia.org/wiki/' + encodeURIComponent(g.title.replace(/ /g, '_')), more: 1}, [c], 'w:' + g.title, 'wiki');
}); }
/* 오디오북만 듣기 */
function openListen(id) { return remote('https://archive.org/metadata/' + encodeURIComponent(id)).then(function (j) {
  var all = (j.files || []).filter(function (f) { return /\.mp3$/i.test(f.name); }), f = all.filter(function (x) { return /_64kb\.mp3$/i.test(x.name); }); if (!f.length) f = all.filter(function (x) { return x.source === 'original'; }); if (!f.length) f = all;
  if (!f.length) { frame('classics', '오디오북', '<p>이 녹음은 보관소에서 내려가 들을 수 없습니다.</p><div class="row"><button data-a="go" data-h="audio">다른 오디오북 찾기</button></div>'); return; }
  f.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
  var md = j.metadata || {}, one = function (x) { return Array.isArray(x) ? x.join(', ') : x || ''; }, t = one(md.title).replace(/\s*\(?librivox.*$/i, '') || id, key = 'l:' + id, pos = P[key] || {c: 0, s: 0}, last = 0;
  var lg = one(md.language).slice(0, 3).toLowerCase(), l = {eng:'en', ger:'de', deu:'de', fre:'fr', fra:'fr', spa:'es', ita:'it', jpn:'ja', por:'pt', dut:'nl', nld:'nl', rus:'ru', chi:'zh', zho:'zh', kor:'ko'}[lg] || 'en';
  pos.c = Math.min(pos.c, f.length - 1); pos.m = {t: t, by: one(md.creator), n: f.length, l: l};
  function url() { return 'https://archive.org/download/' + encodeURIComponent(id) + '/' + f[pos.c].name.split('/').map(encodeURIComponent).join('/'); }
  function name(k) { return f[k].title || f[k].name.replace(/_64kb\.mp3$|\.mp3$/i, ''); }
  function mmss(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function put() { pos.at = Date.now(); P[key] = pos; save('reader.pos', P); }
  function clock() { $('.pos').textContent = (pos.c + 1) + '/' + f.length + ' · ' + mmss(pos.s) + (au.dataset.u === url() && au.duration ? ' / ' + mmss(au.duration) : ''); }
  function draw() {
    $('.read').innerHTML = '<div class="story"><p class="big1"' + lattr(l) + '>' + esc(t) + '</p><p>' + esc(one(md.creator)) + '</p><p class="big1"' + lattr(l) + '>' + esc(name(pos.c)) + '</p><p class="note">낭독: LibriVox 자원봉사자 (퍼블릭 도메인)<br><a target="_blank" rel="noopener noreferrer" href="https://archive.org/details/' + encodeURIComponent(id) + '">Internet Archive에서 보기</a></p></div>';
    $('[data-a=turn][data-d="-1"]').disabled = !pos.c; $('[data-a=turn][data-d="1"]').disabled = pos.c === f.length - 1; clock();
  }
  reader(t, 'audio');
  $('.x').outerHTML = '<button data-a="toc">차례</button><button data-a="skip" data-d="-10">10초 뒤로</button>';
  cur = {l: l, redraw: draw,
    turn: function (d) { var k = pos.c + d; if (k < 0 || k >= f.length) return; var was = playing(); stop(); pos.c = k; pos.s = 0; pos.done = 0; put(); draw(); if (was) start(url()); },
    play: function () { if (playing()) { stop(); put(); } else start(url(), pos.s); }, tts: function () {},
    time: function () { if (au.dataset.u !== url() || au.paused || !au.currentTime) return; var o = Math.floor(pos.s / 10); pos.s = au.currentTime; if (o !== Math.floor(pos.s / 10)) clock(); if (Date.now() - last > 5000) { last = Date.now(); put(); } },
    skip: function (d) { if (au.dataset.u === url()) { au.currentTime = Math.max(0, au.currentTime + d); pos.s = au.currentTime; clock(); } },
    ended: function () { if (pos.c < f.length - 1) { pos.c++; pos.s = 0; put(); draw(); start(url()); } else { pos.s = 0; pos.done = 1; put(); } },
    toc: function () { sheet.innerHTML = '<div class="in"><h3>차례</h3>' + f.map(function (x, k) { return '<button class="item" data-a="chap" data-n="' + k + '"><span class="g">' + esc(name(k)) + '</span>' + (k === pos.c ? '<span class="r">듣는 중</span>' : '') + '</button>'; }).join('') + '<div class="row"><button data-a="close">닫기</button></div></div>'; sheet.hidden = false; },
    chap: function (k) { stop(); pos.c = k; pos.s = 0; pos.done = 0; put(); draw(); start(url()); }
  };
  draw(); put();
}); }
function openBook(m, ch, key, back, loader) {
    var pos = P[key] || {c: 0, q: 0}, pg = 0, n = 1, step = 1, last = 0;
    if (key[0] !== 'c') pos.m = {t: m.t, by: m.by, n: ch.length, l: m.l};
    pos.c = Math.min(pos.c, ch.length - 1);
    reader(m.t, back);
    $('.x').outerHTML = '<button data-a="toc">차례</button><button data-a="skip" data-d="-10">10초 뒤로</button>';
    var track = function () { return m.au && m.au[pos.c]; };
    function put() { pos.at = Date.now(); pos.done = ch[pos.c].p && pos.c === ch.length - 1 && pg === n - 1 ? 1 : 0; P[key] = pos; save('reader.pos', P); }
    function list() { var c = ch[pos.c], o = []; c.p.forEach(function (t, k) { o = o.concat(cutBy(t, c.q && c.q[k])); }); return o; }
    function T() { // 문장 시작 시각. 맞춤 자료가 없으면 글자 수로 어림하고, 맞춰 둔 기준점(pos.fx)이 있으면 그에 맞춘다
      var c = ch[pos.c]; if (c.y || !m.ap || !c.p) return c.y;
      if (c.z && c.zf === pos.fx) return c.z;
      var L = [], sum = 0, a = pos.c ? 20 : 25, e = Math.max(a + 5, m.d[pos.c] - 7), fx = pos.fx;
      c.q.forEach(function (q) { q.forEach(function (k, i) { L.push(sum); sum += k + (i ? 0 : 10); }); });
      var y = L.map(function (x) { return a + (e - a) * x / sum; });
      if (fx && fx[0] < y.length) { var b = y[fx[0]], t = Math.min(fx[1], e - 1), a2 = Math.min(a, t); y = y.map(function (x, i) { return i <= fx[0] ? (b > a ? a2 + (x - a) * (t - a2) / (b - a) : t) : t + (x - b) * (e - t) / Math.max(1, e - b); }); }
      c.z = y; c.zf = fx; return y;
    }
    function x0() { return $('.flow').getBoundingClientRect().left; }
    function firstOn() { // 이 화면에서 시작하는 첫 문장
      var e = document.querySelectorAll('.s'), x = x0(), k, q; for (k = 0; k < e.length; k++) { q = e[k].getClientRects()[0]; if (q && q.left >= x - 2) return q.left < x + step - 40 ? k : Math.max(0, k - 1); } return Math.max(0, e.length - 1);
    }
    function follow(n, f) { // 읽는 자리가 다른 화면이면 넘긴다. f: 문장 안에서 진행된 비율
      var e = $('.s[data-n="' + n + '"]'); if (!e || !S.sync) return;
      var q = e.getClientRects(), z = q[Math.min(q.length - 1, Math.floor(f * q.length))]; if (!z) return;
      var g = Math.floor((z.left - x0() + 5) / step) + pg; if (g !== pg) { go(g); mark(); }
    }
    function tts(k) { speak(list().slice(k), m.l, null, function (x) { setOn(x + k); follow(x + k, 0); }); }
    function layout() {
      var c = $('.cols'), f = $('.flow'), w = Math.floor(f.clientWidth);
      c.style.width = w + 'px'; c.style.columnWidth = w + 'px'; c.style.columnGap = '40px'; step = w + 40;
      n = Math.max(1, Math.round((c.scrollWidth + 40) / step));
    }
    function go(k) { pg = Math.max(0, Math.min(n - 1, k)); $('.cols').style.marginLeft = -pg * step + 'px'; $('.pos').textContent = (pos.c + 1) + '장 ' + (pg + 1) + '/' + n; $('[data-a=turn][data-d="-1"]').disabled = !pg && !pos.c; $('[data-a=turn][data-d="1"]').disabled = pg === n - 1 && pos.c === ch.length - 1; }
    // 화면 첫 문단 번호를 저장해 글자 크기가 바뀌어도 자리를 지킨다
    function mark() { if (!$('.cols')) return; var ps = $('.cols').children, x0 = $('.flow').getBoundingClientRect().left, q = 0; for (var k = 0; k < ps.length; k++) { if (ps[k].getClientRects()[0].left <= x0 + 2) q = k; else break; } var first = Math.round((ps[q].getClientRects()[0].left - x0) / step) + pg; pos.q = q; pos.o = pg - first; put(); }
    function draw(end) {
      var c = ch[pos.c], at = pos.c;
      if (!c.p) {
        $('.read').innerHTML = '<div class="story"><p>' + esc(c.t) + '</p><p>불러오는 중…</p></div>'; $('.pos').textContent = (at + 1) + '장';
        loader(at).then(function (x) { c.p = x.p; c.q = x.q; if (cur === me && pos.c === at) { draw(end); mark(); } }, function () { if (cur === me && pos.c === at) $('.read').innerHTML = '<div class="story"><p>글을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p><div class="row"><button data-a="again">다시 시도</button></div></div>'; });
        return;
      }
      $('.read').innerHTML = '<div class="flow"><div class="cols txt" data-w="1" ' + lattr(m.l).trim() + ' style="white-space:' + (key[0] === 'b' ? 'pre-line' : 'normal') + '"><h2>' + esc(c.t) + '</h2>' + (function () { var n = 0; return c.p.map(function (x, k) { var a = cutBy(x, c.q && c.q[k]), h = '<p>' + spans(a, n) + '</p>'; n += a.length; return h; }).join(''); })() + '</div></div>';
      layout();
      if (end) go(n - 1); else { var e = $('.cols').children[pos.q || 0] || $('.cols').children[0]; go(Math.round((e.getClientRects()[0].left - $('.flow').getBoundingClientRect().left) / step) + (pos.o || 0)); }
      var tb = $('[data-a=skip]'); if (tb) tb.hidden = !track(); $('[data-a=tts]').hidden = !!track();
      $('[data-a=play]').hidden = !track();
    }
    var me = cur = {
      l: m.l, ap: m.ap, more: m.more, redraw: function () { draw(); }, again: function () { draw(); },
      canFix: function () { return !!(m.ap && au.dataset.u === track() && au.currentTime > 5); },
      fix: function (k) { pos.fx = [k, au.currentTime]; pos.s = au.currentTime; put(); start(track(), pos.s); },
      turn: function (d) {
        if (!ch[pos.c].p) return;
        if (pg + d < 0) { if (!pos.c) return; stop(); pos.c--; pos.q = pos.o = pos.s = 0; pos.fx = null; draw(true); }
        else if (pg + d >= n) { if (pos.c === ch.length - 1) return; stop(); pos.c++; pos.q = pos.o = pos.s = 0; pos.fx = null; draw(); }
        else { go(pg + d); if (T() && !au.paused && au.dataset.u === track()) { au.currentTime = T()[firstOn()]; } else if (ttsOn) tts(firstOn()); }
        mark();
      },
      play: function () {
        if (playing()) { stop(); return; } if (!track() || !ch[pos.c].p) return;
        var t = pos.s || 0, k = firstOn(), y = T();
        if (y) { var nx = document.querySelectorAll('.s').length, n = nth(y, t), e = n >= 0 && $('.s[data-n="' + n + '"]'), on = e && Array.from(e.getClientRects()).some(function (q) { return q.left >= x0() - 2 && q.left < x0() + step - 40; }); if (!t || !on) t = y[Math.min(k, nx - 1)]; }
        start(track(), t);
      },
      from: function (n) { if (track() && T()) start(track(), T()[n]); else tts(n); },
      tts: function () { if (ttsOn) { stop(); return; } if (ch[pos.c].p) tts(firstOn()); },
      time: function () { if (au.dataset.u !== track() || au.paused || !ch[pos.c].p) return; pos.s = au.currentTime; var y = T(); if (y) { var n = nth(y, pos.s); setOn(n); if (n >= 0) follow(n, Math.min(.99, (pos.s - y[n]) / Math.max(.1, (y[n + 1] || au.duration || y[n] + 5) - y[n]))); } if (Date.now() - last > 5000) { last = Date.now(); put(); } },
      skip: function (d) { if (au.dataset.u === track()) au.currentTime = Math.max(0, au.currentTime + d); },
      ended: function () { pos.s = 0; put(); },
      toc: function () { sheet.innerHTML = '<div class="in"><h3>차례</h3>' + ch.map(function (c, k) { return '<button class="item" data-a="chap" data-n="' + k + '"><span class="g">' + esc(c.t) + '</span>' + (k === pos.c ? '<span class="r">읽는 중</span>' : '') + '</button>'; }).join('') + '<p class="note">본문 출처: ' + (m.url ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(m.url) + '">' + esc(m.src) + '</a>' : esc(m.src)) + (m.au ? ' · 낭독: ' + esc(m.rd) + ' (LibriVox, 퍼블릭 도메인)' : '') + '</p>' + '<div class="row"><button data-a="close">닫기</button></div></div>'; sheet.hidden = false; },
      chap: function (k) { stop(); pos.c = k; pos.q = pos.o = pos.s = 0; pos.fx = null; draw(); put(); }
    };
    draw(); put();
}

/* ---------- 경로와 입력 ---------- */
function route() {
  stop(); cur = null; sheet.hidden = true;
  var a = location.hash.replace(/^#\/?/, '').split('/'), k = a[0] || 'home';
  var p = k === 'story' ? openStory(a[1]) : k === 'classic' ? openClassic(a[1]) : k === 'book' ? (a[2] ? openSE(a[1]) : bookInfo(a[1])) : k === 'wiki' && a[1] ? openWiki(decodeURIComponent(a.slice(1).join('/'))) : k === 'listen' ? openListen(decodeURIComponent(a[1])) : (V[k] || V.home)();
  p['catch'](function () { frame('', '소리책', '<p>자료를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p><div class="row"><button data-a="retry">다시 시도</button></div>'); });
}
function rerender() { if (cur) { app.style.setProperty('--fs', S.fs + 'px'); cur.redraw(); } else route(); }
function opts() {
  function b(k, v, t) { return '<button data-a="set" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (String(S[k]) === String(v)) + '">' + t + '</button>'; }
  sheet.innerHTML = '<div class="in"><p><strong>글자 크기</strong></p><div class="row">' + b('fs', 20, '작게') + b('fs', 26, '보통') + b('fs', 32, '크게') + b('fs', 40, '아주 크게') + '</div>' +
    (location.hash.indexOf('#/story/') === 0 ? '<p><strong>번역</strong></p><div class="row">' + b('tr', 'below', '항상') + b('tr', 'tap', '눌러서') + b('tr', 'off', '끄기') + '</div><p><strong>원문</strong></p><div class="row">' + b('hide', false, '바로 보기') + b('hide', true, '먼저 듣기') + '</div>' : '') + '<p><strong>읽는 문장 표시</strong></p><div class="row">' + b('sync', true, '켜기') + b('sync', false, '끄기') + '</div><div class="row"><button data-a="close">닫기</button></div></div>';
  sheet.hidden = false;
}
var A = {
  settings: function () { location.hash = '#/settings'; }, go: function (d) { location.hash = '#/' + d.h; }, retry: route,
  list: function (d) { listPage[d.k] += +d.d; route(); }, filter: function (d) { F[d.k] = d.v; listPage.classics = listPage.sources = listPage.words = 0; route(); },
  search: function (d) { F[d.k] = $('[data-q=' + d.k + ']').value.trim(); listPage = {}; route(); },
  random: function () { fetch(WAPI + '&list=random&rnnamespace=0&rnlimit=1&_=' + Date.now()).then(function (r) { return r.json(); }).then(function (j) { location.hash = '#/wiki/' + encodeURIComponent(j.query.random[0].title); })['catch'](route); },
  fix: function () { sheet.hidden = true; cur.fix(pick.n); },
  abs: function (d, e) { e.disabled = true; e.textContent = '번역하는 중…'; json('se/index.json').then(function (x) { return translate(x.b.filter(function (b) { return b[0] === d.id; })[0][9], 'en'); }).then(function (t) { var q = $('#abs'); if (q) q.textContent = t; }, function (x) { var q = $('#abs'); if (q) q.textContent = x.message === 'limit' ? '오늘의 무료 번역 한도를 다 썼습니다. 내일 다시 눌러 주세요.' : '번역을 불러오지 못했습니다.'; }); },
  keep: function (d, e) { e.disabled = true; json('se/b/' + d.id + '.json').then(function (b) { var k = 0; return (function next() { if (k >= b.f.length) return; msg('저장하는 중… ' + (k + 1) + '/' + b.f.length); return fetch(seUrl(d.id, b.f[k])).then(function (r) { if (!r.ok) throw Error(r.status); return r.text(); }).then(function () { k++; return next(); }); })(); }).then(function () { msg(navigator.serviceWorker && navigator.serviceWorker.controller ? '저장했습니다. 인터넷 없이도 글을 읽을 수 있습니다. 음성은 연결이 필요합니다.' : '이 브라우저는 저장을 지원하지 않습니다.'); }, function () { e.disabled = false; msg('저장하지 못했습니다. 인터넷 연결을 확인해 주세요.'); }); }, level: function (d) { level = +d.n; listPage.stories = 0; route(); },
  turn: function (d) { cur.turn(+d.d); }, play: function () { cur.play(); }, tts: function () { if (ttsOn) stop(); else cur.tts(); },
  rate: function (d, e) { var r = [0.6, 0.8, 1, 1.2]; S.rate = r[(r.indexOf(S.rate) + 1) % 4]; au.defaultPlaybackRate = au.playbackRate = S.rate; e.textContent = '속도 ' + S.rate + '배'; save('reader.set', S); },
  rep: function (d, e) { var k = ['one', 'loop', 'auto']; S.rep = k[(k.indexOf(S.rep) + 1) % 3]; e.textContent = REP[S.rep]; save('reader.set', S); },
  showT: function () { cur.show('T'); }, showS: function () { cur.show('S'); }, again: function () { cur.again(); },
  toc: function () { cur.toc(); }, chap: function (d) { sheet.hidden = true; cur.chap(+d.n); }, skip: function (d) { cur.skip(+d.d); },
  opts: opts, close: function () { sheet.hidden = true; },
  set: function (d) { S[d.k] = d.k === 'fs' ? +d.v : d.k === 'hide' || d.k === 'sync' ? d.v === 'true' : d.v; save('reader.set', S); rerender(); opts(); },
  tok: function (d) { var i = +d.i, p = pick; if (i >= p.a && i <= p.b) p.a = p.b = i; else { p.a = Math.min(p.a, i); p.b = Math.max(p.b, i); } drawPick(); },
  whole: function () { pick.a = 0; pick.b = pick.tk.length - 1; drawPick(); },
  trans: function () { askTrans(); },
  from: function () { sheet.hidden = true; cur.from(pick.n); },
  sayword: function () { speak(picked(), pick.l); var m = $('.msg'), q = $('.msg2'); if (m && m.textContent && q) q.textContent = m.textContent; },
  addword: function () {
    var p = pick, w = picked(); if (has(w, p.l)) return;
    var it = {id: Date.now().toString(36), k: pickKind(), w: w, s: p.s, l: p.l, t: p.t, m: p.m, box: 0, due: Date.now() + DAY};
    W.push(it); save('reader.words', W); paintScrap();
    if (!it.m && p.l !== S.base) askTrans().then(function (m) { if (m) { it.m = m; save('reader.words', W); } });
  },
  del: function (d) { W = W.filter(function (w) { return w.id !== d.id; }); save('reader.words', W); route(); },
  review: function () { location.hash = '#/review'; },
  say: function (d) { var w = W.filter(function (x) { return x.id === d.id; })[0]; speak(w.w, w.l); },
  ans: function (d) { var w = W.filter(function (x) { return x.id === d.id; })[0]; $('#ans').innerHTML = (w.m ? '<p><strong>' + esc(w.m) + '</strong></p>' : '') + (w.t && w.t !== w.m ? '<p>' + esc(w.t) + '</p>' : '') + '<div class="row">' + links(w.w, w.l) + '</div><div class="row"><button data-a="grade" data-id="' + w.id + '" data-ok="0">다시 볼게요</button><button data-a="grade" data-id="' + w.id + '" data-ok="1">알아요</button></div>'; },
  grade: function (d) { W.forEach(function (w) { if (w.id === d.id) { if (d.ok === '1') { w.due = Date.now() + STEP[Math.min(w.box + 1, 4)] * DAY; w.box = Math.min(w.box + 1, 4); } else { w.box = 0; w.due = Date.now() + DAY; } } }); save('reader.words', W); route(); },
  export: function () { // Anki 등에서 바로 읽는 탭 구분 파일
    var c = function (x) { return String(x || '').replace(/[\t\r\n]+/g, ' '); }, a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + W.map(function (w) { return [w.w, w.m || '', kindOf(w) === 's' ? '' : w.s, w.t, WK[kindOf(w)], LANG[w.l][0]].map(c).join('\t'); }).join('\n')], {type: 'text/tab-separated-values'}));
    a.download = '소리책_스크랩.tsv'; document.body.appendChild(a); a.click(); a.remove();
  }
};
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-a]');
  if (t) { if (!t.disabled) A[t.dataset.a](t.dataset, t); return; }
  if (!sheet.hidden && !sheet.contains(e.target)) { sheet.hidden = true; return; }
  if (cur && e.target.closest('[data-w]')) { var h = wordAt(e.clientX, e.clientY, cur.l); if (h) openWord(h); }
});
document.addEventListener('change', function (e) {
  if (e.target.dataset.f) { F[e.target.dataset.f] = e.target.value; listPage = {}; route(); return; }
  var k = e.target.dataset.s; if (!k) return;
  S[k] = k === 'fs' ? +e.target.value : k === 'hide' ? e.target.value === 'true' : e.target.value; save('reader.set', S);
});
document.addEventListener('keydown', function (e) { // 리더기 물리 페이지 키
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.q) { A.search({k: e.target.dataset.q}); return; }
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
var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (cur) cur.redraw(); else if (!/settings|review/.test(location.hash) && !/INPUT|SELECT/.test((document.activeElement || {}).tagName)) route(); }, 250); });
window.addEventListener('hashchange', route);
if (window.speechSynthesis) speechSynthesis.getVoices();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')['catch'](function () {});
route();
})();
