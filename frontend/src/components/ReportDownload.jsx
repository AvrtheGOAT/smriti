import { useState } from "react";
import { api } from "../api.js";
import Icon from "./Icon.jsx";

const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function ReportDownload({ elder }) {
  const [month, setMonth] = useState(thisMonth());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.report(elder.id, month);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `smriti-${elder.name.replace(/\W+/g, "-").toLowerCase()}-${month}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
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
          <h2 className="card-title">Download a month</h2>
          <p className="muted small">A PDF for the clinician</p>
        </div>
        <Icon name="description" className="faint" />
      </div>
      <label className="field-label" htmlFor="report-month">Month</label>
      <div className="row">
        <input id="report-month" type="month" className="input input-auto" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value)} />
        <button className="btn btn-primary" onClick={download} disabled={busy || !month} aria-busy={busy}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="download" className="sm" />}
          {busy ? "Preparing…" : "Download PDF"}
        </button>
      </div>
      {error && <p className="banner-error" role="alert" style={{ marginTop: 12 }}><Icon name="error" className="sm" />{error}</p>}
    </section>
  );
}
