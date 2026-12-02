import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import AlertList, { AlertActions, fmtTime, KIND } from "../components/AlertList.jsx";
import CirclePanel from "../components/CirclePanel.jsx";
import DevicesCard from "../components/DevicesCard.jsx";
import Icon from "../components/Icon.jsx";
import { ElderProfilePanel } from "../components/ProfilePanels.jsx";
import Records from "../components/Records.jsx";
import ReminderEditor from "../components/ReminderEditor.jsx";
import Routine from "../components/Routine.jsx";
import TodayReminders from "../components/TodayReminders.jsx";
import Vitals from "../components/Vitals.jsx";
import ReportDownload from "../components/ReportDownload.jsx";
import Shell, { initials } from "../components/Shell.jsx";
import SignalCharts, { fmtWeek, scoreState, SIGNALS, Sparkline } from "../components/SignalCharts.jsx";
import StatusBadge from "../components/StatusBadge.jsx";

const fmtDate = (ts) => new Date(ts * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
const BASELINE_WEEKS = 4;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const TABS = [
  { tab: "", icon: "home", label: "Overview", title: "Overview" },
  { tab: "routine", icon: "calendar_month", label: "Routine", title: "Routine and reminders" },
  { tab: "signals", icon: "monitoring", label: "Signals", title: "How things are going" },
  { tab: "vitals", icon: "monitor_heart", label: "Vitals", title: "Vitals" },
  { tab: "flags", icon: "flag", label: "Flags", title: "Flags" },
  { tab: "alerts", icon: "notifications_active", label: "Alerts", title: "Alerts" },
  { tab: "reminders", icon: "alarm", label: "Reminders", title: "Reminders", hideFor: ["doctor"] },
  { tab: "records", icon: "folder_shared", label: "Records", title: "Medical records" },
  { tab: "circle", icon: "diversity_1", label: "Care circle", title: "Care circle" },
  { tab: "report", icon: "description", label: "Monthly report", title: "Monthly report" },
];

function UrgentBanner({ alerts, canAct, onChange }) {
  const urgent = alerts.filter((a) => a.urgent && a.status === "open");
  if (!urgent.length) return null;
  const a = urgent[0];
  return (
    <div className="urgent-banner" role="alert">
      <div className="lead">
        <span className="urgent-mark"><Icon name={(KIND[a.kind] || {}).icon || "warning"} filled /></span>
        <div>
          <h2>{a.text}</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            {fmtTime(a.time)}. Nobody has said they're handling it yet.
            {urgent.length > 1 && ` ${urgent.length - 1} more urgent alert${urgent.length > 2 ? "s" : ""} open.`}
          </p>
        </div>
      </div>
      {canAct && <AlertActions alert={a} onChange={onChange} />}
    </div>
  );
}

function Overview({ elder, results, alerts, summary, isDoctor, onChange }) {
  const first = elder.name.split(" ")[0];
  const scored = results.filter((r) => r.status === "scored");
  const last = scored[scored.length - 1];
  const recent = scored.slice(-12);
  const flagged = scored.filter((r) => r.flagged).length;
  const openAlerts = alerts.filter((a) => a.status === "open").length;
  const handling = alerts.filter((a) => a.status === "handling").length;
  const learned = Math.min(results.length, BASELINE_WEEKS);

  return (
    <>
      <UrgentBanner alerts={alerts} canAct={!isDoctor} onChange={onChange} />
      <div className="grid-12">
        <section className="card span-8">
          <div className="card-head">
            <h2 className="card-title">Right now</h2>
            <StatusBadge level={elder.status.level} />
          </div>
          <p className="now-headline">{elder.status.headline}</p>
          <p className="now-detail">{elder.status.detail}</p>
          {!isDoctor && summary && (
            <div className="well plain-words">
              <h3><Icon name="chat" />This week in plain words</h3>
              <p>{summary.text}</p>
              {summary.source === "template" && <p className="faint xs" style={{ marginTop: 8 }}>Written from a template (no AI key set).</p>}
            </div>
          )}
        </section>
        <section className="card span-4">
          <div className="card-head"><h2 className="card-title">At a glance</h2><Icon name="info" className="faint" /></div>
          <dl className="kv">
            <div><dt>Their usual</dt><dd>{learned >= BASELINE_WEEKS ? "Learned" : `Week ${learned} of ${BASELINE_WEEKS}`}</dd></div>
            <div><dt>Weeks of data</dt><dd>{results.length}</dd></div>
            <div><dt>Flagged weeks</dt><dd>{flagged}</dd></div>
            <div><dt>Alerts waiting for someone</dt><dd className={openAlerts ? "text-danger" : ""}>{openAlerts}</dd></div>
            {handling > 0 && <div><dt>Alerts being handled</dt><dd>{handling}</dd></div>}
            <div><dt>Latest week</dt><dd>{last ? fmtDate(last.week_start) : "None yet"}</dd></div>
          </dl>
        </section>
      </div>

      <div className="grid-12">
        <div className="span-8"><TodayReminders elderId={elder.id} compact /></div>
        <div className="span-4"><DevicesCard devices={elder.devices} /></div>
      </div>

      <section className="card flush">
        <div className="tile-head">
          <div>
            <h2 className="card-title">This week, compared with {first}'s usual</h2>
            <p className="muted small">The last 12 weeks. The dashed line is a clear change.</p>
          </div>
          <Link to={`/elders/${elder.id}/signals`} className="btn btn-ghost text-accent">See the trends<Icon name="arrow_forward" className="sm" /></Link>
        </div>
        <div className="signal-tiles">
          {SIGNALS.map((s) => {
            const v = last?.signals?.[s.key];
            const st = scoreState(v);
            return (
              <Link key={s.key} to={`/elders/${elder.id}/signals`} className="signal-tile">
                <span className="signal-tile-top"><Icon name={s.icon} />{s.title}</span>
                <span><span className={`badge tone-${st.tone}`}>{st.label}</span></span>
                <span className="text-accent"><Sparkline values={recent.map((r) => r.signals?.[s.key])} /></span>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Flags({ results }) {
  const flagged = results.filter((r) => r.flagged).reverse();
  const nameOf = Object.fromEntries(SIGNALS.map((s) => [s.key, s.title]));
  return (
    <div className="grid-12">
      <section className="card span-8">
        <div className="card-head">
          <div>
            <h2 className="card-title">Flagged weeks</h2>
            <p className="muted small">Newest first</p>
          </div>
          <span className="badge tone-info">{flagged.length} week{flagged.length === 1 ? "" : "s"}</span>
        </div>
        {flagged.length === 0 ? (
          <p className="muted">No flags. A flag needs change in 2 or more weeks in a row.</p>
        ) : (
          <ul className="flag-list">
            {flagged.map((r) => {
              const changed = Object.entries(r.signals || {}).filter(([, v]) => v != null && v >= 2).map(([k]) => nameOf[k] || k);
              return (
                <li key={r.week_index}>
                  <span className="alert-icon tone-warn"><Icon name="flag" className="sm" /></span>
                  <div>
                    <p className="flag-when">Week of {fmtDate(r.week_start)}</p>
                    <p className="flag-why">{cap(r.reasons.map((x) => x.text).join(", ") || "several small changes")}.</p>
                    {changed.length > 0 && <div className="chips">{changed.map((c) => <span key={c} className="chip">{c}</span>)}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <aside className="well span-4 self-start">
        <h2 className="card-title">What a flag means</h2>
        <ol className="steps">
          <li>Each week is compared with their own first month.</li>
          <li>A week counts as changed when it's clearly different from that usual.</li>
          <li>A flag needs <strong>2 or more changed weeks in a row</strong>, so one bad week (a cold, a wedding) doesn't raise one.</li>
          <li>A flag is not a diagnosis. It may be worth mentioning to their doctor.</li>
        </ol>
      </aside>
    </div>
  );
}

export default function Elder() {
  const { id, tab = "" } = useParams();
  const { user } = useAuth();
  const [elder, setElder] = useState(null);
  const [results, setResults] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const closeProfile = useCallback(() => setProfileOpen(false), []);

  const load = useCallback(async () => {
    try {
      const [e, r, a] = await Promise.all([api.elder(id), api.results(id), api.alerts(id)]);
      setElder(e);
      setResults(r);
      setAlerts(a);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
    api.summary(id).then(setSummary).catch(() => setSummary(null));
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [id, load]);

  const isDoctor = user.role === "doctor";
  const tabs = TABS.filter((t) => !t.hideFor?.includes(user.role));
  const current = tabs.find((t) => t.tab === tab);
  if (!current) return <Navigate to={`/elders/${id}`} replace />;

  const openAlerts = alerts.filter((a) => a.status === "open").length;
  const nav = tabs.map((t) => ({
    to: `/elders/${id}${t.tab ? `/${t.tab}` : ""}`,
    icon: t.icon,
    label: t.label,
    end: true,
    count: t.tab === "alerts" ? openAlerts : 0,
  }));

  const lastScored = [...results].reverse().find((r) => r.status === "scored");
  const header = elder ? (
    <>
      <button type="button" className="avatar avatar-elder avatar-btn" onClick={() => setProfileOpen(true)}
        aria-label={`Open ${elder.name}'s profile`} title="Open profile">{initials(elder.name)}</button>
      <div style={{ minWidth: 0 }}>
        <button type="button" className="topbar-name name-btn" onClick={() => setProfileOpen(true)}>{elder.name}</button>
        <div className="topbar-meta">
          <StatusBadge level={elder.status.level} />
          {lastScored && <span className="hide-sm">Latest week {fmtWeek(lastScored.week_start)}</span>}
        </div>
      </div>
    </>
  ) : (
    <p className="topbar-name">Loading…</p>
  );
  const actions = (
    <>
      <Link to="/" className="icon-btn hide-sm" aria-label="Switch person" title="Switch person"><Icon name="swap_horiz" /></Link>
      <Link to={`/elders/${id}/alerts`} className="icon-btn" aria-label={`Alerts, ${openAlerts} open`} title="Alerts">
        <Icon name="notifications" />
        {openAlerts > 0 && <span className="count-dot">{openAlerts}</span>}
      </Link>
    </>
  );

  let body;
  if (!elder) body = error ? <p className="banner-error" role="alert"><Icon name="error" className="sm" />{error}</p> : <p className="muted">Loading…</p>;
  else {
    const first = elder.name.split(" ")[0];
    const pages = {
      "": <Overview elder={elder} results={results} alerts={alerts} summary={summary} isDoctor={isDoctor} onChange={load} />,
      routine: <Routine elder={elder} results={results} alerts={alerts} />,
      vitals: <Vitals elder={elder} />,
      records: <Records elder={elder} canEdit={!isDoctor} />,
      signals: <SignalCharts results={results} />,
      flags: <Flags results={results} />,
      alerts: <AlertList alerts={alerts} canAct={!isDoctor} onChange={load} title="Alert history" />,
      reminders: (
        <div className="grid-12">
          <div className="span-8 stack"><TodayReminders elderId={elder.id} /><ReminderEditor elderId={elder.id} canEdit={!isDoctor} /></div>
          <aside className="well span-4 self-start">
            <h2 className="card-title">How reminders work</h2>
            <ol className="steps">
              <li>The band shows the reminder and the home unit says it in Hindi or English.</li>
              <li>{first} answers with the yes/no buttons, or holds the talk button and says yes, no, haan or nahi.</li>
              <li>No answer? It repeats after 5 minutes, twice, then counts as missed.</li>
              <li>Only the answer and how long it took are kept. Audio is never recorded.</li>
            </ol>
          </aside>
        </div>
      ),
      circle: (
        <div className="grid-12">
          <div className="span-7"><CirclePanel elder={elder} canInvite={user.role === "family"} /></div>
          <aside className="well span-5 self-start">
            <h2 className="card-title">What the circle sees</h2>
            <ol className="steps">
              <li>Weekly results: a score per signal, flags and the reasons in plain words.</li>
              <li>The reminder log: each reminder's answer and how long it took. Never audio or words.</li>
              <li>Heart rate and blood oxygen from the band.</li>
              <li>Raw walking, night and voice data stay on the home unit.</li>
              <li>Doctors see trends and the monthly report, and can't change reminders.</li>
            </ol>
          </aside>
        </div>
      ),
      report: (
        <div className="grid-12">
          <div className="span-6"><ReportDownload elder={elder} /></div>
          <aside className="well span-6 self-start">
            <h2 className="card-title">What's in the report</h2>
            <ol className="steps">
              <li>A trend chart per signal, against {first}'s own usual.</li>
              <li>Every week of the month with its scores, flags and reasons.</li>
              <li>Falls and SOS alerts in the month, and how they were handled.</li>
              <li>A note that Smriti does not diagnose, for reading alongside a clinical assessment.</li>
            </ol>
          </aside>
        </div>
      ),
    };
    body = (
      <>
        {current.tab && (
          <div className="page-title">
            <h1>{current.title}</h1>
            {current.tab === "signals" && <p className="muted">Each line shows change from {first}'s own usual, learned in their first month.</p>}
          </div>
        )}
        {error && <p className="banner-error" role="alert"><Icon name="error" className="sm" />Couldn't refresh: {error} Showing the last data loaded.</p>}
        {pages[current.tab]}
      </>
    );
  }

  return (
    <Shell nav={nav} header={header} actions={actions}>
      {body}
      {elder && (
        <ElderProfilePanel elder={elder} open={profileOpen} onClose={closeProfile} canEdit={!isDoctor}
          onSaved={(saved) => setElder({ ...elder, ...saved })} />
      )}
    </Shell>
  );
}
