import ThemeToggle from "./ThemeToggle";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";

export function Brand() {
  const user = useSelector(state => state.user);
  return <Link className="brand" to={user ? "/feed" : "/"}><img src="/devconnect.svg" alt="" />DevConnect</Link>;
}

export function LandingLinks() {
  const user = useSelector(state => state.user);
  return (
    <>
      <div className="section-links">
        <a href="#how-it-works">How it works</a>
        <a href="#smart-matches">Smart Matches</a>
      </div>
      {!user && <div className="access-links">
        <ThemeToggle />
        <Link className="landing-button secondary" to="/login">Log in</Link>
        <Link className="landing-button" to="/login">Get started</Link>
      </div>}
    </>
  );
}

export default function Footer() {
  return (
    <footer className="site-footer">
      <svg className="footer-wordmark" viewBox="0 0 1000 150" aria-hidden="true">
        <text x="500" y="140" textAnchor="middle" textLength="982" lengthAdjust="spacingAndGlyphs">
          DevConnect
        </text>
      </svg>
    </footer>
  );
}
