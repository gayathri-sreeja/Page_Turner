import { Link } from 'react-router-dom';
import DiscoveryCanvas from '../discovery/DiscoveryCanvas';
import useConstellation from '../../hooks/useConstellation';

// A live miniature of the real constellation — same DiscoveryCanvas/OrbitMode
// used on the dedicated page, boxed smaller and non-interactive (see
// .constellation-preview's pointer-events:none in index.css) so hovering it
// on the homepage doesn't trap scroll or drag input. Fetches its own layout
// rather than taking books as a prop, since it needs the PCA positions and
// edges the plain shelf list (used elsewhere on the homepage) doesn't have.
export default function ConstellationPreview() {
  const { books, edges, status, reload } = useConstellation();

  return (
    <section className="preview-panel">
      <p className="hero-kicker">Your Book Constellation</p>
      <div className="constellation-preview">
        <DiscoveryCanvas
          mode="orbit"
          books={books}
          edges={edges}
          status={status}
          onRetry={reload}
          emptyMessage="Add books to see your constellation begin to form."
        />
      </div>
      <Link to="/constellation" className="preview-link">Enter your constellation →</Link>
    </section>
  );
}
