"""Additive lookup-table model built straight from the one-input sweeps (no fitting):
FINAL = min(cap, base + dH[height] + dS[wingspan-height] + dW[weight] + dB[body] + dA[anomaly])
where each d-table is the integer change the game showed when only that input moved away from the base build.
Usage: python -I research/scripts/table-model.py SWEEPS.txt [TEST OBSFILES...]  -> scores the test files."""
import sys, math, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves this folder off sys.path
from common import ATTR, BASE, HREF, WREF, cap, read_sweeps, read_observations
T = {p: dict(h={}, s={}, w={}, b={}, a={}) for p in BASE}
for r in read_sweeps(sys.argv[1]):
    pos, H, WS, W, A, B, fin = r['pos'], r['H'], r['WS'], r['W'], r['A'], r['B'], r['v']
    d = [f - b for f, b in zip(fin, BASE[pos])]
    t = T[pos]
    isH, isS, isW = WS - H == 2, H == HREF[pos], W == WREF[pos]
    if A == "None" and B == "Normal" and isW and isS: t['s'][WS - H] = (d, fin)
    if A == "None" and B == "Normal" and isW and WS - H == 2: t['h'][H] = (d, fin)
    if A == "None" and B == "Normal" and isS and WS - H == 2: t['w'][W] = (d, fin)
    if A == "None" and isS and isW and WS - H == 2 and B != "Normal": t['b'][B] = (d, fin)
    if B == "Normal" and isS and isW and WS - H == 2 and A != "None": t['a'][A] = (d, fin)
for p in T:
    z = ([0] * 22, BASE[p]); T[p]['h'].setdefault(HREF[p], z); T[p]['s'].setdefault(2, z); T[p]['w'].setdefault(WREF[p], z)
def predict(pos, H, WS, W, A, B):
    t = T[pos]; out = []; capped_in = []
    parts = [t['h'].get(H), t['s'].get(WS - H), t['w'].get(W)]
    if B != "Normal": parts.append(t['b'].get(B))
    if A != "None": parts.append(t['a'].get(A))
    if any(x is None for x in parts): return None
    for k, at in enumerate(ATTR):
        cp = cap(pos, at, A)
        unsure = any(x[1][k] >= 99 for x in parts)   # a table entry itself sat at the cap
        v = BASE[pos][k] + sum(x[0][k] for x in parts)
        out.append((min(cp, max(25, v)), unsure))
    return out
if len(sys.argv) > 2:
    tot = hit = skipped = 0; off = {}; miss_rows = {}
    for r in read_observations(sys.argv[2:]):
        pr = predict(r['pos'], r['H'], r['WS'], r['W'], r['A'], r['B'])
        if pr is None: skipped += 1; continue
        for k in range(22):
            fin = r['base'][k] + r['d'][k]; v, unsure = pr[k]
            if unsure or (fin >= 99 and v >= 99): continue
            tot += 1
            if v == fin: hit += 1
            else:
                off[v - fin] = off.get(v - fin, 0) + 1
                miss_rows.setdefault(ATTR[k], 0); miss_rows[ATTR[k]] += 1
    print(f"table model: {hit}/{tot} exact ({100*hit/tot:.1f}%), errors (pred-shown): {dict(sorted(off.items()))}; rows skipped (input outside sweeps): {skipped}")
    print("misses by attribute:", dict(sorted(miss_rows.items(), key=lambda x: -x[1])))
