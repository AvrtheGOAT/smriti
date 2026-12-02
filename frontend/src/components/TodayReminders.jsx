import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import Icon from "./Icon.jsx";
import { clock, dayKey, fmtReply, STATUS } from "./Routine.jsx";

const DAY = 86400;
const KIND_ICON = { medicine: "medication", meal: "restaurant", checkin: "record_voice_over" };

/** Today's reminders as a timeline: answered, late, missed, or still to come. */
export default function TodayReminders({ elderId, compact = false }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const start = Math.floor(midnight.getTime() / 1000);
    Promise.all([api.reminders(elderId), api.reminderLog(elderId, start, start + DAY)])
      .then(([cfg, log]) => live && setState({ reminders: cfg.reminders.filter((r) => r.enabled), log, start }))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [elderId]);

  if (error) return <section className="card"><h2 className="card-title">Today's reminders</h2><p className="banner-error">{error}</p></section>;
  if (!state) return <section className="card"><h2 className="card-title">Today's reminders</h2><p className="muted">Loading…</p></section>;

  const now = Date.now() / 1000;
  const rows = state.reminders.map((r) => {
    const [h, m] = r.time.split(":").map(Number);
    const due = state.start + h * 3600 + m * 60;
    const done = state.log.find((x) => x.reminder_id === r.id && dayKey(new Date(x.due * 1000)) === dayKey(new Date(due * 1000)));
    return { r, due, done };
  });
  const finished = rows.filter((x) => x.done);
  const answered = finished.filter((x) => x.done.status !== "missed").length;

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title">Today's reminders</h2>
          <p className="muted small">Shown on the band and spoken by the home unit</p>
        </div>
        <span className="badge tone-ok">{answered}/{finished.length} answered so far</span>
      </div>
      <ol className="timeline">
        {rows.map(({ r, due, done }) => {
          const st = done ? STATUS[done.status] : null;
          const tone = st ? st.tone : "none";
          const text = done
            ? done.status === "missed" ? "No answer after 2 repeats"
              : `${done.method === "voice" ? "By voice" : "Band button"}, ${fmtReply(done.reply_s)}${done.answer === "no" ? ", said no" : ""}`
            : due > now ? `Coming up at ${clock(due)}` : "Waiting for an answer";
          return (
            <li key={r.id}>
              <span className={`tl-dot tone-${tone}`} />
              <div className="tl-row">
                <div style={{ minWidth: 0 }}>
                  <div className="tl-title"><Icon name={KIND_ICON[r.kind]} className="sm faint" />{r.label}</div>
                  <div className="muted small">{clock(due)} · {text}</div>
                </div>
                {st ? <span className={`badge tone-${st.tone}`}>{st.label}</span> : <span className="faint small">{due > now ? "Later" : "Pending"}</span>}
              </div>
            </li>
          );
        })}
      </ol>
      {compact && <Link to={`/elders/${elderId}/routine`} className="btn btn-ghost text-accent" style={{ marginTop: 8 }}>Open the calendar<Icon name="arrow_forward" className="sm" /></Link>}
    </section>
  );
}
