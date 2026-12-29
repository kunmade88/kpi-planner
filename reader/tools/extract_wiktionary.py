"""영어 위키낱말사전 추출본(stdin, jsonl)에서 필요한 언어와 항목만 남긴다. 사용: gunzip -c raw-wiktextract-data.jsonl.gz | python3 extract_wiktionary.py en.jsonl"""
import sys,json
L=set('ko en ja zh yue es fr de it pt ar fa tr uk pl nb no tl sw bn ur pa so am vi hi ru nl sv da el hu ro ca eo my ti'.split())
o=open(sys.argv[1],'w')
for l in sys.stdin:
    try:j=json.loads(l)
    except Exception: continue
    c=j.get('lang_code')
    if c not in L or 'word' not in j: continue
    g=[];f=[]
    for s in j.get('senses',[]):
        for x in s.get('form_of',[])+s.get('alt_of',[]):
            f.append(x.get('word'))
        if s.get('glosses') and not s.get('form_of'): g.append((s['glosses'][-1],1 if set(s.get('tags',[]))&{'obsolete','archaic','rare','dated','slang','vulgar','derogatory'} else 0))
    ko=[]
    if c=='en':
        T=list(j.get('translations',[]))
        for s in j.get('senses',[]): T+=s.get('translations',[])
        ko=[(t.get('sense','') ,t['word']) for t in T if (t.get('code') or t.get('lang_code'))=='ko' and t.get('word')]
    o.write(json.dumps([c,j['word'],j.get('pos'),g[:6],f[:2],ko[:14]],ensure_ascii=False)+'\n')
