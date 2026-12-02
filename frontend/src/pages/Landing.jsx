import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import HeroField, { PHASES } from "../components/HeroField.jsx";
import { ThemeToggle } from "../components/Shell.jsx";
import "../landing.css";

/* ---------- Signature: the baseline chart ----------
   Weeks 1–4 learn her usual (the green band). Week 7 is one bad week: it pops out and comes back, no flag.
   From week 12 the line stays out; the second changed week in a row (week 13) reaches the family. */
const WEEKS = [0.2, -0.3, 0.1, -0.1, 0.3, -0.2, 2.6, 0.1, -0.3, 0.4, 1.0, 2.3, 2.7, 3.1, 3.4, 3.6];
const BAD = 6;
const FLAG = 12;
const X0 = 24, X1 = 496, Y0 = 196, Y1 = 28, LO = -1.6, HI = 4.2;
const x = (i) => X0 + (i / (WEEKS.length - 1)) * (X1 - X0);
const y = (v) => Y0 - ((v - LO) / (HI - LO)) * (Y0 - Y1);

function BaselineChart() {
  const pts = WEEKS.map((v, i) => [x(i), y(v)]);
  const d = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const len = Math.ceil(pts.slice(1).reduce((s, [px, py], i) => s + Math.hypot(px - pts[i][0], py - pts[i][1]), 0));
  const step = x(1) - x(0);
  return (
    <figure className="baseline-card baseline" style={{ margin: 0 }}>
      <div className="baseline-head">
        <strong>Kamala's daily routine, week by week</strong>
        <span className="badge tone-warn">Change noticed</span>
      </div>
      <svg viewBox="0 0 520 236" role="img"
        aria-label="A line stays inside Kamala's usual range for the first weeks. One week jumps out and comes back, and is not flagged. Later the line rises and stays high; after two weeks of change, the family is told.">
        <rect className="learn" x={X0} y={Y1 - 8} width={x(3) - X0 + step / 2} height={Y0 - Y1 + 8} rx="6" />
        <rect className="flagzone" x={x(11) - step / 2} y={Y1 - 8} width={X1 - x(11) + step / 2} height={Y0 - Y1 + 8} rx="6" />
        <rect className="band" x={X0} y={y(1)} width={X1 - X0} height={y(-1) - y(1)} rx="4" />
        <line className="axis" x1={X0} x2={X1} y1={Y0 + 6} y2={Y0 + 6} />
        <text x={X0 + 6} y={Y1 + 8}>Her first month</text>
        <text x={x(11) - step / 2 + 6} y={Y1 + 8}>2 weeks in a row</text>
        <path className="trend" d={d} style={{ "--len": len }} />
        <g className="late" style={{ animationDelay: "1.6s" }}>
          <circle className="dot-bad" cx={x(BAD)} cy={y(WEEKS[BAD])} r="6" />
          <text x={x(BAD) + 10} y={y(WEEKS[BAD]) - 6}>One bad week</text>
          <text x={x(BAD) + 10} y={y(WEEKS[BAD]) + 10} className="lbl-strong">not flagged</text>
        </g>
        <g className="late" style={{ animationDelay: "3.3s" }}>
          <circle className="ring-flag" cx={x(FLAG)} cy={y(WEEKS[FLAG])} r="11" />
          <circle className="dot-flag" cx={x(FLAG)} cy={y(WEEKS[FLAG])} r="6" />
          <text x={x(FLAG) + 6} y={y(WEEKS[FLAG]) + 32} className="lbl-strong">Family told</text>
        </g>
        <text x={X0} y={Y0 + 24}>Week 1</text>
        <text x={X1} y={Y0 + 24} textAnchor="end">Week 16</text>
      </svg>
      <figcaption className="baseline-legend">
        <span><i style={{ background: "rgb(var(--ok) / .2)" }} />her usual</span>
        <span><i style={{ background: "rgb(var(--accent))", height: 3 }} />this week</span>
        <span>An example, not real data</span>
      </figcaption>
    </figure>
  );
}

/* ---------- What the family sees: four example weeks ---------- */
const SCENES = [
  {
    id: "steady", tab: "A usual week", badge: ["Steady", "ok"],
    rows: [
      ["medication", "ok", "Daily routine", "Reminders answered, as usual"],
      ["record_voice_over", "ok", "Replies and walking", "Like her usual"],
      ["bedtime", "ok", "Nights", "Sleeping through, as usual"],
    ],
  },
  {
    id: "bad", tab: "One bad week", badge: ["Watching", "warn"],
    rows: [
      ["medication", "warn", "Daily routine", "Missed more reminders than usual"],
      ["bedtime", "warn", "Nights", "More restless than usual"],
      ["visibility", "info", "What Smriti does", "Keeps watching. One week on its own is common."],
    ],
  },
  {
    id: "change", tab: "Lasting change", badge: ["Change noticed", "warn"], flag: true,
    rows: [
      ["flag", "warn", "For 2 weeks in a row", "Routine and replies look different"],
      ["record_voice_over", "warn", "Mainly", "Missed reminders, slower replies"],
      ["stethoscope", "info", "A gentle next step", "A chat with her, and mention it to her doctor"],
    ],
  },
  {
    id: "fall", tab: "A fall", badge: ["Needs attention now", "urgent"], flag: true,
    rows: [
      ["personal_injury", "danger", "7:42 am", "Possible fall detected"],
      ["bolt", "info", "Sent at once", "Falls never wait for the 2-week rule"],
      ["check_circle", "ok", "Rohan", "Tapped “I'm handling it”"],
    ],
  },
];

function FamilyNote() {
  const [scene, setScene] = useState(SCENES[0]);
  return (
    <div className={`note ${scene.flag ? "is-flag" : ""}`}>
      <div className="note-head">
        <span className="note-title">What Rohan sees</span>
        <span className={`badge tone-${scene.badge[1]}`}>{scene.badge[0]}</span>
      </div>
      <div className="note-tabs" role="tablist" aria-label="Choose an example week">
        {SCENES.map((s) => (
          <button key={s.id} type="button" role="tab" className="note-tab" aria-selected={s.id === scene.id} onClick={() => setScene(s)}>
            {s.tab}
          </button>
        ))}
      </div>
      <div className="note-rows" role="tabpanel" aria-live="polite" key={scene.id}>
        {scene.rows.map(([icon, tone, label, value]) => (
          <div key={label} className="note-row">
            <span className={`note-icon tone-${tone}`}><Icon name={icon} className="sm" /></span>
            <div><div className="note-label">{label}</div><div className="note-value">{value}</div></div>
          </div>
        ))}
      </div>
      <p className="note-foot">An example of the family dashboard, not live data.</p>
    </div>
  );
}

const SIGNALS = [
  ["medication", "Daily routine", "Medicine and meal reminders on the band and the home unit's speaker. Smriti notes when they're missed, answered late, or need repeating."],
  ["record_voice_over", "Replies", "How long a reply takes in a short daily check-in, in Hindi or English. Only the timing and a yes or no are kept, never the words."],
  ["directions_walk", "Walking", "Walking speed and how steady each step is, from the motion sensor in the band."],
  ["bedtime", "Nights", "Restless time and getting out of bed at night."],
];

export default function Landing() {
  const [phase, setPhase] = useState(0);
  return (
    <div className="landing">
      <header className="site-header">
        <div className="wrap site-header-inner">
          <Link to="/" className="wordmark"><Icon name="favorite" filled />Smriti</Link>
          <nav className="nav-pill" aria-label="Sections">
            <a href="#see">What family sees</a>
            <a href="#signals">Signals</a>
            <a href="#how">How it works</a>
            <a href="#privacy">Privacy</a>
          </nav>
          <div className="top-actions">
            <ThemeToggle />
            <Link to="/login" className="pill pill-primary pill-sm">Sign in</Link>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="wrap hero-grid">
            <div>
              <h1 id="hero-title">Notice the change early, <span className="lit">gently.</span></h1>
              <p className="hero-lead">
                Smriti learns how an older parent who lives alone usually goes about their day. When their routine,
                replies, walking or nights change for two weeks or more, it tells the family in plain words.
              </p>
              <div className="hero-actions">
                <Link to="/login" className="pill pill-primary">Sign in to the dashboard<Icon name="arrow_forward" /></Link>
                <a href="#how" className="pill pill-ghost">See how it works</a>
              </div>
              <p className="assurance"><Icon name="check_circle" />Never diagnoses. Never records audio.</p>
            </div>
            <div className="hero-field"
              role="img"
              aria-label="Points of light gather into a band: her usual. A weekly line runs through it. One week jumps out and comes back, and is not flagged. Later the line rises and stays out for two weeks, and the family is told.">
              <HeroField onPhase={setPhase} />
              <ol className="hero-steps" aria-hidden="true">
                {PHASES.map((p, i) => <li key={p} className={i === phase ? "is-on" : ""}>{p}</li>)}
              </ol>
            </div>
          </div>
        </section>

        <section className="section" id="see" aria-labelledby="see-title">
          <div className="wrap see-grid">
            <div>
              <h2 id="see-title">What the family sees.</h2>
              <p className="section-lead">
                One calm screen that tells Rohan how his mother is doing, and speaks up only when a change lasts.
                Try the four example weeks.
              </p>
            </div>
            <FamilyNote />
          </div>
        </section>

        <section className="section">
          <div className="wrap story">
            <div>
              <h2>Small changes are easy to miss.</h2>
              <p>Kamala is 78 and lives alone. Her son Rohan calls every evening, and she always says she's fine.</p>
              <p>
                The early signs of memory trouble rarely show up in one phone call. They show up as a missed medicine
                here, a slower answer there, a few more restless nights. Smriti watches for that pattern, so the family
                can talk to her doctor sooner.
              </p>
            </div>
            <p className="promise">Compared only with herself. Never with anyone else.</p>
          </div>
        </section>

        <section className="section" id="signals">
          <div className="wrap">
            <h2>Four everyday signals.</h2>
            <p className="section-lead">Nothing to remember and no tests to take. Smriti reads the signals from ordinary days.</p>
            <div className="ledger">
              {SIGNALS.map(([icon, title, text]) => (
                <article key={title} className="ledger-row"><Icon name={icon} /><h3>{title}</h3><p>{text}</p></article>
              ))}
              <article className="ledger-row is-urgent">
                <Icon name="personal_injury" />
                <h3>Falls and SOS</h3>
                <p>A fall or an SOS press skips the 2-week rule and alerts the family at once, by SMS when there's no internet. This works from the first day.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="wrap">
            <h2>How it works</h2>
            <p className="section-lead">A small, steady presence in the background of family life.</p>
            <ol className="how-steps">
              <li className="how-step">
                <h3>Learn her usual</h3>
                <p>For the first month, Smriti just learns: how she answers reminders, how she walks, how her nights go. That becomes her usual.</p>
              </li>
              <li className="how-step">
                <h3>Watch for lasting change</h3>
                <p>Every week is compared with that first month. One odd week is ignored. Two or more in a row raise a flag.</p>
              </li>
              <li className="how-step">
                <h3>Tell the family, plainly</h3>
                <p>The family gets a short update in plain words. The doctor can get a monthly report with the trends.</p>
              </li>
            </ol>
            <div className="how-chart"><BaselineChart /></div>
            <div className="well timing">
              <Icon name="schedule" />
              <p className="muted">
                Because Smriti needs a month to learn and two weeks of change to flag, the first possible flag comes about
                six weeks after setup. Fall and SOS alerts work from day one.
              </p>
            </div>
          </div>
        </section>

        <section className="section" id="privacy">
          <div className="wrap privacy">
            <div>
              <h2>Care without listening in.</h2>
              <p className="section-lead">Smriti is built to support the family while respecting the person it looks after.</p>
            </div>
            <ul className="privacy-points">
              <li><Icon name="mic_off" /><span>Audio is processed in memory to time replies, then discarded. It's never recorded, stored or uploaded.</span></li>
              <li><Icon name="home" /><span>Raw walking, night and voice data stay on the home unit. The family sees weekly results, each reminder's answer and timing, and heart rate and blood oxygen.</span></li>
              <li><Icon name="how_to_reg" /><span>Nothing is collected until the family and the person agree at setup.</span></li>
              <li><Icon name="stethoscope" /><span>Smriti never diagnoses. Diagnosis stays with the doctor.</span></li>
            </ul>
          </div>
        </section>

        <section className="section" aria-labelledby="closing-title">
          <div className="wrap closing-inner">
            <h2 id="closing-title">See the dashboard.</h2>
            <p className="section-lead">Sign in to see how the people you look after are doing, or join a care circle from an invite link.</p>
            <div className="hero-actions">
              <Link to="/login" className="pill pill-primary">Sign in<Icon name="arrow_forward" /></Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="wrap site-footer-inner">
          <Link to="/" className="wordmark"><Icon name="favorite" filled />Smriti</Link>
          <p>
            Smriti is a student prototype. The band and home unit are planned; the dashboard runs on simulated data, and
            the people shown are fictional. Smriti does not diagnose.
          </p>
        </div>
      </footer>
    </div>
  );
}
