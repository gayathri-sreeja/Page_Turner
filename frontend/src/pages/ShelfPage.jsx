import { useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import DiscoveryCanvas from '../components/discovery/DiscoveryCanvas';
import BookFormModal from '../components/discovery/BookFormModal';
import useMyBooks from '../hooks/useMyBooks';

export default function ShelfPage() {
  const { books, setBooks, status, reload, enrichCovers } = useMyBooks();
  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [focusBookId, setFocusBookId] = useState(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef(null);

  function openAddForm() {
    setEditingBook(null);
    setFormOpen(true);
  }

  function openEditForm(book) {
    setEditingBook(book);
    setFormOpen(true);
  }

  async function handleFormSubmit(payload) {
    if (editingBook) {
      const updated = await api.put(`/books/${editingBook.id}`, payload);
      const coverInvalidated = payload.title !== undefined || payload.author !== undefined;
      setBooks((current) => current.map((b) => (
        b.id === updated.id
          ? { ...b, ...updated, ...(coverInvalidated && { coverUrl: null, infoLink: null, description: null }) }
          : b
      )));
      if (coverInvalidated) enrichCovers([updated]);
    } else {
      const created = await api.post('/books', payload);
      setBooks((current) => [created, ...current]);
      enrichCovers([created]);
    }
  }

  async function handleDelete(id) {
    await api.del(`/books/${id}`);
    setBooks((current) => current.filter((b) => b.id !== id));
  }

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return books
      .filter((b) => b.title.toLowerCase().includes(q) || b.author?.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, books]);

  function openSearch() {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  }

  function closeSearch() {
    setSearchOpen(false);
    setQuery('');
  }

  function selectResult(book) {
    setFocusBookId(book.id);
    closeSearch();
  }

  return (
    <div className="discover-page">
      <div className="shelf-toolbar">
        <h1>My Shelf</h1>

        <div className="shelf-toolbar-actions">
          <div className={`shelf-search ${searchOpen ? 'is-open' : ''}`}>
            {searchOpen && (
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search your shelf…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && closeSearch()}
                onBlur={() => setTimeout(closeSearch, 150)}
              />
            )}
            <button
              className="shelf-search-toggle"
              onClick={() => (searchOpen ? closeSearch() : openSearch())}
              aria-label="Search your shelf"
            >
              🔍
            </button>

            {searchOpen && query.trim() && (
              <div className="shelf-search-results">
                {searchResults.length === 0 ? (
                  <p className="shelf-search-empty">No books match "{query}"</p>
                ) : (
                  searchResults.map((book) => (
                    <button
                      key={book.id}
                      className="shelf-search-result"
                      onMouseDown={(e) => { e.preventDefault(); selectResult(book); }}
                    >
                      <span className="shelf-search-result-title">{book.title}</span>
                      {book.author && <span className="shelf-search-result-author">{book.author}</span>}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button className="btn-primary" onClick={openAddForm}>+ Add Book</button>
        </div>
      </div>

      <DiscoveryCanvas
        mode="flow"
        books={books}
        status={status}
        onRetry={reload}
        emptyMessage="Your shelf is empty — add your first book to see it here."
        onEditBook={openEditForm}
        onDeleteBook={handleDelete}
        focusBookId={focusBookId}
        onFocusHandled={() => setFocusBookId(null)}
      />

      <BookFormModal
        key={editingBook?.id ?? 'new'}
        isOpen={formOpen}
        book={editingBook}
        onSubmit={handleFormSubmit}
        onClose={() => setFormOpen(false)}
      />
    </div>
  );
}
