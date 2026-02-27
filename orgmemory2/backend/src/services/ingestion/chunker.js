// import { get_encoding } from 'tiktoken';
import { getEncoding } from 'js-tiktoken';
// const encoder = getEncoding('cl100k_base');

const encoder = getEncoding('cl100k_base');
const TARGET = 400;
const MAX = 500;
const OVERLAP = 100;

export function countTokens(text) {
  return encoder.encode(text).length;
}

function sentences(text) {
  return text
    .replace(/([.!?])\s+(?=[A-Z])/g, '$1\n')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
}

function heading(line) {
  const m = line.match(/^#{1,4}\s+(.+)$/);
  return m ? m[1].trim() : null;
}

export function chunkText(text, title = '') {
  const lines = text.split('\n');
  const chunks = [];
  let cur = [], curTokens = 0, section = 'Introduction', idx = 0, overlap = [];

  const flush = () => {
    if (!cur.length) return;
    chunks.push({ content: cur.join(' ').trim(), section_name: section, chunk_index: idx++, token_count: countTokens(cur.join(' ')) });
    overlap = getOverlap(cur);
    cur = [...overlap];
    curTokens = countTokens(cur.join(' '));
  };

  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    const h = heading(t);
    if (h) { flush(); section = h; continue; }

    for (const s of sentences(t)) {
      const st = countTokens(s);
      if (curTokens + st > MAX && cur.length) flush();
      cur.push(s);
      curTokens += st;
      if (curTokens >= TARGET) flush();
    }
  }
  if (cur.length) chunks.push({ content: cur.join(' ').trim(), section_name: section, chunk_index: idx, token_count: countTokens(cur.join(' ')) });

  if (chunks.length > 0 && title) {
    chunks[0].content = `[Document: ${title}]\n\n${chunks[0].content}`;
  }
  return chunks;
}

function getOverlap(sentences) {
  const result = [];
  let tokens = 0;
  for (let i = sentences.length - 1; i >= 0; i--) {
    const t = countTokens(sentences[i]);
    if (tokens + t > OVERLAP) break;
    result.unshift(sentences[i]);
    tokens += t;
  }
  return result;
}
