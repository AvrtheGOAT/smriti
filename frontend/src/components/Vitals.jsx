import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api.js";
import { useChartColors } from "../theme.jsx";
import Icon from "./Icon.jsx";
import { ago } from "./DevicesCard.jsx";

const METRICS = {
  hr: { label: "Heart rate", unit: "bpm", usual: [50, 110], usualText: "Usual 50 to 110 bpm" },
  spo2: { label: "Blood oxygen", unit: "% SpO2", usual: [95, 100], usualText: "Usual 95% and above" },
};
const RANGES = { day: ["Last 24 hours", 1], week: ["Last 7 days", 7] };

/** Heart rate and SpO2 from the band, for trends. Not a medical device reading. */
export default function Vitals({ elder }) {
  const c = useChartColors();
  const [metric, setMetric] = useState("hr");
  const [range, setRange] = useState("day");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const first = elder.name.split(" ")[0];

  useEffect(() => {
    let live = true;
    const end = Math.floor(Date.now() / 1000);
    setData(null);
    api.vitals(elder.id, end - RANGES[range][1] * 86400, end + 60)
      .then((v) => { if (live) { setData(v); setError(""); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [elder.id, range]);

  const m = METRICS[metric];
  const values = (data || []).map((v) => v[metric]).filter((x) => x != null);
  const latest = [...(data || [])].reverse().find((v) => v.hr != null || v.spo2 != null);
  const tone = (k, v) => (v == null ? "" : v < METRICS[k].usual[0] || v > METRICS[k].usual[1] ? "warn" : "ok");
  const fmt = (t) => new Date(t * 1000).toLocaleString("en-IN", range === "day" ? { hour: "numeric", minute: "2-digit" } : { weekday: "short", hour: "numeric" });
  const tick = { fontSize: 13, fill: c.ink3 };

  return (
    <div className="stack">
      <div className="grid-12">
        {["hr", "spo2"].map((k) => (
          <section key={k} className="card span-4">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="muted small" style={{ fontWeight: 500 }}>{first}'s {METRICS[k].label.toLowerCase()}</span>
              {latest?.[k] != null && <span className={`badge tone-${tone(k, latest[k])}`}>{tone(k, latest[k]) === "ok" ? "In the usual range" : "Outside the usual range"}</span>}
            </div>
            <div className="row" style={{ alignItems: "baseline", margin: "12px 0" }}>
              <span className="metric">{latest?.[k] ?? "–"}</span><span className="muted small">{METRICS[k].unit}</span>
            </div>
            <p className="faint xs">{METRICS[k].usualText}{latest ? ` · ${ago(latest.time)}` : ""}</p>
          </section>
        ))}
        <section className="well span-4">
          <h2 className="card-title">Trends, not diagnosis</h2>
          <p className="muted small" style={{ marginTop: 8 }}>
            The band's optical sensor reads heart rate and blood oxygen every 10 minutes while it's worn. It isn't a medical device:
            use the trend to start a conversation with the doctor, not to decide anything on its own.
          </p>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">{m.label}, {RANGES[range][0].toLowerCase()}</h2>
            <p className="muted small">{values.length ? `${values.length} readings · lowest ${Math.min(...values)}, highest ${Math.max(...values)}` : "From the band"}</p>
          </div>
          <div className="row">
            <div className="segmented" role="group" aria-label="Choose what to show">
              {Object.entries(METRICS).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>{v.label}</button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Choose the time range">
              {Object.entries(RANGES).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)}>{k === "day" ? "24 h" : "7 days"}</button>
              ))}
            </div>
          </div>
        </div>
        {error ? <p className="banner-error"><Icon name="error" className="sm" />{error}</p>
          : data == null ? <p className="muted">Loading…</p>
          : values.length === 0 ? (
            <div className="empty-box"><Icon name="watch_off" /><p className="small" style={{ fontWeight: 600, marginTop: 4 }}>No readings in this period</p>
              <p className="muted small">The band may not have been worn, or the home unit was offline.</p></div>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <ReferenceArea y1={m.usual[0]} y2={m.usual[1]} fill={c.usual} fillOpacity={1} ifOverflow="hidden" />
                <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={fmt} tick={tick} stroke={c.grid} minTickGap={40} />
                <YAxis domain={metric === "hr" ? [40, "dataMax + 10"] : [85, 100]} tick={tick} stroke={c.grid} allowDecimals={false} />
                <Tooltip labelFormatter={(t) => new Date(t * 1000).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" })}
                  formatter={(v) => [`${v} ${m.unit}`, m.label]} contentStyle={{ background: c.surface, borderColor: c.grid, borderRadius: 10 }} />
                <Line dataKey={metric} stroke={c.line} strokeWidth={range === "day" ? 2 : 1.25} dot={false} isAnimationActive={false} connectNulls={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        <p className="legend" style={{ marginTop: 8 }}><span><span className="swatch swatch-usual" />usual range</span></p>
      </section>
    </div>
  );
}
