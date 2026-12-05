"""Score a model.json against observation files (exact-match count on values below the cap).
Usage: python -I research/scripts/eval-model.py MODEL.json OBSFILE..."""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves this folder off sys.path
from common import cap, read_observations
m = json.load(open(sys.argv[1], encoding="utf-8"))
ATTR = m['attrs']
tot = hit = 0; off = {}
for r in read_observations(sys.argv[2:]):
        pos, base, H, WS, W, A, B = r['pos'], r['base'], r['H'], r['WS'], r['W'], r['A'], r['B']
        P = m['positions'][pos]
        for k, at in enumerate(ATTR):
            fin = base[k] + r['d'][k]
            c = P['coef'][at]
            x = c['I'] + c['h'] * (H - P['href']) + c['w'] * (WS - H - 2) + c['c'] * (W - P['wref'])
            if B != 'Normal': x += (P.get('body', {}).get(at, {}) or {}).get(B, m['bodyOffsets'][at].get(B, 0)) if P.get('body') else m['bodyOffsets'][at].get(B, 0)
            if A != 'None': x += c['anom'].get(A, 0)
            cp = cap(pos, at, A)
            pr = max(25, min(cp, math.floor(x + 0.5)))
            if fin >= cp and pr >= cp: continue
            tot += 1
            if pr == fin: hit += 1
            else: off[abs(pr - fin)] = off.get(abs(pr - fin), 0) + 1
print(f"{hit}/{tot} exact ({100*hit/tot:.1f}%); misses by size: {dict(sorted(off.items()))}")
