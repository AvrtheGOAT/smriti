# Smriti software architecture

```
 Band (sim)            Home unit (sim: simulator/live.py)                 Backend (FastAPI)            Frontend (React)
 ─────────────         ─────────────────────────────────────              ─────────────────            ────────────────
 gait bouts      ──►   keeps ALL raw events locally                       /device/*  (device key)      family / caregiver
 night activity        prompts: band screen + Hindi/English clip          /elders/*  (JWT + role)      doctor
 yes/no buttons        press-to-talk keyword model (yes/no/haan/nahi)      /model/*   (dev stand-in)
 fall / SOS     ──►    fall/SOS ──────────────── at once ───────────►     alerts ─► push/SMS (stubs)
 HR / SpO2      ──►    daily: reminder log + band vitals ───────────►     calendar, vitals charts
                       weekly: features → baseline → score → 2-week rule
                       uploads the weekly RESULT ───────────────────►     MongoDB ─► summary (Gemini or template)
                                                                                    monthly PDF (ReportLab)
```

## What leaves the home

Every upload schema rejects extra fields, so nothing else can ride along.

**Once a week**, the result (`POST /device/results`):

```json
{"week_index": 20, "week_start": 1763922600, "status": "scored",
 "signals": {"routine": 3.1, "voice": 2.2, "movement": 0.4, "night": 1.0},
 "overall": 3.1, "changed": true, "flagged": true, "method": "model", "probability": 0.97,
 "reasons": [{"feature": "routine_miss_rate", "z": 4.2, "text": "missing more reminders than usual"}]}
```

**Once a day**, the reminder log (`POST /device/reminder-log`), one line per reminder, so the family calendar works:

```json
{"reminder_id": "med-am", "label": "Morning medicine", "kind": "medicine", "due": 1764642600,
 "status": "late", "reply_s": 340.0, "method": "voice", "answer": "yes", "repeats": 1}
```

**Once a day**, band vitals (`POST /device/vitals`): `{"time": …, "hr": 72, "spo2": 97}` every 10 minutes while the band is worn.
Trends only; the band is not a medical device.

**At once**, fall/SOS alerts (kind + time), and heartbeats (battery).

Never uploaded: raw walking, night and voice events, audio, transcripts. Nothing is accepted until consent is
recorded for that person. The LLM summary still sees anonymous weekly results only.

Medical records are uploaded by the family from the dashboard (PDF or photo, 10 MB max, type checked by the file's
first bytes) and stored under `backend/uploads/`; only the care circle can open them.

## Event format (on the home unit)

`{device, time, type, value}`, plus optional `meta` that the feature code never reads. See `model/events.py` for every type.

| Signal | Event types | Weekly features |
|---|---|---|
| Routine | `prompt_sent`, `prompt_answered` (delay s), `prompt_missed` | miss rate, late rate (needed a repeat), repeat rate |
| Voice | `voice_reply` (s from prompt to keyword), `voice_hesitation` (s from button press to keyword) | mean reply delay, mean hesitation |
| Movement | `gait_speed` (m/s per bout), `gait_cv` | mean speed, mean stride-time variability |
| Night | `night_active_min` (per night), `bed_exit` | active minutes per night, bed exits per night |
| Immediate | `fall`, `sos` | none: they alert at once |

## Scoring

1. Weeks 1–4: the personal baseline (mean and spread per feature, with floors so a very steady month doesn't over-alarm).
2. Each later week: z-scores, signed so that positive always means worse. Each signal's score is the average of its features' z-scores. The overall score is the worst signal.
3. "Changed this week": the trained gradient-boosting model's probability is ≥ 0.5. Without a model, the rule is overall ≥ 2.0.
4. Flag: the week is changed **and** so was the week before (2-week rule). Falls and SOS skip this rule.

## Roles

| | Family | Caregiver | Doctor |
|---|---|---|---|
| See status, charts, flags, alerts | ✓ | ✓ | ✓ |
| "I'm handling it" / resolve alerts | ✓ | ✓ | |
| Edit reminder times | ✓ | ✓ | |
| Invite members, record consent, add an elder | ✓ | | |
| Pair devices | ✓ | ✓ | |
| Monthly PDF | ✓ | ✓ | ✓ |

## Stubs (work without keys)

| Service | Without a key |
|---|---|
| Gemini (family summary) | template text built from the same results |
| ElevenLabs (clips) | `generate_clips.py` lists the clips and exits |
| Firebase push | logged |
| SMS | logged (no provider chosen yet) |
| Invite email | not sent; the dashboard shows a join link to share |
