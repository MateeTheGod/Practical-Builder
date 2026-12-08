"""Fetch current NBA players' listed size, draft-combine wingspans and playing-style stats into src/players.json.
Usage (from the repo root): python -I research/scripts/fetch-players.py src/players.json [season]
season defaults to the season in progress, e.g. 2026-27. Needs network access and curl (part of Windows 10+,
macOS and Linux); CI does not run it. Python's own HTTP client times out on stats.nba.com where curl does not.

Sources (stats.nba.com, the data behind nba.com/stats):
  playerindex                  every rostered player: listed position (G, F, C, G-F ...), height, weight,
                               and per-game points, rebounds and assists; with Historical=1, every past player
Past stars: retired players whose prime season (below) since FIRST_STYLE was at an All-Star level, STAR_MIN+
minutes at a PIE of STAR_PIE or more, are added with team "Retired" and that season's points, rebounds and assists.
  draftcombineplayeranthro     combine measurements by year since 2000: finer position (PG, SG ...),
                               height without shoes and wingspan
  leaguedashplayerstats        per-game box score (Base), rates (Advanced: AST%, USG%, OREB%, DREB%, PIE) and
                               fast-break points (Misc)
  leaguedashplayershotlocations  attempts and accuracy by zone: restricted area, paint, mid-range
  leaguedashptstats            tracking: post touches (PostTouch) and drives (Drives)
  leaguehustlestatsplayer      hustle: deflections and contested two- and three-point shots (from 2016-17)
Style stats come from each player's prime: of the seasons since FIRST_STYLE (when tracking data starts), the one
with the highest PIE (NBA.com's player impact estimate) among seasons of at least 1500 minutes, else 1000, else 500
(so an injury-shortened season doesn't win on a small sample); a player
with neither uses the season in progress if at least 200 minutes, otherwise none. Shooting percentages are pulled
toward the league average by a fixed number of attempts (SHRINK), so a 3-for-3 shooter doesn't rank first. Every
field is then stored as a percentile within its own season (against players with 500+ minutes), so a 2015 season
is judged against 2015's league, not today's three-point volume; hustle fields are null before 2016-17.

Output: one row per player, [name, team, listed position, combine position or "", height in inches,
weight in lb, wingspan minus combine height (inches, 1 decimal) or null, pts, reb, ast, style, primePts], where style is
null or [season, then the STYLE fields in order, each a 0..1 percentile within that season or null] and primePts is the
prime season's points per game (null without one). Combine wingspan is
kept as an offset from the combine height, because players grow after the combine and listed heights are
measured without shoes like the combine's."""
import datetime, json, pathlib, subprocess, sys, time, urllib.parse

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Referer": "https://www.nba.com/", "Origin": "https://www.nba.com",
    "Accept": "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9",
    "x-nba-stats-origin": "stats", "x-nba-stats-token": "true", "Connection": "keep-alive",
}


def get(endpoint, _raw=False, **params):
    url = "https://stats.nba.com/stats/" + endpoint + "?" + urllib.parse.urlencode(params, quote_via=urllib.parse.quote)
    cmd = ["curl", "-s", "-f", "-m", "60", "--compressed", url]
    for k, v in HEADERS.items():
        cmd += ["-H", f"{k}: {v}"]
    for attempt in range(4):
        r = subprocess.run(cmd, capture_output=True)
        if r.returncode == 0:
            rs = json.loads(r.stdout.decode("utf-8"))["resultSets"]
            if _raw:
                return rs
            rs = rs[0]
            return [dict(zip(rs["headers"], row)) for row in rs["rowSet"]]
        print(f"  {endpoint} {params.get('Season') or params.get('SeasonYear')} failed (curl exit {r.returncode}); retrying", file=sys.stderr)
        time.sleep(3 * (attempt + 1))
    raise SystemExit(f"could not fetch {endpoint} {params}")


# Season-wide query parameters the league dashboards all need.
DASH = dict(College="", Conference="", Country="", DateFrom="", DateTo="", Division="", DraftPick="", DraftYear="",
            GameScope="", GameSegment="", Height="", LastNGames=0, LeagueID="00", Location="", Month=0,
            OpponentTeamID=0, Outcome="", PORound=0, PaceAdjust="N", Period=0, PlayerExperience="",
            PlayerPosition="", PlusMinus="N", Rank="N", SeasonSegment="", SeasonType="Regular Season",
            ShotClockRange="", StarterBench="", TeamID=0, TwoWay=0, VsConference="", VsDivision="", Weight="")
# Style fields, per 36 minutes unless a percentage. Order matters: the page reads them by name from "styleFields".
STYLE = ["mpg", "fg3a36", "fg3pct", "fta36", "ftpct", "astpct", "usg", "orebpct", "drebpct", "stl36", "blk36",
         "ra36", "rapct", "paint36", "paintpct", "mid36", "midpct", "post36", "drive36",
         "defl36", "con3_36", "con2_36", "fb36", "close36", "closepct"]
FIRST_STYLE, FIRST_HUSTLE = 2013, 2016  # first seasons with tracking (drives, post touches) and full hustle stats
POOL_MIN = 500  # minutes a season needs to be in the percentile pool
STAR_MIN, STAR_PIE = 1500, 0.14  # a past player's prime season must reach both to be included
SHRINK = {"fg3": 60, "ft": 40, "ra": 40, "paint": 40, "mid": 40}  # attempts of league-average shooting added
ZONES = {"Restricted Area": "ra", "In The Paint (Non-RA)": "paint", "Mid-Range": "mid"}


def shot_zones(season):
    """leaguedashplayershotlocations has grouped headers, so it is read here instead of through get()."""
    url_params = dict(DASH, Season=season, DistanceRange="By Zone", MeasureType="Base", PerMode="PerGame")
    rows = get("leaguedashplayershotlocations", _raw=True, **url_params)
    cats, out = rows["headers"][0]["columnNames"], {}
    for row in rows["rowSet"]:
        zones = {}
        for i, cat in enumerate(cats):
            if cat in ZONES:
                fgm, fga = row[6 + 3 * i], row[7 + 3 * i]
                zones[ZONES[cat]] = (fgm or 0, fga or 0)
        out[row[0]] = zones
    return out


def season_stats(season):
    base = {r["PLAYER_ID"]: r for r in get("leaguedashplayerstats", **DASH, Season=season, MeasureType="Base", PerMode="PerGame")}
    adv = {r["PLAYER_ID"]: r for r in get("leaguedashplayerstats", **DASH, Season=season, MeasureType="Advanced", PerMode="PerGame")}
    for r in get("leaguedashplayerstats", **DASH, Season=season, MeasureType="Misc", PerMode="PerGame"):
        adv.setdefault(r["PLAYER_ID"], {})["PTS_FB"] = r["PTS_FB"]
    track = {}
    for kind in ("PostTouch", "Drives"):
        for r in get("leaguedashptstats", **{k: v for k, v in DASH.items() if k not in ("GameSegment", "PaceAdjust", "Period", "PlusMinus", "Rank", "ShotClockRange", "TwoWay")},
                     Season=season, PlayerOrTeam="Player", PtMeasureType=kind, PerMode="PerGame"):
            track.setdefault(r["PLAYER_ID"], {}).update(r)
    hustle_params = {} if int(season[:4]) < FIRST_HUSTLE else {k: v for k, v in DASH.items() if k in ("College", "Conference", "Country", "DateFrom", "DateTo", "Division",
                     "DraftPick", "DraftYear", "Height", "LeagueID", "Location", "OpponentTeamID", "Outcome", "PORound",
                     "PlayerExperience", "PlayerPosition", "SeasonSegment", "SeasonType", "TeamID", "VsConference", "VsDivision", "Weight")}
    for r in (get("leaguehustlestatsplayer", **hustle_params, Month="", Season=season, PerMode="Totals") if hustle_params else []):
        track.setdefault(r["PLAYER_ID"], {}).update(HUSTLE_MIN=r["MIN"], DEFLECTIONS=r["DEFLECTIONS"], CONTESTED_SHOTS_3PT=r["CONTESTED_SHOTS_3PT"],
                                                     CONTESTED_SHOTS_2PT=r["CONTESTED_SHOTS_2PT"])
    zones = shot_zones(season)
    print(f"  stats {season}: {len(base)} players", file=sys.stderr)
    return base, adv, track, zones


def style_rows(base, adv, track, zones):
    """{player id: (minutes, PIE, raw style fields)} for one season, with shooting percentages shrunk toward the
    league average; hustle fields are None in seasons without hustle stats."""
    made, tried = {}, {}
    def add(key, m, a):
        made[key] = made.get(key, 0) + m
        tried[key] = tried.get(key, 0) + a
    for pid, b in base.items():
        gp = b["GP"] or 0
        add("fg3", b["FG3M"] * gp, b["FG3A"] * gp)
        add("ft", b["FTM"] * gp, b["FTA"] * gp)
        for z, (m, a) in zones.get(pid, {}).items():
            add(z, m * gp, a * gp)
    league = {k: made[k] / tried[k] for k in tried if tried[k]}
    def pct(key, m, a):
        k = SHRINK[key]
        return round((m + league[key] * k) / (a + k), 3)
    out, hustled = {}, any("HUSTLE_MIN" in x for x in track.values())
    for pid, b in base.items():
        gp, mpg = b["GP"] or 0, b["MIN"] or 0
        if not gp or not mpg:
            continue
        per36 = lambda x: round((x or 0) * 36 / mpg, 2)
        a, t, z = adv.get(pid, {}), track.get(pid, {}), zones.get(pid, {})
        zm = lambda key: z.get(key, (0, 0))
        h36 = lambda key: hustle36(t, key) if hustled else None
        ra_m, ra_a, pt_m, pt_a = zm("ra")[0] * gp, zm("ra")[1] * gp, zm("paint")[0] * gp, zm("paint")[1] * gp
        out[pid] = (gp * mpg, a.get("PIE") or 0, (b["PTS"], b["REB"], b["AST"]), [
            round(mpg, 1), per36(b["FG3A"]), pct("fg3", b["FG3M"] * gp, b["FG3A"] * gp), per36(b["FTA"]),
            pct("ft", b["FTM"] * gp, b["FTA"] * gp), round(a.get("AST_PCT") or 0, 3), round(a.get("USG_PCT") or 0, 3),
            round(a.get("OREB_PCT") or 0, 3), round(a.get("DREB_PCT") or 0, 3), per36(b["STL"]), per36(b["BLK"]),
            per36(zm("ra")[1]), pct("ra", zm("ra")[0] * gp, zm("ra")[1] * gp),
            per36(zm("paint")[1]), pct("paint", zm("paint")[0] * gp, zm("paint")[1] * gp),
            per36(zm("mid")[1]), pct("mid", zm("mid")[0] * gp, zm("mid")[1] * gp),
            per36(t.get("POST_TOUCHES")), per36(t.get("DRIVES")),
            h36("DEFLECTIONS"), h36("CONTESTED_SHOTS_3PT"), h36("CONTESTED_SHOTS_2PT"),
            per36(a.get("PTS_FB")), per36(zm("ra")[1] + zm("paint")[1]),
            round(((ra_m + pt_m) + (league["ra"] + league["paint"]) / 2 * 40) / (ra_a + pt_a + 40), 3)])
    return out


def season_ranks(rows):
    """Replace each raw field by its percentile within the season, against players with POOL_MIN+ minutes
    (ties count half); None stays None."""
    pool = [v for m, _, _, v in rows.values() if m >= POOL_MIN]
    cols = [sorted(v[i] for v in pool if v[i] is not None) for i in range(len(STYLE))]
    def rank(i, x):
        if x is None or not cols[i]:
            return None
        lo = sum(1 for y in cols[i] if y < x)
        same = sum(1 for y in cols[i] if y == x)
        return round((lo + same / 2) / len(cols[i]), 3)
    return {pid: (m, pie, box, [rank(i, x) for i, x in enumerate(v)]) for pid, (m, pie, box, v) in rows.items()}


def hustle36(t, key):
    """Hustle stats are season totals with their own minutes."""
    m = t.get("HUSTLE_MIN") or 0
    return round((t.get(key) or 0) * 36 / m, 2) if m else 0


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

    seasons = [f"{y}-{(y + 1) % 100:02d}" for y in range(FIRST_STYLE, first + 1)]
    styles = {s: season_ranks(style_rows(*season_stats(s))) for s in seasons}

    def prime(pid):
        """(season, minutes, PIE, (pts, reb, ast), ranked fields) of the prime season: highest PIE among 1500+ minute
        seasons, else 1000+, else 500+, else the current one if 200+; None without one."""
        got = [(s, *styles[s][pid]) for s in seasons if pid in styles[s]]
        for need in (1500, 1000, 500):
            ok = [g for g in got if g[1] >= need]
            if ok:
                return max(ok, key=lambda g: g[2])
        cur = styles[season].get(pid)
        return (season, *cur) if cur and cur[0] >= 200 else None

    def style(pid):
        best = prime(pid)
        return [best[0]] + best[4] if best else None

    def peak(pid):
        best = prime(pid)
        return round(best[3][0], 1) if best else None

    players = []
    for p in index:
        if not p["HEIGHT"] or not p["WEIGHT"] or not p["TEAM_ABBREVIATION"]:
            continue
        c = combine.get(p["PERSON_ID"])
        players.append([
            f"{p['PLAYER_FIRST_NAME']} {p['PLAYER_LAST_NAME']}".strip(), p["TEAM_ABBREVIATION"], p["POSITION"] or "",
            (c["POSITION"] or "") if c else "", inches(p["HEIGHT"]), int(p["WEIGHT"]),
            round(c["WINGSPAN"] - c["HEIGHT_WO_SHOES"], 1) if c else None,
            p["PTS"], p["REB"], p["AST"], style(p["PERSON_ID"]), peak(p["PERSON_ID"])])
    # Current = on a team now; the current index also lists recently retired players without one.
    names, ids = {r[0] for r in players}, {p["PERSON_ID"] for p in index if p["HEIGHT"] and p["WEIGHT"] and p["TEAM_ABBREVIATION"]}
    past = get("playerindex", LeagueID="00", Season=season, SeasonType="Regular Season", Historical=1, TeamID=0,
               College="", Country="", DraftPick="", DraftRound="", DraftYear="", Height="", Weight="",
               Active="", AllStar="", PlayerPosition="")
    stars = []
    for p in past:
        if p["PERSON_ID"] in ids or not p["HEIGHT"] or not p["WEIGHT"]:
            continue
        best = prime(p["PERSON_ID"])
        name = f"{p['PLAYER_FIRST_NAME']} {p['PLAYER_LAST_NAME']}".strip()
        if not best or best[1] < STAR_MIN or best[2] < STAR_PIE or name in names:
            continue
        c = combine.get(p["PERSON_ID"])
        pts, reb, ast = best[3]
        stars.append([name, "Retired", p["POSITION"] or "", (c["POSITION"] or "") if c else "", inches(p["HEIGHT"]),
                      int(p["WEIGHT"]), round(c["WINGSPAN"] - c["HEIGHT_WO_SHOES"], 1) if c else None,
                      round(pts, 1), round(reb, 1), round(ast, 1), [best[0]] + best[4], round(pts, 1)])
    print(f"past stars: {len(stars)}: " + ", ".join(f"{r[0]} {r[10][0]}" for r in sorted(stars)), file=sys.stderr)
    players += stars
    players.sort(key=lambda r: r[0])
    measured = sum(r[6] is not None for r in players)
    styled = sum(r[10] is not None for r in players)
    data = {"season": season, "fetched": today.isoformat(), "source": "stats.nba.com player index, draft combine and league dashboards",
            "fields": ["name", "team", "pos", "combinePos", "height", "weight", "wingOffset", "pts", "reb", "ast", "style", "primePts"],
            "styleFields": ["season"] + STYLE, "styleSeasons": [seasons[0], season],
            "players": players}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace('],[', '],\n[') + "\n",
                   encoding="utf-8", newline="\n")
    print(f"wrote {out}: {len(players)} players, {measured} with a combine wingspan, {styled} with style stats", file=sys.stderr)


main()
