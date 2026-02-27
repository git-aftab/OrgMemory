import { supabase, ORG_ID } from '../../lib/supabase.js';
import { embedText } from '../ingestion/embedder.js';
import { detectLanguage, extractTags } from '../ingestion/metadata.js';

const CANDIDATES = 12;
const TOP_K = 5;
const THRESHOLD = 0.72;
const HIGH = 0.82;
const MEDIUM = 0.72;

export function analyzeQuery(query) {
  return {
    language: detectLanguage(query),
    tags: extractTags('', query),
    keywords: query.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length > 3),
  };
}

export async function hybridSearch(query) {
  const start = Date.now();
  const analysis = analyzeQuery(query);
  console.log('[RETRIEVAL] query analysis:', analysis);

  const embedding = await embedText(query);

  const { data: candidates, error } = await supabase.rpc('hybrid_search', {
    p_org_id: ORG_ID,
    p_query_embedding: embedding,
    p_language: analysis.language !== 'general' ? analysis.language : null,
    p_tags: analysis.tags.length > 0 ? analysis.tags : null,
    p_limit: CANDIDATES,
  });

  if (error) throw new Error(`Retrieval failed: ${error.message}`);
  if (!candidates?.length) {
    return { chunks: [], allCandidates: [], topScore: 0, passed: false, analysis, latencyMs: Date.now() - start };
  }

  const queryTags = new Set(analysis.tags);
  const queryKw = new Set(analysis.keywords);

  const scored = candidates.map(c => {
    const semantic = 1 - (c.cosine_distance || 0);
    const tagMatches = (c.tags || []).filter(t => queryTags.has(t)).length;
    const tagBonus = Math.min(tagMatches * 0.1, 0.3);
    const content = c.content.toLowerCase();
    const kwHits = analysis.keywords.filter(k => content.includes(k)).length;
    const kwBonus = kwHits > 0 ? 0.05 : 0;
    const sectionBonus = c.section_name && analysis.keywords.some(k => c.section_name.toLowerCase().includes(k)) ? 0.03 : 0;
    return {
      ...c,
      semanticScore: +semantic.toFixed(3),
      tagMatches,
      kwHits,
      finalScore: +(semantic + tagBonus + kwBonus + sectionBonus).toFixed(3),
    };
  }).sort((a, b) => b.finalScore - a.finalScore);

  const top = scored.slice(0, TOP_K);
  const topScore = top[0]?.finalScore || 0;

  return {
    chunks: topScore >= THRESHOLD ? top : [],
    allCandidates: scored,
    topScore,
    passed: topScore >= THRESHOLD,
    analysis,
    latencyMs: Date.now() - start,
  };
}

export function confidenceLabel(score) {
  if (score >= HIGH) return 'high';
  if (score >= MEDIUM) return 'medium';
  return 'low';
}

export { THRESHOLD };
