import { useEffect, useMemo, useRef, useState } from 'react';
import { getOrbitPositions, worldToScreen } from './layout';
import { hashToUnit, hueForGenre } from '../../utils/hash';

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 2.6;
const DRAG_THRESHOLD = 4;
const PARTICLE_COUNT = 70;

export default function OrbitMode({ books, edges = [], size, view: initialView, onViewChange, onOpenBook }) {
  const canvasRef = useRef(null);
  const viewRef = useRef(initialView || { panX: 0, panY: 0, zoom: 1 });
  const dragRef = useRef(null); // { startX, startY, startPan, moved }
  const [hovered, setHovered] = useState(null); // { book, screenX, screenY }

  const positions = useMemo(
    () => getOrbitPositions(books, size.width || 1, size.height || 1),
    [books, size.width, size.height]
  );

  // Real semantic nearest-neighbor edges, computed server-side from actual
  // book embeddings (backend/routes/constellation.js) — passed straight
  // through rather than derived here.
  const connections = edges;

  const particles = useMemo(
    () => Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      x: hashToUnit(`p${i}x`),
      y: hashToUnit(`p${i}y`),
      speed: 0.15 + hashToUnit(`p${i}s`) * 0.3,
      phase: hashToUnit(`p${i}p`) * Math.PI * 2,
      r: 0.5 + hashToUnit(`p${i}r`) * 1.2,
    })),
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.width) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf;
    const start = performance.now();

    function draw(now) {
      const t = (now - start) / 1000;
      const view = viewRef.current;
      ctx.clearRect(0, 0, size.width, size.height);
      ctx.fillStyle = '#070a14';
      ctx.fillRect(0, 0, size.width, size.height);

      // ambient dust
      ctx.fillStyle = 'rgba(200, 210, 255, 0.35)';
      for (const p of particles) {
        const x = p.x * size.width + Math.sin(t * p.speed + p.phase) * 8;
        const y = p.y * size.height + Math.cos(t * p.speed * 0.8 + p.phase) * 8;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // connections
      ctx.lineWidth = 1;
      for (const [aId, bId] of connections) {
        const a = worldToScreen(positions.get(aId), view);
        const b = worldToScreen(positions.get(bId), view);
        const hue = hueForGenre(positions.get(aId).genre);
        ctx.strokeStyle = `hsla(${hue}, 60%, 70%, 0.12)`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // stars
      for (const book of books) {
        const world = positions.get(book.id);
        const { x, y } = worldToScreen(world, view);
        if (x < -40 || x > size.width + 40 || y < -40 || y > size.height + 40) continue;

        const hue = hueForGenre(world.genre);
        const isHovered = hovered?.book.id === book.id;
        const baseRadius = 3 + (book.rating ? book.rating / 2 : 1.5);
        const radius = (baseRadius + (isHovered ? 1.5 : 0)) * Math.max(view.zoom, 0.6);
        const glowAlpha = 0.32;

        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 5);
        gradient.addColorStop(0, `hsla(${hue}, 85%, 78%, ${glowAlpha + (isHovered ? 0.2 : 0)})`);
        gradient.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, radius * 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `hsla(${hue}, 90%, ${isHovered ? 92 : 85}%, 0.95)`;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    }

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [books, positions, connections, particles, size.width, size.height, hovered]);

  function screenToWorld(sx, sy) {
    const view = viewRef.current;
    return { x: (sx - view.panX) / view.zoom, y: (sy - view.panY) / view.zoom };
  }

  function hitTest(sx, sy) {
    const view = viewRef.current;
    for (const book of books) {
      const world = positions.get(book.id);
      const { x, y } = worldToScreen(world, view);
      const radius = (5 + (book.rating ? book.rating / 2 : 1.5)) * Math.max(view.zoom, 0.6) + 6;
      if ((x - sx) ** 2 + (y - sy) ** 2 <= radius ** 2) return book;
    }
    return null;
  }

  function syncView() {
    onViewChange?.({ ...viewRef.current });
  }

  function handlePointerDown(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPan: { ...viewRef.current },
      moved: false,
      rect,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD) {
        dragRef.current.moved = true;
        setHovered(null);
      }
      if (dragRef.current.moved) {
        viewRef.current = {
          ...viewRef.current,
          panX: dragRef.current.startPan.panX + dx,
          panY: dragRef.current.startPan.panY + dy,
        };
      }
      return;
    }

    const hit = hitTest(sx, sy);
    setHovered(hit ? { book: hit, screenX: sx, screenY: sy } : null);
  }

  function handlePointerUp(e) {
    const wasDrag = dragRef.current?.moved;
    if (!wasDrag) {
      const rect = e.currentTarget.getBoundingClientRect();
      const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) onOpenBook(hit);
    } else {
      syncView();
    }
    dragRef.current = null;
  }

  // React attaches wheel listeners as passive by default, so preventDefault()
  // inside a synthetic onWheel handler is a no-op (and logs a warning).
  // A native listener with { passive: false } is required to actually stop
  // the page from scrolling while the user zooms the constellation.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function handleWheel(e) {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const view = viewRef.current;

      const zoomFactor = Math.exp(-e.deltaY * 0.001);
      const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * zoomFactor));
      const world = screenToWorld(mouseX, mouseY);
      viewRef.current = {
        zoom: newZoom,
        panX: mouseX - world.x * newZoom,
        panY: mouseY - world.y * newZoom,
      };
      onViewChange?.({ ...viewRef.current });
    }

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [onViewChange]);

  return (
    <div className="orbit-stage">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      />
      {hovered && (
        <div
          className="orbit-tooltip"
          style={{ left: hovered.screenX, top: hovered.screenY }}
        >
          <strong>{hovered.book.title}</strong>
          {hovered.book.author && <span>{hovered.book.author}</span>}
        </div>
      )}
    </div>
  );
}
