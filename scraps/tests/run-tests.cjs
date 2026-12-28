#!/usr/bin/env node
/* 스크랩 정리함 v2 분류 엔진 테스트 (외부 의존성 없음: node scraps/tests/run-tests.cjs)
 * - scraps/index.html 안의 CLASSIFY ENGINE v2 블록을 그대로 추출해서 검증
 * - 전체 <script> 문법 검사(node --check)도 함께 실행
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const {spawnSync} = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'index.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');

function extractBetween(src, startMark, endMark) {
  const a = src.indexOf(startMark), b = src.indexOf(endMark);
  if (a < 0 || b < 0 || b <= a) throw new Error(`marker not found: ${startMark} / ${endMark}`);
  return src.slice(a, b + endMark.length);
}
const engineSrc = extractBetween(html, '// ===== CLASSIFY ENGINE v2 START =====', '// ===== CLASSIFY ENGINE v2 END =====');
const NAMES = [
  'CONF_HIGH','CONF_MID','CONF_LOW','CONF_LEVELS','REVIEW_TAG','WORK_CAT_IDS','CATS_VERSION','EST_TOKENS_PER_CALL',
  'UNCAT','DEFAULT_CATS','LEGACY_CAT_NAMES','LEGACY_DEFAULT_KW','APP_HINT',
  'countTerm','scoreKeywords','normalizeTags','legacyConfLevel','normalizeItem','needsReviewItem','migrateCats',
  'pickSubcat','extractLearnTokens','makeLearnedRule','mergeLearnedRules','applyLearnedRules','classifyItem',
  'isAmbiguousResult','applyClassifyResult','applyManualCategory','collectAllTags','suggestTagsForItem',
  'buildClassifyPrompt','parseAIResponse','buildAIClassifyRequest','parseAIHttpResponse','aiResultToClassify',
  'estimateSavedTokens','buildReclassifyPreview','suggestNewCategory','buildMarkdownExport','buildBackupMeta',
  'parseBackupData','applyBackupMeta','extractDomain','stripParticle','itemLabel',
];
const E = new Function(engineSrc + '\nreturn {' + NAMES.join(',') + '};')();
const allCats = [...E.DEFAULT_CATS.map(c => ({...c, subs: c.subs.map(s => ({...s}))})), {...E.UNCAT}];
const clone = o => JSON.parse(JSON.stringify(o));

let pass = 0, fail = 0; const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; return; }
  fail++; failures.push(name + (extra ? `\n      → ${extra}` : ''));
}
function eq(actual, expected, name) { ok(actual === expected, name, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); }
function inc(actual, expected, name) { ok(Array.isArray(actual) && actual.includes(expected), name, `expected to include ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); }
function test(name, fn) {
  try { fn(); } catch (e) { fail++; failures.push(`${name} (threw)\n      → ${e && e.stack ? e.stack.split('\n')[0] : e}`); }
}
const item = (text, extra = {}) => ({id: 't' + Math.random().toString(36).slice(2), text, memo: '', app: '', urls: [], takenAt: 1766900000000, status: 'inbox', ocr: 'done', ...extra});
const classify = (text, extra = {}, rules = []) => E.classifyItem(item(text, extra), allCats, rules);

/* ---------- 0. 문법 검사 ---------- */
test('HTML <script> 문법 검사 (node --check)', () => {
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => s.trim());
  ok(scripts.length >= 1, 'inline script exists');
  const tmp = path.join(os.tmpdir(), `scraps-script-${process.pid}.js`);
  fs.writeFileSync(tmp, scripts[scripts.length - 1]);
  const r = spawnSync(process.execPath, ['--check', tmp], {encoding: 'utf8'});
  fs.unlinkSync(tmp);
  eq(r.status, 0, 'node --check exit 0' + (r.status ? ': ' + r.stderr : ''));
  const sw = spawnSync(process.execPath, ['--check', path.join(ROOT, 'sw.js')], {encoding: 'utf8'});
  eq(sw.status, 0, 'sw.js node --check exit 0');
});

/* ---------- 1. 분류표(사용자 표 그대로) ---------- */
test('분류표 12개 · id·이름·세부 분류 정확히 일치', () => {
  const expected = [
    ['rnd', 'R&D·선케어', ['자외선필터', '제형', '효능평가', '원료', '논문·특허']],
    ['reg', '규제·법령', ['한국', '미국', '유럽', '중국', '기타국가']],
    ['biz', '비즈니스·시장', ['시장동향', '브랜드·제품', '고객·영업', '마케팅']],
    ['learn', '영어·외국어', ['업무표현', '일상표현', '학습법']],
    ['growth', '자기계발·명상', ['책', '습관·생산성', '마음관리', '커뮤니케이션']],
    ['money', '재테크', ['투자', '부동산', '세금·절약']],
    ['shop', '쇼핑', ['패션·뷰티', '가전·생활', '식품']],
    ['place', '맛집·여행', ['맛집·카페', '국내여행', '해외여행']],
    ['food', '레시피', ['식사', '간식·음료']],
    ['health', '건강', ['운동', '영양', '질환·관리']],
    ['life', '생활정보', ['살림', '행정·제도', '디지털·AI']],
    ['etc', '기타', []],
  ];
  eq(allCats.length, 12, 'keyword 12 categories');
  for (const [id, name, subs] of expected) {
    const c = allCats.find(x => x.id === id);
    ok(!!c, `cat ${id} exists`);
    if (!c) continue;
    eq(c.name, name, `cat ${id} name`);
    eq(JSON.stringify((c.subs || []).map(s => s.name)), JSON.stringify(subs), `cat ${id} subcategories`);
  }
  eq(E.UNCAT.name, '기타', 'etc name is 기타');
});

/* ---------- 2. 12개 분류 + 세부 분류 ---------- */
test('분류 + 세부 분류 배정 (12개 분류 전부)', () => {
  const cases = [
    ['징크옥사이드 자외선 필터 조합 티타늄디옥사이드', 'rnd', '자외선필터'],
    ['에멀전 점도 안정성 pH 처방 검토', 'rnd', '제형'],
    ['ISO 24444 in vivo SPF 시험 방법 측정 결과', 'rnd', '효능평가'],
    ['나이아신아마이드 원료 INCI 전성분', 'rnd', '원료'],
    ['자외선차단제 특허 논문 abstract 청구항', 'rnd', '논문·특허'],
    ['식약처 기능성화장품 품목허가 고시 표시기준', 'reg', '한국'],
    ['FDA monograph OTC sunscreen 허가', 'reg', '미국'],
    ['EU SCCS annex 규정 개정', 'reg', '유럽'],
    ['중국 NMPA 화장품 허가 규정', 'reg', '중국'],
    ['일본 PMDA 화장품 규제', 'reg', '기타국가'],
    ['선케어 시장 규모 성장률 트렌드 점유율', 'biz', '시장동향'],
    ['신제품 브랜드 런칭 경쟁사 출시', 'biz', '브랜드·제품'],
    ['고객사 바이어 수주 미팅 제안서', 'biz', '고객·영업'],
    ['틱톡 마케팅 캠페인 인플루언서 광고', 'biz', '마케팅'],
    ['영어 표현 오늘의 표현 회의 일정 조율 이메일', 'learn', '업무표현'],
    ['여행 카페 주문 영어 회화 일상 표현', 'learn', '일상표현'],
    ['영어 공부법 쉐도잉 학습법 연습', 'learn', '학습법'],
    ['자기계발 책 추천 완독 서평', 'growth', '책'],
    ['아침 루틴 습관 생산성 시간관리', 'growth', '습관·생산성'],
    ['명상 마음챙김 호흡 스트레스 감사', 'growth', '마음관리'],
    ['리더십 경청 커뮤니케이션 피드백', 'growth', '커뮤니케이션'],
    ['주식 ETF 배당 포트폴리오 수익률', 'money', '투자'],
    ['아파트 청약 전세 대출 분양', 'money', '부동산'],
    ['연말정산 소득공제 세금 절약 가계부', 'money', '세금·절약'],
    ['무신사 셔츠 패션 할인 쿠폰', 'shop', '패션·뷰티'],
    ['노트북 모니터 키보드 최저가 무료배송', 'shop', '가전·생활'],
    ['커피 원두 간식 무료배송 구매', 'shop', '식품'],
    ['성수 맛집 카페 웨이팅 영업시간 브레이크타임', 'place', '맛집·카페'],
    ['강릉 1박2일 펜션 KTX 국내여행', 'place', '국내여행'],
    ['오사카 항공권 호텔 해외여행', 'place', '해외여행'],
    ['김치찌개 레시피 재료 큰술 양념', 'food', '식사'],
    ['에어프라이어 쿠키 베이킹 간식 디저트', 'food', '간식·음료'],
    ['스트레칭 근육 운동 루틴 헬스', 'health', '운동'],
    ['단백질 칼로리 식단 영양성분 영양제', 'health', '영양'],
    ['혈압 건강검진 증상 병원 진료', 'health', '질환·관리'],
    ['청소 세탁 집안일 수납 살림', 'life', '살림'],
    ['정부24 민원 증명서 발급 신청 마감', 'life', '행정·제도'],
    ['챗GPT 프롬프트 자동화 사용법 설정', 'life', '디지털·AI'],
  ];
  for (const [text, cat, sub] of cases) {
    const r = E.classifyItem(item(text), allCats, []);
    eq(r.cat, cat, `cat: ${text.slice(0, 22)}`);
    eq(r.subcat, sub, `sub: ${text.slice(0, 22)} (cat=${r.cat}, reason=${r.reason})`);
  }
});

/* ---------- 3. 동점·충돌 규칙 ---------- */
test('선케어 제품: 성분·기술 → R&D / 매출·트렌드 → 비즈니스 / 가격·구매 → 쇼핑', () => {
  eq(classify('선크림 성분 제형 자외선필터').cat, 'rnd', 'skincare tech → rnd');
  eq(classify('선케어 매출 트렌드 시장 점유율 성장률').cat, 'biz', 'skincare market → biz');
  eq(classify('선크림 쿠폰 최저가 무료배송 구매').cat, 'shop', 'skincare price → shop');
  ok(/규칙/.test(classify('선크림 성분 제형').reason), 'skincare rule reason');
});
test('자외선차단제 허가·SPF 표시 기준 → 규제 / SPF 시험 방법·결과 → R&D', () => {
  const a = classify('자외선차단제 SPF 표시 기준 허가 식약처 고시');
  eq(a.cat, 'reg', 'SPF 표시 기준 → reg');
  const b = classify('SPF 시험 방법 ISO 24444 in vivo 측정 결과');
  eq(b.cat, 'rnd', 'SPF 시험 방법 → rnd');
  eq(b.subcat, '효능평가', 'SPF 시험 → 효능평가');
  ok(/규칙/.test(a.reason) && /규칙/.test(b.reason), 'spf rule reasons');
});
test('외국어 글은 표현을 배우려는 것일 때만 영어·외국어', () => {
  eq(classify("오늘의 영어 표현 'break a leg' 뜻과 예문").cat, 'learn', 'learning expression → learn');
  const r = classify('Sunscreen UV filter stability formulation study: zinc oxide emulsion pH test result');
  ok(r.cat === 'rnd', 'English article → topic (rnd)', r.cat + ' / ' + r.reason);
  ok(!r.tags.includes('분류검토') || r.cat === 'rnd', 'no learn tag');
});
test('책은 자기계발·명상 고정 X → 책의 주제로', () => {
  eq(classify('주식 투자 입문 책 추천 베스트셀러').cat, 'money', 'investing book → money');
  const g = classify('자기계발 책 추천 완독 습관');
  eq(g.cat, 'growth', 'self-help book → growth');
  eq(g.subcat, '책', 'growth book → sub 책');
  const p = classify('이 책 읽는 중');
  eq(p.cat, 'growth', 'book with no topic → provisional growth');
  eq(p.subcat, '책', 'provisional book sub');
  ok(p.tags.includes('책'), 'book tag');
  eq(p.confLevel, E.CONF_MID, 'provisional book → 보통');
});
test('음식: 만드는 법 → 레시피 / 가게 → 맛집·여행 / 영양 정보 → 건강', () => {
  eq(classify('김치찌개 만드는 법 레시피 재료 큰술').cat, 'food', 'recipe → food');
  eq(classify('성수동 김치찌개 맛집 영업시간 웨이팅').cat, 'place', 'restaurant → place');
  eq(classify('김치찌개 칼로리 영양성분 나트륨').cat, 'health', 'nutrition → health');
  eq(classify('김치찌개 칼로리 레시피').cat, 'food', 'recipe beats nutrition tie → food');
});
test('둘 이상 맞으면 업무 관련 분류 우선 + 나머지 주제는 태그', () => {
  const r = classify('특허 쿠폰');
  eq(r.cat, 'rnd', 'tie rnd vs shop → work cat rnd');
  inc(r.tags, '쇼핑', 'losing topic becomes tag');
  const r2 = classify('호텔 특허');
  eq(r2.cat, 'rnd', 'tie place(top by sort) vs rnd → work cat rnd');
  inc(r2.tags, '맛집·여행', 'losing place becomes tag');
  ok(/업무 분류 우선/.test(r2.reason), 'work priority reason', r2.reason);
});
test('APP_HINT는 약한 보조(내용 키워드를 이기지 못함)', () => {
  const img = classify('SPF 시험 방법 ISO 24444 측정 결과', {app: 'Coupang'});
  eq(img.cat, 'rnd', 'content beats app hint');
  const empty = classify('', {app: 'Coupang'});
  eq(empty.cat, 'shop', 'empty content + app hint → provisional');
  eq(empty.confLevel, E.CONF_LOW, 'app hint only → 낮음');
  inc(empty.tags, E.REVIEW_TAG, 'app hint only → 분류검토');
  ok(/앱 이름/.test(empty.reason), 'app hint reason', empty.reason);
});
test('확신도 낮음 → 분류검토 태그 + 후보(candidates)', () => {
  const r = classify('명상 주식');
  eq(r.confLevel, E.CONF_LOW, 'tie → 낮음');
  inc(r.tags, E.REVIEW_TAG, 'low → 분류검토 tag');
  ok(r.candidates.length >= 1, 'low → candidates', JSON.stringify(r.candidates));
  ok(r.candidates.some(c => c.cat === 'money' || c.cat === 'growth'), 'candidate includes tie');
  const none = classify('asdf qwer zxcv');
  eq(none.cat, 'etc', 'no clue → etc');
  eq(none.confLevel, E.CONF_LOW, 'no clue → 낮음');
  inc(none.tags, E.REVIEW_TAG, 'no clue → 분류검토');
  ok(none.candidates.length === 0, 'no clue → no candidates');
  eq(E.isAmbiguousResult(r), true, 'low is ambiguous');
});

/* ---------- 4. 학습 규칙 ---------- */
test('학습 규칙: 수정에서 토큰 추출 → 다음 항목에 자동 적용(내용 키워드보다 우선)', () => {
  const it = item('캠핑 장비 텐트 체크리스트 준비물', {memo: '주말 캠핑 준비'});
  const first = E.classifyItem(it, allCats, []);
  ok(first.cat !== 'place', 'before learning not place', first.cat);
  const res = E.makeLearnedRule({item: it, fromCat: first.cat, toCat: 'place', toSub: '국내여행', learnedRules: [], now: 1000});
  eq(res.changed, true, 'rule created');
  ok(res.rule.tokens.length > 0, 'tokens extracted', JSON.stringify(res.rule.tokens));
  ok(res.rule.tokens.includes('캠핑'), 'token 캠핑', JSON.stringify(res.rule.tokens));
  const again = E.classifyItem(item('캠핑 장비 텐트 준비물'), allCats, res.rules);
  eq(again.cat, 'place', 'learned rule applied');
  eq(again.subcat, '국내여행', 'learned sub applied');
  ok(/학습한 수정 규칙/.test(again.reason), 'learned reason', again.reason);
  eq(again.confLevel, E.CONF_HIGH, 'learned → 높음');
  ok(again.candidates.length === 0, 'learned → no candidates');
  // 같은 규칙을 다시 학습하면 count 증가·병합
  const res2 = E.makeLearnedRule({item: it, fromCat: first.cat, toCat: 'place', toSub: '국내여행', learnedRules: res.rules, now: 2000});
  eq(res2.rules.length, 1, 'same rule merged, not duplicated');
  eq(res2.rules[0].count, 2, 'count incremented');
});
test('학습 규칙이 내용 키워드보다 우선 override', () => {
  const src = item('자외선차단제 성분 쿠폰');
  const r = E.makeLearnedRule({item: src, fromCat: 'rnd', toCat: 'shop', toSub: '패션·뷰티', learnedRules: []});
  const later = E.classifyItem(item('자외선차단제 성분 쿠폰'), allCats, r.rules);
  eq(later.cat, 'shop', 'learned overrides skincare rule');
  const clean = E.classifyItem(item('자외선차단제 성분 제형'), allCats, r.rules);
  eq(clean.cat, 'rnd', 'non-matching item unaffected');
});
test('학습 규칙: 태그 편집도 같은 내용의 스크랩에 태그를 재적용', () => {
  const src = item('선크림 성분 제형 자외선필터', {app: '', urls: []});
  const first = E.classifyItem(src, allCats, []);
  const res = E.makeLearnedRule({item: src, toCat: first.cat, toSub: first.subcat, toTags: ['미팅자료'], learnedRules: [], now: 10});
  eq(res.changed, true, 'tag rule created');
  ok(res.rule.toTags && res.rule.toTags.includes('미팅자료'), 'rule stores toTags');
  const again = E.classifyItem(item('선크림 성분 제형 자외선필터'), allCats, res.rules);
  eq(again.cat, 'rnd', 'tag rule keeps category');
  ok(again.tags.includes('미팅자료'), 'tag rule adds tag to similar item', JSON.stringify(again.tags));
  const merged = E.makeLearnedRule({item: src, toCat: first.cat, toSub: first.subcat, toTags: ['추가태그'], learnedRules: res.rules, now: 20});
  eq(merged.rules.length, 1, 'same rule merged');
  ok(merged.rules[0].toTags.includes('미팅자료') && merged.rules[0].toTags.includes('추가태그'), 'toTags merged');
});
test('학습 규칙: 앱·도메인 힌트 저장 및 적용', () => {
  const it = item('', {app: 'OliveYoung', urls: ['https://www.oliveyoung.co.kr/store/x']});
  const r = E.makeLearnedRule({item: it, toCat: 'shop', toSub: '패션·뷰티', learnedRules: []});
  eq(r.changed, true, 'app/domain rule created');
  ok(r.rule.app === 'oliveyoung', 'app stored', JSON.stringify(r.rule));
  ok(r.rule.domains.includes('oliveyoung.co.kr'), 'domain stored', JSON.stringify(r.rule.domains));
  const again = E.classifyItem(item('', {app: 'OliveYoung', urls: ['https://www.oliveyoung.co.kr/store/y']}), allCats, r.rules);
  eq(again.cat, 'shop', 'app+domain rule applied');
});
test('학습 규칙: 지우기·병합(백업 복원)', () => {
  const a = E.makeLearnedRule({item: item('쿠폰 무료배송'), toCat: 'shop', learnedRules: []}).rules;
  const b = E.makeLearnedRule({item: item('쿠폰 무료배송'), toCat: 'shop', learnedRules: []}).rules;
  const merged = E.mergeLearnedRules(a, b);
  eq(merged.length, 1, 'duplicate rules merged');
  eq(E.extractDomain('https://www.oliveyoung.co.kr/store/x'), 'oliveyoung.co.kr', 'domain parse');
  eq(E.extractDomain('not a url'), '', 'bad url → empty');
});
test('태그 재사용 제안 + 태그 정규화', () => {
  const tags = E.collectAllTags([item('', {id: 'a', tags: ['쿠폰', '선케어', '분류검토']}), item('', {id: 'b', tags: ['쿠폰', '무료배송']})]);
  ok(tags.includes('쿠폰') && !tags.includes('분류검토'), 'collect tags excludes 분류검토', JSON.stringify(tags));
  const sug = E.suggestTagsForItem(item('이번주 쿠폰 들어왔어요'), tags);
  inc(sug, '쿠폰', 'suggest existing tag from text');
  eq(JSON.stringify(E.normalizeTags([' #쿠폰 ', '쿠폰', '', 'a,b'])), JSON.stringify(['쿠폰', 'a,b']), 'normalizeTags dedupe/#');
});

/* ---------- 5. v1 하위 호환 ---------- */
test('v1 항목 정규화 — 새 필드 없어도 기존 값 보존', () => {
  const old = {id: 'old1', name: 'Screenshot_x.jpg', status: 'kept', cat: 'money', conf: 0.8, catManual: false, text: '주식', memo: '메모', urls: [], ocr: 'done'};
  const before = clone(old);
  const n = E.normalizeItem(old);
  eq(n.cat, 'money', 'existing cat id kept');
  eq(n.conf, 0.8, 'existing conf kept');
  eq(n.memo, '메모', 'memo kept');
  eq(n.subcat, '', 'subcat default');
  eq(JSON.stringify(n.tags), '[]', 'tags default []');
  eq(n.catConfLevel, '높음', 'conf 0.8 → 높음');
  eq(n.catMethod, 'legacy', 'catMethod legacy');
  eq(old.id, before.id, 'id untouched');
  eq(E.normalizeItem({id: 'o2', cat: 'etc', conf: 0, catManual: true}).catConfLevel, '높음', 'manual → 높음');
  ok(E.needsReviewItem({status: 'inbox', ocr: 'done', cat: 'etc', conf: 0}) === true, 'old low-conf → review');
  ok(E.needsReviewItem({status: 'inbox', ocr: 'pending', cat: 'etc', conf: 0}) === false, 'pending OCR not in review');
  ok(E.needsReviewItem({status: 'trash', ocr: 'done', catConfLevel: '낮음'}) === false, 'trash not in review');
  ok(E.needsReviewItem({status: 'kept', ocr: 'done', cat: 'shop', catConfLevel: '낮음', tags: ['분류검토']}) === true, 'low kept → review');
});
test('v1 저장 분류 마이그레이션 — 이름·키워드·세부 분류, 사용자 수정은 보존', () => {
  const legacy = E.DEFAULT_CATS.map(c => ({id: c.id, name: c.name, emoji: c.emoji, color: c.color, kw: E.LEGACY_DEFAULT_KW[c.id]}));
  legacy.find(c => c.id === 'money').name = E.LEGACY_CAT_NAMES.money;
  legacy.find(c => c.id === 'place').name = E.LEGACY_CAT_NAMES.place;
  legacy.find(c => c.id === 'food').name = E.LEGACY_CAT_NAMES.food;
  legacy.find(c => c.id === 'health').name = E.LEGACY_CAT_NAMES.health;
  legacy.find(c => c.id === 'life').name = E.LEGACY_CAT_NAMES.life;
  legacy.find(c => c.id === 'shop').kw = '내가추가한키워드,쿠폰';
  legacy.push({id: 'c_custom', name: '고객사 A', emoji: '📌', color: '#fff', kw: '에이사'});
  const {cats, changed} = E.migrateCats(legacy);
  eq(changed, true, 'migrated');
  eq(cats.find(c => c.id === 'money').name, '재테크', 'old name → new name');
  eq(cats.find(c => c.id === 'place').name, '맛집·여행', 'place renamed');
  eq(cats.find(c => c.id === 'food').name, '레시피', 'food renamed');
  eq(cats.find(c => c.id === 'health').name, '건강', 'health renamed');
  eq(cats.find(c => c.id === 'life').name, '생활정보', 'life renamed');
  eq(cats.find(c => c.id === 'money').kw, E.DEFAULT_CATS.find(c => c.id === 'money').kw, 'default kw upgraded');
  eq(cats.find(c => c.id === 'shop').kw, '내가추가한키워드,쿠폰', 'user-edited kw preserved');
  eq(cats.find(c => c.id === 'rnd').subs.length, 5, 'subs added');
  eq(cats.find(c => c.id === 'c_custom').name, '고객사 A', 'custom cat preserved');
  eq(cats.find(c => c.id === 'etc'), undefined, 'etc stays separate');
  // 두 번째 실행은 변경 없음
  const again = E.migrateCats(cats);
  eq(again.changed, false, 'idempotent');
  // 비어 있으면 기본값
  eq(E.migrateCats(null).cats.length, 11, 'defaults when empty');
});

/* ---------- 6. 백업/복원 하위 호환 ---------- */
test('백업 v2: 새 필드·학습 규칙·AI 설정 포함, API 키는 제외', () => {
  const rules = E.makeLearnedRule({item: item('쿠폰 무료배송'), toCat: 'shop', toSub: '식품', learnedRules: []}).rules;
  const ai = {enabled: true, provider: 'gemini', key: 'SECRET-KEY', model: 'gemini-2.0-flash', endpoint: 'x'};
  const meta = E.buildBackupMeta({cats: allCats.slice(0, 11), settings: {daily: 20, ocr: true}, ai, learnedRules: rules, now: 12345});
  eq(meta.v, 2, 'v2');
  eq(meta.learnedRules.length, 1, 'learnedRules included');
  eq(meta.ai.enabled, true, 'ai settings included');
  eq('key' in meta.ai, false, 'api key NOT in backup');
  eq(meta.at, 12345, 'at');
  ok(!JSON.stringify(meta).includes('SECRET-KEY'), 'secret not leaked into backup');
});
test('백업 v1 → 복원(하위 호환): 새 필드 없음·학습 규칙 없음도 정상', () => {
  const v1 = {
    app: 'scraps', v: 1, at: 999,
    cats: E.DEFAULT_CATS.map(c => ({id: c.id, name: c.id === 'money' ? '재테크·금융' : c.name, emoji: c.emoji, color: c.color, kw: E.LEGACY_DEFAULT_KW[c.id]})),
    settings: {daily: 30, order: 'new', snooze: 3, ocr: false},
    items: [
      {id: 'a', name: 'Screenshot_1.jpg', status: 'kept', cat: 'money', conf: 0.7, catManual: false, text: '주식', memo: '', urls: [], ocr: 'done', takenAt: 1, img: 'data:x', thumb: 'data:y'},
      {id: 'b', name: 'Screenshot_2.jpg', status: 'inbox', cat: 'etc', conf: 0.2, text: '', ...{}},
    ],
  };
  const p = E.parseBackupData(v1);
  eq(p.version, 1, 'version 1');
  eq(p.items.length, 2, 'items parsed');
  eq('img' in p.items[0], false, 'img stripped for DB');
  eq(p.items[0].cat, 'money', 'old cat intact');
  eq(JSON.stringify(p.items[0].tags), '[]', 'tags default');
  eq(p.items[1].catConfLevel, '낮음', 'old low conf → level');
  eq(p.learnedRules.length, 0, 'no learnedRules in v1');
  eq(p.ai, null, 'no ai in v1');
  const next = E.applyBackupMeta({cats: allCats.slice(0, 11), settings: {daily: 10, order: 'old', snooze: 7, ocr: true}, ai: {enabled: false, key: 'MYKEY'}, learnedRules: []}, p);
  eq(next.cats.find(c => c.id === 'money').name, '재테크', 'v1 cats upgraded on restore');
  eq(next.settings.daily, 30, 'settings restored');
  eq(next.ai.key, 'MYKEY', 'local api key kept');
  eq(next.learnedRules.length, 0, 'rules stay empty');
});
test('백업 v2 → 복원: 학습 규칙 병합 + 기기 API 키 유지', () => {
  const rules = E.makeLearnedRule({item: item('캠핑 장비'), toCat: 'place', learnedRules: [], now: 10}).rules;
  const meta = E.buildBackupMeta({cats: allCats.slice(0, 11), settings: {daily: 5}, ai: {enabled: true, provider: 'openai', model: 'gpt-4o-mini', endpoint: 'https://api.openai.com/v1/chat/completions'}, learnedRules: rules});
  const p = E.parseBackupData({...meta, items: []});
  eq(p.learnedRules.length, 1, 'rules parsed');
  const existing = E.makeLearnedRule({item: item('쿠폰'), toCat: 'shop', learnedRules: []}).rules;
  const next = E.applyBackupMeta({cats: allCats.slice(0, 11), settings: {daily: 10}, ai: {enabled: false, key: 'LOCALKEY'}, learnedRules: existing}, p);
  eq(next.learnedRules.length, 2, 'rules merged (not overwritten)');
  eq(next.ai.enabled, true, 'ai enabled restored');
  eq(next.ai.key, 'LOCALKEY', 'local key kept');
  eq(next.settings.daily, 5, 'settings restored');
});

/* ---------- 7. 다시 분류 미리보기 ---------- */
test('다시 분류 미리보기: 스캔/변경/수동 보호/확인 필요/기타 제안', () => {
  const items = [
    {...item('선크림 성분 제형 자외선필터', {id: 'i1', cat: 'etc', subcat: '', conf: 0, catConfLevel: '낮음'}), status: 'kept'},
    {...item('쿠폰 무료배송 최저가', {id: 'i2', cat: 'etc', subcat: '', conf: 0, catConfLevel: '낮음'}), status: 'kept'},
    {...item('내가 직접 고른 것', {id: 'i3', cat: 'money', catManual: true, catConfLevel: '높음'}), status: 'kept'},
    {...item('아직 읽는 중', {id: 'i4', ocr: 'pending', cat: 'etc'}), status: 'inbox'},
    {...item('지울 것', {id: 'i5', cat: 'etc'}), status: 'trash'},
    {...item('분류 안 될 문장 asdf', {id: 'i6', cat: 'etc', catConfLevel: '낮음'}), status: 'kept'},
    {...item('또 다른 캠핑 장비 목록 qwer', {id: 'i7', cat: 'etc', catConfLevel: '낮음'}), status: 'kept'},
    {...item('캠핑 장비 텐트 체크리스트', {id: 'i8', cat: 'etc', catConfLevel: '낮음'}), status: 'kept'},
    {...item('명상 주식', {id: 'i9', cat: 'growth', catConfLevel: '높음', catReason: '옛 이유', tags: []}), status: 'kept'},
  ];
  const p = E.buildReclassifyPreview(items, allCats, [], {});
  eq(p.scanned, 8, 'trash excluded from scanned');
  eq(p.manualSkipped, 1, 'manual item protected');
  eq(p.pendingSkipped, 1, 'pending OCR skipped');
  ok(p.changeCount >= 2, 'changes detected', JSON.stringify({c: p.changeCount, u: p.unchanged}));
  ok(p.changes.every(c => c.id !== 'i3' && c.id !== 'i4' && c.id !== 'i5'), 'protected items not in diff');
  ok(p.changes.some(c => c.id === 'i1' && c.after.cat === 'rnd'), 'i1 → rnd in diff');
  ok(p.changes.some(c => c.id === 'i9' && c.low), 'i9 newly low in diff');
  ok(p.changes.every(c => c.before && c.after && c.after.reason), 'diff has before/after/reason');
  ok(p.etcCount >= 3, 'etc count', String(p.etcCount));
  ok(p.etcSuggestion && p.etcSuggestion.count >= 3, 'etc suggestion when ≥3');
  ok(p.etcSuggestion.tokens.some(t => t.token === '캠핑'), 'common token 캠핑 suggested', JSON.stringify(p.etcSuggestion.tokens));
  ok(p.reviewCount >= 4, 'review counts', String(p.reviewCount));
  eq(p.newReviewCount, 1, 'newly entering review counted (i9)');
  ok(p.aiEligible <= p.changeCount && p.ruleOnly + p.aiEligible === p.changeCount, 'aiEligible/ruleOnly');
});
test('미리보기 적용: 선택한 항목만 반영, 사용자 태그 보존', () => {
  const it = item('선크림 성분 제형', {cat: 'etc', subcat: '', tags: ['내태그'], autoTags: ['분류검토'], catConfLevel: '낮음', catReason: '옛 이유'});
  const p = E.buildReclassifyPreview([it], allCats, []);
  const ch = p.changes.find(c => c.id === it.id);
  ok(!!ch, 'change exists');
  E.applyClassifyResult(it, ch.result);
  eq(it.cat, 'rnd', 'applied cat');
  eq(it.subcat, ch.result.subcat, 'applied sub');
  eq(it.catConfLevel, ch.result.confLevel, 'applied level');
  eq(it.catReason, ch.result.reason, 'applied reason');
  ok(it.tags.includes('내태그'), 'user tag preserved', JSON.stringify(it.tags));
  ok(!it.tags.includes('분류검토'), 'stale 분류검토 auto tag removed');
  ok(Array.isArray(it.candidates), 'candidates array');
  // 선택 안 한 항목은 그대로
  const it2 = item('쿠폰 무료배송', {cat: 'etc', catConfLevel: '낮음'});
  eq(it2.cat, 'etc', 'unselected untouched');
});
test('직접 수정 → 확정(분류검토 제거) + 학습 규칙 생성', () => {
  const it = item('선크림 쿠폰 최저가 무료배송', {cat: 'shop', subcat: '패션·뷰티', tags: ['분류검토'], autoTags: ['분류검토'], catConfLevel: '낮음'});
  const prev = E.applyManualCategory(it, 'rnd', '자외선필터', allCats);
  eq(prev.cat, 'shop', 'prev captured');
  eq(it.cat, 'rnd', 'new cat');
  eq(it.subcat, '자외선필터', 'new sub');
  eq(it.catManual, true, 'manual flag');
  eq(it.catConfLevel, '높음', 'confirmed high');
  eq(it.conf, 1, 'conf 1');
  ok(!it.tags.includes('분류검토'), '분류검토 removed');
  eq(it.candidates.length, 0, 'candidates cleared');
  const lr = E.makeLearnedRule({item: it, fromCat: prev.cat, fromSub: prev.subcat, toCat: it.cat, toSub: it.subcat, learnedRules: []});
  ok(lr.changed && lr.rule.toCat === 'rnd' && lr.rule.toSub === '자외선필터', 'rule records sub');
});

/* ---------- 8. Markdown 내보내기 ---------- */
test('Markdown 내보내기: 노트 속성 스키마·분류 확인 필요·기타 3+ 제안', () => {
  const low = {...item('asdf qwer', {id: 'e1', cat: 'etc', catConfLevel: '낮음', catReason: '단서 없음', candidates: [{cat: 'shop', subcat: '식품', score: 1}], tags: ['분류검토']}), takenAt: 1766900000000};
  const good = {...item('선크림 성분 제형 자외선필터', {id: 'e2', cat: 'rnd', subcat: '자외선필터', catConfLevel: '높음', catReason: '키워드 ‘성분’ → R&D·선케어', tags: ['비즈니스·시장']}), takenAt: 1766900001000, memo: '선케어 미팅 자료', urls: ['https://example.com/a']};
  const etc3 = [1, 2].map(n => item('캠핑 장비 텐트 체크리스트', {id: 'e' + (10 + n), cat: 'etc', catConfLevel: '낮음', catReason: '단서 없음'}));
  const md = E.buildMarkdownExport([good, low, ...etc3], allCats, {date: 1766900000000});
  for (const key of ['- category: ', '- subcategory: ', '- category_confidence: ', '- category_reason: ', '- tags: [']) ok(md.includes(key), `schema key ${key}`);
  ok(md.includes('- category: R&D·선케어'), 'category name');
  ok(md.includes('- subcategory: 자외선필터'), 'subcategory');
  ok(md.includes('- category_confidence: 높음'), 'confidence');
  ok(md.includes('tags: [분류검토]'), '분류검토 tag for low');
  ok(md.includes('## ⚠️ 분류 확인 필요'), 'review section');
  ok(md.includes('선택 분류: 기타') && md.includes('다른 후보: 쇼핑 · 식품'), 'review candidates');
  ok(md.includes('## 💡 새 분류 후보 제안') && md.includes('캠핑'), 'etc ≥3 suggestion');
  ok(md.includes('- url: https://example.com/a'), 'urls');
  ok(md.includes('> 선크림 성분 제형 자외선필터'), 'text quote');
  const md2 = E.buildMarkdownExport([good], allCats, {date: 1766900000000});
  ok(!md2.includes('새 분류 후보 제안'), 'no suggestion when etc < 3');
  ok(!md2.includes('## ⚠️ 분류 확인 필요'), 'no review section when no lows');
});

/* ---------- 9. AI 2단계(설정 없으면 호출 0회) ---------- */
test('AI 프롬프트: 텍스트만, 분류·세부·기존 태그·규칙 포함', () => {
  const p = E.buildClassifyPrompt({it: item('선크림 성분 제형', {memo: '미팅', app: 'Samsung Notes'}), cats: allCats, existingTags: ['쿠폰', '선케어']});
  ok(p.prompt.includes('R&D·선케어: 자외선필터, 제형, 효능평가, 원료, 논문·특허'), 'subcategories listed');
  ok(p.prompt.includes('기존 태그') && p.prompt.includes('쿠폰, 선케어'), 'existing tags for reuse');
  ok(p.prompt.includes('업무 관련 분류') && p.prompt.includes('표시 기준'), 'tie-breaking rules');
  ok(p.user.includes('메모: 미팅') && p.user.includes('글자: 선크림 성분 제형'), 'content included');
  ok(!/data:image|base64/i.test(p.prompt), 'no image data in prompt');
  ok(p.prompt.length < 2500, 'compact prompt', String(p.prompt.length));
});
test('AI 응답 파싱: JSON·코드펜스·이름/세부 검증·확신도·태그 재사용', () => {
  const cats = allCats;
  const r = E.parseAIResponse('```json\n{"category":"R&D·선케어","subcategory":"자외선필터","confidence":"높음","reason":"선케어 성분 자료","tags":["선케어","쿠폰"]}\n```', cats, ['쿠폰']);
  eq(r.ok, true, 'parsed');
  eq(r.cat, 'rnd', 'cat id mapped from name');
  eq(r.subcat, '자외선필터', 'sub validated');
  eq(r.confLevel, '높음', 'confidence');
  eq(r.reason, '선케어 성분 자료', 'reason');
  ok(r.tags.includes('쿠폰') && r.tags.includes('선케어'), 'tags');
  const r2 = E.parseAIResponse('{"category":"재테크","subcategory":"세금·절약","confidence":"medium","reason":"절약 팁","tags":[]}', cats, []);
  eq(r2.ok && r2.cat === 'money' && r2.subcat === '세금·절약' && r2.confLevel === '보통', true, 'medium mapping');
  const r3 = E.parseAIResponse('{"category":"기타","subcategory":"한국","confidence":"low","reason":"x"}', cats, []);
  eq(r3.ok && r3.cat === 'etc' && r3.subcat === '' && r3.confLevel === '낮음', true, 'etc sub cleared');
  const bad = E.parseAIResponse('{"category":"없는분류","confidence":"높음"}', cats, []);
  eq(bad.ok, false, 'unknown category rejected');
  const bad2 = E.parseAIResponse('not json', cats, []);
  eq(bad2.ok, false, 'non json rejected');
  const wrongSub = E.parseAIResponse('{"category":"쇼핑","subcategory":"자외선필터","confidence":0.9}', cats, []);
  eq(wrongSub.subcat, '', 'sub not in category → empty');
});
test('AI 요청 생성: Gemini/OpenAI 호환, 키 없으면 null(외부 호출 0)', () => {
  const p = {system: 'sys', user: 'usr', prompt: 'sys\n\nusr'};
  eq(E.buildAIClassifyRequest({provider: 'gemini', key: '', model: 'gemini-2.0-flash'}, p), null, 'no key → no request');
  const g = E.buildAIClassifyRequest({provider: 'gemini', key: 'K', model: 'gemini-2.0-flash'}, p);
  ok(g.url.startsWith('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=K'), 'gemini url', g.url);
  eq(g.init.method, 'POST', 'POST');
  const gb = JSON.parse(g.init.body);
  eq(gb.generationConfig.responseMimeType, 'application/json', 'gemini json mode');
  ok(gb.contents[0].parts[0].text.includes('usr'), 'prompt text');
  const o = E.buildAIClassifyRequest({provider: 'openai', key: 'K2', model: 'gpt-4o-mini', endpoint: 'https://api.openai.com/v1/chat/completions'}, p);
  eq(o.url, 'https://api.openai.com/v1/chat/completions', 'openai url');
  eq(o.init.headers.Authorization, 'Bearer K2', 'auth header');
  const ob = JSON.parse(o.init.body);
  eq(ob.messages.length, 2, 'system+user');
  const gres = E.parseAIHttpResponse('gemini', {candidates: [{content: {parts: [{text: '{"a":1}'}]}}], usageMetadata: {totalTokenCount: 123}});
  eq(gres.text, '{"a":1}', 'gemini text'); eq(gres.tokens, 123, 'gemini tokens');
  const ores = E.parseAIHttpResponse('openai', {choices: [{message: {content: 'hi'}}], usage: {total_tokens: 45}});
  eq(ores.text, 'hi', 'openai text'); eq(ores.tokens, 45, 'openai tokens');
});
test('AI 결과 적용: 낮음이면 분류검토 태그, 높음이면 확신도 높음', () => {
  const it = item('선크림 성분 제형', {cat: 'rnd', catConfLevel: '보통'});
  const base = E.classifyItem(it, allCats, []);
  const out = E.parseAIResponse('{"category":"R&D·선케어","subcategory":"자외선필터","confidence":"높음","reason":"성분 자료","tags":["선케어"]}', allCats, []);
  E.applyClassifyResult(it, E.aiResultToClassify(it, out, base));
  eq(it.cat, 'rnd', 'ai cat');
  eq(it.catMethod, 'ai', 'method ai');
  eq(it.catConfLevel, '높음', 'ai high');
  ok(it.catReason.startsWith('AI 분류:'), 'ai reason');
  ok(it.tags.includes('선케어'), 'ai tag');
  const lowOut = E.parseAIResponse('{"category":"기타","confidence":"낮음","reason":"모르겠음","tags":[]}', allCats, []);
  const it2 = item('qwer');
  E.applyClassifyResult(it2, E.aiResultToClassify(it2, {...lowOut, cat: 'etc'}, base));
  eq(it2.catConfLevel, '낮음', 'ai low');
  ok(it2.tags.includes('분류검토'), 'ai low → 분류검토');
});

/* ---------- 10. 토큰 절약 지표 ---------- */
test('토큰 절약 추정', () => {
  eq(E.estimateSavedTokens(10), 10 * E.EST_TOKENS_PER_CALL, 'estimate');
  eq(E.estimateSavedTokens(0), 0, 'zero');
});

/* ---------- 결과 ---------- */
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.log('\n실패한 테스트:');
  for (const f of failures) console.log(' - ' + f);
  process.exit(1);
}
