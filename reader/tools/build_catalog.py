"""영어 원서, 오디오북, 구텐베르크 목록을 만든다. 사용: python3 -I build_catalog.py <작업 폴더> <data_dir>
작업 폴더: ok2.json(서지), audio.json(낭독 짝), toc/(차례), lv2.json(LibriVox 목록), pg.csv(구텐베르크 목록)
한국에서 보호기간이 끝난 책만 싣는다: 저자와 번역자가 모두 1962년 이전에 사망한 것이 확인된 책."""
import json, re, sys, os, csv, html, shutil
S, D = sys.argv[1], sys.argv[2]
csv.field_size_limit(10**9)
here = os.path.dirname(os.path.abspath(__file__))
KO = dict(x.rstrip('\n').split('|') for x in open(here + '/ko_titles.txt', encoding='utf8') if '|' in x)
GK = {'Fiction': '소설', 'Shorts': '단편', 'Mystery': '추리', 'Adventure': '모험', 'Nonfiction': '교양', 'Drama': '희곡', 'Science Fiction': 'SF', 'Philosophy': '철학', 'Children’s': '어린이', 'Poetry': '시', 'Comedy': '희극', 'Fantasy': '판타지', 'Satire': '풍자', 'Spirituality': '종교·영성', 'Autobiography': '자서전', 'Horror': '공포', 'Memoir': '회고록', 'Travel': '여행', 'Biography': '전기'}
HAVE = {'lewis-carroll_alices-adventures-in-wonderland_john-tenniel', 'l-frank-baum_the-wonderful-wizard-of-oz', 'h-g-wells_the-time-machine', 'arthur-conan-doyle_the-adventures-of-sherlock-holmes', 'f-scott-fitzgerald_the-great-gatsby'}
def dump(p, o):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(o, open(p, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
A = json.load(open(S + '/audio.json')); G = list(GK); out = []; big = 0; seen = set()
shutil.rmtree(D + '/se', ignore_errors=True)
for b in json.load(open(S + '/ok2.json')):
    if b['id'] in HAVE or not b['f']: continue
    if b['w'] / len(b['f']) > 40000 or b['g'] == ['Poetry'] and len(b['f']) == 1: big += 1; continue  # 한 장이 너무 길어 리더기에서 느리다
    toc = open(f"{S}/toc/{b['id']}", encoding='utf8').read(); T = {}
    for f, t in re.findall(r'<a href="text/([^"#]+)[^"]*"[^>]*>(.*?)</a>', toc, re.S):
        T.setdefault(f, re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', '', t))).replace('\u2060', '').strip())
    r = dict(f=[x[:-6] for x in b['f']], t=[T.get(x, x[:-6]) for x in b['f']])
    a = A.get(b['id'])
    if a: r.update(u=[re.sub(r'^https?://(www\.)?archive\.org', 'https://archive.org', x) for x in a['u']], d=a['d'], rd=', '.join(a['rd'][:4]) + (' 외' if len(a['rd']) > 4 else ''))
    dump(f"{D}/se/b/{b['id']}.json", r)
    ko = KO.get(b['t'], ''); seen.add(b['t']) if ko else 0
    out.append([b['id'], b['t'], ', '.join(b['by'][:2]), round(b['e']), max(1, round(b['w'] / 1000)), len(b['f']), [G.index(g) for g in b['g'] if g in GK], ko, 1 if a else 0, b['ab'][:220]])
out.sort(key=lambda x: (not x[7], not x[8], G.index('Children’s') not in x[6], -x[3]))
dump(D + '/se/index.json', dict(g=[GK[g] for g in G], b=out))
print('원서', len(out), '낭독', sum(x[8] for x in out), '너무 김', big, '한국어 제목', sum(bool(x[7]) for x in out), '없는 제목', [k for k in KO if k not in seen])
L = {'English': 'en', 'German': 'de', 'Spanish': 'es', 'French': 'fr', 'Dutch': 'nl', 'Portuguese': 'pt', 'Italian': 'it', 'Russian': 'ru', 'Japanese': 'ja', 'Polish': 'pl', 'Greek': 'el', 'Chinese': 'zh', 'Swedish': 'sv', 'Catalan': 'ca', 'Danish': 'da', 'Esperanto': 'eo', 'Ukrainian': 'uk', 'Arabic': 'ar', 'Tagalog': 'tl', 'Korean': 'ko', 'Hungarian': 'hu', 'Romanian': 'ro', 'Turkish': 'tr'}
C = {}
for x in json.load(open(S + '/lv2.json')):
    m = re.search(r'archive\.org/(?:compress|download)/([^/]+)', x.get('url_zip_file') or ''); l = L.get(x['language'])
    if not m or not l: continue
    by = ', '.join(html.unescape((a['first_name'] + ' ' + a['last_name']).strip()) for a in x['authors'][:2])
    C.setdefault(l, []).append([html.unescape(x['title']).strip(), by, int(x['num_sections'] or 0), round(int(x['totaltimesecs'] or 0) / 60), m[1]])
shutil.rmtree(D + '/lv', ignore_errors=True); shutil.rmtree(D + '/pg', ignore_errors=True)
for l, a in C.items(): a.sort(key=lambda x: x[0].lower()); dump(f'{D}/lv/{l}.json', a)
Q = {}
for r in csv.DictReader(open(S + '/pg.csv', encoding='utf8')):
    l = {'no': 'nb'}.get(r['Language'], r['Language'])
    if r['Type'] != 'Text' or l == 'en' or l not in 'ko ja zh es fr de it pt ar fa tr uk pl nb tl ru nl sv da el hu ro ca eo'.split(): continue
    by = '; '.join(re.sub(r',\s*(\d|\?|active).*$', '', a) for a in r['Authors'].split('; ')[:1])
    Q.setdefault(l, []).append([int(r['Text#']), re.sub(r'\s+', ' ', r['Title']), by])
for l, a in Q.items(): a.sort(key=lambda x: x[1].lower()); dump(f'{D}/pg/{l}.json', a)
dump(D + '/catalog.json', dict(lv={l: len(a) for l, a in C.items()}, pg={l: len(a) for l, a in Q.items()}, se=len(out), sa=sum(x[8] for x in out)))
print({l: len(a) for l, a in C.items()}, {l: len(a) for l, a in Q.items()})
