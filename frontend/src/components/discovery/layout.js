// ─── Flow (light mode) geometry ──────────────────────────────────────────
// A large circle anchored off-screen toward the bottom-right of the
// container, so only its upper-left arc is visible — a dynamic,
// asymmetric composition rather than a centered wheel.

// The angle (degrees) where the "selected" slot sits on screen — pointing
// up-and-left from the off-screen center. Also used as the initial rotation
// value, so book index 0 starts already snapped into the selected slot
// instead of wherever raw rotation 0 happens to place it.
export const FLOW_SELECTED_ANGLE = 200;

export function getFlowGeometry(width, height) {
  const radius = Math.min(width, height) * 0.42;
  return {
    centerX: width * 0.8,
    centerY: height * 0.92,
    radius,
    selectedAngle: FLOW_SELECTED_ANGLE,
  };
}

export function flowSlotAngle(index, total) {
  return (360 / total) * index;
}

export function flowPosition(geometry, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: geometry.centerX + geometry.radius * Math.cos(rad),
    y: geometry.centerY + geometry.radius * Math.sin(rad) * 0.8,
  };
}

// Shortest signed angular distance from `angle` to `target`, in [-180, 180].
export function angleDelta(angle, target) {
  let d = (target - angle) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

// ─── Orbit (Constellation) geometry ──────────────────────────────────────
// Positions come from the backend now (backend/routes/constellation.js) —
// a real PCA reduction of each book's semantic embedding, normalized to
// roughly [-1, 1] on both axes, so books that read alike end up close
// together rather than just books that share a genre label. This just maps
// those normalized coordinates into pixel space for the current canvas
// size — world space, before pan/zoom is applied — and is fully
// deterministic since the backend's PCA is deterministic.

export function getOrbitPositions(books, width, height) {
  const cx = width / 2;
  const cy = height / 2;
  const spread = Math.min(width, height) * 0.42;

  const positions = new Map();
  for (const book of books) {
    positions.set(book.id, {
      x: cx + (book.x ?? 0) * spread,
      y: cy + (book.y ?? 0) * spread,
      genre: book.genre || 'General',
    });
  }
  return positions;
}

export function worldToScreen(point, view) {
  return {
    x: point.x * view.zoom + view.panX,
    y: point.y * view.zoom + view.panY,
  };
}
