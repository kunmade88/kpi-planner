"""정렬 결과를 앱 데이터에 담는다. 사용: python3 bake_sync.py <data_dir> <classic_results> <story_results>
고전: q=문단별 문장 길이, y=문장 시작 시각(초). 동화: q[쪽]=[문장 길이, 시작 시각 또는 0]"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from split import split
D, RC, RS = sys.argv[1:4]
def dump(o, f): json.dump(o, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
bad = []; tot = [0, 0]
for c in json.load(open(f'{D}/classics/index.json', encoding='utf8')):
    f = f"{D}/classics/{c['id']}.json"; d = json.load(open(f, encoding='utf8')); h = []
    for n, x in enumerate(d['ch']):
        x['q'] = [split(p) for p in x['p']]; x.pop('y', None); k = sum(map(len, x['q'])); r = f"{RC}/{c['id']}.{n}.json"
        if c.get('au') and os.path.exists(r):
            t, cost, hit = json.load(open(r))[:3]
            if t and len(t) == k + 1 and hit > .6: x['y'] = [round(v, 1) for v in t[1:]]; h.append(hit)
            else: bad.append((c['id'], n, cost, hit))
    dump(d, f)
    if c.get('au'): print(c['id'], f"{len(h)}/{len(d['ch'])}장 맞춤", '쉼 일치 평균 %.2f 최저 %.2f' % (sum(h) / max(1, len(h)), min(h or [0])))
for l in json.load(open(f'{D}/index.json', encoding='utf8'))['langs']:
    f = f'{D}/stories/{l}.json'; d = json.load(open(f, encoding='utf8')); a = b = 0
    for k, e in d.items():
        e['q'] = []
        for i, p in enumerate(e['p']):
            s = split(p); y = 0; r = f'{RS}/{l}.{k}.{i}.json'
            if len(s) < 2: e['q'].append([s, [0]]); continue
            if e['a'][i] == '1':
                b += 1
                if os.path.exists(r):
                    t, cost, hit = json.load(open(r))[:3]
                    if t and len(t) == len(s) and all(v - u > .15 for u, v in zip(t, t[1:])): y = [0] + [round(v, 1) for v in t[1:]]; a += 1
            e['q'].append([s, y])
    dump(d, f)
    if b: print(l, f'{a}/{b}쪽', end='  ')
print('\n제외:', bad)
