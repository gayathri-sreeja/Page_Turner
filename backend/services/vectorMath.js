// Small shared vector-math helpers used by the constellation's PCA layout
// and its nearest-neighbor edges — plain JS, no numerical library.

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function norm(v) {
  return Math.sqrt(dot(v, v));
}

function scale(v, s) {
  return v.map((x) => x * s);
}

function sub(a, b) {
  return a.map((x, i) => x - b[i]);
}

// Arbitrary but fixed seed vector — using a fixed formula instead of
// Math.random() means power iteration converges to the same result every
// time for the same input embeddings, so the layout never jitters between
// page loads unless the underlying books/ratings actually changed.
function seedVector(dims, offset) {
  return Array.from({ length: dims }, (_, i) => Math.sin((i + offset) * 12.9898));
}

// Power iteration for the dominant right-singular vector of `matrix`
// (an N x dims array) — equivalently, the top eigenvector of matrix^T *
// matrix, found without ever forming that dims x dims matrix explicitly.
function powerIteration(matrix, dims, seedOffset, iterations = 60) {
  let v = seedVector(dims, seedOffset);
  v = scale(v, 1 / norm(v));

  for (let iter = 0; iter < iterations; iter++) {
    const projections = matrix.map((row) => dot(row, v)); // N-vector: matrix * v
    const next = new Array(dims).fill(0);                 // dims-vector: matrix^T * projections
    for (let i = 0; i < matrix.length; i++) {
      const coeff = projections[i];
      const row = matrix[i];
      for (let d = 0; d < dims; d++) next[d] += coeff * row[d];
    }
    const magnitude = norm(next);
    if (magnitude === 0) break;
    v = scale(next, 1 / magnitude);
  }
  return v;
}

// Reduces N high-dimensional embeddings to N [x, y] pairs via the top two
// principal components (found by power iteration, deflating after the
// first) — real, deterministic PCA with no external dependency.
function projectTo2D(embeddings) {
  const n = embeddings.length;
  const dims = embeddings[0].length;

  const mean = new Array(dims).fill(0);
  for (const row of embeddings) for (let d = 0; d < dims; d++) mean[d] += row[d] / n;
  const centered = embeddings.map((row) => sub(row, mean));

  const pc1 = powerIteration(centered, dims, 1);
  const proj1 = centered.map((row) => dot(row, pc1));

  const deflated = centered.map((row, i) => sub(row, scale(pc1, proj1[i])));
  const pc2 = powerIteration(deflated, dims, 7);
  const proj2 = deflated.map((row) => dot(row, pc2));

  return embeddings.map((_, i) => [proj1[i], proj2[i]]);
}

module.exports = { dot, norm, projectTo2D };
