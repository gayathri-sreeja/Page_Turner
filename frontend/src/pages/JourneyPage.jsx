import { Link } from 'react-router-dom';

// Constellation, Reading DNA, and Reading Challenges are the real pieces of
// "the journey" so far. Taste evolution over time lands here in a later phase.
export default function JourneyPage() {
  return (
    <div className="journey-page">
      <section className="page-hero">
        <p className="hero-kicker">My Journey</p>
        <h1 className="hero-title">The story of your reading, so far.</h1>
        <p className="hero-lede">
          Taste evolution over time will live here as it's built. For now,
          three pieces of your journey are already real.
        </p>
      </section>

      <nav className="home-paths">
        <Link to="/constellation" className="home-path">
          <span className="home-path-label">Book Constellation</span>
          <span className="home-path-desc">Step into your reading universe.</span>
        </Link>
        <Link to="/reading-dna" className="home-path">
          <span className="home-path-label">Reading DNA</span>
          <span className="home-path-desc">What your shelf says about you.</span>
        </Link>
        <Link to="/challenges" className="home-path">
          <span className="home-path-label">Reading Challenge</span>
          <span className="home-path-desc">Step outside your orbit.</span>
        </Link>
      </nav>
    </div>
  );
}
