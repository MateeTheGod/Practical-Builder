"""Constants and data readers shared by the research scripts.

Scripts run with `python -I`, which leaves the script's own folder off sys.path, so each one adds it:
    import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from common import ...
"""

# The 22 attributes, in the order used by every data file, model.json and the page.
ATTR = "CS DL DD SD MR TP MS FT PA BH PC ID PD LS ST BL RB SP AC STR VE STA".split()
POS = ["PG", "SG", "SF", "PF", "C"]

# Reference build per position (height in inches, weight in lb); its wingspan is height + 2.
HREF = dict(PG=73, SG=77, SF=79, PF=81, C=84)
WREF = dict(PG=180, SG=200, SF=230, PF=260, C=275)

# In-game FINAL values of each position's reference build (the "base row" the game's +/- deltas use).
BASE = {
    "PG": [84, 87, 70, 45, 91, 91, 92, 99, 99, 94, 59, 52, 80, 91, 99, 55, 52, 95, 94, 65, 91, 99],
    "SG": [85, 87, 75, 55, 96, 96, 96, 99, 88, 83, 63, 61, 87, 80, 81, 62, 65, 90, 90, 73, 88, 99],
    "SF": [95, 97, 95, 79, 88, 83, 81, 99, 84, 77, 75, 88, 95, 79, 77, 84, 85, 85, 84, 81, 96, 99],
    "PF": [97, 99, 97, 87, 83, 82, 74, 99, 92, 72, 86, 91, 88, 77, 72, 87, 99, 81, 80, 85, 88, 99],
    "C":  [99, 97, 88, 99, 82, 81, 71, 99, 91, 61, 99, 95, 82, 71, 66, 96, 99, 69, 69, 95, 71, 99],
}
PG_BASE = BASE["PG"]


def cap(pos, attr, anomaly):
    """Display ceiling: 99, except PG Interior Defense with the Defense anomaly, which stops at 70."""
    return 70 if (pos == "PG" and attr == "ID" and anomaly == "Def") else 99


def read_observations(paths):
    """Read observation files (one row per build: id H WS W anomaly body, then 22 deltas from the base row).

    '#POS name' switches position and '#BASE ...' sets the base row for the rows that follow. Without
    '#POS', a file whose name contains '-SG' is Shooting Guard and any other is Point Guard. Without
    '#BASE', the Point Guard base row applies (every non-PG file in research/data has one).
    Returns dicts with pos, id, H, WS, W, A, B, d (deltas) and base (the base row in force).
    """
    rows = []
    for path in paths:
        pos, base = ("SG" if "-SG" in path else "PG"), PG_BASE
        with open(path, encoding="utf-8-sig") as f:
            for line in f:
                if line.startswith("#POS"):
                    pos = line.split()[1]; continue
                if line.startswith("#BASE"):
                    base = [int(v) for v in line.split()[1:]]; continue
                if line.startswith("#") or not line.strip():
                    continue
                p = line.split()
                rows.append(dict(pos=pos, id=p[0], H=int(p[1]), WS=int(p[2]), W=int(p[3]), A=p[4], B=p[5],
                                 d=[int(x) for x in p[6:28]], base=base))
    return rows


def read_sweeps(path):
    """Read a sweeps file (id pos H WS W anomaly body, then 22 FINAL values, not deltas).
    Returns dicts with id, pos, H, WS, W, A, B and v (the FINAL values)."""
    rows = []
    with open(path, encoding="utf-8-sig") as f:
        for line in f:
            if line.startswith("#") or not line.strip():
                continue
            q = line.split()
            v = [int(x) for x in q[7:29]]
            assert len(v) == 22, q[0]
            rows.append(dict(id=q[0], pos=q[1], H=int(q[2]), WS=int(q[3]), W=int(q[4]), A=q[5], B=q[6], v=v))
    return rows
