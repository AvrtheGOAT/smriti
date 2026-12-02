import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import AuthStage from "../components/AuthStage.jsx";
import Icon from "../components/Icon.jsx";

export default function Join() {
  const [params] = useSearchParams();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", password: "", phone: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const token = params.get("token") || "";

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setError("Enter your name.");
    if (form.password.length < 8) return setError("Use at least 8 characters for the password.");
    setError("");
    setBusy(true);
    try {
      signIn(await api.acceptInvite({ token, name: form.name.trim(), password: form.password, phone: form.phone || null }));
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setError(""); };

  return (
    <AuthStage>
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Join the care circle</h1>
        <p className="auth-sub">You were invited to help look after someone. Create your login to see how they're doing.</p>
        {!token && <p className="form-error" role="alert"><Icon name="error" className="sm" />This link has no invite code. Ask the family member for a new invite.</p>}
        <div className="field">
          <label className="field-label" htmlFor="name">Your name</label>
          <input id="name" className="input" autoComplete="name" value={form.name} onChange={set("name")} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="pw">Password</label>
          <input id="pw" className="input" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} />
          <p className="field-hint">At least 8 characters.</p>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="phone">Mobile number for urgent SMS <span className="faint">(optional)</span></label>
          <input id="phone" className="input" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} />
        </div>
        {error && token && <p className="form-error" role="alert"><Icon name="error" className="sm" />{error}</p>}
        <button className="btn btn-primary btn-wide" disabled={!token || busy} aria-busy={busy}>
          {busy && <span className="spinner" aria-hidden="true" />}
          {busy ? "Joining…" : "Join"}
        </button>
      </form>
    </AuthStage>
  );
}
