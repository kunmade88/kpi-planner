"""문장 나누기. 결과를 데이터에 담아 앱과 분석이 항상 같은 경계를 쓰게 한다."""
import re
ABBR = re.compile(r"(?:\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt|Col|Rev|Hon|Jr|Sr|vs|etc|No|M|MM|Mme|Mlle|Sr|Sra|Srta|D|Da|Ud|Uds|Vd|Hr|Fr|z\.B|d\.h|sig|dott)|\b[A-ZÀ-Þ])\.$")
END = re.compile(r'[.!?…。！？؟۔।။።]+["”’»«“)\]」』\']*(?=\s|$|[^\x00-\u2fff])|\n')
def split(t):
    """문단 -> 문장 길이 목록(뒤 공백 포함, 합 = 문단 길이)"""
    out, a = [], 0
    for m in END.finditer(t):
        e = m.end()
        while e < len(t) and t[e].isspace(): e += 1
        s, rest = t[a:e], t[e:]
        if ABBR.search(t[a:m.end()]): continue
        if rest and re.match(r'[a-zà-ÿ]', rest.lstrip('"“”‘’«»—– ')) : continue  # 인용 뒤 소문자로 이어지는 문장
        if len(s.strip()) < 4 and rest and '\n' not in m[0]: continue
        if e > a: out.append(e - a); a = e
    if a < len(t): out.append(len(t) - a)
    return out
