import { useState } from "react";
import { api } from "../api.js";
import Icon from "./Icon.jsx";
import LottieIcon from "./LottieIcon.jsx";
import { CHECK } from "../lottie/animations.js";

export const fmtTime = (ts) =>
  new Date(ts * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const KIND = {
  fall: { label: "Fall", icon: "personal_injury", tone: "urgent" },
  sos: { label: "SOS", icon: "sos", tone: "urgent" },
  change: { label: "Change", icon: "insights", tone: "warn" },
};

export function AlertActions({ alert, onChange, onError }) {
  const act = async (fn) => {
    onError?.("");
    try {
      await fn(alert.id);
      onChange();
    } catch (e) {
      onError?.(e.message);
    }
  };
  if (alert.status === "open")
    return (
      <button className={`btn ${alert.urgent ? "btn-secondary" : "btn-primary"}`} onClick={() => act(api.ack)}>
        <Icon name="check_circle" className="sm text-ok" />I'm handling it
      </button>
    );
  if (alert.status === "handling")
    return <button className="btn btn-ghost" onClick={() => act(api.resolve)}>Mark resolved</button>;
  return null;
}

export default function AlertList({ alerts, canAct, onChange, title = "Alerts" }) {
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");
  const open = alerts.filter((a) => a.status !== "resolved");
  const shown = showAll ? alerts : open;

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title">{title}</h2>
          <p className="muted small">Falls and SOS come at once. A change alert starts when a new flag begins.</p>
        </div>
        {alerts.length > open.length && (
          <button className="btn btn-ghost" onClick={() => setShowAll(!showAll)}>
            {showAll ? "Show open only" : `Show all (${alerts.length})`}
          </button>
        )}
      </div>
      {error && <p className="banner-error" role="alert"><Icon name="error" className="sm" />{error}</p>}
      {shown.length === 0 && <p className="muted row"><LottieIcon data={CHECK} size={28} fallback="check_circle" fallbackClass="text-ok" />No open alerts. Nothing needs you right now.</p>}
      <ul className="alert-list">
        {shown.map((a) => {
          const k = KIND[a.kind] || { label: a.kind, icon: "notifications", tone: "info" };
          const tone = a.status === "resolved" ? "info" : k.tone === "urgent" ? "danger" : k.tone;
          return (
            <li key={a.id} className="alert-item">
              <div className="alert-main">
                <span className={`alert-icon tone-${tone}`}><Icon name={k.icon} className="sm" /></span>
                <div>
                  <p className="alert-title">{a.text}</p>
                  <p className="alert-meta">
                    {k.label} · {fmtTime(a.time)}
                    {a.status === "handling" && ` · ${a.handled_by} is handling it`}
                    {a.status === "resolved" && " · resolved"}
                  </p>
                </div>
              </div>
              {canAct && <AlertActions alert={a} onChange={onChange} onError={setError} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
