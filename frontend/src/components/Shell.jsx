import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { useTheme } from "../theme.jsx";
import Icon from "./Icon.jsx";
import { LogoMark } from "./Logo.jsx";
import { MyProfilePanel } from "./ProfilePanels.jsx";

export const ROLE_LABEL = { family: "Family", caregiver: "Caregiver", doctor: "Doctor" };

export const initials = (name = "") =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      <Icon name={theme === "dark" ? "light_mode" : "dark_mode"} />
    </button>
  );
}

/**
 * App frame from the prototype: a slim icon rail that widens on hover or keyboard focus,
 * a sticky header, and the page content.
 *   nav:     [{ to, icon, label, count?, end? }]   person-specific links under "All people"
 *   header:  left side of the top bar
 *   actions: extra icon buttons before the theme toggle
 */
export default function Shell({ nav = [], header, actions, children }) {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [meOpen, setMeOpen] = useState(false);
  const location = useLocation();

  const closeMe = useCallback(() => setMeOpen(false), []);
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="app app-glow">
      {open && <div className="backdrop" onClick={() => setOpen(false)} />}
      <div className="rail-spacer" aria-hidden="true" />
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Sidebar">
        <div>
          <Link to="/" className="brand">
            <span className="brand-mark"><LogoMark size={30} /></span>
            <span className="nav-label">
              <span className="brand-name">Smriti</span>
              <span className="brand-sub">Early-warning for families</span>
            </span>
          </Link>
          <nav className="nav" aria-label="Main navigation">
            <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`} title="All people">
              <span className="nav-icon"><Icon name="group" /></span>
              <span className="nav-label">All people</span>
            </NavLink>
            {nav.length > 0 && <div className="nav-sep" />}
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} title={n.label} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
                <span className="nav-icon">
                  <Icon name={n.icon} />
                  {n.count > 0 && <span className="count-dot" aria-label={`${n.count} open`}>{n.count}</span>}
                </span>
                <span className="nav-label">{n.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="me">
          <button type="button" className="me-row me-btn" title="Your profile and SMS number" onClick={() => setMeOpen(true)}>
            <span className="avatar">{initials(user.name)}</span>
            <span className="nav-label" style={{ minWidth: 0, textAlign: "left" }}>
              <span className="me-name" style={{ display: "block" }}>{user.name}</span>
              <span className="me-role">{ROLE_LABEL[user.role]}</span>
            </span>
          </button>
          <button type="button" className="btn btn-ghost" onClick={signOut} title="Sign out">
            <Icon name="logout" className="sm" style={{ width: 24, textAlign: "center" }} />
            <span className="nav-label">Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-who">
            <button type="button" className="icon-btn menu-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
              <Icon name="menu" />
            </button>
            {header}
          </div>
          <div className="topbar-actions">
            {actions}
            <ThemeToggle />
          </div>
        </header>
        <main className="content" id="main">{children}</main>
        <footer className="app-footer">
          <div>
            <p>Smriti notices change from a person's own usual. It never diagnoses.</p>
            <p>Audio is never recorded, stored or uploaded. Walking, night and voice data stay in the home.</p>
          </div>
          <p>All data in this build is simulated.</p>
        </footer>
      </div>
      <MyProfilePanel open={meOpen} onClose={closeMe} />
    </div>
  );
}

export { ThemeToggle };
