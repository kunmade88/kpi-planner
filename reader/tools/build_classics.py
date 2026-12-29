"""Standard Ebooks(CC0) 저장소 -> 앱용 JSON.
사용: python3 -I build_classics.py <src_root> <out_dir>   (src_root/<폴더>/src/epub/...)"""
import re, sys, json, html
from html.parser import HTMLParser
root, out = sys.argv[1], sys.argv[2]
BOOKS = [
 ('alice', 'se-lewis-carroll_alices-adventures-in-wonderland_john-tenniel', "Alice’s Adventures in Wonderland", '이상한 나라의 앨리스', 'Lewis Carroll', 2),
 ('oz', 'se-l-frank-baum_the-wonderful-wizard-of-oz', 'The Wonderful Wizard of Oz', '오즈의 마법사', 'L. Frank Baum', 1),
 ('time-machine', 'se-h-g-wells_the-time-machine', 'The Time Machine', '타임머신', 'H. G. Wells', 3),
 ('sherlock', 'se-arthur-conan-doyle_the-adventures-of-sherlock-holmes', 'The Adventures of Sherlock Holmes', '셜록 홈즈의 모험', 'Arthur Conan Doyle', 3),
 ('gatsby', 'se-f-scott-fitzgerald_the-great-gatsby', 'The Great Gatsby', '위대한 개츠비', 'F. Scott Fitzgerald', 3),
]
BLOCK = {'p', 'h2', 'h3', 'h4', 'li', 'td', 'header', 'blockquote', 'section', 'figure', 'hgroup'}
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.b = []; s.cur = ''; s.skip = 0; s.body = False
    def flush(s):
        t = re.sub(r'[ \t\r\n]+', ' ', s.cur).replace('\u2060', '').strip()
        if t: s.b.append(t)
        s.cur = ''
    def handle_starttag(s, t, a):
        if t == 'body': s.body = True
        if t in ('figure', 'hgroup') or (t == 'a' and 'noteref' in str(dict(a).get('epub:type'))): s.skip += 1; s.tag = t
        if t in BLOCK and t != 'a': s.flush()
        if t == 'br': s.cur += ' '
    def handle_endtag(s, t):
        if s.skip and t == s.tag: s.skip -= 1
        if t in BLOCK: s.flush()
    def handle_data(s, d):
        if s.body and not s.skip: s.cur += d
index = []
for bid, d, title, ko, by, lv in BOOKS:
    e = f'{root}/{d}/src/epub/'
    opf = open(e + 'content.opf', encoding='utf8').read()
    man = {}
    for it in re.findall(r'<item [^>]+>', opf):
        man[re.search(r'\bid="([^"]+)', it)[1]] = re.search(r'href="([^"]+)', it)[1]
    ch = []
    for ref in re.findall(r'<itemref idref="([^"]+)"', opf):
        x = open(e + man[ref], encoding='utf8').read()
        if not re.search(r'<(section|article)[^>]*epub:type="[^"]*(chapter|short-story|introduction|epilogue)', x): continue
        p = P(); p.feed(x); p.flush()
        t = html.unescape(re.search(r'<title>(.*?)</title>', x)[1])
        b = p.b
        while b and (b[0] == t or re.fullmatch(r'[IVXLC]+|Epilogue|Introduction', b[0])): b = b[1:]
        ch.append(dict(t=t, p=b))
    if bid == 'time-machine':  # LibriVox 녹음은 12장에 에필로그까지 이어 읽는다
        ep = ch.pop(); ch[-1]['p'] += ['Epilogue'] + ep['p']
    json.dump(dict(ch=ch), open(f'{out}/classics/{bid}.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    w = sum(len(q.split()) for c in ch for q in c['p'])
    index.append(dict(id=bid, l='en', src='Standard Ebooks (CC0)', t=title, ko=ko, by=by, lv=lv, ch=[c['t'] for c in ch], w=w))
    print(bid, len(ch), w, [(c['t'], c['p'][0][:50]) for c in ch][:3], ch[-1]['t'])

# --- 영어 외 원문: Project Gutenberg 본문(머리말·라이선스 문구를 뺀 퍼블릭 도메인 원문) ---
def gut(folder, enc):
    import glob
    f = [x for x in glob.glob(f'{root}/{folder}/*.txt')][0]
    t = open(f, encoding=enc).read().replace('\r', '')
    t = t[re.search(r'\*\*\* ?START OF.*?\*\*\*', t, re.S).end():]
    return t[:re.search(r'\*\*\* ?END OF|End of (the )?Project Gutenberg', t).start()]
def paras(t, sep=' '):
    r = [sep.join(x.strip() for x in q.split('\n') if x.strip()) for q in re.split(r'\n\s*\n', t)]
    r = [re.sub(r'\[Illustra[^\]]*\]|\[\d+\]', '', x).replace('_', '').replace('--', '—').strip() for x in r]
    return [x for x in r if x and not re.fullmatch(r'[\s*—.\-]+', x)]
def chapters(t, pat, titled):
    k = list(re.finditer(pat, t, re.M)); r = []
    for i, m in enumerate(k):
        b = paras(t[m.end():k[i + 1].start() if i + 1 < len(k) else None])
        no = m[1]
        r.append(dict(t=no + (': ' + b[0] if titled else ''), p=b[1:] if titled else b))
    return r
def add(bid, l, title, ko, by, lv, ch):
    json.dump(dict(ch=ch), open(f'{out}/classics/{bid}.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    index.append(dict(id=bid, l=l, src='Project Gutenberg', t=title, ko=ko, by=by, lv=lv, ch=[c['t'] for c in ch]))
    print(bid, len(ch), sum(len(q) for c in ch for q in c['p']), ch[0]['t'], '|', ch[0]['p'][0][:60], '|', ch[-1]['t'], '|', ch[-1]['p'][-1][-80:])
add('verwandlung', 'de', 'Die Verwandlung', '변신', 'Franz Kafka', 3, chapters(gut('gt-Die-Verwandlung_22367', 'latin1').replace('\xad', ''), r'^(I{1,3})\.$', False))
t = gut('gt-Candide_4650', 'latin1')
t = re.sub(r'\n\s*\n *\[\d+\] .*?(?=\n\s*\n)', '\n', t, flags=re.S)  # 편집자 각주 제외
add('candide', 'fr', 'Candide', '캉디드', 'Voltaire', 3, chapters(t, r'^ *CHAPITRE ([IVXL]+)(?:\[1\])?\.?$', True))
t = gut('gt-Le-avventure-di-Pinocchio-Storia-di-un-burattino_52484', 'utf8')
add('pinocchio', 'it', 'Le avventure di Pinocchio', '피노키오의 모험', 'Carlo Collodi', 2, chapters(t[:t.find('INDICE') if 'INDICE' in t else None], r'^([IVXL]+)\.$', True))
add('marianela', 'es', 'Marianela', '마리아넬라', 'Benito Pérez Galdós', 3, chapters(gut('gt-Marianela_17340', 'latin1'), r'^-([IVXL]+)-$', True))
t = gut('gt----_1982', 'utf8'); t = t[t.find('芥川龍之介') + 5:]
q = []
for x in t.split('\n'):
    if x.startswith('\u3000') or not q: q.append(x.strip())
    else: q[-1] += x.strip()
q = [x.replace('\u3000', '') for x in q if x.strip()]
add('rashomon', 'ja', '羅生門', '라쇼몬', '芥川龍之介 (아쿠타가와 류노스케)', 3, [dict(t='羅生門', p=q)])
# 후대 편집자 주석(【注釋】 이하)은 제외하고 본문만 쓴다
t = gut('gt---_27166', 'utf8'); t = t[t.find('\n 孔乙己') + 5:t.find('\n 藥')]
t = t[:re.search(r'一九一九年三月|【|\[注|〔', t).start()] if re.search(r'一九一九年三月|【|\[注|〔', t) else t
q = []
import unicodedata
for x in re.split(r'\n\s*\n', t):
    x = re.sub(r'[\u3040-\u30ff]', '', x).strip()
    if not x: continue
    if q and len(q[-1][1]) >= 34: q[-1] = (q[-1][0] + x, x)
    else: q.append((x, x))
add('kongyiji', 'zh', '孔乙己', '공을기', '魯迅 (루쉰)', 3, [dict(t='孔乙己', p=[a for a, _ in q])])
json.dump(index, open(f'{out}/classics/index.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
