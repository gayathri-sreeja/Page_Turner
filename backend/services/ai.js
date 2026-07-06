const { GoogleGenerativeAI } = require('@google/generative-ai');

const PROVIDER = process.env.AI_PROVIDER || 'gemini';

async function getCompletion({ system, message, image }) {
  switch (PROVIDER) {
    case 'gemini': return callGemini({ system, message, image });
    // case 'claude': return callClaude({ system, message, image });
    default: throw new Error(`Unknown AI_PROVIDER: "${PROVIDER}"`);
  }
}

// Retries on 503 (server overloaded) with exponential backoff.
// 503 is temporary — waiting and retrying almost always succeeds.
async function callGemini({ system, message, image }, attempt = 1) {
  const MAX_ATTEMPTS = 4;
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    systemInstruction: system,
  });

  const parts = [];
  if (image) {
    parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
  }
  parts.push({ text: message });

  try {
    const result = await model.generateContent(parts);
    return result.response.text();
  } catch (err) {
    const isRetryable = err.status === 503 || err.status === 429;
    if (isRetryable && attempt < MAX_ATTEMPTS) {
      const delay = attempt * 3000; // 3s, 6s, 9s
      console.log(`Gemini ${err.status} — retrying in ${delay / 1000}s (attempt ${attempt}/${MAX_ATTEMPTS})`);
      await new Promise((r) => setTimeout(r, delay));
      return callGemini({ system, message, image }, attempt + 1);
    }
    throw err;
  }
}

module.exports = { getCompletion };
