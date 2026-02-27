import { openai, EMBEDDING_MODEL } from '../../lib/openai.js';

const BATCH = 20;
const RETRIES = 3;

export async function embedText(text) {
  const r = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: text.replace(/\n/g, ' '),
  });
  return r.data[0].embedding;
}

export async function embedBatch(texts) {
  const all = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH).map(t => t.replace(/\n/g, ' '));
    let attempt = 0;
    while (true) {
      try {
        const r = await openai.embeddings.create({ model: EMBEDDING_MODEL, input: batch });
        all.push(...r.data.sort((a, b) => a.index - b.index).map(d => d.embedding));
        break;
      } catch (err) {
        if (++attempt >= RETRIES) throw err;
        await new Promise(r => setTimeout(r, 1000 * attempt));
      }
    }
    if (i + BATCH < texts.length) await new Promise(r => setTimeout(r, 200));
    console.log(`[EMBED] ${Math.min(i + BATCH, texts.length)}/${texts.length}`);
  }
  return all;
}
