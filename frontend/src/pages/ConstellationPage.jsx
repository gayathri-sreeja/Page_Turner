import { Link } from 'react-router-dom';
import DiscoveryCanvas from '../components/discovery/DiscoveryCanvas';
import useConstellation from '../hooks/useConstellation';

// The dedicated night-view experience — a standalone page, not a theme
// toggled in place over My Shelf. Positions and connections come from real
// book embeddings (PCA layout + nearest-neighbor similarity), computed
// server-side in backend/routes/constellation.js.
export default function ConstellationPage() {
  const { books, edges, status, reload } = useConstellation();

  return (
    <div className="constellation-page">
      <div className="constellation-header">
        <div>
          <h1>Your Book Constellation</h1>
          <p className="constellation-subtitle">Each star is a book — positioned by how it actually reads, not just its genre.</p>
        </div>
        <Link to="/journey" className="constellation-back">← My Journey</Link>
      </div>

      <DiscoveryCanvas
        mode="orbit"
        books={books}
        edges={edges}
        status={status}
        onRetry={reload}
        emptyMessage="Add books to your shelf to see them take shape here."
      />
    </div>
  );
}
