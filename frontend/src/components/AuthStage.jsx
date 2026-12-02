import { Link } from "react-router-dom";
import Icon from "./Icon.jsx";
import Logo from "./Logo.jsx";
import { ThemeToggle } from "./Shell.jsx";

/** The prototype's sign-in stage: mint glow, faint grid, one card in the middle. */
export default function AuthStage({ children }) {
  return (
    <div className="stage">
      <header className="stage-head">
        <Link to="/" className="wordmark" aria-label="Smriti, home"><Logo size={28} /></Link>
        <ThemeToggle />
      </header>
      <main className="auth-main" id="main">
        {children}
        <ul className="auth-promise">
          <li><Icon name="person_check" />Compared only with their own first month, never with other people.</li>
          <li><Icon name="mic_off" />Audio is never recorded, stored or uploaded.</li>
          <li><Icon name="stethoscope" />Smriti never diagnoses. It tells the family when it may be worth talking to a doctor.</li>
        </ul>
      </main>
    </div>
  );
}
