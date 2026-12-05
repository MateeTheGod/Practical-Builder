"""Fit FINAL = min(99, round(c0 + a*(H-Href) + b*(WS-H) + c*(W-Wref) + body + anomaly)) per position block.
Usage: python -I research/scripts/fit-multi.py FILE [FILE...]   (files with '#POS name' / '#BASE ...' headers,
or a single-position file with only '#BASE' or the PG default)."""
import sys, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves this folder off sys.path
from common import ATTR, read_observations
blocks = {}
for r in read_observations(sys.argv[1:]):
    b = blocks.setdefault(r['pos'], dict(base=r['base'], rows=[]))
    b['base'] = r['base']
    b['rows'].append(r)
def solve(X, y, lam=1e-6):
    n = len(X[0])
    A = [[sum(x[i] * x[j] for x in X) + (lam if i == j else 0) for j in range(n)] for i in range(n)]
    v = [sum(x[i] * yy for x, yy in zip(X, y)) for i in range(n)]
    for c in range(n):
        piv = max(range(c, n), key=lambda r: abs(A[r][c])); A[c], A[piv] = A[piv], A[c]; v[c], v[piv] = v[piv], v[c]
        for r in range(n):
            if r != c and A[c][c]:
                f = A[r][c] / A[c][c]; A[r] = [a - f * cc for a, cc in zip(A[r], A[c])]; v[r] -= f * v[c]
    return [v[i] / A[i][i] if A[i][i] else 0 for i in range(n)]
for pos, blk in blocks.items():
    rows, BASE = blk['rows'], blk['base']
    bodies = sorted({r['B'] for r in rows} - {'Normal'}); anoms = sorted({r['A'] for r in rows} - {'None'})
    H0 = min(r['H'] for r in rows); W0 = min(r['W'] for r in rows)
    names = ['1', f'H-{H0}', 'WS-H', f'W-{W0}'] + bodies + anoms
    def feats(r):
        return [1.0, r['H'] - H0, r['WS'] - r['H'], r['W'] - W0] + [float(r['B'] == b) for b in bodies] + [float(r['A'] == a) for a in anoms]
    print(f"\n===== {pos}: {len(rows)} states; features {names}")
    tot = miss_tot = 0
    for k, at in enumerate(ATTR):
        X, y = [], []
        for r in rows:
            fin = BASE[k] + r['d'][k]
            if fin >= 99: continue
            X.append(feats(r)); y.append(fin)
        if len(X) < 4:
            print(f"{at}: capped/too few ({len(X)})"); continue
        c = solve(X, y)
        miss = []
        for r in rows:
            fin = BASE[k] + r['d'][k]
            pr = min(99, math.floor(sum(a * b for a, b in zip(feats(r), c)) + 0.5))
            if fin >= 99 and pr >= 99: continue
            if fin >= 99 and pr < 99:
                # censored row: only a miss if the model is clearly below the cap
                if pr < 98: miss.append((r['id'], '99', pr))
                continue
            tot += 1
            if pr != fin: miss.append((r['id'], fin, pr))
        miss_tot += len([m for m in miss if m[1] != '99'])
        coefs = " ".join(f"{n}={v:+.2f}" for n, v in zip(names, c) if n != '1')
        print(f"{at}: n={len(X)} {coefs}" + (f"\n    misses {miss}" if miss else ""))
    print(f"--- {pos}: {tot - miss_tot}/{tot} uncapped values reproduced exactly")
