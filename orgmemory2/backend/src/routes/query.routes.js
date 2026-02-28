import { Router } from 'express';
import { z } from 'zod';
import { hybridSearch, THRESHOLD } from '../services/retrieval/hybridSearch.js';
import { generateAnswer, blockedResponse } from '../services/answer/answerEngine.js';
import { supabase, ORG_ID } from '../lib/supabase.js';

const router = Router();

router.post('/', async (req, res) => {
  const start  = Date.now();
  const parsed = z.object({
    query: z.string().min(2).max(1000),
    debug: z.boolean().optional(),
  }).safeParse(req.body);

  if (!parsed.success) return res.status(400).json({ error: 'Invalid query' });

  const { query, debug } = parsed.data;

  try {
    const retrieval = await hybridSearch(query);
    const result    = retrieval.passed
      ? await generateAnswer(query, retrieval.chunks, retrieval.topScore)
      : blockedResponse(retrieval.topScore);

    const latencyMs = Date.now() - start;

    // Log async
    supabase.from('query_logs').insert({
      org_id:           ORG_ID,
      query,
      answer:           result.answer,
      confidence:       result.confidence,
      top_score:        retrieval.topScore,
      chunks_retrieved: retrieval.allCandidates?.length || 0,
      chunks_used:      retrieval.chunks.length,
      sources:          result.sources,
      latency_ms:       latencyMs,
      blocked:          result.blocked || false,
    }).then().catch(e => console.error('[LOG]', e.message));

    const response = {
      answer:          result.answer,
      confidence:      result.confidence,
      confidenceLabel: result.confidenceLabel,
      sources:         result.sources,
      blocked:         result.blocked || false,
      latencyMs,
    };

    if (debug) {
      response.debug = {
        queryAnalysis:       retrieval.analysis,
        expandedQueries:     retrieval.expandedQueries,
        confidenceThreshold: THRESHOLD,
        totalCandidates:     retrieval.allCandidates?.length || 0,
        chunksUsed:          retrieval.chunks.length,
        retrievalMs:         retrieval.latencyMs,
        topCandidates: (retrieval.allCandidates || []).slice(0, 8).map(c => ({
          docTitle:      c.doc_title,
          sectionName:   c.section_name,
          tags:          c.tags,
          semanticScore: c.semanticScore,
          tagMatches:    c.tagMatches,
          kwHits:        c.kwHits,
          variantHits:   c.variantHits,
          finalScore:    c.hybridScore,
          snippet:       c.content.slice(0, 150) + '...',
        })),
      };
    }

    res.json(response);
  } catch (err) {
    console.error('[QUERY]', err.message, err.stack);
    res.status(500).json({ error: 'Query failed: ' + err.message });
  }
});

export default router;