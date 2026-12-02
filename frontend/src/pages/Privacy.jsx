import { useEffect } from "react";
import { Link } from "react-router-dom";
import { SiteFooter, SiteHeader } from "./Landing.jsx";
import "../landing.css";

/* Plain-language privacy page. It describes this prototype as built; anything planned is labelled. */

const SECTIONS = [
  ["what", "What Smriti collects"],
  ["leaves", "What leaves the home"],
  ["never", "What never leaves the home"],
  ["who", "Who can see it"],
  ["consent", "Consent"],
  ["ai", "The AI summary"],
  ["records", "Medical records"],
  ["status", "Prototype status"],
];

export default function Privacy() {
  useEffect(() => { document.title = "Privacy · Smriti"; return () => { document.title = "Smriti"; }; }, []);
  return (
    <div className="landing">
      <SiteHeader />
      <main id="main" className="wrap doc">
        <header className="doc-head">
          <h1>Privacy</h1>
          <p className="doc-meta">Last updated December 2026 · applies to the Smriti prototype</p>
          <p className="doc-lead">
            Smriti looks after someone who lives alone, so it handles health information about a person who may not be
            the one using the dashboard. This page says exactly what it collects, where it goes, and who can see it.
          </p>
        </header>
        <nav className="doc-toc" aria-label="On this page">
          {SECTIONS.map(([id, t]) => <a key={id} href={`#${id}`}>{t}</a>)}
        </nav>

        <section id="what">
          <h2>What Smriti collects</h2>
          <p>Four everyday signals, compared only with the person's own first month:</p>
          <ul>
            <li><strong>Routine:</strong> whether each reminder was answered, answered late, or missed.</li>
            <li><strong>Replies:</strong> how long a yes or no takes. The band's buttons or a short spoken yes / no / haan / nahi.</li>
            <li><strong>Walking:</strong> walking speed and steadiness from the band's motion sensor.</li>
            <li><strong>Nights:</strong> restless time and getting out of bed.</li>
          </ul>
          <p>The band also reads heart rate and blood oxygen for trends, and detects falls and SOS presses.</p>
        </section>

        <section id="leaves">
          <h2>What leaves the home</h2>
          <ul>
            <li><strong>A weekly result:</strong> a score for each signal, whether there's a flag, and the reasons in plain words.</li>
            <li><strong>A daily reminder log:</strong> for each reminder, on time, late or missed, how long the reply took, and button or voice.</li>
            <li><strong>Heart rate and blood oxygen</strong> from the band, every 10 minutes while it's worn.</li>
            <li><strong>Fall and SOS alerts</strong>, the moment they happen, and device battery levels.</li>
          </ul>
          <p>The server refuses any upload that carries anything else.</p>
        </section>

        <section id="never">
          <h2>What never leaves the home</h2>
          <ul>
            <li><strong>Audio.</strong> The home unit's microphone hears a reply only to time it and to recognise yes or no. The sound is processed in memory and discarded. It is never recorded, stored or uploaded, and there is no speech-to-text.</li>
            <li><strong>Raw walking, night and voice events.</strong> These stay on the home unit, which works out the weekly result itself.</li>
          </ul>
        </section>

        <section id="who">
          <h2>Who can see it</h2>
          <p>Only the person's care circle, each with a login:</p>
          <ul>
            <li><strong>Family</strong> can see everything, change reminder times, invite others and record consent.</li>
            <li><strong>Caregivers</strong> can see everything and change reminder times.</li>
            <li><strong>Doctors</strong> can see trends, flags, alerts and the monthly report. They can't change anything.</li>
          </ul>
          <p>Someone outside the circle can't tell that the person exists on Smriti.</p>
        </section>

        <section id="consent">
          <h2>Consent</h2>
          <p>
            Nothing is accepted from the devices until consent is recorded for that person: who gave it and their
            relationship. Consent text for India's Digital Personal Data Protection Act, 2023 is still being written
            with our mentor, and withdrawing consent from the dashboard is planned.
          </p>
        </section>

        <section id="ai">
          <h2>The AI summary</h2>
          <p>
            The short "this week in plain words" note can be written by Google Gemini. It is sent only the anonymous
            weekly results: no name, no age, no identifiers, no reminder log and no vitals. Without an AI key, a fixed
            template writes the note instead.
          </p>
        </section>

        <section id="records">
          <h2>Medical records</h2>
          <p>
            Family members and caregivers can upload past reports (PDF or photo, up to 10 MB). Files are checked by
            their contents, stored on the Smriti server, and only the care circle can open them. Deleting a record
            removes the file.
          </p>
        </section>

        <section id="status">
          <h2>Prototype status</h2>
          <p>
            Smriti is a student prototype. The band and home unit aren't built yet, the dashboard runs on simulated
            data, and the people shown in the demo are fictional. Smriti never diagnoses: it tells a family when a
            change has lasted, so they can talk to a doctor.
          </p>
          <p><Link to="/">Back to the home page</Link></p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
