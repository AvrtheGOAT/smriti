import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import Icon from "./Icon.jsx";
import LottieIcon from "./LottieIcon.jsx";
import { CHECK } from "../lottie/animations.js";

const KIND = { checkup: "Full-body checkup", lab: "Lab test", prescription: "Prescription", other: "Other" };
const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fmtDay = (ymd) => new Date(`${ymd}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const today = () => new Date().toLocaleDateString("en-CA");
const MAX = 10 * 1024 * 1024;

function nextCheckup(records) {
  const last = records.filter((r) => r.kind === "checkup").map((r) => r.report_date).sort().pop();
  if (!last) return null;
  const d = new Date(`${last}T00:00:00`);
  d.setMonth(d.getMonth() + 6);
  return { last, due: d, overdue: d < new Date() };
}

/** Medical records the family keeps for the doctor: reports, prescriptions, checkups. */
export default function Records({ elder, canEdit }) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ title: "", report_date: "", kind: "checkup", notes: "" });
  const [file, setFile] = useState(null);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef(null);
  const first = elder.name.split(" ")[0];

  const load = () => api.records(elder.id).then(setRecords).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [elder.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (r) => {
    try {
      const res = await api.recordFile(r.id);
      const url = URL.createObjectURL(await res.blob());
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      setError(e.message);
    }
  };
  const remove = async (r) => {
    if (!window.confirm(`Delete "${r.title}"? This removes the file for everyone in the care circle and can't be undone.`)) return;
    try {
      await api.deleteRecord(r.id);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    const problems = {};
    if (!file) problems.file = "Choose a PDF or a photo of the report.";
    else if (file.size > MAX) problems.file = "That file is over 10 MB. Try a smaller scan or a PDF.";
    if (!form.title.trim()) problems.title = "Give the report a short title.";
    if (!form.report_date) problems.report_date = "Enter the date on the report.";
    else if (form.report_date > today()) problems.report_date = "The report date can't be in the future.";
    setErrs(problems);
    if (Object.keys(problems).length) return;
    const fd = new FormData();
    fd.append("file", file);
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    setBusy(true);
    try {
      await api.addRecord(elder.id, fd);
      setForm({ title: "", report_date: "", kind: "checkup", notes: "" });
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setMsg("Report added.");
      load();
    } catch (err) {
      setErrs({ form: err.message });
    } finally {
      setBusy(false);
    }
  };

  const next = records ? nextCheckup(records) : null;
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrs({ ...errs, [k]: undefined }); };

  return (
    <div className="grid-12">
      <div className={canEdit ? "span-7 stack" : "span-12 stack"}>
        <div className="well row" style={{ alignItems: "flex-start", gap: 16 }}>
          <Icon name="event_upcoming" className="text-accent" />
          <div>
            <p className="muted small">Next half-yearly checkup</p>
            <p style={{ fontWeight: 600, fontSize: "1.125rem", marginTop: 2 }} className={next?.overdue ? "text-warn" : ""}>
              {next ? `${next.overdue ? "Overdue since" : "Due around"} ${next.due.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}` : `Add ${first}'s last checkup report to see when the next one is due`}
            </p>
            {next && <p className="muted small">Six months after the checkup on {fmtDay(next.last)}.</p>}
          </div>
        </div>
        <section className="card">
          <div className="card-head">
            <div><h2 className="card-title">Medical records</h2><p className="muted small">Newest first, by report date</p></div>
            <Icon name="folder_shared" className="faint" />
          </div>
          {error && <p className="banner-error" role="alert"><Icon name="error" className="sm" />{error}</p>}
          {records == null ? <p className="muted">Loading…</p> : records.length === 0 ? (
            <p className="muted">No records yet.{canEdit ? " Add a past report with the form." : ""}</p>
          ) : (
            <ul className="record-list">
              {records.map((r) => (
                <li key={r.id}>
                  <span className="alert-icon tone-info"><Icon name={r.content_type === "application/pdf" ? "picture_as_pdf" : "image"} className="sm" /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 600 }}>{r.title}</p>
                    <p className="faint small">{KIND[r.kind]} · {fmtDay(r.report_date)} · {fmtSize(r.size)}{r.uploaded_by ? ` · added by ${r.uploaded_by}` : ""}</p>
                    {r.notes && <p className="muted small" style={{ marginTop: 2 }}>{r.notes}</p>}
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    <button className="btn btn-secondary" onClick={() => open(r)}><Icon name="open_in_new" className="sm" />Open</button>
                    {canEdit && <button className="icon-btn" onClick={() => remove(r)} aria-label={`Delete ${r.title}`} title="Delete"><Icon name="delete" /></button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="faint xs" style={{ marginTop: 16 }}>Only people in {first}'s care circle can open these files.</p>
        </section>
      </div>

      {canEdit && (
        <form className="card span-5 self-start" onSubmit={submit} noValidate>
          <div className="card-head"><div><h2 className="card-title">Add a past report</h2><p className="muted small">PDF or photo of a lab report, prescription or checkup, up to 10 MB</p></div></div>
          <div className="field">
            <label className="field-label" htmlFor="rec-file">Report file</label>
            <input id="rec-file" ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="file-input"
              onChange={(e) => { setFile(e.target.files[0] || null); setErrs({ ...errs, file: undefined }); }} aria-invalid={!!errs.file} />
            {errs.file && <p className="field-error">{errs.file}</p>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="rec-title">Title</label>
            <input id="rec-title" className="input" placeholder="Full body checkup" value={form.title} onChange={set("title")} aria-invalid={!!errs.title} />
            {errs.title && <p className="field-error">{errs.title}</p>}
          </div>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <div className="field" style={{ flex: "1 1 140px" }}>
              <label className="field-label" htmlFor="rec-date">Report date</label>
              <input id="rec-date" type="date" className="input" max={today()} value={form.report_date} onChange={set("report_date")} aria-invalid={!!errs.report_date} />
              {errs.report_date && <p className="field-error">{errs.report_date}</p>}
            </div>
            <div className="field" style={{ flex: "1 1 140px" }}>
              <label className="field-label" htmlFor="rec-kind">Type</label>
              <select id="rec-kind" className="input" value={form.kind} onChange={set("kind")}>
                {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="rec-notes">Notes <span className="faint">(optional)</span></label>
            <textarea id="rec-notes" className="input textarea" rows={2} maxLength={300} placeholder="Doctor asked to recheck HbA1c in 3 months" value={form.notes} onChange={set("notes")} />
          </div>
          {errs.form && <p className="form-error" role="alert"><Icon name="error" className="sm" />{errs.form}</p>}
          {msg && <p className="form-ok" role="status"><LottieIcon data={CHECK} size={22} fallback="check_circle" fallbackClass="sm" />{msg}</p>}
          <button className="btn btn-primary btn-wide" disabled={busy} aria-busy={busy} style={{ marginTop: 8 }}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="upload_file" className="sm" />}{busy ? "Uploading…" : "Upload report"}
          </button>
        </form>
      )}
    </div>
  );
}
