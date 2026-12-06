"""Fit the Player Upgrade meter model to research/meter-cost-data.csv.

Model: cost(v) = (min(v, 89) - 25) + W * max(0, v - 89) per attribute, summed over all 22,
and meter = clamp(round(a + sum / b), 25, 99). a and b are fitted by least squares on the
readings strictly between the floor (25) and the ceiling (99); W is scanned. A small grid search near
that line then picks the a and b that put the most rounded readings within 1 (then exact). This is the
shared line of the first pass; the planner now uses a per-build divisor fitted by meter-build-fit.cjs.

Usage: python -I research/scripts/meter-cost-fit.py research/meter-cost-data.csv [--holdout STAGE_PREFIX]
With --holdout, rows whose stage starts with the prefix are left out of the fit and scored separately.
"""
import csv
import math
import sys

KEYS = "CS DL DD SD MR TP MS FT PA BH PC ID PD LS ST BL RB SP AC STR VE STA".split()


def total(row, w):
    return sum((min(v, 89) - 25) + w * max(0, v - 89) for v in (int(row[k]) for k in KEYS))


def fit(rows, w):
    pts = [(total(r, w), int(r["meter"])) for r in rows if 25 < int(r["meter"]) < 99]
    n = len(pts)
    mx = sum(x for x, _ in pts) / n
    my = sum(y for _, y in pts) / n
    slope = sum((x - mx) * (y - my) for x, y in pts) / sum((x - mx) ** 2 for x, _ in pts)
    return my - slope * mx, slope


def rnd(x):
    return math.floor(x + 0.5)  # same as JavaScript Math.round


def predict(row, w, a, slope):
    return min(99.0, max(25.0, a + slope * total(row, w)))


def score(rows, w, a, slope):
    errs = [predict(r, w, a, slope) - int(r["meter"]) for r in rows]
    exact = sum(rnd(int(r["meter"]) + e) == int(r["meter"]) for r, e in zip(rows, errs))
    within1 = sum(abs(rnd(int(r["meter"]) + e) - int(r["meter"])) <= 1 for r, e in zip(rows, errs))
    return exact, within1, max(abs(e) for e in errs)


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    rows = list(csv.DictReader(open(argv[1], encoding="utf-8")))
    holdout = argv[argv.index("--holdout") + 1] if "--holdout" in argv else None
    train = [r for r in rows if not (holdout and r["stage"].startswith(holdout))]
    test = [r for r in rows if holdout and r["stage"].startswith(holdout)]

    best = None
    for w in (1, 2, 2.5, 3, 3.5, 4):
        a, slope = fit(train, w)
        exact, within1, worst = score(train, w, a, slope)
        print(f"W={w:<3}  meter = {a:6.2f} + sum/{1 / slope:5.2f}   exact {exact}/{len(train)}  "
              f"within 1 {within1}/{len(train)}  max|err| {worst:.2f}  floor until sum {(25 - a) / slope:.0f}")
        if best is None or exact > best[0]:
            best = (exact, w, a, slope)

    _, w, a, slope = best
    print(f"\nbest W={w}: meter = {a:.2f} + sum/{1 / slope:.2f}, shown between 25 and 99")
    # Least squares fits the unrounded line; the game shows whole numbers. Search near it for the
    # offset and divisor that put the most rounded readings within 1, then the most exact.
    grid = []
    for oi in range(-100, 101, 5):
        for di in range(-15, 16):
            ga, gb = round(a, 1) + oi / 100, round(1 / slope, 2) + di / 100
            _, w1, _ = score(train, w, ga, 1 / gb)
            ex, _, _ = score(train, w, ga, 1 / gb)
            grid.append((w1, ex, -abs(oi) - abs(di), ga, gb))
    w1, ex, _, ga, gb = max(grid)
    print(f"rounded fit: meter = {ga:.2f} + sum/{gb:.2f}   exact {ex}/{len(train)}  within 1 {w1}/{len(train)}")
    a, slope = ga, 1 / gb
    for r in train:
        p = predict(r, w, a, slope)
        if rnd(p) != int(r["meter"]):
            print(f"  miss  {r['stage']:16} sum {total(r, w):5}  predicted {p:5.2f}  read {r['meter']}")
    if test:
        exact, within1, worst = score(test, w, a, slope)
        print(f"\nheld out '{holdout}': exact {exact}/{len(test)}, within 1 {within1}/{len(test)}, max|err| {worst:.2f}")


if __name__ == "__main__":
    main(sys.argv)
