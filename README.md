# Smriti

A passive early-warning system for cognitive decline in older people who live alone. Smriti compares everyday signals (routine, voice reply timing, walking, nights) with **the person's own first month** and flags only change that lasts **2+ weeks in a row**. **Smriti never diagnoses.**

The hardware doesn't exist yet. A simulator stands in for the band and the home unit, and **all data here is simulated**. The demo elders are fictional.

## Quick start (Windows)

Needs Python 3.11+, Node 20+ and MongoDB (a local service, or Atlas via `MONGODB_URI`).

```powershell
.\start.ps1
```

On the first run this:
- creates `.venv` and installs the Python packages
- writes `.env` with fresh secrets
- trains the model on simulated data
- loads the demo data
- opens three windows: the backend, the frontend and the live simulator

| | URL |
|---|---|
| Dashboard | http://localhost:5173 |
| API + docs | http://localhost:8000/docs |

### Demo logins (local only, created by the seed script)

| Role | Email | Password |
|---|---|---|
| Family | family@smriti.demo | smriti-demo-123 |
| Caregiver | caregiver@smriti.demo | smriti-demo-123 |
| Doctor | doctor@smriti.demo | smriti-demo-123 |

Demo elders:

| Elder | Profile | What you'll see |
|---|---|---|
| Kamala Iyer | healthy | steady |
| Ramesh Patil | slow decline from week 15 | flagged, plus one open fall alert |
| Farida Shaikh | one bad week (week 19) | not flagged |
| Joseph D'Souza | noisy sensors | not flagged |

`.\start.ps1 -Reseed` resets the demo data. `-NoLive` skips the live simulator.

## Running the parts by hand

```powershell
.\.venv\Scripts\python -m pytest                                        # all tests (backend tests need MongoDB)
.\.venv\Scripts\python -m simulator.export --elders 200 --weeks 26      # simulated cohort -> simulator/output/weekly.csv
.\.venv\Scripts\python -m simulator.export --elders 5 --events          # also the raw events.csv
.\.venv\Scripts\python -m model.train                                   # train + evaluate -> model/artifacts/
.\.venv\Scripts\python backend\scripts\seed.py                          # demo users + elders
.\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --port 8000
npm --prefix frontend run dev
.\.venv\Scripts\python -m simulator.live                                # home units; 1 simulated week = 5 real minutes
.\.venv\Scripts\python backend\scripts\generate_clips.py                # ElevenLabs reminder clips (skipped without a key)
```

## Folders

| Folder | What's inside |
|---|---|
| `model/` | `events.py` (shared event format), `features.py` (loop-based, ready for the C port), `baseline.py`, `score.py` (model, or rule fallback), `flag.py` (2-week rule; falls/SOS immediate), `pipeline.py`, `train.py` (`load_dataset(path)` works for simulated or real data), `export_notes.md` (STM32Cube.AI / emlearn plan + parity test) |
| `simulator/` | `generate.py` (profiles: healthy, decline, bad_week, noisy), `prompts.py` (reminder → repeat → missed; buttons or press-to-talk), `export.py` (CSV), `live.py` (acts as the home unit against the API), `demo.py` |
| `backend/` | FastAPI app (`app/`), `scripts/seed.py`, `scripts/generate_clips.py`, tests |
| `frontend/` | React + Vite: landing page, login, family/caregiver dashboard (overview, routine calendar, signals, vitals, flags, alerts, reminders, medical records, care circle, monthly report), doctor view |
| `docs/` | `architecture.md`: data flow, what leaves the home, roles, stubs |

## Results so far (simulated data only)

`python -m model.train` holds out 60 simulated elders the model never saw (23 declining, 37 not):

| | Declines caught | Median weeks from onset to flag | Non-declining elders flagged |
|---|---|---|---|
| Gradient boosting | 22 / 23 | 3 | 0 / 37 |
| Rule fallback (z ≥ 2) | 23 / 23 | 4 | 4 / 37 |

These numbers come from data generated under our own assumptions, so they show that the pipeline works, not how accurate it will be on real people. In pitch material, label them as "early simulated result". The full report is saved to `model/artifacts/flag_model_info.json`.

## Privacy

- The home unit keeps the raw walking, night and voice events. It uploads three things, and the API rejects any other field:
  - weekly results: scores, flags and reason texts
  - a daily reminder log: per reminder, whether it was answered on time, late or missed, the reply delay, and button or voice
  - heart rate and SpO2 from the band, every 10 minutes while it's worn
- Medical records the family uploads are stored on the backend (`backend/uploads/`, git-ignored) and only the care circle can open them.
- Audio is never recorded, stored or uploaded. Only the recognised answer, the answer method and the reply timing are kept.
- Results are refused until consent is recorded for the person.
- The LLM summary gets anonymous results only: no name, no identifiers.
- Secrets live only in `.env`, which is git-ignored. `.env.example` lists every setting.

## Optional services

Every outside service works as a stub when its key is missing (see `.env.example`):

| Key | Service | Notes |
|---|---|---|
| `GEMINI_API_KEY` | family summary | |
| `ELEVENLABS_API_KEY` | reminder clips | |
| `FIREBASE_CREDENTIALS` | push | needs `firebase-admin`; delivery not wired yet |
| `SMS_API_KEY` | SMS | no provider chosen yet; that's a paid-service decision |
