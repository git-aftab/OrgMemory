import { supabase, ORG_ID } from "../../lib/supabase.js";
import { embedBatch } from "../ingestion/embedder.js";
import { detectLanguage, extractTags } from "../ingestion/metadata.js";
import { openai, LLM_MODEL } from "../../lib/openai.js";

const CANDIDATES = 15;
const TOP_K = 5;
const THRESHOLD = 0.68; // slightly lower — query expansion compensates
const HIGH = 0.8;
const MEDIUM = 0.68;
const MMR_LAMBDA = 0.65; // 0 = max diversity, 1 = max relevance

// ─── QUERY EXPANSION ────────────────────────────────────────────────────────
/**
 * Rewrites query into 3 alternate phrasings using the LLM.
 * Massively improves recall — user says "why JWT?" but docs say
 * "rationale for token-based auth". Without expansion these never match.
 */
async function expandQuery(query) {
  try {
    const { choices } = await openai.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        {
          role: "system",
          content: `You are a search query expander. Given a question, output 3 alternative phrasings that mean the same thing but use different words. Output ONLY a JSON array of 3 strings. No explanation, no markdown, no code blocks.`,
        },
        { role: "user", content: query },
      ],
      temperature: 0.4,
      max_tokens: 120,
    });

    const raw = choices[0].message.content
      .trim()
      .replace(/```json|```/g, "")
      .trim();
    const expanded = JSON.parse(raw);
    console.log("[RETRIEVAL] Expanded:", expanded);
    return [query, ...expanded.slice(0, 3)];
  } catch (err) {
    console.warn(
      "[RETRIEVAL] Query expansion failed, using original only:",
      err.message,
    );
    return [query]; // graceful fallback
  }
}

// ─── QUERY ANALYSIS ─────────────────────────────────────────────────────────
export function analyzeQuery(query) {
  return {
    language: detectLanguage(query),
    tags: extractTags("", query),
    keywords: query
      .toLowerCase()
      .replace(/[^\w\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3),
  };
}

// ─── MMR RERANKING ───────────────────────────────────────────────────────────
/**
 * Maximal Marginal Relevance — selects chunks that are relevant
 * AND diverse from each other. Prevents sending the LLM 5 near-identical
 * sentences from overlapping chunk boundaries.
 *
 * lambda=1 → pure relevance ranking (no diversity)
 * lambda=0 → pure diversity (ignores relevance)
 * lambda=0.65 → good balance for RAG
 */
function mmrRerank(candidates, k, lambda) {
  if (candidates.length <= k) return candidates;

  const selected = [];
  const remaining = [...candidates].sort(
    (a, b) => b.hybridScore - a.hybridScore,
  );

  // Always pick the best chunk first
  selected.push(remaining.shift());

  while (selected.length < k && remaining.length > 0) {
    let bestMMR = -Infinity;
    let bestIdx = 0;

    remaining.forEach((candidate, idx) => {
      // Relevance = hybrid score (semantic + tag + keyword bonuses)
      const relevance = candidate.hybridScore;

      // Redundancy = max similarity to already-selected chunks
      // Approximated via score proximity (avoids re-embedding)
      const maxRedundancy = Math.max(
        ...selected.map((s) =>
          Math.max(0, 1 - Math.abs(s.hybridScore - candidate.hybridScore) * 2),
        ),
      );

      const mmrScore = lambda * relevance - (1 - lambda) * maxRedundancy;
      if (mmrScore > bestMMR) {
        bestMMR = mmrScore;
        bestIdx = idx;
      }
    });

    selected.push(remaining.splice(bestIdx, 1)[0]);
  }

  return selected;
}

// ─── MAIN SEARCH ─────────────────────────────────────────────────────────────
export async function hybridSearch(query) {
  const start = Date.now();
  const analysis = analyzeQuery(query);

  // Step 1: Expand query → multiple phrasings
  const queries = await expandQuery(query);
  const embeddings = await embedBatch(queries);

  // Step 2: Search for EACH query variant, deduplicate by chunk id
  const candidateMap = new Map();

  for (let i = 0; i < embeddings.length; i++) {
    const { data, error } = await supabase.rpc("hybrid_search", {
      p_org_id: ORG_ID,
      p_query_embedding: embeddings[i],
      p_language: analysis.language !== "general" ? analysis.language : null,
      p_tags: analysis.tags.length > 0 ? analysis.tags : null,
      p_limit: CANDIDATES,
    });

    if (error) {
      console.error("[RETRIEVAL] RPC error:", error.message);
      continue;
    }

    (data || []).forEach((chunk) => {
      if (!candidateMap.has(chunk.id)) {
        candidateMap.set(chunk.id, { ...chunk, variantHits: 1 });
      } else {
        // Chunk matched multiple query variants → boost it
        const existing = candidateMap.get(chunk.id);
        existing.cosine_distance = Math.min(
          existing.cosine_distance,
          chunk.cosine_distance,
        );
        existing.variantHits += 1;
      }
    });
  }

  if (candidateMap.size === 0) {
    return {
      chunks: [],
      allCandidates: [],
      topScore: 0,
      passed: false,
      analysis,
      expandedQueries: queries,
      latencyMs: Date.now() - start,
    };
  }

  // Step 3: Hybrid re-ranking
  const tagSet = new Set(analysis.tags);
  const kws = analysis.keywords;

  const scored = Array.from(candidateMap.values())
    .map((c) => {
      const semantic = 1 - (c.cosine_distance || 0);
      const tagMatches = (c.tags || []).filter((t) => tagSet.has(t)).length;
      const tagBonus = Math.min(tagMatches * 0.1, 0.3);
      const content = c.content.toLowerCase();
      const kwHits = kws.filter((k) => content.includes(k)).length;
      const kwBonus = Math.min(kwHits * 0.02, 0.08);
      const secBonus =
        c.section_name &&
        kws.some((k) => c.section_name.toLowerCase().includes(k))
          ? 0.04
          : 0;
      const multiBonus = (c.variantHits - 1) * 0.05; // +0.05 per extra variant hit

      const hybridScore = +(
        semantic +
        tagBonus +
        kwBonus +
        secBonus +
        multiBonus
      ).toFixed(3);
      return {
        ...c,
        semanticScore: +semantic.toFixed(3),
        tagMatches,
        kwHits,
        hybridScore,
      };
    })
    .sort((a, b) => b.hybridScore - a.hybridScore);

  const topScore = scored[0]?.hybridScore || 0;

  // Step 4: MMR diversification
  const diverse = mmrRerank(scored.slice(0, CANDIDATES), TOP_K, MMR_LAMBDA);

  // Step 5: Confidence gate
  const passed = topScore >= THRESHOLD;

  console.log(
    `[RETRIEVAL] queries=${queries.length} candidates=${scored.length} top=${topScore} passed=${passed} ${Date.now() - start}ms`,
  );

  return {
    chunks: passed ? diverse : [],
    allCandidates: scored,
    topScore,
    passed,
    analysis,
    expandedQueries: queries,
    latencyMs: Date.now() - start,
  };
}

export function confidenceLabel(score) {
  if (score >= HIGH) return "high";
  if (score >= MEDIUM) return "medium";
  return "low";
}

export { THRESHOLD };
