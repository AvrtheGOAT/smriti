import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartColors } from "../theme.jsx";

export const SIGNALS = [
  { key: "routine", icon: "medication", title: "Daily routine", help: "Medicine and meal reminders: missed, late, or needing a repeat" },
  { key: "voice", icon: "record_voice_over", title: "Replies", help: "How long replies take in check-ins, and hesitation. Timing only, never the words." },
  { key: "movement", icon: "directions_walk", title: "Walking", help: "Walking speed and how steady each step is" },
  { key: "night", icon: "bedtime", title: "Nights", help: "Restless time and getting out of bed at night" },
];

/** Plain words for a signal score (0 = their usual, 2+ = a clear change). */
export function scoreState(v) {
  if (v == null) return { label: "No data yet", tone: "info" };
  if (v >= 2) return { label: "Changed", tone: "warn" };
  if (v >= 1) return { label: "A little different", tone: "info" };
  return { label: "As usual", tone: "ok" };
}

export const fmtWeek = (ts) => new Date(ts * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Small trend line for the overview tiles. */
export function Sparkline({ values }) {
  const pts = values.filter((v) => v != null);
  if (pts.length < 2) return <svg aria-hidden="true" />;
  const lo = Math.min(-2, ...pts);
  const hi = Math.max(4, ...pts);
  const y = (v) => 22 - ((v - lo) / (hi - lo)) * 20;
  const d = pts.map((v, i) => `${i ? "L" : "M"}${((i / (pts.length - 1)) * 100).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="100" y1={y(2)} y2={y(2)} stroke="currentColor" strokeOpacity=".25" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const v = payload[0].value;
  const words = v == null ? "no data" : v >= 2 ? "clearly different from usual" : v >= 1 ? "a little different" : "as usual";
  return (
    <div className="chart-tip">
      <strong>Week of {label}</strong>
      <div>{words}</div>
      {v != null && <div className="faint">score {v.toFixed(1)}</div>}
    </div>
  );
}

export default function SignalCharts({ results }) {
  const c = useChartColors();
  const scored = results.filter((r) => r.status === "scored");
  if (!scored.length) {
    return <div className="card"><p className="muted">Charts appear after the first month, once Smriti has learned their usual.</p></div>;
  }
  const data = scored.map((r) => ({ week: fmtWeek(r.week_start), flagged: r.flagged, ...(r.signals || {}) }));
  const flaggedWeeks = data.filter((d) => d.flagged).map((d) => d.week);
  const tick = { fontSize: 13, fill: c.ink3 };
  return (
    <>
      <div className="legend">
        <span><span className="swatch swatch-usual" />their usual range</span>
        <span><span className="swatch swatch-line" />clear change (score 2)</span>
        <span><span className="swatch swatch-flag" />flagged weeks</span>
      </div>
      <div className="chart-grid">
        {SIGNALS.map((s) => {
          const values = data.map((d) => d[s.key]).filter((v) => v != null);
          const top = Math.max(4, Math.ceil(Math.max(...values, 0)) + 1);
          const bottom = Math.min(-2, Math.floor(Math.min(...values, 0)));
          const state = scoreState(values[values.length - 1]);
          return (
            <section key={s.key} className="card">
              <div className="card-head">
                <h2 className="card-title">{s.title}</h2>
                <span className={`badge tone-${state.tone}`}>{state.label}</span>
              </div>
              <p className="chart-help">{s.help}</p>
              <ResponsiveContainer width="100%" height={210}>
                <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                  <CartesianGrid stroke={c.grid} vertical={false} />
                  <ReferenceArea y1={-1} y2={1} fill={c.usual} fillOpacity={1} ifOverflow="hidden" />
                  {flaggedWeeks.length > 0 && (
                    <ReferenceArea x1={flaggedWeeks[0]} x2={flaggedWeeks[flaggedWeeks.length - 1]} fill={c.flagged} fillOpacity={1} />
                  )}
                  <ReferenceLine y={2} stroke={c.change} strokeDasharray="5 4" />
                  <XAxis dataKey="week" tick={tick} stroke={c.grid} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis domain={[bottom, top]} tick={tick} stroke={c.grid} allowDecimals={false} />
                  <Tooltip content={<ChartTip />} />
                  <Line type="monotone" dataKey={s.key} stroke={c.line} strokeWidth={2.5} dot={false} connectNulls isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </section>
          );
        })}
      </div>
    </>
  );
}
