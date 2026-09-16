import { useEffect, useMemo, useRef, useState } from 'react';
import FlowMode from './FlowMode';
import OrbitMode from './OrbitMode';
import BookDetailModal from './BookDetailModal';
import { FLOW_SELECTED_ANGLE } from './layout';

const RING_SIZE = 10;

// Presentation + interaction only — renders either Flow or Orbit (whichever
// `mode` says) plus the shared loading/error/empty states and detail modal.
// The caller owns the data: what books these are, how they're loaded, and
// what actions (edit/delete) apply.
export default function DiscoveryCanvas({
  mode, // 'flow' | 'orbit' — which visualization this canvas renders
  books,
  edges, // orbit-only: real similarity edges from the backend
  status, // 'loading' | 'ready' | 'error'
  onRetry,
  emptyMessage = 'No books to show yet.',
  onEditBook,
  onDeleteBook,
  focusBookId, // externally requested book id to open (e.g. from a search result)
  onFocusHandled,
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selectedBook, setSelectedBook] = useState(null);
  const [flowRotation, setFlowRotation] = useState(FLOW_SELECTED_ANGLE);
  const [orbitView, setOrbitView] = useState({ panX: 0, panY: 0, zoom: 1 });

  const stageRef = useRef(null);

  const flowRing = useMemo(() => books.slice(0, RING_SIZE), [books]);
  const isEmpty = status === 'ready' && books.length === 0;

  // Opens the detail panel directly for a book found via search — works
  // even if that book isn't in the currently-visible Flow ring.
  useEffect(() => {
    if (focusBookId == null) return;
    const found = books.find((b) => b.id === focusBookId);
    if (found) setSelectedBook(found);
    onFocusHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusBookId]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={`discovery-canvas ${mode}`} ref={stageRef}>
      {status === 'loading' && (
        <div className="discovery-status">
          <div className="discovery-spinner" />
          <p>Gathering books for you to browse&hellip;</p>
        </div>
      )}

      {status === 'error' && (
        <div className="discovery-status">
          <p>The book catalog is taking a moment to catch up.</p>
          <button className="btn-primary" onClick={onRetry}>Try again</button>
        </div>
      )}

      {isEmpty && (
        <div className="discovery-status">
          <p>{emptyMessage}</p>
        </div>
      )}

      {status === 'ready' && !isEmpty && size.width > 0 && (
        mode === 'flow' ? (
          <FlowMode
            books={flowRing}
            size={size}
            rotation={flowRotation}
            onSettle={setFlowRotation}
            onOpenBook={setSelectedBook}
          />
        ) : (
          <OrbitMode
            books={books}
            edges={edges}
            size={size}
            view={orbitView}
            onViewChange={setOrbitView}
            onOpenBook={setSelectedBook}
          />
        )
      )}

      {selectedBook && (
        <BookDetailModal
          book={selectedBook}
          onEdit={onEditBook ? () => { onEditBook(selectedBook); setSelectedBook(null); } : undefined}
          onDelete={onDeleteBook ? () => { onDeleteBook(selectedBook.id); setSelectedBook(null); } : undefined}
          onClose={() => setSelectedBook(null)}
        />
      )}
    </div>
  );
}
