"""Plain-language family update.

Built from weekly RESULTS only (scores, flags, reason texts). The LLM never sees raw
events, the elder's name, or any identifier. Without GEMINI_API_KEY a template is used.
"""

import json
import logging

import httpx

from app.config import settings
from app.services.status import elder_status

log = logging.getLogger("smriti.summary")

SIGNAL_WORDS = {"routine": "daily routine", "voice": "replies in check-ins",
                "movement": "walking", "night": "nights"}


def facts_for_llm(results, alerts):
    """Anonymous facts: last 4 scored weeks + count of recent urgent alerts."""
    scored = [r for r in results if r.get("status") == "scored"][-4:]
    weeks = []
    for r in scored:
        weeks.append({
            "changed_this_week": r.get("changed"),
            "flag_raised": r.get("flagged"),
            "signal_change_scores": r.get("signals"),
            "reasons": [x["text"] for x in r.get("reasons", [])],
        })
    return {"recent_weeks_oldest_first": weeks,
            "urgent_alerts_last_30_days": sum(1 for a in alerts if a.get("urgent"))}


def _join(words):
    return words[0] if len(words) == 1 else ", ".join(words[:-1]) + " and " + words[-1]


def template_summary(results, alerts):
    scored = [r for r in results if r.get("status") == "scored"]
    if not scored:
        return elder_status(results)["detail"]
    last = scored[-1]
    signals = last.get("signals") or {}
    changed = [SIGNAL_WORDS[k] for k, v in signals.items() if v is not None and v >= 2.0]
    steady = [SIGNAL_WORDS[k] for k, v in signals.items() if v is not None and v < 1.0]
    lines = []
    if changed:
        lines.append("This week their %s looked different from their usual." % _join(changed))
    else:
        lines.append("This week looked much like their usual.")
    if steady:
        lines.append("Steady: %s." % _join(steady))
    if last.get("flagged"):
        lines.append("Because this has lasted more than one week, a gentle chat with them and their doctor could help.")
    urgent = sum(1 for a in alerts if a.get("urgent"))
    if urgent:
        lines.append("There %s %d fall/SOS alert%s in the last 30 days." % ("was" if urgent == 1 else "were", urgent, "" if urgent == 1 else "s"))
    return " ".join(lines)


PROMPT = (
    "You write a short weekly update for the family of an older person who lives alone. "
    "Use warm, plain English, 3 to 4 sentences, no medical terms, and never suggest a diagnosis. "
    "Scores are change from the person's own usual: below 1 is usual, 2 or more is a clear change. "
    "A flag means change lasted 2+ weeks; then gently suggest talking to their doctor. "
    "Refer to the person as 'they'. Facts (JSON):\n"
)


async def family_summary(results, alerts):
    fallback = template_summary(results, alerts)
    if not settings.gemini_api_key:
        return {"text": fallback, "source": "template"}
    url = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent" % settings.gemini_model
    body = {"contents": [{"parts": [{"text": PROMPT + json.dumps(facts_for_llm(results, alerts))}]}]}
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(url, json=body, headers={"x-goog-api-key": settings.gemini_api_key})
            resp.raise_for_status()
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
            return {"text": text, "source": "gemini"}
    except Exception as exc:  # any failure -> template, never block the dashboard
        log.warning("Gemini summary failed (%s); using template", type(exc).__name__)
        return {"text": fallback, "source": "template"}
