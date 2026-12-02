# Smriti — project context for Claude Code

Read this first. It carries the decisions made while planning Smriti in a claude.ai chat, so this session doesn't start from zero. Anything still undecided is listed under **Open questions** at the end — don't treat those as settled.

## Who
- Lead: Atharva Rajput — call him **AVR** (he prefers it over "Atharva"). 2nd-year EXTC, SPIT Mumbai.
- Team of 6: 3 hardware, 3 software (includes Veer Ranka and Rohankumar Chaurasiya).
- Mentor: a SPIT professor (continuing the project under her guidance).

## What Smriti is
A passive early-warning system for **cognitive decline** in elderly people living alone. Everyday signals are compared with **the person's own first month** (personal baseline). Only change sustained for **2+ consecutive weeks** is flagged. Output: a plain-language update for family and a monthly report for a doctor. **Smriti never diagnoses** — diagnosis stays with the clinician.

Four signals:
1. **Routine** — missed/late medicine responses, how often a reminder had to be repeated
2. **Voice** — reply delay and hesitation in daily check-ins (Hindi + English). Only timing is measured. Audio is processed in memory on the home unit to time replies, then discarded — it is **never recorded, stored or uploaded**. (Use this wording; don't say "no audio is captured" — the mic does capture it.)
3. **Movement** — walking speed and gait variability
4. **Night activity** — wandering / restlessness at night (sensor source still open — see Open questions)

**Cold start:** decline flags need the 1-month baseline + 2 weeks of sustained change, so the first possible flag comes about **6 weeks after setup**. Fall alerts work from day one. Say this up front if asked.

## Event: VITB × Johns Hopkins (Whiting) Health Hack 2027
- Team ID **HH-VITB-JHU-2027-00336**, team name on slide 1: "Team Smriti" (may change).
- Phase 1 online idea review: 27 Nov 2026, 1:30–2:30 PM. Finals: 28–29 Jan 2027.
- Rule: the idea must not have been presented at another hackathon. Smriti is pitched as a **new idea** (new problem, signals and outputs). It grew out of an earlier elder-safety prototype ("SAGE", Hackyard Build 2026, IIT Guwahati). Do **not** present Smriti as SAGE; "we have a working prototype of the core" is the honest line.
- Deck: `Smriti_Idea_Deck_final.pptx` — 10 slides (template recommends ≤10). No chip or sensor part numbers on slides (moving to STM32). File is not yet in this folder.

## Architecture (decided)
```
Wearable (one of three) --low-power radio--> HOME UNIT (STM32) --results + logs--> cloud
                                              |  runs the model on-device          |-> family dashboard + caregiver app
                                              |  speaker + mic + motion sensor     |-> doctor view + monthly PDF report
                                              |  SIM module: SMS when no WiFi      |-> LLM plain-language summary (sees results only)
```
- **Raw walking, night and voice data never leave the home.** Uploaded (decided Dec 2026, so the family dashboard can show a reminder calendar and vitals like SAGE):
  - weekly results (flag, score, reasons)
  - a daily reminder log: per reminder, on time / late / missed, reply delay, button or voice. Never audio or words.
  - band heart rate and SpO2 every 10 minutes (trends, not diagnosis)
  - fall/SOS alerts and heartbeats
  Say it this way in pitch material; don't claim "only weekly results leave the home" any more. Exception still to resolve: the Health Connect path (see Open questions).
- Wearable options ("three ways to wear it"):
  1. **Smriti band** — all signals, fall detection, SOS button, buzzer
  2. **Wear OS watch** — small Kotlin watch app; nearly all signals
  3. **Any Health Connect watch** (via phone) — steps, heart rate, sleep, SpO2 only; no gait or falls
- Falls skip the 2-week rule and alert family immediately (SMS if offline).

## Hardware (planned)
- Microcontroller: **STM32** (exact part TBD). STM32WB suggested (built-in Bluetooth for band → home link).
- STM32 has no WiFi: home unit needs a WiFi module **or** a 4G module (e.g. A7670-class) that does data + SMS.
- Band: motion sensor, optical heart-rate/SpO2, buzzer, small screen, yes/no buttons, press-to-talk button. GPS dropped. Mic on the home unit.
- Home unit: wall-powered; speaker, mic, motion sensor, SIM/4G module.
- Open decisions: exact STM32, radio type, WiFi vs 4G, display on band. **Exact STM32 part is the most urgent** — stage 3 (the riskiest step) can't start without it.

## AI stack (decided)
- **Training (laptop):** Python, pandas, scikit-learn gradient boosting (or LightGBM). Simulated data first; public gait/fall datasets (e.g. SisFall) to check gait features; volunteer data in Phase 3.
- **On-device (STM32):** model exported to C via **STM32Cube.AI (X-CUBE-AI)**, fallback **emlearn / m2cgen**. Feature extraction in C with **CMSIS-DSP**. Baseline stored in flash.
- **Voice:** reply timing only. Prompts are answered with the band's yes/no buttons or by press-to-talk, where a small on-device keyword model recognises only yes / no / haan / nahi. **No speech-to-text** (too heavy for STM32, and conflicts with the no-recording claim). Only the answer, the answer method and the reply delay are kept.
- **Reminders:** pre-recorded Hindi/English phrases (generated once with ElevenLabs) stored on the home unit — works offline. Clips are generic per kind + language, so editing times needs no new audio. Unanswered prompts repeat after 5 min (2 repeats), then count as missed.
- **Cloud:** FastAPI + MongoDB (Motor; weekly results, reminder log, vitals, medical records the family uploads), JWT logins with family / caregiver / doctor roles, Gemini for plain-language family summaries (template when no key), ReportLab for the monthly PDF, push (Firebase) and SMS as stubs.
- Avoid deep learning for the core model: gradient boosting is smaller, needs less data and is explainable.

## Privacy and consent (planned)
- Weekly results are still health data about a person. Plan: family/elder consent at setup; the LLM receives results with no name or identifiers. Be ready for questions on India's **DPDP Act 2023**.

## Build plan (about 9 weeks to finals)
1. **Wk 1 — Data format:** spec the 4 weekly features and one event format `{device, time, type, value}` shared by band, Wear OS and Health Connect.
2. **Wk 1–3 — Train on laptop:** extend the simulator to all four signals (healthy, declining, "bad week" noise); feature pipeline; train; report catch rate and false alarms.
3. **Wk 3–5 — Model on STM32:** export to C, rewrite features in C, **prove laptop and STM32 scores match** (riskiest step — start early).
4. **Wk 4–6 — Real signals:** voice timing, reminders, gait, night activity; Wear OS app.
5. **Wk 6–7 — Results out:** upload/SMS, LLM summary, clinician PDF, dashboard (rebrand + 4 signal charts + doctor login).
6. **Wk 7–9 — Prove it:** benchmark sensors vs a clinical pulse oximeter, false-alarm tests, short volunteer trial, demo rehearsal.

Owners: ML (stages 2–3), signals (stage 4), platform (stage 5).
Timeline: AVR's end-semester exams finished by 2 Dec 2026, so the remaining ~8 weeks to finals are free of exams. Stages 3 and 6 are still the riskiest; start stage 3 first.

## Software built so far (Dec 2026; see README.md and docs/architecture.md)
- Stages 1–2 are done in software, on **simulated data only**: event format (`model/events.py`), loop-based features ready for the C port, baseline, scoring, 2-week rule, gradient boosting with a rule-based fallback, simulator (healthy / decline / bad week / noisy), FastAPI backend, React (Vite) dashboard, seed + `start.ps1`.
- Held-out simulated result: model caught 22/23 declines, 0/37 false alarms; rule fallback 23/23 and 4/37. Quote only as "early simulated result".
- Developed on Python 3.12 (3.11 not installed); `.venv` at the repo root.
- Dashboard (Dec 2026): SAGE's look ported ("Night garden", icon rail, glass cards), a landing page with an animated hero, and SAGE's routine calendar, week chart, day timeline, vitals, devices card, profile panels and medical records upload, rebuilt in React on the new uploads.
- Not built yet: stage 3 (STM32 port; plan in `model/export_notes.md`), real sensors, SMS provider (paid service: ask before choosing), invite email.
- Known gap: a bad week that crosses two calendar weeks can still raise a flag; the simulator only tests bad weeks aligned to calendar weeks.

## Reusable from the earlier prototype (lives in `C:\SAGE`, do not modify it)
Bring pieces over deliberately, one at a time, only when asked:
- `flagging_model/` — simulator, weekly features, personal baseline, 2-week rule, gradient boosting (reminders only so far; 85% caught / 0% false alarms on **simulated** data). Don't quote these numbers in Smriti pitch material; if used at all, label them "early simulated result, one signal".
- `backend/` — Flask + MongoDB, device receiver, logins, multiple elders per guardian, Agent37 care-agent summaries, escalation
- `frontend/` — family dashboard (design tokens and rules in `C:\SAGE\.ux-profile.md`)
- `voice/` — reminder scheduling, retries, mic voice detection, ElevenLabs voice
- `tools/` — fake wearable and history seeder for testing without hardware
- Old firmware is ESP32 — logic reusable, code must be rewritten for STM32.

## Working rules
- Secrets live only in `.env` files — never commit them, never print them.
- Keep this folder separate from `C:\SAGE`.
- Be honest in pitch material: say "planned" for anything not built; no fake stats; Smriti does not diagnose.

## Open questions (not yet decided)
1. **Health Connect data path.** Health Connect data lives on the phone. If the phone uploads to the cloud, raw data leaves the home. Options: phone sends to the home unit over local WiFi/Bluetooth (keeps the claim), or state this option as a documented exception.
2. **Night activity sensor.** Band, home-unit motion sensor (one room only), or both? Decides coverage and what the feature means.
3. **Exact STM32 part** (STM32WB suggested), radio type, WiFi vs 4G, display on band.
4. **LLM provider and what it receives.** Gemini chosen for the software build; it receives anonymous weekly results only (no name or identifiers). Still to confirm with the team and mentor.
5. **Fall alerts depend on the home unit.** The band sends falls via the home unit's 4G/WiFi; nothing covers the elder being out of range or a power cut.
