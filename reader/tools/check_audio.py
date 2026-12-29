"""음성 파일이 실제로 있는지 확인하고, 없는 쪽은 a 값을 0으로 고친다. 사용: python3 check_audio.py <data_dir>
편마다 두 쪽만 먼저 보고, 빠진 것이 있으면 그 편 전체를 확인한다."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
D = sys.argv[1]; idx = json.load(open(f'{D}/index.json', encoding='utf8'))
def ok(x):
    for _ in range(2):
        c = subprocess.run(['curl', '-sI', '-m', '25', '-o', '/dev/null', '-w', '%{http_code}', 'https://globalstorybooks.net/media/audio/%s/%s/mp3/%02d.mp3' % x], capture_output=True, text=True).stdout
        if c in ('200', '404'): return c == '200'
    raise SystemExit(f'확인 실패 {x} {c}')
S = {l: json.load(open(f'{D}/stories/{l}.json', encoding='utf8')) for l in idx['langs']}
with ThreadPoolExecutor(8) as p:
    q = [(l, k, i) for l, s in S.items() for k, e in s.items() if '1' in e['a'] for i in (2, len(e['p']))]
    bad = {x[:2] for x, r in zip(q, p.map(ok, q)) if not r}
    q = [(l, k, i + 1) for l, k in sorted(bad) for i, c in enumerate(S[l][k]['a']) if c == '1']
    for (l, k, i), r in zip(q, p.map(ok, q)):
        if not r: a = S[l][k]['a']; S[l][k]['a'] = a[:i - 1] + '0' + a[i:]
for l, k in sorted(bad): print(l, k, S[l][k]['a'])
for l in {l for l, _ in bad}: json.dump(S[l], open(f'{D}/stories/{l}.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
for l, s in S.items(): idx['langs'][l] = [len(s), sum(e['a'].count('1') for e in s.values())]
json.dump(idx, open(f'{D}/index.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print({l: v for l, v in idx['langs'].items() if v[1]})
