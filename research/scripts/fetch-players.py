"""Fetch current NBA players' listed size and draft-combine wingspans into src/players.json.
Usage (from the repo root): python -I research/scripts/fetch-players.py src/players.json [season]
season defaults to the season in progress, e.g. 2026-27. Needs network access and curl (part of Windows 10+,
macOS and Linux); CI does not run it. Python's own HTTP client times out on stats.nba.com where curl does not.

Sources (stats.nba.com, the data behind nba.com/stats):
  playerindex                  every rostered player: listed position (G, F, C, G-F ...), height, weight,
                               and per-game points, rebounds and assists
  draftcombineplayeranthro     combine measurements by year since 2000: finer position (PG, SG ...),
                               height without shoes and wingspan

Output: one row per player, [name, team, listed position, combine position or "", height in inches,
weight in lb, wingspan minus combine height (inches, 1 decimal) or null, pts, reb, ast]. Combine wingspan is
kept as an offset from the combine height, because players grow after the combine and listed heights are
measured without shoes like the combine's."""
import datetime, json, pathlib, subprocess, sys, time, urllib.parse

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Referer": "https://www.nba.com/", "Origin": "https://www.nba.com",
    "Accept": "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9",
    "x-nba-stats-origin": "stats", "x-nba-stats-token": "true", "Connection": "keep-alive",
}


def get(endpoint, **params):
    url = "https://stats.nba.com/stats/" + endpoint + "?" + urllib.parse.urlencode(params, quote_via=urllib.parse.quote)
    cmd = ["curl", "-s", "-f", "-m", "60", "--compressed", url]
    for k, v in HEADERS.items():
        cmd += ["-H", f"{k}: {v}"]
    for attempt in range(4):
        r = subprocess.run(cmd, capture_output=True)
        if r.returncode == 0:
            rs = json.loads(r.stdout.decode("utf-8"))["resultSets"][0]
            return [dict(zip(rs["headers"], row)) for row in rs["rowSet"]]
        print(f"  {endpoint} {params.get('Season') or params.get('SeasonYear')} failed (curl exit {r.returncode}); retrying", file=sys.stderr)
        time.sleep(3 * (attempt + 1))
    raise SystemExit(f"could not fetch {endpoint} {params}")


def inches(s):
    ft, inch = s.split("-")
    return int(ft) * 12 + int(inch)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    out = pathlib.Path(sys.argv[1])
    today = datetime.date.today()
    start = today.year if today.month >= 10 else today.year - 1
    season = sys.argv[2] if len(sys.argv) > 2 else f"{start}-{(start + 1) % 100:02d}"
    first = int(season[:4])

    index = get("playerindex", LeagueID="00", Season=season, SeasonType="Regular Season", Historical=0, TeamID=0,
                College="", Country="", DraftPick="", DraftRound="", DraftYear="", Height="", Weight="",
                Active="", AllStar="", PlayerPosition="")
    print(f"{len(index)} players in {season}", file=sys.stderr)

    combine = {}
    for y in range(2000, first + 1):
        rows = get("draftcombineplayeranthro", LeagueID="00", SeasonYear=f"{y}-{(y + 1) % 100:02d}")
        for r in rows:
            if r["WINGSPAN"] and r["HEIGHT_WO_SHOES"]:
                combine[r["PLAYER_ID"]] = r  # a player measured twice keeps the later year
        print(f"  combine {y}: {len(rows)}", file=sys.stderr)
        time.sleep(1)

    players = []
    for p in index:
        if not p["HEIGHT"] or not p["WEIGHT"] or not p["TEAM_ABBREVIATION"]:
            continue
        c = combine.get(p["PERSON_ID"])
        players.append([
            f"{p['PLAYER_FIRST_NAME']} {p['PLAYER_LAST_NAME']}".strip(), p["TEAM_ABBREVIATION"], p["POSITION"] or "",
            (c["POSITION"] or "") if c else "", inches(p["HEIGHT"]), int(p["WEIGHT"]),
            round(c["WINGSPAN"] - c["HEIGHT_WO_SHOES"], 1) if c else None,
            p["PTS"], p["REB"], p["AST"]])
    players.sort(key=lambda r: r[0])
    measured = sum(r[6] is not None for r in players)
    data = {"season": season, "fetched": today.isoformat(), "source": "stats.nba.com player index and draft combine",
            "fields": ["name", "team", "pos", "combinePos", "height", "weight", "wingOffset", "pts", "reb", "ast"],
            "players": players}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace('],[', '],\n[') + "\n",
                   encoding="utf-8", newline="\n")
    print(f"wrote {out}: {len(players)} players, {measured} with a combine wingspan", file=sys.stderr)


main()
