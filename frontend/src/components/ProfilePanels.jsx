import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import Icon from "./Icon.jsx";
import LottieIcon from "./LottieIcon.jsx";
import { CHECK } from "../lottie/animations.js";
import Panel from "./Panel.jsx";

const LANG = { en: "English", hi: "Hindi" };

function Field({ id, label, hint, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

/** The elder's profile: who they are and who their doctor is. Family and caregivers can edit. */
export function ElderProfilePanel({ elder, open, onClose, canEdit, onSaved }) {
  const blank = () => ({ name: elder.name || "", age: elder.age ?? "", language: elder.language || "en", city: elder.city || "",
    doctor_name: elder.doctor_name || "", doctor_phone: elder.doctor_phone || "", notes: elder.notes || "" });
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setForm(blank()); setEditing(false); setError(""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = async () => {
    if (!form.name.trim()) return setError("Enter their name.");
    const age = form.age === "" ? null : Number(form.age);
    if (age != null && (!Number.isInteger(age) || age < 40 || age > 120)) return setError("Age should be a whole number between 40 and 120.");
    setBusy(true);
    setError("");
    try {
      const body = { ...form, name: form.name.trim() };
      if (age == null) delete body.age; else body.age = age;
      const saved = await api.updateProfile(elder.id, body);
      onSaved?.(saved);
      setEditing(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const consent = elder.consent;
  const rows = [
    ["Age", elder.age ? `${elder.age} years` : "Not set"],
    ["Language for reminders", LANG[elder.language] || elder.language],
    ["City", elder.city || "Not set"],
    ["Doctor", elder.doctor_name || "Not set"],
    ["Doctor's phone", elder.doctor_phone ? <a href={`tel:${elder.doctor_phone.replace(/\s/g, "")}`}>{elder.doctor_phone}</a> : "Not set"],
    ["Consent", consent?.given ? `Given by ${consent.given_by_name} (${consent.relationship})` : "Not recorded yet"],
  ];

  return (
    <Panel open={open} onClose={onClose} kicker="Profile" title={elder.name}
      footer={canEdit && (editing ? (
        <>
          <button className="btn btn-ghost" onClick={() => { setEditing(false); setForm(blank()); setError(""); }}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy} aria-busy={busy}>{busy ? "Saving…" : "Save changes"}</button>
        </>
      ) : (
        <button className="btn btn-secondary" onClick={() => setEditing(true)}><Icon name="edit" className="sm" />Edit profile</button>
      ))}>
      {!editing ? (
        <>
          <dl className="kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="well" style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: "0.9375rem", marginBottom: 4 }}>Notes for the circle</h3>
            <p className="muted small">{elder.notes || "No notes yet."}</p>
          </div>
        </>
      ) : (
        <>
          <Field id="p-name" label="Name"><input id="p-name" className="input" value={form.name} onChange={set("name")} /></Field>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <div style={{ flex: "1 1 120px" }}><Field id="p-age" label="Age"><input id="p-age" className="input" inputMode="numeric" value={form.age} onChange={set("age")} /></Field></div>
            <div style={{ flex: "1 1 160px" }}><Field id="p-lang" label="Reminder language">
              <select id="p-lang" className="input" value={form.language} onChange={set("language")}>
                {Object.entries(LANG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></Field></div>
          </div>
          <Field id="p-city" label="City"><input id="p-city" className="input" value={form.city} onChange={set("city")} /></Field>
          <Field id="p-doc" label="Doctor's name"><input id="p-doc" className="input" value={form.doctor_name} onChange={set("doctor_name")} /></Field>
          <Field id="p-docph" label="Doctor's phone"><input id="p-docph" className="input" type="tel" value={form.doctor_phone} onChange={set("doctor_phone")} /></Field>
          <Field id="p-notes" label="Notes for the circle" hint="Medicines, mobility, anything a caregiver should know. Up to 500 characters.">
            <textarea id="p-notes" className="input textarea" rows={3} maxLength={500} value={form.notes} onChange={set("notes")} />
          </Field>
          {error && <p className="form-error" role="alert"><Icon name="error" className="sm" />{error}</p>}
        </>
      )}
    </Panel>
  );
}

/** Your own profile: name and the mobile number used for urgent SMS. */
export function MyProfilePanel({ open, onClose }) {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || "" });
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setForm({ name: user.name, phone: user.phone || "" }); setError(""); setMsg(""); } }, [open, user]);

  const save = async () => {
    if (!form.name.trim()) return setError("Enter your name.");
    setBusy(true);
    setError("");
    try {
      setUser(await api.updateMe({ name: form.name.trim(), phone: form.phone.trim() }));
      setMsg("Saved.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel open={open} onClose={onClose} kicker="Your profile" title={user.name}
      footer={<button className="btn btn-primary" onClick={save} disabled={busy} aria-busy={busy}>{busy ? "Saving…" : "Save"}</button>}>
      <Field id="me-name" label="Your name"><input id="me-name" className="input" value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setMsg(""); }} /></Field>
      <Field id="me-phone" label="Mobile number for urgent SMS" hint="Falls and SOS alerts are sent here by SMS when the home unit has no internet.">
        <input id="me-phone" className="input" type="tel" autoComplete="tel" placeholder="+91 98765 43210" value={form.phone}
          onChange={(e) => { setForm({ ...form, phone: e.target.value }); setMsg(""); }} />
      </Field>
      <dl className="kv" style={{ marginTop: 8 }}>
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Role</dt><dd style={{ textTransform: "capitalize" }}>{user.role}</dd></div>
      </dl>
      {error && <p className="form-error" role="alert" style={{ marginTop: 16 }}><Icon name="error" className="sm" />{error}</p>}
      {msg && <p className="form-ok" role="status" style={{ marginTop: 16 }}><LottieIcon data={CHECK} size={22} fallback="check_circle" fallbackClass="sm" />{msg}</p>}
    </Panel>
  );
}
