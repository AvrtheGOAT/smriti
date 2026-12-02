import { useEffect, useState } from "react";
import { api } from "../api.js";
import Icon from "./Icon.jsx";
import LottieIcon from "./LottieIcon.jsx";
import { CHECK } from "../lottie/animations.js";

const KIND = { medicine: "Medicine", meal: "Meal", checkin: "Check-in" };

export default function ReminderEditor({ elderId, canEdit }) {
  const [items, setItems] = useState(null);
  const [saved, setSaved] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.reminders(elderId).then((r) => {
      setItems(r.reminders);
      setSaved(JSON.stringify(r.reminders));
    }).catch((e) => setError(e.message));
  }, [elderId]);

  if (!items)
    return (
      <section className="card">
        <h2 className="card-title">Reminders</h2>
        {error ? <p className="banner-error" role="alert">{error}</p> : <p className="muted">Loading…</p>}
      </section>
    );

  const dirty = JSON.stringify(items) !== saved;
  const update = (i, patch) => {
    setMessage("");
    setItems(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };

  const save = async () => {
    setError("");
    setBusy(true);
    try {
      const r = await api.saveReminders(elderId, items);
      setItems(r.reminders);
      setSaved(JSON.stringify(r.reminders));
      setMessage("Saved. The home unit picks up the new times at its next check.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title">Reminder times</h2>
          <p className="muted small">{items.filter((r) => r.enabled).length} of {items.length} switched on</p>
        </div>
        {canEdit && (
          <button className="btn btn-primary" disabled={!dirty || busy} aria-busy={busy} onClick={save}>
            {busy ? "Saving…" : "Save times"}
          </button>
        )}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>What</th><th>Type</th><th>Time</th><th>On</th></tr>
          </thead>
          <tbody>
            {items.map((r, i) => (
              <tr key={r.id} className={r.enabled ? "" : "off"}>
                <td>{r.label}</td>
                <td>{KIND[r.kind]}</td>
                <td>
                  <input type="time" className="input input-auto" value={r.time} disabled={!canEdit}
                    onChange={(e) => update(i, { time: e.target.value })} aria-label={`${r.label} time`} />
                </td>
                <td>
                  <input type="checkbox" className="check" checked={r.enabled} disabled={!canEdit}
                    onChange={(e) => update(i, { enabled: e.target.checked })} aria-label={`${r.label} on`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {message && <p className="form-ok" role="status" style={{ marginTop: 12 }}><LottieIcon data={CHECK} size={22} fallback="check_circle" fallbackClass="sm" />{message}</p>}
      {error && <p className="banner-error" role="alert" style={{ marginTop: 12 }}><Icon name="error" className="sm" />{error}</p>}
    </section>
  );
}
