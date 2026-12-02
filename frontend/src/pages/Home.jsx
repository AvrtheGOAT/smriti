import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import Icon from "../components/Icon.jsx";
import Shell, { initials } from "../components/Shell.jsx";
import StatusBadge from "../components/StatusBadge.jsx";

const hello = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

// People who need someone first: urgent, then a lasting change, then a one-week change.
const ORDER = { urgent: 0, flag: 1, watch: 2, learning: 3, waiting: 4, ok: 5 };

export default function Home() {
  const { user } = useAuth();
  const [elders, setElders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.elders().then(setElders).catch((e) => setError(e.message));
  }, []);

  const doctor = user.role === "doctor";
  const header = (
    <div>
      <p className="topbar-name">{hello()}, {user.name.split(" ")[0]}</p>
      <p className="topbar-meta">{doctor ? "Your patients" : "The people you look after"}</p>
    </div>
  );

  let body;
  if (error) body = <p className="banner-error" role="alert"><Icon name="error" className="sm" />{error}</p>;
  else if (!elders) body = <p className="muted">Loading…</p>;
  else if (elders.length === 0)
    body = (
      <div className="card empty">
        <Icon name="diversity_1" />
        <h2 style={{ marginTop: 12 }}>No one here yet</h2>
        <p className="muted" style={{ marginTop: 8 }}>When a family member invites you to a care circle, the person appears here.</p>
      </div>
    );
  else {
    const sorted = [...elders].sort((a, b) => (ORDER[a.status.level] ?? 9) - (ORDER[b.status.level] ?? 9));
    const needs = sorted.filter((e) => ["urgent", "flag"].includes(e.status.level)).length;
    body = (
      <>
        <div className="page-title">
          <h1>{doctor ? "Your patients" : "Your people"}</h1>
          <p className="muted">
            {needs === 0 ? "Everyone looks like their usual right now." : `${needs} ${needs === 1 ? "person needs" : "people need"} a look. They're listed first.`}
          </p>
        </div>
        <div className="people">
          {sorted.map((e) => (
            <Link key={e.id} to={`/elders/${e.id}`} className="card person">
              <div className="person-head">
                <span className="avatar avatar-elder">{initials(e.name)}</span>
                <div>
                  <h2>{e.name}</h2>
                  <p className="faint small">{e.age ? `${e.age} years` : ""}{e.age && e.weeks ? " · " : ""}{e.weeks ? `${e.weeks} weeks of data` : ""}</p>
                </div>
              </div>
              <div><StatusBadge level={e.status.level} /></div>
              <p className="person-headline">{e.status.headline}</p>
              <p className="muted small">{e.status.detail}</p>
              <div className="person-foot">
                <span>{doctor ? "Trends and monthly report" : "Signals, alerts and reminders"}</span>
                <span className="open">Open<Icon name="arrow_forward" className="sm" /></span>
              </div>
            </Link>
          ))}
        </div>
      </>
    );
  }

  return <Shell header={header}>{body}</Shell>;
}
