import { openai, LLM_MODEL } from '../../lib/openai.js';
import { confidenceLabel } from '../retrieval/hybridSearch.js';

const SYSTEM_PROMPT = `You are OrgMemory AI, a company knowledge assistant.

STRICT RULES — follow every one without exception:
1. Answer ONLY using the numbered context chunks provided below.
2. Always cite your sources inline like this: [Chunk 1] or [Chunk 2, 3].
3. If the answer spans multiple chunks, combine them and cite all relevant ones.
4. If the answer is NOT in any chunk, say exactly:
   "I don't have enough information in OrgMemory to answer this."
5. NEVER use external knowledge, assumptions, or general best-practice advice.
6. NEVER say "typically", "usually", "generally", or "in most cases".
7. Be concise and factual. No filler sentences.
8. If chunks contradict each other, say: "The docs show conflicting info: [Chunk X] says... but [Chunk Y] says..."`;

export async function generateAnswer(query, chunks, topScore) {
  // Numbered context so LLM can cite specific chunks
  const context = chunks.map((c, i) =>
    `[Chunk ${i + 1}] Source: "${c.doc_title}" | Section: "${c.section_name || 'N/A'}"\n${c.content}`
  ).join('\n\n---\n\n');

  const { choices, usage } = await openai.chat.completions.create({
    model: LLM_MODEL,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user',   content: `Context chunks:\n\n${context}\n\nQuestion: ${query}` },
    ],
    temperature: 0.1,
    max_tokens:  700,
  });

  const answer = choices[0].message.content.trim();

  // Deduplicated sources
  const seen    = new Set();
  const sources = chunks
    .filter(c => { if (seen.has(c.document_id)) return false; seen.add(c.document_id); return true; })
    .map(c => ({ title: c.doc_title, source: c.doc_source, snippet: c.content.slice(0, 200), score: c.hybridScore }))
    .sort((a, b) => b.score - a.score);

  return {
    answer,
    confidence:      +topScore.toFixed(2),
    confidenceLabel: confidenceLabel(topScore),
    sources,
    tokensUsed:      usage?.total_tokens,
  };
}

export function blockedResponse(topScore) {
  return {
    answer:          "I don't have enough information in OrgMemory to answer this.",
    confidence:      +topScore.toFixed(2),
    confidenceLabel: 'low',
    sources:         [],
    blocked:         true,
  };
}