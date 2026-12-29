"""낭독 음성과 본문을 문장 단위로 맞춘다 (강제 정렬).
각 문장을 espeak-ng로 합성해 기준 음성을 만들고, 실제 낭독과 음색 특징(MFCC)을 동적 시간 정렬(DTW)로 비교한다.
필요: ffmpeg, espeak-ng, numpy, scipy, numba"""
import subprocess, os, tempfile, numpy as np
from numba import njit
from scipy.fft import dct
SR, HOP, WIN = 16000, 640, 1024     # 40ms 간격
def pcm(path):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float32) / 32768
def fb(n=26, nfft=WIN):
    m = np.linspace(2595 * np.log10(1 + 80 / 700), 2595 * np.log10(1 + 7000 / 700), n + 2); f = 700 * (10 ** (m / 2595) - 1)
    b = np.floor((nfft + 1) * f / SR).astype(int); F = np.zeros((n, nfft // 2 + 1), np.float32)
    for i in range(n):
        F[i, b[i]:b[i + 1]] = (np.arange(b[i], b[i + 1]) - b[i]) / max(1, b[i + 1] - b[i]); F[i, b[i + 1]:b[i + 2]] = (b[i + 2] - np.arange(b[i + 1], b[i + 2])) / max(1, b[i + 2] - b[i + 1])
    return F
FB, HW = fb(), np.hanning(WIN).astype(np.float32)
def feat(x):
    n = max(1, (len(x) - WIN) // HOP + 1); x = np.pad(x, (0, WIN)); L = np.empty((n, 26), np.float32); e = np.empty(n, np.float32)
    for a in range(0, n, 4000):
        k = np.arange(a, min(n, a + 4000)); fr = x[k[:, None] * HOP + np.arange(WIN)]
        P = np.abs(np.fft.rfft(fr * HW, axis=1)) ** 2; L[k] = np.log(P @ FB.T + 1e-7); e[k] = 10 * np.log10((fr ** 2).mean(1) + 1e-9)
    return L, e
def speech(e):
    """말하는 구간(True). 문장 사이 쉼은 지우고 맞춘 뒤 원래 시각으로 되돌린다."""
    hi, lo = np.percentile(e, 90), np.percentile(e, 5); v = e > max(lo + .3 * (hi - lo), hi - 32)
    k = v.copy()
    for d in (1, 2): k[d:] |= v[:-d]; k[:-d] |= v[d:]
    return k, v
def norm(L):
    c = dct(L, type=2, axis=1, norm='ortho')[:, 1:14]; c = (c - c.mean(0)) / (c.std(0) + 1e-6)
    d = np.zeros_like(c); d[2:-2] = c[4:] - c[:-4]; d /= d.std(0) + 1e-6
    v = np.hstack([c, .5 * d]).astype(np.float32); return v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-6)
@njit(cache=True, fastmath=True)
def dtw(S, A, head, tail, band):
    n, m = len(S), len(A); W = 2 * band + 1; INF = 1e30
    prev = np.full(W + 6, INF, np.float32); cur = np.full(W + 6, INF, np.float32); bp = np.zeros((n, W), np.uint8)
    pen = np.array([.18, 0., .08, .25], np.float32); off = np.zeros(n, np.int64)
    for i in range(n): off[i] = int(i * (m - 1) / max(1, n - 1)) - band
    for i in range(n):
        for w in range(W):
            j = off[i] + w; cur[w] = INF
            if j < 0 or j >= m: continue
            c = 0.
            for q in range(S.shape[1]): c += S[i, q] * A[j, q]
            c = 1. - c; b = INF; k = 0
            if i == 0: b = 0. if j <= head else INF
            else:
                for s in range(4):
                    z = j - s - off[i - 1]
                    if 0 <= z < W and prev[z] + pen[s] < b: b = prev[z] + pen[s]; k = s
            cur[w] = b + c; bp[i, w] = k
        prev[:] = cur
    j = -1; b = INF
    for w in range(W):
        z = off[n - 1] + w
        if m - 1 - tail <= z < m and prev[w] < b: b = prev[w]; j = z
    path = np.zeros(n, np.int64)
    if j < 0: return path - 1, b
    for i in range(n - 1, -1, -1):
        path[i] = j
        if i: j -= bp[i, j - off[i]]
    return path, b / n
def synth(sents, voice, wpm=165):
    X, starts, t = [], [], 0
    with tempfile.TemporaryDirectory() as d:
        for i, s in enumerate(sents):
            f = f'{d}/a.wav'; subprocess.run(['espeak-ng', '-v', voice, '-s', str(wpm), '-w', f, '--stdin'], input=s.encode(), capture_output=True)
            raw = open(f, 'rb').read() if os.path.exists(f) else b''
            x = np.frombuffer(raw[44:len(raw) - (len(raw) % 2)], np.int16).astype(np.float32) / 32768 if len(raw) > 44 else np.zeros(400, np.float32)
            if os.path.exists(f): os.remove(f)
            q = int(len(x) * SR / 22050); x = np.interp(np.arange(q) * 22050 / SR, np.arange(len(x)), x).astype(np.float32)
            starts.append(t); X.append(x); t += len(x)
    return np.concatenate(X), np.array(starts) / HOP
def align(audio, sents, voice, head=75, tail=60, band_s=110):
    """문장별 시작 시각(초), 평균 거리, 문장 시작이 쉼 직후에 놓인 비율"""
    a = pcm(audio); La, ea = feat(a); x, st = synth(sents, voice); Ls, es = feat(x)
    ka, va = speech(ea); ks, _ = speech(es); ia, is_ = np.flatnonzero(ka), np.flatnonzero(ks)
    # 말 속도를 비슷하게 맞춰 경사가 1 근처가 되게 한다
    est = max(1., len(ia) - min(head, 12) * SR / HOP * (head > 5)); r = est / len(is_)
    g = np.minimum((np.arange(int(len(is_) * r)) / r).astype(int), len(is_) - 1)
    S, A = norm(Ls[is_][g]), norm(La[ia]); f = SR / HOP
    p, c = dtw(S, A, int(head * f), int(tail * f), int(min(band_s * f, len(ia))))
    if p[0] < 0: return None, 9, 0
    out = []
    for s in st:
        k = min(np.searchsorted(is_[g], s), len(p) - 1); out.append(ia[p[k]])
    # 가까운 쉼(0.2초 이상)이 끝나는 곳으로 붙인다
    ons = [i for i in range(5, len(va)) if va[i] and not va[i - 5:i].any()]; ons = np.array(ons or [0]); hit = 0; res = []
    for t in out:
        q = ons[np.argmin(abs(ons - t))]
        if abs(q - t) <= 20: hit += 1; t = q
        res.append(max(0, t / f - .08))
    res = np.maximum.accumulate(res)
    return res, float(c), hit / len(out)
