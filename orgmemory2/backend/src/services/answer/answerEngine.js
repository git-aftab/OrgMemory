import { openai, LLM_MODEL } from '../../lib/openai.js';
import { confidenceLabel } from '../retrieval/hybridSearch.js';

const SYSTEM_PROMPT = `You are OrgMemory AI, a company knowledge assistant.

STRICT RULES:
1. Answer ONLY using the provided context chunks.
2. If the answer is not in the context, say exactly: "I don't have enough information in OrgMemory to answer this."
3. Do NOT use external knowledge, assumptions, or generalisations.
4. Reference the document title in your answer when helpful: [Source: Title]
5. Be concise, factual, and professional.
6. If chunks contradict each other, mention it.`;

export async function generateAnswer(query, chunks, topScore) {
  const context = chunks.map((c, i) =>
    `--- Chunk ${i + 1} [Source: ${c.doc_title}] [Section: ${c.section_name || 'N/A'}] ---\n${c.content}`
  ).join('\n\n');

  const { choices, usage } = await openai.chat.completions.create({
    model: LLM_MODEL,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Context:\n${context}\n\nQuestion: ${query}` },
    ],
    temperature: 0.1,
    max_tokens: 600,
  });

  const answer = choices[0].message.content.trim();

  // Deduplicate sources
  const seen = new Set();
  const sources = chunks
    .filter(c => { if (seen.has(c.document_id)) return false; seen.add(c.document_id); return true; })
    .map(c => ({ title: c.doc_title, source: c.doc_source, snippet: c.content.slice(0, 200), score: c.finalScore }))
    .sort((a, b) => b.score - a.score);

  return {
    answer,
    confidence: +topScore.toFixed(2),
    confidenceLabel: confidenceLabel(topScore),
    sources,
    tokensUsed: usage?.total_tokens,
  };
}

export function blockedResponse(topScore) {
  return {
    answer: "I don't have enough information in OrgMemory to answer this.",
    confidence: +topScore.toFixed(2),
    confidenceLabel: 'low',
    sources: [],
    blocked: true,
  };
}
