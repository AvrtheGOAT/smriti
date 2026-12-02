import { useState } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import AuthStage from "../components/AuthStage.jsx";
import Icon from "../components/Icon.jsx";

export default function Login() {
  const { user, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      signIn(await api.login(email.trim(), password));
    } catch (err) {
      setError(err.status === 401 ? "That email and password don't match. Check for a typo and try again." : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthStage>
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Sign in</h1>
        <p className="auth-sub">Only people in the care circle can see how the person you look after is doing.</p>
        <div className="field">
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" className="input" type="email" inputMode="email" autoComplete="username"
            value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="password">Password</label>
          <div className="input-wrap">
            <input id="password" className="input" type={show ? "text" : "password"} autoComplete="current-password"
              value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
            <button type="button" className="input-reveal" onClick={() => setShow(!show)}
              aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
              <Icon name={show ? "visibility_off" : "visibility"} className="sm" />
            </button>
          </div>
        </div>
        {error && <p className="form-error" role="alert"><Icon name="error" className="sm" />{error}</p>}
        <button className="btn btn-primary btn-wide" disabled={busy} aria-busy={busy}>
          {busy && <span className="spinner" aria-hidden="true" />}
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className="form-note"><Icon name="lock" className="sm" />Private to the care circle you invite.</p>      </form>
    </AuthStage>
  );
}
