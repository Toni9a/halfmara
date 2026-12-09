"""Running trends computed from the private runs feed.

Mirrors the methods of Toni's Strava cardiac-analysis workbook (May-Sep 2026):
hill cost regression, flat-equivalent pace, pace at heart rate, cardiac drift
and threshold finder, plus weekly volume with rolling 7/28-day load.
Pure functions: no network, no third-party dependencies.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from statistics import mean, median, pstdev

WORKBOOK_HILL_SEC_PER_10M = 19.56  # fallback from the Sep 2026 workbook (413 splits)
HR_BANDS = (140, 150, 160, 170)
STRUCTURED = re.compile(
    r"interval|tempo|thresh|\brep|800|400|\b1k|fartlek|race|parkrun|session|hill|sprint|stride|track|\bhm\b|half|marathon|\d+\s*x\s*\d+",
    re.I,
)


def fmt_pace(seconds: float | None) -> str | None:
    if seconds is None:
        return None
    s = round(seconds)
    return f"{s // 60}:{s % 60:02d}"


def _dedupe(runs: list[dict]) -> list[dict]:
    """One record per run; when two share a start (within 2 min), keep the richer one."""
    out: list[dict] = []
    for run in sorted(runs, key=lambda r: (r.get("startedAt") or r["date"], -len(r.get("splits") or []))):
        start = _ts(run)
        if out and start and _ts(out[-1]) and abs((start - _ts(out[-1])).total_seconds()) <= 120:
            if len(run.get("splits") or []) > len(out[-1].get("splits") or []):
                out[-1] = run
            continue
        out.append(run)
    return out


def _ts(run: dict) -> datetime | None:
    try:
        return datetime.fromisoformat(run["startedAt"].replace("Z", "+00:00"))
    except (KeyError, AttributeError, ValueError):
        return None


def _structured(run: dict) -> bool:
    return bool(STRUCTURED.search(run.get("title") or ""))


def _usable_splits(run: dict) -> list[dict]:
    """Full kilometre splits after the first, with plausible pace."""
    rows = []
    for i, s in enumerate(run.get("splits") or []):
        pace = s.get("paceSecondsPerKm")
        if i == 0 or (s.get("distanceKm") or 0) < 0.95 or not pace or not 150 <= pace <= 600:
            continue
        rows.append({"pace": pace, "hr": s.get("averageHeartRate"), "climb": s.get("elevationGainMeters")})
    return rows


def _ols(xs: list[tuple[float, float]], ys: list[float]):
    """y = a + b1*x1 + b2*x2 by normal equations; returns (a, b1, b2, r2)."""
    n = len(ys)
    m1, m2, my = (sum(x[0] for x in xs) / n, sum(x[1] for x in xs) / n, sum(ys) / n)
    s11 = sum((x[0] - m1) ** 2 for x in xs)
    s22 = sum((x[1] - m2) ** 2 for x in xs)
    s12 = sum((x[0] - m1) * (x[1] - m2) for x in xs)
    s1y = sum((x[0] - m1) * (y - my) for x, y in zip(xs, ys))
    s2y = sum((x[1] - m2) * (y - my) for x, y in zip(xs, ys))
    det = s11 * s22 - s12 ** 2
    if det == 0:
        return None
    b1 = (s1y * s22 - s2y * s12) / det
    b2 = (s2y * s11 - s1y * s12) / det
    a = my - b1 * m1 - b2 * m2
    ss_tot = sum((y - my) ** 2 for y in ys)
    ss_res = sum((y - (a + b1 * x[0] + b2 * x[1])) ** 2 for x, y in zip(xs, ys))
    return a, b1, b2, (1 - ss_res / ss_tot) if ss_tot else 0.0


def hill_cost(runs: list[dict]) -> dict:
    rows = [s for r in runs for s in _usable_splits(r) if s["hr"] and s["climb"] is not None]
    fit = _ols([(s["hr"], s["climb"]) for s in rows], [s["pace"] for s in rows]) if len(rows) >= 30 else None
    if fit and fit[2] > 0:
        return {"secPer10m": round(fit[2] * 10, 2), "r2": round(fit[3], 3), "splits": len(rows), "source": "fitted"}
    return {"secPer10m": WORKBOOK_HILL_SEC_PER_10M, "r2": None, "splits": len(rows), "source": "workbook fallback"}


def compute_trends(raw_runs: list[dict], today: date, weeks: int = 12, months: int = 6) -> dict:
    runs = _dedupe([r for r in raw_runs if r.get("date")])
    hill = hill_cost(runs)
    per_m = hill["secPer10m"] / 10

    def flat(s):
        return s["pace"] - per_m * (s["climb"] or 0)

    # Volume: weekly totals and rolling load at each week's end.
    by_day: dict[date, float] = {}
    for r in runs:
        d = date.fromisoformat(r["date"])
        by_day[d] = by_day.get(d, 0) + (r.get("distanceKm") or 0)

    def km_between(start: date, end: date) -> float:
        return sum(v for d, v in by_day.items() if start <= d <= end)

    monday = today - timedelta(days=today.weekday())
    week_rows = []
    for i in range(weeks - 1, -1, -1):
        ws = monday - timedelta(weeks=i)
        we = min(ws + timedelta(days=6), today)
        week_runs = [r for r in runs if ws <= date.fromisoformat(r["date"]) <= we]
        acute = km_between(we - timedelta(days=6), we)
        chronic = km_between(we - timedelta(days=27), we) / 4
        week_rows.append({
            "weekStart": ws.isoformat(),
            "runs": len(week_runs),
            "km": round(sum(r.get("distanceKm") or 0 for r in week_runs), 1),
            "longestKm": round(max((r.get("distanceKm") or 0 for r in week_runs), default=0), 1),
            "rolling7dKm": round(acute, 1),
            "rolling28dWeeklyAvgKm": round(chronic, 1),
            "acuteChronicRatio": round(acute / chronic, 2) if chronic else None,
        })

    # Monthly summary and efficiency.
    month_keys = []
    y, m = today.year, today.month
    for _ in range(months):
        month_keys.append(f"{y:04d}-{m:02d}")
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    month_keys.reverse()
    month_rows, drift_runs = [], []
    for key in month_keys:
        mr = [r for r in runs if r["date"].startswith(key)]
        km = sum(r.get("distanceKm") or 0 for r in mr)
        mins = sum(r.get("durationMinutes") or 0 for r in mr)
        hrs = [r["averageHeartRate"] for r in mr if r.get("averageHeartRate")]
        eligible = [s for r in mr if not _structured(r) for s in _usable_splits(r) if s["hr"]]
        pace_at_hr = {}
        for band in HR_BANDS:
            pick = [flat(s) for s in eligible if band - 5 <= s["hr"] < band + 5]
            pace_at_hr[str(band)] = {"flatPace": fmt_pace(mean(pick)), "splits": len(pick)} if len(pick) >= 3 else None
        drifts = []
        for r in mr:
            if _structured(r):
                continue
            sp = [s for s in _usable_splits(r) if s["hr"]]
            if len(sp) < 6:
                continue
            half = len(sp) // 2
            a, b = sp[:half], sp[half:]
            p1, p2 = mean(flat(s) for s in a), mean(flat(s) for s in b)
            h1, h2 = mean(s["hr"] for s in a), mean(s["hr"] for s in b)
            paces = [flat(s) for s in sp]
            cv = pstdev(paces) / mean(paces)
            drift = 1 - (p1 * h1) / (p2 * h2)
            quality = "Steady" if cv <= 0.08 else "Usable" if cv <= 0.12 else "Variable"
            drifts.append((drift, quality))
            drift_runs.append({"date": r["date"], "title": r.get("title"), "km": r.get("distanceKm"),
                               "drift": round(drift, 3), "paceCV": round(cv, 3), "quality": quality,
                               "firstHalfHr": round(h1), "secondHalfHr": round(h2)})
        steady = [d for d, q in drifts if q == "Steady"]
        month_rows.append({
            "month": key, "runs": len(mr), "km": round(km, 1), "hours": round(mins / 60, 1),
            "avgPace": fmt_pace(mins * 60 / km) if km else None,
            "avgHr": round(mean(hrs)) if hrs else None,
            "paceAtHr": pace_at_hr,
            "driftEligibleRuns": len(drifts),
            "medianDrift": round(median(d for d, _ in drifts), 3) if drifts else None,
            "steadyMedianDrift": round(median(steady), 3) if steady else None,
        })

    # Threshold: consecutive eligible splits at 165-175 bpm, last 90 days.
    cutoff = (today - timedelta(days=90)).isoformat()
    seqs = []
    for r in runs:
        if r["date"] < cutoff:
            continue
        run_seq = []
        for s in _usable_splits(r) + [None]:
            if s and s["hr"] and 165 <= s["hr"] <= 175:
                run_seq.append(flat(s))
                continue
            if len(run_seq) >= 2 and pstdev(run_seq) / mean(run_seq) <= 0.08:
                seqs.append((r["date"], run_seq))
            run_seq = []
    weight = sum(len(s) for _, s in seqs)
    threshold = {
        "supportedFlatPace": fmt_pace(sum(sum(s) for _, s in seqs) / weight) if weight else None,
        "sequences": len(seqs), "splits": weight, "window": f"since {cutoff}",
    }

    with_splits = sum(1 for r in runs if r.get("splits"))
    with_climb = sum(1 for r in runs if any(s.get("elevationGainMeters") is not None for s in r.get("splits") or []))
    return {
        "asOf": today.isoformat(),
        "runsAnalysed": len(runs),
        "weekly": week_rows,
        "monthly": month_rows,
        "recentDrift": drift_runs[-10:],
        "threshold": threshold,
        "hillCost": hill,
        "coverage": {"runsWithSplits": with_splits, "runsWithSplitClimb": with_climb},
        "method": (
            "Splits used: full km after km 1, pace 2:30-10:00/km. Flat-equivalent pace = pace minus hill cost x split climb "
            "(no adjustment where climb is missing). Pace at HR: 10 bpm bands, at least 3 splits. Drift = 1 - (first-half "
            "pace x HR)/(second-half pace x HR); positive means speed per heartbeat fell. Needs 6+ splits; structured "
            "sessions (named interval/tempo/race etc.) excluded; Steady <= 8% pace CV, Usable <= 12%. Threshold: 2+ "
            "consecutive splits at 165-175 bpm with CV <= 8%. Acute:chronic = last 7 days km / (28-day km / 4). "
            "HR bands are descriptive, not lab-tested zones."
        ),
    }
