import { useEffect, useState } from "react";
import { api } from "../api.js";
import Icon from "./Icon.jsx";
import { initials, ROLE_LABEL } from "./Shell.jsx";

export default function CirclePanel({ elder, canInvite }) {
  const [members, setMembers] = useState([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("family");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.members(elder.id).then(setMembers).catch(() => {});
  }, [elder.id]);

  const invite = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError("Enter the email address of the person to invite.");
    try {
      const r = await api.invite(elder.id, email.trim(), role);
      setLink(window.location.origin + r.join_path);
      setEmail("");
    } catch (err) {
      setError(err.message);
    }
  };

  const consent = elder.consent;
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title">Who's in the circle</h2>
          <p className="muted small">Everyone who can see {elder.name.split(" ")[0]}'s results</p>
        </div>
        <span className={`badge tone-${consent?.given ? "ok" : "warn"}`}>{consent?.given ? "Consent recorded" : "No consent yet"}</span>
      </div>
      <p className="small muted" style={{ marginBottom: 16 }}>
        {consent?.given
          ? `Consent given by ${consent.given_by_name} (${consent.relationship}).`
          : "Smriti will not accept results until consent is recorded."}
      </p>
      <ul className="members">
        {members.map((m) => (
          <li key={m.id}>
            <span className="avatar">{initials(m.name)}</span>
            <span>{m.name} <span className="faint">· {ROLE_LABEL[m.role] || m.role}</span></span>
          </li>
        ))}
      </ul>
      {canInvite && (
        <form className="invite" onSubmit={invite} noValidate>
          <input type="email" className="input" placeholder="Email to invite" value={email}
            onChange={(e) => { setEmail(e.target.value); setError(""); }} aria-label="Email to invite" />
          <select className="input input-auto" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
            <option value="family">Family</option>
            <option value="caregiver">Caregiver</option>
            <option value="doctor">Doctor</option>
          </select>
          <button className="btn btn-secondary"><Icon name="person_add" className="sm" />Create invite</button>
        </form>
      )}
      {link && (
        <div className="share-link">
          Email isn't set up yet. Share this link with them:
          <code>{link}</code>
        </div>
      )}
      {error && <p className="banner-error" role="alert" style={{ marginTop: 12 }}><Icon name="error" className="sm" />{error}</p>}
    </section>
  );
}
