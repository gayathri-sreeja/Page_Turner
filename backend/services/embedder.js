// @xenova/transformers is an ES module, so we use dynamic import() from this
// CommonJS file. The extractor is cached after first load — subsequent calls
// return immediately without reloading the model.
let _extractor = null;

async function getExtractor() {
  if (_extractor) return _extractor;
  const { pipeline } = await import('@xenova/transformers');
  console.log('Loading embedding model — first-time download is ~90 MB, may take a minute...');
  _extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  console.log('Embedding model ready.');
  return _extractor;
}

// Returns a 384-length number array representing the semantic meaning of text.
// pooling:'mean' averages all token vectors into one sentence vector.
// normalize:true makes the vector unit-length, which is required for cosine similarity.
async function embed(text) {
  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

module.exports = { embed };
