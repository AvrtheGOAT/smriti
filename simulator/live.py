"""Live mode: act as the home unit for each demo elder, on a sped-up clock.

    python -m simulator.live                      # all demo elders, 1 simulated week = 5 real minutes
    python -m simulator.live --speed 20160 --weeks 2 --elder ramesh

Run backend/scripts/seed.py first (it writes the device keys this uses).

What each simulated home unit does, like the real one will:
  - fetches its config (reminder times, language) from the backend every simulated day,
    so edits made on the dashboard take effect
  - runs the prompts, collects events from the band, keeps ALL raw events locally
  - sends a fall or SOS alert at once
  - at the end of each day: uploads the reminder log and the band's heart-rate/SpO2 readings
  - at the end of each week: features -> baseline -> score -> 2-week rule on-device,
    then uploads only that week's result
  - sends a heartbeat every 30 real seconds

Note: the simulated clock runs ahead of the real calendar, so live weeks are dated in the future.
"""

import argparse
import asyncio
import json
import logging
import time

import httpx

from model import events as ev
from model.features import WEEK_SECONDS, features_by_week
from model.pipeline import run_weeks
from model.score import Scorer
from simulator.demo import DEMO_ELDERS, STATE_PATH, demo_elder
from simulator.generate import DAY, generate_day
from simulator.uploads import reminder_log, vitals_day

log = logging.getLogger("smriti.live")


class HomeUnit:
    def __init__(self, spec, entry, state, api, speed, max_weeks, scorer):
        self.spec = spec
        self.entry = entry
        self.api = api.rstrip("/")
        self.speed = speed
        self.max_weeks = max_weeks
        self.scorer = scorer
        self.start_s = state["start_s"]
        self.first_live_day = state["history_weeks"] * 7
        self.person = demo_elder(spec)
        self.headers = {"X-Device-Id": entry["home_device"], "X-Device-Key": entry["home_key"]}
        self.band_headers = {"X-Device-Id": entry["band_device"], "X-Device-Key": entry["band_key"]}
        self.events = []  # raw events: stay on the home unit

    def sim_now(self, real_t0, sim_t0):
        return sim_t0 + (time.monotonic() - real_t0) * self.speed

    async def config(self, client):
        r = await client.get(self.api + "/device/config", headers=self.headers)
        r.raise_for_status()
        return r.json()

    async def run(self):
        name = self.spec["name"]
        async with httpx.AsyncClient(timeout=15) as client:
            cfg = await self.config(client)
            # the home unit already holds its earlier weeks locally (regenerated deterministically)
            for day in range(self.first_live_day):
                self.events.extend(generate_day(self.person, day, self.start_s, cfg["reminders"]))
            sim_t0 = self.start_s + self.first_live_day * DAY
            real_t0 = time.monotonic()
            last_beat = 0.0
            day = self.first_live_day
            weeks_done = 0
            log.info("%s: live from %s, 1 sim week = %.0f real seconds", name,
                     time.strftime("%d %b", time.localtime(sim_t0)), WEEK_SECONDS / self.speed)
            while self.max_weeks is None or weeks_done < self.max_weeks:
                cfg = await self.config(client)  # pick up reminder edits
                todays = generate_day(self.person, day, self.start_s, cfg["reminders"])
                todays.sort(key=lambda e: e["time"])
                for e in todays:
                    while self.sim_now(real_t0, sim_t0) < e["time"]:
                        await asyncio.sleep(min(0.5, (e["time"] - self.sim_now(real_t0, sim_t0)) / self.speed + 0.01))
                        if time.monotonic() - last_beat > 30:
                            last_beat = time.monotonic()
                            await client.post(self.api + "/device/heartbeat", json={"battery": 80}, headers=self.headers)
                    self.events.append(e)
                    if e["type"] in ev.IMMEDIATE_TYPES:
                        r = await client.post(self.api + "/device/alert", json={"kind": e["type"], "time": e["time"]},
                                              headers=self.headers)
                        log.info("%s: %s alert sent (%s)", name, e["type"], r.status_code)
                await self.end_of_day(client, todays, cfg["reminders"], day)
                day += 1
                if day % 7 == 0:
                    await self.end_of_week(client, day // 7 - 1)
                    weeks_done += 1

    async def end_of_day(self, client, todays, reminders, day):
        """Daily uploads: the reminder log (answers and timing only) and the band's heart-rate/SpO2 readings."""
        entries = reminder_log(todays, reminders)
        r1 = await client.post(self.api + "/device/reminder-log", json={"entries": entries}, headers=self.headers)
        readings = vitals_day(self.person, day, self.start_s)
        r2 = await client.post(self.api + "/device/vitals", json={"readings": readings}, headers=self.band_headers)
        await client.post(self.api + "/device/heartbeat", json={"battery": 70 + day % 25}, headers=self.band_headers)
        if r1.status_code != 200 or r2.status_code != 200:
            log.warning("%s: daily upload failed (log %s, vitals %s)", self.spec["name"], r1.status_code, r2.status_code)

    async def end_of_week(self, client, week):
        weekly = [(w, f) for w, f in features_by_week(self.events, self.start_s) if w <= week]
        results, _ = run_weeks(weekly, self.scorer, self.start_s)
        latest = results[-1]
        r = await client.post(self.api + "/device/results", json={"results": [latest]}, headers=self.headers)
        log.info("%s: week %d uploaded (overall=%s changed=%s flagged=%s) -> %s", self.spec["name"], week,
                 latest["overall"], latest["changed"], latest["flagged"], r.status_code)


async def main_async(args):
    with open(args.state, encoding="utf-8") as f:
        state = json.load(f)
    api = args.api or state.get("api", "http://localhost:8000")
    scorer = Scorer()
    by_key = {e["key"]: e for e in state["elders"]}
    units = []
    for spec in DEMO_ELDERS:
        if args.elder and spec["key"] != args.elder:
            continue
        if spec["key"] in by_key:
            units.append(HomeUnit(spec, by_key[spec["key"]], state, api, args.speed, args.weeks, scorer))
    if not units:
        raise SystemExit("No matching demo elder in %s; run backend/scripts/seed.py first" % args.state)
    await asyncio.gather(*(u.run() for u in units))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Simulated home units playing events into the backend")
    ap.add_argument("--api", default=None, help="backend URL (default from demo state)")
    ap.add_argument("--state", default=STATE_PATH)
    ap.add_argument("--speed", type=float, default=WEEK_SECONDS / 300.0, help="simulated seconds per real second")
    ap.add_argument("--weeks", type=int, default=None, help="stop after this many live weeks")
    ap.add_argument("--elder", default=None, help="only this demo elder (kamala, ramesh, farida, joseph)")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    asyncio.run(main_async(args))


if __name__ == "__main__":
    main()
