"""Global Storybooks 사이트 HTML -> 앱용 JSON.
사용: python3 -I build_stories.py <html_root> <out_dir>
html_root/<site>/<lang>/<story_id>/index.html 구조를 읽는다."""
import re, os, sys, html, json
root, out = sys.argv[1], sys.argv[2]
AUDIO = 'https://globalstorybooks.net/media/audio/%s/%s/mp3/%s.mp3'
def clean(s):
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = html.unescape(re.sub(r'<[^>]+>', '', s))
    return '\n'.join(filter(None, (re.sub(r'[ \t\r\xa0]+', ' ', x).strip() for x in s.split('\n'))))
def field(h, k):
    m = re.search(r'colophon-heading">%s:</span>(.*?)</h5>' % k, h, re.S)
    return clean(m[1]) if m else ''
base, langs, warn = {}, {}, []
for site in sorted(os.listdir(root)):
    for l in sorted(os.listdir(f'{root}/{site}')):
        d, res = f'{root}/{site}/{l}', {}
        for sid in sorted(x for x in os.listdir(d) if re.fullmatch(r'\d{4}', x)):
            h = open(f'{d}/{sid}/index.html', encoding='utf8').read()
            title = re.search(r'<h1[^>]*>.*?class="def">(.*?)</span>', h, re.S)
            pages = [clean(title[1])]
            parts = re.split(r'<div (?=[^>]*id="(?:text\d+|colophon)")', h)[1:]
            audio = [1 if (AUDIO % (l, sid, '01')) in parts[0] else 0]
            for i, p in enumerate(parts[1:], 2):
                if 'id="colophon"' in p[:60]: break
                m = re.search(r'level\d-txt def">\s*<h3[^>]*>(.*?)</h3>', p, re.S)
                pages.append(clean(m[1]) if m else '')
                if not pages[-1]: warn.append((l, sid, i))
                nn = '%02d' % i
                audio.append(1 if (AUDIO % (l, sid, nn)) in p else 0)
                if '.mp3"' in p and not audio[-1]: warn.append((l, sid, i, 'audio-url'))
                img = f'gsn-imagebank/master/{sid}/{nn}.jpg'
                if img not in p: warn.append((l, sid, i, 'img'))
            e = dict(t=pages[0], p=pages, a=''.join(map(str, audio)))
            if field(h, 'Translated by'): e['tr'] = field(h, 'Translated by')
            if field(h, 'Read by'): e['rd'] = field(h, 'Read by')
            res[sid] = e
            if l == 'en':
                src = re.search(r'Source:</span> <a href="([^"]+)"', h)
                base[sid] = dict(id=sid, n=len(pages), lv=int(re.search(r"\d", field(h, "Level"))[0]),
                    by=field(h, 'Written by'), il=field(h, 'Illustrated by'), src=src and src[1],
                    lic=re.search(r'licenses/([a-z-]+/[\d.]+)', h)[1])
        old = langs.get(l)
        score = lambda r: (sum(e['a'].count('1') for e in r.values()), len(r))
        if not old or score(res) > score(old): langs[l] = res
langs = {l: r for l, r in langs.items() if len(r) >= 5}
os.makedirs(out + '/stories', exist_ok=True)
summary = {}
for l, r in langs.items():
    for sid, e in r.items():
        if len(e['p']) != base[sid]['n']: warn.append((l, sid, 'pagecount', len(e['p']), base[sid]['n']))
    json.dump(r, open(f'{out}/stories/{l}.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    summary[l] = [len(r), sum(e['a'].count('1') for e in r.values())]
json.dump(dict(stories=sorted(base.values(), key=lambda b: (b['lv'], b['n'])), langs=summary),
          open(out + '/index.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(summary); print(len(warn), 'warnings', warn[:40])
