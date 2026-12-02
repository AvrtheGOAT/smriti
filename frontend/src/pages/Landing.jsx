import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { lazy, Suspense, useRef, useState } from "react";
import { Link } from "react-router-dom";
import HeroField, { PHASES } from "../components/HeroField.jsx";
import Icon from "../components/Icon.jsx";
import Logo from "../components/Logo.jsx";
import { prefersReducedMotion, RotatingWord, useLandingMotion } from "../components/motion.jsx";
import { ThemeToggle } from "../components/Shell.jsx";
import { useTheme } from "../theme.jsx";
import "../landing.css";

/*
 * Landing page. Two briefs shape it:
 *  - "Huge subject, physical textures, three distinct colours": the planned band, huge, in Three.js,
 *    on a grained neutral block; colours are one neutral, ink and the mint accent.
 *  - "Unslop": no decoration on everything, one accent, and the detail spent on something real:
 *    actual screenshots of the dashboard, a real privacy page, honest labels on what isn't built.
 */

const ParticleHero = lazy(() => import("../components/ParticleHero.jsx"));

// Design facts, not results: how the rule works.
const STATS = [
  [4, "everyday signals", "routine, replies, walking, nights"],
  [4, "weeks to learn her usual", "her own first month, no one else's"],
  [2, "weeks of change before a flag", "one odd week is ignored"],
  [0, "seconds of audio kept", "reply timing only, then discarded"],
];

const STEPS = [
  ["Learn her usual", "For the first month, Smriti just learns how she answers reminders, how she walks and how her nights go. That becomes her usual."],
  ["Ignore one bad week", "A cold or a wedding can make one week look different. One week on its own never raises a flag."],
  ["Tell the family after two weeks", "When the change lasts two weeks or more, the family gets a short update in plain words, and the doctor can get a monthly report."],
];

const SIGNALS = [
  ["medication", "Daily routine", "Medicine and meal reminders on the band and the home unit's speaker. Smriti notes when they're missed, answered late, or need repeating."],
  ["record_voice_over", "Replies", "How long a reply takes in a short daily check-in, in Hindi or English. Only the timing and a yes or no are kept, never the words."],
  ["directions_walk", "Walking", "Walking speed and how steady each step is, from the motion sensor in the band."],
  ["bedtime", "Nights", "Restless time and getting out of bed at night."],
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap site-header-inner">
        <Link to="/" className="wordmark" aria-label="Smriti, home"><Logo size={26} /></Link>
        <div className="top-actions">
          <ThemeToggle />
          <Link to="/login" className="icon-btn signin-btn" aria-label="Sign in" title="Sign in"><Icon name="person" /></Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap site-footer-inner">
        <Link to="/" className="wordmark" aria-label="Smriti, home"><Logo size={24} /></Link>
        <p>
          A student prototype for the VITB × Johns Hopkins Health Hack 2027. The band and home unit are planned; the
          dashboard runs on simulated data, and the people shown are fictional. Smriti does not diagnose.
        </p>
        <nav className="footer-links" aria-label="Footer"><Link to="/privacy">Privacy</Link><Link to="/login">Sign in</Link></nav>
      </div>
    </footer>
  );
}

export default function Landing() {
  const root = useRef(null);
  const storyProgress = useRef(prefersReducedMotion() ? 1 : 0);
  const [phase, setPhase] = useState(0);
  const [webgl, setWebgl] = useState(true);
  const { theme } = useTheme();

  // scroll-linked: the hero copy fades out as it leaves; the story scrubs the chart while pinned
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.timeline({ scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom 15%", scrub: true } })
        .to(".hero-name", { opacity: 0, y: -60, ease: "none" }, 0)
        .to(".hero-subject", { opacity: 0, scale: 0.94, ease: "none" }, 0.1)
        .to(".hero-copy", { opacity: 0, y: -40, ease: "none" }, 0.3);
      gsap.timeline({
        scrollTrigger: {
          trigger: ".story", start: "top top", end: "+=170%", scrub: true, pin: ".story-stage",
          onUpdate: (self) => { storyProgress.current = self.progress; },
        },
      });
    });
    return () => mm.revert();
  }, { scope: root });

  // fades and headings are set up after the pin, so their scroll positions include the pinned section's length
  useLandingMotion(root);

  return (
    <div className="landing" ref={root}>
      <SiteHeader />

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-stage">
            <figure className="hero-subject" role="img"
              aria-label="Points of light form the Smriti band, flow into a brain for her memory, then into a line of her weeks where a lasting change turns amber.">
              {webgl ? (
                <Suspense fallback={<div className="hero-band" />}>
                  <ParticleHero onFail={() => setWebgl(false)} />
                </Suspense>
              ) : (
                <div className="hero-band"><HeroField /></div>
              )}
            </figure>
            <h1 id="hero-title" className="hero-name">Smriti</h1>
          </div>
          <div className="wrap hero-copy">
            <p className="hero-tagline hero-intro-rest">Notice the change early.</p>
            <p className="hero-lead hero-intro-rest">
              Smriti learns how an older parent who lives alone usually goes about their day. When something changes in
              their <RotatingWord words={["routine", "replies", "walking", "nights"]} /> for two weeks or more, it tells
              the family in plain words.
            </p>
            <div className="hero-actions hero-intro-rest">
              <Link to="/login" className="pill pill-primary">Sign in to the dashboard<Icon name="arrow_forward" /></Link>
              <a href="#see" className="pill pill-ghost">See the real dashboard</a>
            </div>
            <p className="assurance hero-intro-rest"><Icon name="check_circle" />Never diagnoses. Never records audio.</p>
          </div>
        </section>

        <section className="stats" aria-label="How Smriti works, in numbers">
          <div className="wrap stats-grid">
            {STATS.map(([n, label, sub]) => (
              <div key={label} className="stat" data-reveal>
                <span className="stat-n" data-count={n}>{n}</span>
                <span className="stat-label">{label}</span>
                <span className="stat-sub">{sub}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="section" id="see" aria-labelledby="see-title">
          <div className="wrap">
            <h2 id="see-title" data-split>What the family sees.</h2>
            <p className="section-lead" data-reveal>
              This is the actual dashboard, not a mock-up: Ramesh's overview, with an open fall alert, what has changed
              in plain words, today's reminders and his devices. Ramesh is fictional and his data is simulated.
            </p>
            <figure className="shot" data-reveal>
              <div className="shot-bar" aria-hidden="true"><span /><span /><span /><em>localhost:5173 · Ramesh Patil</em></div>
              <img src={`/shots/overview-${theme === "dark" ? "dark" : "light"}.webp?v=5`} width="1440" height="900" loading="lazy"
                alt="Smriti's family dashboard for Ramesh Patil: an open 'Possible fall detected' alert with an I'm handling it button, the status 'An alert needs attention', a plain-words summary of the week, an At a glance panel showing 8 flagged weeks, today's reminders and the band and home unit." />
            </figure>
            <div className="shot-notes">
              <p data-reveal><strong>Alerts first.</strong> A fall or SOS sits on top with one button: "I'm handling it", so the rest of the family knows.</p>
              <p data-reveal><strong>Plain words.</strong> The status says what changed and for how long, and that it's not a diagnosis.</p>
              <p data-reveal><strong>Their own usual.</strong> Every chart is drawn against the person's first month.</p>
            </div>
          </div>
        </section>

        <section className="story" id="how" aria-labelledby="how-title">
          <div className="story-stage">
            <div className="wrap story-grid">
              <div>
                <h2 id="how-title">How it works</h2>
                <ol className="story-steps">
                  {STEPS.map(([title, text], i) => (
                    <li key={title} className={i === phase ? "is-on" : i < phase ? "is-done" : ""}>
                      <span className="story-num">0{i + 1}</span>
                      <div><h3>{title}</h3><p>{text}</p></div>
                    </li>
                  ))}
                </ol>
                <p className="story-note">
                  Because Smriti needs a month to learn and two weeks of change to flag, the first possible flag comes about
                  six weeks after setup. Fall and SOS alerts work from day one.
                </p>
              </div>
              <div className="story-canvas" role="img"
                aria-label="A chart of Kamala's week-by-week routine: it stays inside her usual range, one bad week jumps out and is not flagged, then two weeks of lasting change tell the family.">
                <HeroField progressRef={storyProgress} onPhase={setPhase} />
                <p className="story-caption">An example, not real data. Scroll to move through the weeks.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="signals">
          <div className="wrap">
            <h2 data-split>Four everyday signals.</h2>
            <p className="section-lead" data-reveal>Nothing to remember and no tests to take. Smriti reads the signals from ordinary days.</p>
            <div className="ledger">
              {SIGNALS.map(([icon, title, text]) => (
                <article key={title} className="ledger-row" data-reveal><Icon name={icon} /><h3>{title}</h3><p>{text}</p></article>
              ))}
              <article className="ledger-row is-urgent" data-reveal>
                <Icon name="personal_injury" />
                <h3>Falls and SOS</h3>
                <p>A fall or an SOS press skips the 2-week rule and alerts the family at once, by SMS when there's no internet. This works from the first day.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="section" id="privacy-summary">
          <div className="wrap privacy">
            <div>
              <h2 data-split>Care without listening in.</h2>
              <p className="section-lead" data-reveal>What leaves the home, and what never does.</p>
              <Link to="/privacy" className="pill pill-ghost" data-reveal style={{ marginTop: 24 }}>Read the privacy page<Icon name="arrow_forward" /></Link>
            </div>
            <ul className="privacy-points">
              <li data-reveal><Icon name="mic_off" /><span>Audio is processed in memory to time replies, then discarded. It's never recorded, stored or uploaded.</span></li>
              <li data-reveal><Icon name="home" /><span>Raw walking, night and voice data stay on the home unit.</span></li>
              <li data-reveal><Icon name="how_to_reg" /><span>Nothing is collected until the family and the person agree at setup.</span></li>
              <li data-reveal><Icon name="stethoscope" /><span>Smriti never diagnoses. Diagnosis stays with the doctor.</span></li>
            </ul>
          </div>
        </section>

        <section className="section" aria-labelledby="closing-title">
          <div className="wrap closing-inner">
            <h2 id="closing-title" data-split>Try the dashboard.</h2>
            <p className="section-lead" data-reveal>Sign in with a demo account to look around, or join a care circle from an invite link.</p>
            <div className="hero-actions" data-reveal>
              <Link to="/login" className="pill pill-primary">Sign in<Icon name="arrow_forward" /></Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
