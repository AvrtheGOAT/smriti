"""Plain-language status for an elder, built from weekly results only."""

from model.baseline import BASELINE_WEEKS


def elder_status(results, open_urgent=0):
    """results: weekly results sorted by week_index. Returns {level, headline, detail}."""
    if open_urgent:
        return {
            "level": "urgent",
            "headline": "An alert needs attention",
            "detail": "A fall or SOS alert is open. Please check on them now.",
        }
    if not results:
        return {"level": "waiting", "headline": "Waiting for the first week of data",
                "detail": "Smriti starts learning their usual routine once the devices are set up."}
    scored = [r for r in results if r.get("status") == "scored"]
    if not scored:
        n = len(results)
        return {"level": "learning", "headline": "Learning their usual routine (week %d of %d)" % (n, BASELINE_WEEKS),
                "detail": "Smriti compares each person only with themselves, so it first learns a normal month."}
    last = scored[-1]
    streak = 0
    for r in reversed(scored):
        if r.get("changed"):
            streak += 1
        else:
            break
    reasons = ", ".join(x["text"] for x in last.get("reasons", [])[:2])
    if last.get("flagged"):
        return {"level": "flag", "headline": "Change noticed for %d weeks in a row" % streak,
                "detail": ("Mainly: %s. " % reasons if reasons else "")
                + "This is not a diagnosis. It may be worth talking to their doctor."}
    if last.get("changed"):
        return {"level": "watch", "headline": "This week looked a little different",
                "detail": ("Mainly: %s. " % reasons if reasons else "")
                + "One week on its own is common (a cold, a busy week). Smriti keeps watching."}
    return {"level": "ok", "headline": "Steady, as usual",
            "detail": "Their routine, replies, walking and nights look like their usual."}
