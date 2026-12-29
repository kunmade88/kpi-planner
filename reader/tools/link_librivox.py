"""고전 index.json에 LibriVox 장별 음성을 연결한다. 사용: python3 link_librivox.py <data_dir>  (build_classics.py 다음에 실행)
장 수가 다르면 중단하고, 장별 읽기 속도(글자/초)가 책 평균에서 크게 벗어나면 경고한다."""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
PICK = {'alice': 900, 'oz': 332, 'time-machine': 5630, 'sherlock': 4469, 'gatsby': 16113, 'verwandlung': 2689, 'candide': 1870, 'pinocchio': 547, 'marianela': 16285}
D = sys.argv[1]; P = f'{D}/classics/index.json'; idx = json.load(open(P, encoding='utf8'))
def curl(*a): return subprocess.run(['curl', '-s', '-m', '50', *a], capture_output=True, text=True).stdout
def get(i): return json.loads(curl(f'https://librivox.org/api/feed/audiobooks/?id={i}&extended=1&format=json'))['books'][0]
with ThreadPoolExecutor(5) as p: B = dict(zip(PICK, p.map(get, PICK.values())))
for c in idx:
    if c['id'] not in B: continue
    b = B[c['id']]; s = sorted(b['sections'], key=lambda x: int(x['section_number']))
    ch = json.load(open(f"{D}/classics/{c['id']}.json", encoding='utf8'))['ch']
    assert len(s) == len(ch), (c['id'], len(s), len(ch))
    c['au'] = [x['listen_url'].replace('http://', 'https://').replace('//www.archive.org', '//archive.org') for x in s]
    c['rd'] = s[0]['readers'][0]['display_name'].split(' (')[0]; c['lv_url'] = b['url_librivox']
    r = [sum(map(len, h['p'])) / float(x['playtime']) for h, x in zip(ch, s)]; m = sorted(r)[len(r) // 2]
    print(c['id'], c['rd'], c['au'][0], round(m, 1), '이상:', [(i + 1, round(v, 1)) for i, v in enumerate(r) if not .75 < v / m < 1.3])
    if c['id'] in ('sherlock',): print([x['title'] for x in s], c['ch'])
U = [u for c in idx for u in c.get('au', [])]
with ThreadPoolExecutor(6) as p: R = list(p.map(lambda u: curl('-I', '-o', '/dev/null', '-w', '%{http_code}', u), U))
print(len(U), '주소 확인, 이상:', [(u, r) for u, r in zip(U, R) if r not in ('200', '302')][:10])
json.dump(idx, open(P, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
