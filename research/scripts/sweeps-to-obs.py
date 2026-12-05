"""Convert research/data/sweeps.txt (FINAL values) into the #POS/#BASE delta format the fit scripts read.
Usage: python -I research/scripts/sweeps-to-obs.py IN OUT"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves this folder off sys.path
from common import BASE, read_sweeps
rows = {p: [] for p in BASE}
for r in read_sweeps(sys.argv[1]):
    d = [f - bb for f, bb in zip(r['v'], BASE[r['pos']])]
    rows[r['pos']].append(f"{r['id']} {r['H']} {r['WS']} {r['W']} {r['A']} {r['B']} " + " ".join(str(x) for x in d))
with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as f:
    f.write("# Converted from research/data/sweeps.txt (live game sweeps). Deltas vs each position's base.\n")
    for pos, rr in rows.items():
        f.write(f"#POS {pos}\n#BASE " + " ".join(map(str, BASE[pos])) + "\n")
        f.write("\n".join(rr) + "\n")
print({p: len(r) for p, r in rows.items()})
