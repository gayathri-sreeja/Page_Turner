import { Link } from 'react-router-dom';
import MoodRead from '../components/home/MoodRead';
import ReadingDnaPreview from '../components/home/ReadingDnaPreview';
import ConstellationPreview from '../components/home/ConstellationPreview';
import ChallengePreview from '../components/home/ChallengePreview';
import useMyBooks from '../hooks/useMyBooks';

const EXPLORE_LINKS = [
  { to: '/compatibility', label: 'Book Compatibility', desc: 'See how a book fits your universe.' },
  { to: '/blend', label: 'Blend', desc: 'Merge universes with another reader.' },
  { to: '/shelf', label: 'My Shelf', desc: 'The books you already know.' },
  { to: '/next-reads', label: 'My Next Reads', desc: 'Your next destinations, ranked.' },
  { to: '/journey', label: 'My Journey', desc: 'Where your reading is headed.' },
];

// The heart of PageTurner. Every section here is now real — Mood → Read,
// Reading DNA, the Constellation preview, the current Reading Challenge,
// Compatibility, and Blend all use genuine data. Nothing left to name
// honestly-as-not-yet-built.
export default function HomePage() {
  const { books } = useMyBooks();

  return (
    <div className="home-page">
      <section className="page-hero">
        <p className="hero-kicker">Your Reading Universe</p>
        <h1 className="hero-title">Where do you want to go next?</h1>
        <p className="hero-lede">
          Every reader carries a universe of books, genres, and half-formed
          tastes. This is the beginning of the map.
        </p>
      </section>

      <MoodRead />

      <div className="home-previews">
        <ReadingDnaPreview books={books} />
        <ConstellationPreview />
      </div>

      <ChallengePreview />

      <nav className="home-paths">
        {EXPLORE_LINKS.map((link) => (
          <Link key={link.to} to={link.to} className="home-path">
            <span className="home-path-label">{link.label}</span>
            <span className="home-path-desc">{link.desc}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
