"""책에 나오는 단어의 한국어 뜻 사전. 사용: python3 build_dict.py <vocab.json> <en.jsonl> <ko-extract.jsonl.gz> <data_dir>
en.jsonl: 영어 위키낱말사전 추출본에서 [언어, 단어, 품사, 뜻, 원형, 한국어 번역]만 남긴 것. 출처: kaikki.org (CC BY-SA 4.0)
결과: 단어 -> [한국어 뜻, 영어 뜻, 원형]"""
import sys, json, gzip, re, os
from collections import defaultdict
from opencc import OpenCC  # 간체 -> 번체 (표제어가 번체로 정리되어 있다)
T = OpenCC('s2t').convert
vocab = json.load(open(sys.argv[1])); D = sys.argv[4]
POS = {'noun': '명', 'verb': '동', 'adj': '형', 'adv': '부', 'pron': '대', 'prep': '전', 'conj': '접', 'intj': '감', 'det': '한정', 'name': '고유', 'num': '수', 'particle': '조사', 'article': '관사', 'phrase': '구', 'proverb': '속담'}
WL = {'nb': ['nb', 'no'], 'yue': ['yue', 'zh']}
want = {l: {x for w in v for x in (w, w.lower(), re.sub(r"[’']s$", '', w.lower()), w.replace('’', "'"), w.replace('’', "'").lower(), w.capitalize())} for l, v in vocab.items()}
BAD = re.compile('똥치|창녀|갈보|화냥|매춘|씹|좆|보지|자지|섹스|성교|개새끼|병신')
# 기초 기능어는 사전 뜻풀이가 어색해 직접 적는다
BASIC = {'the': '[관사] 그 (이미 아는 것을 가리킴)', 'a': '[관사] 하나의, 어떤', 'an': '[관사] 하나의, 어떤', 'be': '[동] ~이다, 있다', 'have': '[동] 가지다 / [조동] ~해 왔다', 'do': '[동] 하다', 'will': '[조동] ~할 것이다 / [명] 의지', 'would': '[조동] ~하곤 했다, ~할 텐데', 'can': '[조동] ~할 수 있다', 'could': '[조동] ~할 수 있었다', 'should': '[조동] ~해야 한다', 'shall': '[조동] ~할 것이다', 'may': '[조동] ~일지도 모른다, ~해도 된다', 'might': '[조동] ~일지도 모른다 / [명] 힘', 'must': '[조동] ~해야 한다, ~임이 틀림없다', 'to': '[전] ~로, ~에게 / ~하기, ~하려고', 'of': '[전] ~의', 'in': '[전] ~ 안에', 'on': '[전] ~ 위에', 'at': '[전] ~에', 'by': '[전] ~ 옆에, ~에 의해', 'with': '[전] ~와 함께, ~을 가지고', 'for': '[전] ~을 위해, ~ 동안', 'from': '[전] ~에서, ~로부터', 'and': '[접] 그리고', 'or': '[접] 또는', 'but': '[접] 그러나', 'that': '[대] 그것, 저것 / [접] ~라는 것', 'this': '[대] 이것', 'it': '[대] 그것', 'he': '[대] 그', 'she': '[대] 그녀', 'they': '[대] 그들', 'his': '그의', 'her': '그녀의, 그녀를', 'its': '그것의', 'their': '그들의', 'my': '나의', 'your': '너의, 당신의', 'our': '우리의', 'him': '그를, 그에게', 'them': '그들을, 그들에게', 'me': '나를, 나에게', 'us': '우리를', 'as': '~처럼, ~할 때, ~이므로', 'if': '[접] 만약 ~라면', 'when': '언제, ~할 때', 'so': '그래서, 아주', 'not': '[부] ~ 아니다', 'there': '[부] 거기에 / (there is) ~이 있다', 'all': '모든, 모두', 'up': '[부] 위로', 'out': '[부] 밖으로', 'which': '어느 것, ~하는 (것)', 'who': '누구, ~하는 (사람)', 'what': '무엇'}
def jforms(w):  # 일본어 활용 어간 -> 사전형 후보
    M = {'っ': 'るうつ', 'い': 'くうぐ', 'り': 'る', 'し': 'す', 'き': 'く', 'み': 'む', 'び': 'ぶ', 'ち': 'つ', 'ぎ': 'ぐ', 'ん': 'むぶぬ', 'ら': 'る', 'さ': 'す', 'か': 'く', 'わ': 'う', 'ま': 'む', 'た': 'つ', 'が': 'ぐ', 'く': 'い', 'え': 'う', 'け': 'く', 'せ': 'す', 'れ': 'る', 'め': 'む', 'べ': 'ぶ', 'て': 'つ'}
    return [w + 'る', w + 'い'] + [w[:-1] + x for x in M.get(w[-1:], '')] if len(w) > 1 else []
back = defaultdict(list)
want['zh'] |= {T(w) for w in vocab['zh']}
for w in vocab.get('ja', {}): want['ja'].update(jforms(w))
for l in vocab:
    for c in WL.get(l, [l]): back[c].append(l)
hangul = re.compile('[가-힣]')
E, need = {l: defaultdict(list) for l in vocab}, defaultdict(set)
def scan(cond):
    for line in open(sys.argv[2], encoding='utf8'):
        c, w, pos, g, f, ko = json.loads(line); f = [x.split(' /')[0] for x in f if x]
        for l in back.get(c, ()):
            if cond(l, w): E[l][w].append((pos, g, f, ko))
        if c == 'en' and ko and first: en_ko[w].append((pos, ko))
en_ko, first = defaultdict(list), True
scan(lambda l, w: w in want[l])
first = False
for l in vocab:
    for w, es in E[l].items():
        for e in es: need[l].update(x for x in e[2] if x and x not in want[l])
scan(lambda l, w: w in need[l])
KO = defaultdict(dict)
for line in gzip.open(sys.argv[3], 'rt', encoding='utf8'):
    j = json.loads(line); w = j.get('word'); g = [s['glosses'][0] for s in j.get('senses', []) if s.get('glosses')]
    g = [re.sub(r'\s*\((►|부록)[^)]*\)|\s*►.*', '', re.sub(r'\s+', ' ', x)).strip(' .,') for x in g if hangul.search(x) and len(x) < 60]
    if w and g: KO[j.get('lang_code')].setdefault(w, []).append((j.get('pos'), g[:3]))
def en2ko(w, pos=None, n=5):
    out = []
    for p, ko in en_ko.get(w, []):
        if pos and p != pos: continue
        seen, got = {}, []
        for sense, k in ko:
            if seen.get(sense, 0) < 2 and hangul.search(k) and k not in got: got.append(k); seen[sense] = seen.get(sense, 0) + 1
        if got: out.append((p, got[:n]))
    return out
def fmt(o):
    m = {}
    for p, g in o:
        for x in g:
            if x and not BAD.search(x) and x not in m.setdefault(p, []): m[p].append(x)
    return ' / '.join((f'[{POS[p]}] ' if p in POS else '') + ', '.join(g[:5]) for p, g in list((k, v) for k, v in m.items() if v)[:3])
def own(l, w):
    if l == 'en' and w.lower() in BASIC: return BASIC[w.lower()], ''
    es = E[l].get(w, []); en = []
    for p, g, f, k in es: en += [x[0] for x in sorted(g, key=lambda x: x[1])][:2]
    if l == 'en': ko = en2ko(w) or KO['en'].get(w, [])
    else:
        ko = [x for c in WL.get(l, [l]) for x in KO[c].get(w, [])]
        if not ko:
            for p, g, f, k in es:  # 짧은 영어 뜻을 거쳐 한국어로
                got = []
                for x in sorted(g, key=lambda x: x[1])[:3]:
                    for y in re.split(r'[,;]', re.sub(r'\([^)]*\)', '', x[0])):
                        y = re.sub(r'^(to|a|an|the) ', '', y.strip()).strip(' .')
                        for z in en2ko(y, p, 2): got += [q for q in z[1] if q not in got]
                if got: ko.append((p, got[:3]))
    return fmt(ko), '; '.join(dict.fromkeys(x for x in en if len(x) < 90))[:120] if l != 'en' or not ko else ''
os.makedirs(D + '/dict', exist_ok=True)
for l, v in vocab.items():
    if l == 'ko': continue
    d, hitn, hitk, tot = {}, 0, 0, 0
    for w0, n in v.items():
        tot += n; r = None
        if l != 'de' and w0 != w0.lower() and w0.lower() in v: hitn += n; hitk += n; continue  # 소문자 항목을 같이 쓴다
        for w in dict.fromkeys([w0, w0.lower(), w0.replace('’', "'"), w0.replace('’', "'").lower(), re.sub(r"[’']s$", '', w0), re.sub(r"[’']s$", '', w0.lower()), w0.capitalize()] + ([T(w0)] if l == 'zh' else [])):
            ko, en = own(l, w); base = next((f for e in E[l].get(w, []) for f in e[2] if f and f != w), '')
            if l == 'ja' and not (ko or en or base): base = next((f for f in jforms(w) if any(e[0] in ('verb', 'adj') for e in E[l].get(f, []))), '')
            if l == 'en' and w.lower() in BASIC: base = ''
            if base:
                bk, be = own(l, base)
                if not bk:
                    b2 = next((f for e in E[l].get(base, []) for f in e[2] if f and f != base), '')
                    if b2 and own(l, b2)[0]: base = b2; bk, be = own(l, b2)
                if ko:  # 단어 자체의 뜻을 먼저
                    if bk and bk != ko: ko += f' / ({base}) {bk}'
                    base = ''
                else: ko = ko or bk
                en = en or be
            if (ko or en) and (not r or (ko and not r[0])): r = [ko[:160], en, base]
            if r and r[0]: break
        if r:
            hitn += n; hitk += n * bool(r[0]); k = w0.lower() if w0.lower() in v and w0 != w0.lower() else w0
            if k not in d or (r[0] and not d[k][0]): d[k] = [r[0], '', r[2]] if r[0] and r[2] else r[:1] if r[0] else r
    json.dump(d, open(f'{D}/dict/{l}.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print(l, len(v), '뜻 있음 %.0f%%' % (100 * hitn / tot), '한국어 %.0f%%' % (100 * hitk / tot), os.path.getsize(f'{D}/dict/{l}.json') // 1024, 'KB')
