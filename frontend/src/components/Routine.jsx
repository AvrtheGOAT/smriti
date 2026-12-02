import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api.js";
import { useChartColors } from "../theme.jsx";
import Icon from "./Icon.jsx";
import { scoreState } from "./SignalCharts.jsx";

/* Routine: the prototype's reminder calendar, week chart and day timeline, fed by the home unit's
   daily reminder log (one line per reminder: answer and timing only). */

const DAY = 86400;
const MAX_MONTHS_BACK = 6;
const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const unix = (d) => Math.floor(d.getTime() / 1000);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
export const clock = (t) => new Date(t * 1000).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
export const fmtReply = (s) => (s == null ? "–" : s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${pad(Math.round(s % 60))} s`);

// Red stays reserved for falls and SOS: late is blue, missed is amber.
export const STATUS = {
  on_time: { label: "Answered", tone: "ok", icon: "check" },
  late: { label: "Answered late", tone: "info", icon: "schedule" },
  missed: { label: "Missed", tone: "warn", icon: "priority_high" },
};
const KIND_ICON = { medicine: "medication", meal: "restaurant", checkin: "record_voice_over" };

export function stats(entries) {
  const replies = entries.filter((e) => e.reply_s != null).map((e) => e.reply_s);
  return {
    total: entries.length,
    onTime: entries.filter((e) => e.status === "on_time").length,
    late: entries.filter((e) => e.status === "late").length,
    missed: entries.filter((e) => e.status === "missed").length,
    avgReply: replies.length ? replies.reduce((a, b) => a + b, 0) / replies.length : null,
    slowest: replies.length ? Math.max(...replies) : null,
    voice: entries.filter((e) => e.method === "voice").length,
  };
}

function byDay(log) {
  const map = {};
  for (const e of log) (map[dayKey(new Date(e.due * 1000))] ||= []).push(e);
  return map;
}

function Tile({ label, value, sub, tone }) {
  return (
    <div className="stat-tile">
      <div className="muted small">{label}</div>
      <div className={`stat-value ${tone ? `text-${tone}` : ""}`}>{value}</div>
      {sub && <div className="faint xs">{sub}</div>}
    </div>
  );
}

function Calendar({ month, setMonth, map, selected, onPick }) {
  const today = dayKey(new Date());
  const first = new Date(month.y, month.m, 1);
  const days = new Date(month.y, month.m + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const now = new Date();
  const back = (now.getFullYear() - month.y) * 12 + (now.getMonth() - month.m);
  let total = 0, missed = 0;
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(<span key={`pad${i}`} />);
  for (let d = 1; d <= days; d++) {
    const date = new Date(month.y, month.m, d);
    const k = dayKey(date);
    const rs = map[k] || [];
    const n = rs.length;
    const mi = rs.filter((r) => r.status === "missed").length;
    total += n;
    missed += mi;
    const share = n ? (n - mi) / n : null;
    const tone = share == null ? "none" : share === 1 ? "all" : share >= 0.5 ? "some" : "most";
    const future = k > today;
    const label = `${date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}: ${n ? `${n - mi} of ${n} answered` : "no reminders"}`;
    cells.push(
      <button key={k} type="button" className={`cal-day cal-${tone} ${k === selected ? "is-selected" : ""} ${k === today ? "is-today" : ""}`}
        disabled={future} aria-pressed={k === selected} aria-label={label} onClick={() => onPick(k)}>
        <span className="cal-num">{d}</span>
        {n > 0 && <span className="cal-count">{n - mi}/{n}</span>}
      </button>
    );
  }
  const go = (delta) => {
    let m = month.m + delta, y = month.y;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    setMonth({ y, m });
  };
  return (
    <section className="card span-8">
      <div className="card-head">
        <div>
          <h2 className="card-title">Reminder calendar</h2>
          <p className="muted small">Share of reminders and check-ins answered each day</p>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" onClick={() => go(-1)} disabled={back >= MAX_MONTHS_BACK} aria-label="Previous month"><Icon name="chevron_left" /></button>
          <span className="cal-title">{first.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</span>
          <button className="icon-btn" onClick={() => go(1)} disabled={back <= 0} aria-label="Next month"><Icon name="chevron_right" /></button>
        </div>
      </div>
      <div className="cal-grid cal-week" aria-hidden="true">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="cal-grid" role="group" aria-label="Reminder calendar">{cells}</div>
      <div className="legend" style={{ marginTop: 16 }}>
        <span><i className="cal-key cal-all" />All answered</span>
        <span><i className="cal-key cal-some" />Some missed</span>
        <span><i className="cal-key cal-most" />Most missed</span>
        <span><i className="cal-key cal-none" />No reminders</span>
        <strong style={{ marginLeft: "auto" }}>{total ? `This month: ${total - missed} of ${total} answered, ${missed} missed` : "No reminders this month"}</strong>
      </div>
    </section>
  );
}

function Pattern({ elder, results, week }) {
  const first = elder.name.split(" ")[0];
  const last = [...results].reverse().find((r) => r.status === "scored");
  const v = last?.signals?.routine;
  const st = scoreState(v);
  const reasons = (last?.reasons || []).filter((r) => r.feature.startsWith("routine"));
  const pct = week.total ? Math.round((100 * (week.total - week.missed)) / week.total) : null;
  const learning = !last;
  return (
    <section className="card span-4 self-start">
      <div className="card-head">
        <h2 className="card-title">{first}'s pattern</h2>
        <div style={{ textAlign: "right" }}>
          <div className="metric">{pct == null ? "–" : `${pct}%`}</div>
          <div className="faint xs">answered in the chosen week</div>
        </div>
      </div>
      <div className={`pattern-box tone-${learning ? "info" : st.tone}`}>
        <Icon name={learning ? "hourglass_top" : st.tone === "ok" ? "check_circle" : "psychology_alt"} className="sm" />
        <div>
          <p className="pattern-title">{learning ? "Still learning their usual" : st.tone === "ok" ? "Routine looks like their usual" : st.tone === "warn" ? "Routine has changed" : "Routine a little different"}</p>
          <p className="small">
            {learning
              ? "The pattern appears after the first month."
              : `Compared with ${first}'s own first month, in the latest scored week.`}
          </p>
          {reasons.length > 0 && <ul className="small" style={{ margin: "6px 0 0", paddingLeft: 18 }}>{reasons.map((r) => <li key={r.feature}>{r.text}</li>)}</ul>}
        </div>
      </div>
      <p className="faint xs" style={{ marginTop: 12 }}>From the weekly result worked out on the home unit. Smriti never diagnoses.</p>
    </section>
  );
}

function WeekCard({ start, map }) {
  const c = useChartColors();
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const prevDays = Array.from({ length: 7 }, (_, i) => addDays(start, i - 7));
  const flat = (ds) => ds.flatMap((d) => map[dayKey(d)] || []);
  const w = stats(flat(days));
  const p = stats(flat(prevDays));
  const pct = w.total ? Math.round((100 * (w.total - w.missed)) / w.total) : null;
  const ppct = p.total ? Math.round((100 * (p.total - p.missed)) / p.total) : null;
  const delta = pct != null && ppct != null ? pct - ppct : null;
  const end = days[6];
  const title = `Week of ${start.getDate()}${start.getMonth() === end.getMonth() ? "" : " " + start.toLocaleDateString("en-IN", { month: "short" })}–${end.getDate()} ${end.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`;
  const data = days.map((d) => {
    const s = stats(map[dayKey(d)] || []);
    return { day: d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }), onTime: s.onTime, late: s.late, missed: s.missed,
      reply: s.avgReply == null ? null : Math.round(s.avgReply) };
  });
  const tick = { fontSize: 13, fill: c.ink3 };
  return (
    <section className="card span-12">
      <div className="card-head">
        <div>
          <h2 className="card-title">{title}</h2>
          <p className="muted small">Reminders answered on time, late and missed each day, with the average reply time</p>
        </div>
      </div>
      <div className="stat-grid">
        <Tile label="Answered" value={pct == null ? "–" : `${pct}%`} sub={w.total ? `${w.total - w.missed} of ${w.total} reminders` : "No reminders"}
          tone={pct == null ? "" : pct >= 90 ? "ok" : "warn"} />
        <Tile label="Compared with the week before" value={delta == null ? "–" : `${delta > 0 ? "+" : ""}${delta} pts`}
          sub={ppct == null ? "Not enough history" : `Week before: ${ppct}%`} tone={delta == null ? "" : delta >= 0 ? "ok" : "warn"} />
        <Tile label="Average reply time" value={fmtReply(w.avgReply)} sub={p.avgReply != null ? `Week before: ${fmtReply(p.avgReply)}` : ""} />
        <Tile label="Missed" value={String(w.missed)} sub={`${w.late} answered late`} tone={w.missed ? "warn" : "ok"} />
      </div>
      {w.total === 0 ? (
        <p className="muted" style={{ marginTop: 20 }}>No reminders this week yet.</p>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={c.grid} vertical={false} />
            <XAxis dataKey="day" tick={tick} stroke={c.grid} />
            <YAxis yAxisId="n" allowDecimals={false} tick={tick} stroke={c.grid} />
            <YAxis yAxisId="s" orientation="right" tick={tick} stroke={c.grid} unit=" s" />
            <Tooltip contentStyle={{ background: c.surface, borderColor: c.grid, borderRadius: 10 }}
              formatter={(v, name) => (name === "Average reply" ? [fmtReply(v), name] : [v, name])} />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            <Bar yAxisId="n" dataKey="onTime" name="On time" stackId="r" fill={c.ok} maxBarSize={44} />
            <Bar yAxisId="n" dataKey="late" name="Late" stackId="r" fill={c.info} maxBarSize={44} />
            <Bar yAxisId="n" dataKey="missed" name="Missed" stackId="r" fill={c.warn} radius={[4, 4, 0, 0]} maxBarSize={44} />
            <Line yAxisId="s" dataKey="reply" name="Average reply" stroke={c.line} strokeWidth={2.5} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </section>
  );
}

function DayCard({ elderId, k, map, alerts, cardRef, onBack }) {
  const [vitals, setVitals] = useState(null);
  const date = parseKey(k);
  const isToday = k === dayKey(new Date());
  const rs = (map[k] || []).slice().sort((a, b) => a.due - b.due);
  const s = stats(rs);
  const start = unix(date), end = unix(addDays(date, 1));
  const dayAlerts = alerts.filter((a) => a.time >= start && a.time < end);

  useEffect(() => {
    let live = true;
    setVitals(null);
    api.vitals(elderId, start, end).then((v) => live && setVitals(v)).catch(() => live && setVitals([]));
    return () => { live = false; };
  }, [elderId, start, end]);

  const items = [
    ...rs.map((r) => {
      const st = STATUS[r.status];
      const how = r.method === "voice" ? "by voice" : "with the band buttons";
      const detail = r.status === "missed"
        ? "No answer after the reminder and 2 repeats."
        : `Answered ${how}${r.answer === "no" ? ", said no" : ""}, ${fmtReply(r.reply_s)} after it was due.`;
      return { t: r.due, icon: KIND_ICON[r.kind] || "alarm", tone: st.tone, title: `${r.label}, due ${clock(r.due)}`, detail, tag: st.label };
    }),
    ...dayAlerts.map((a) => ({
      t: a.time, icon: a.kind === "change" ? "insights" : a.kind === "sos" ? "sos" : "personal_injury",
      tone: a.urgent ? "danger" : "warn", title: a.text,
      detail: a.status === "open" ? "Nobody has said they're handling it." : a.handled_by ? `${a.handled_by} handled it.` : "Resolved.",
      tag: a.status === "open" ? "Open" : "Handled",
    })),
  ].sort((a, b) => a.t - b.t);

  const hr = (vitals || []).map((v) => v.hr).filter((x) => x != null);
  const sp = (vitals || []).map((v) => v.spo2).filter((x) => x != null);
  const avg = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  const falls = dayAlerts.filter((a) => a.kind === "fall").length;

  return (
    <section className="card span-12" ref={cardRef} tabIndex={-1} aria-live="polite">
      <div className="card-head">
        <h2 className="card-title">{isToday ? "Today, " : ""}{date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2>
        <button className="btn btn-ghost text-accent" onClick={onBack}><Icon name="arrow_upward" className="sm" />Back to calendar</button>
      </div>
      <div className="stat-grid">
        <Tile label="Reminders answered" value={s.total ? `${s.total - s.missed}/${s.total}` : "–"} sub={s.total ? `${s.missed} missed, ${s.late} late` : "No reminders"}
          tone={!s.total ? "" : s.missed === 0 ? "ok" : "warn"} />
        <Tile label="Average reply time" value={fmtReply(s.avgReply)} sub={s.slowest != null ? `Slowest: ${fmtReply(s.slowest)}` : ""} />
        <Tile label="Alerts" value={String(dayAlerts.length)} sub={dayAlerts.length ? `${dayAlerts.filter((a) => a.status !== "open").length} handled` : "None"}
          tone={dayAlerts.some((a) => a.urgent) ? "danger" : dayAlerts.length ? "warn" : "ok"} />
        <Tile label="Answered by voice" value={String(s.voice)} sub="yes / no / haan / nahi, timing only" />
      </div>
      <div className="grid-12" style={{ marginTop: 24 }}>
        <div className="span-7">
          <h3 style={{ marginBottom: 12 }}>Timeline</h3>
          {items.length === 0 ? <p className="muted">Nothing recorded on this day.</p> : (
            <ol className="timeline">
              {items.map((i, n) => (
                <li key={n}>
                  <span className={`tl-dot tone-${i.tone}`} />
                  <div className="tl-row">
                    <div style={{ minWidth: 0 }}>
                      <div className="faint xs">{clock(i.t)}</div>
                      <div className="tl-title"><Icon name={i.icon} className="sm faint" />{i.title}</div>
                      <div className="muted small">{i.detail}</div>
                    </div>
                    <span className={`badge tone-${i.tone}`}>{i.tag}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="span-5">
          <h3 style={{ marginBottom: 12 }}>Band readings that day</h3>
          {vitals == null ? <p className="muted">Loading…</p> : hr.length === 0 && sp.length === 0 ? (
            <div className="empty-box">
              <Icon name="watch_off" />
              <p className="small" style={{ fontWeight: 600, marginTop: 4 }}>No band readings</p>
              <p className="muted small">The band wasn't sending data, or readings from this day are no longer kept.</p>
            </div>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              <div className="stat-tile">
                <div className="muted small">Heart rate</div>
                <div className="stat-value">{avg(hr)} <span className="muted small">bpm average</span></div>
                <div className="muted small">Lowest {Math.min(...hr)}, highest {Math.max(...hr)}</div>
              </div>
              <div className="stat-tile">
                <div className="muted small">Blood oxygen (SpO2)</div>
                <div className="stat-value">{avg(sp)}<span className="muted small">% average</span></div>
                <div className="muted small">Lowest {Math.min(...sp)}%, highest {Math.max(...sp)}%</div>
              </div>
              <div className="stat-tile row" style={{ justifyContent: "space-between" }}>
                <div>
                  <div className="muted small">Falls detected</div>
                  <div className={`stat-value ${falls ? "text-danger" : "text-ok"}`}>{falls}</div>
                </div>
                <div className="faint xs" style={{ textAlign: "right" }}>{(vitals || []).length} readings<br />from the band</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Routine({ elder, results, alerts }) {
  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(dayKey(now));
  const [log, setLog] = useState(null);
  const [error, setError] = useState("");
  const dayRef = useRef(null);

  // moving to another month selects its last day that isn't in the future
  const changeMonth = (m) => {
    setMonth(m);
    const last = new Date(m.y, m.m + 1, 0);
    setSelected(dayKey(last > now ? now : last));
  };

  const weekStart = mondayOf(parseKey(selected));
  const from = new Date(Math.min(new Date(month.y, month.m, 1), addDays(weekStart, -7)));
  const to = new Date(Math.max(new Date(month.y, month.m + 1, 1), addDays(weekStart, 7)));
  const range = `${unix(from)}-${unix(to)}`;

  useEffect(() => {
    let live = true;
    const [s, e] = range.split("-").map(Number);
    api.reminderLog(elder.id, s, e).then((l) => { if (live) { setLog(l); setError(""); } })
      .catch((err) => live && setError(err.message));
    return () => { live = false; };
  }, [elder.id, range]);

  const map = useMemo(() => byDay(log || []), [log]);
  const week = stats(Array.from({ length: 7 }, (_, i) => map[dayKey(addDays(weekStart, i))] || []).flat());

  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pick = (k) => {
    setSelected(k);
    requestAnimationFrame(() => {
      dayRef.current?.scrollIntoView({ behavior: reduce() ? "auto" : "smooth", block: "start" });
      dayRef.current?.focus({ preventScroll: true });
    });
  };

  if (error) return <p className="banner-error" role="alert"><Icon name="error" className="sm" />{error}</p>;
  if (!log) return <p className="muted">Loading the reminder log…</p>;
  return (
    <div className="grid-12">
      <Calendar month={month} setMonth={changeMonth} map={map} selected={selected} onPick={pick} />
      <Pattern elder={elder} results={results} week={week} />
      <WeekCard start={weekStart} map={map} />
      <DayCard elderId={elder.id} k={selected} map={map} alerts={alerts} cardRef={dayRef}
        onBack={() => document.querySelector(".cal-grid[role=group]")?.scrollIntoView({ behavior: reduce() ? "auto" : "smooth", block: "center" })} />
    </div>
  );
}
