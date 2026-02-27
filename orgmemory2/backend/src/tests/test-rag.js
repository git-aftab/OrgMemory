/**
 * OrgMemory RAG Debug & Test Script
 * Run: node test-rag.js
 * 
 * Tests each layer independently so you can pinpoint exactly where it breaks.
 */

import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";

// ─── CONFIG ────────────────────────────────────────────────────────────────
const SUPABASE_URL       = process.env.SUPABASE_URL;
const SUPABASE_KEY       = process.env.SUPABASE_SERVICE_KEY;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const ORG_ID             = process.env.ORG_ID || "hackathon-org";
const EMBEDDING_MODEL    = "openai/text-embedding-3-small";
const LLM_MODEL          = "google/gemini-2.0-flash-001";
const TEST_QUERY         = "Why did we use JWT refresh tokens instead of sessions?";

const RESET  = "\x1b[0m";
const GREEN  = "\x1b[32m";
const RED    = "\x1b[31m";
const YELLOW = "\x1b[33m";
const CYAN   = "\x1b[36m";
const BOLD   = "\x1b[1m";

const ok   = (msg) => console.log(`${GREEN}  ✓ ${msg}${RESET}`);
const fail = (msg) => console.log(`${RED}  ✗ ${msg}${RESET}`);
const info = (msg) => console.log(`${CYAN}  → ${msg}${RESET}`);
const head = (msg) => console.log(`\n${BOLD}${YELLOW}━━ ${msg} ━━━━━━━━━━━━━━━━━━━━━━${RESET}`);

// ─── TEST 1: ENV VARS ───────────────────────────────────────────────────────
async function testEnv() {
  head("TEST 1: Environment Variables");
  let allGood = true;

  const vars = {
    SUPABASE_URL:       SUPABASE_URL,
    SUPABASE_SERVICE_KEY: SUPABASE_KEY,
    OPENROUTER_API_KEY: OPENROUTER_API_KEY,
    ORG_ID:             ORG_ID,
  };

  for (const [k, v] of Object.entries(vars)) {
    if (!v) {
      fail(`${k} is MISSING from .env`);
      allGood = false;
    } else {
      ok(`${k} = ${v.slice(0, 12)}...`);
    }
  }

  if (!OPENROUTER_API_KEY?.startsWith("sk-or-")) {
    fail(`OPENROUTER_API_KEY should start with "sk-or-" — got: ${OPENROUTER_API_KEY?.slice(0,10)}`);
    info("Get your key at: https://openrouter.ai/keys");
    allGood = false;
  }

  return allGood;
}

// ─── TEST 2: SUPABASE CONNECTION ────────────────────────────────────────────
async function testSupabase() {
  head("TEST 2: Supabase Connection");
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

  try {
    const { data, error } = await supabase.from("documents").select("count").eq("org_id", ORG_ID);
    if (error) throw new Error(error.message);
    ok(`Connected to Supabase`);

    // Check documents table
    const { data: docs } = await supabase
      .from("documents")
      .select("id, title, status, chunk_count")
      .eq("org_id", ORG_ID)
      .order("created_at", { ascending: false })
      .limit(5);

    if (docs?.length === 0) {
      fail(`No documents found for org_id="${ORG_ID}" — upload a PDF first!`);
    } else {
      ok(`Found ${docs.length} document(s):`);
      docs.forEach(d => info(`  "${d.title}" | status=${d.status} | chunks=${d.chunk_count}`));
    }

    // Check chunks
    const { data: chunks, error: chunkErr } = await supabase
      .from("chunks")
      .select("id, content, embedding")
      .eq("org_id", ORG_ID)
      .limit(1);

    if (chunkErr) throw new Error(chunkErr.message);

    if (!chunks?.length) {
      fail("No chunks found — document ingestion may have failed");
      return false;
    }

    const embeddingDim = chunks[0].embedding?.length;
    ok(`Found chunks. Embedding dimension: ${embeddingDim}`);

    if (embeddingDim !== 1536) {
      fail(`Expected 1536 dimensions (text-embedding-3-small) but got ${embeddingDim}`);
      info("You may need to re-ingest your documents after fixing the embedding model");
      return false;
    }

    return true;
  } catch (err) {
    fail(`Supabase error: ${err.message}`);
    if (err.message.includes("Invalid API key")) {
      info("Check SUPABASE_SERVICE_KEY in .env — use the service_role key, not anon key");
    }
    return false;
  }
}

// ─── TEST 3: EMBEDDING ──────────────────────────────────────────────────────
async function testEmbedding() {
  head("TEST 3: OpenRouter Embedding");

  const client = new OpenAI({
    apiKey: OPENROUTER_API_KEY,
    baseURL: "https://openrouter.ai/api/v1",
  });

  try {
    const response = await client.embeddings.create({
      model: EMBEDDING_MODEL,
      input: "test embedding",
    });

    const embedding = response.data[0].embedding;
    ok(`Embedding created — model: ${EMBEDDING_MODEL}`);
    ok(`Dimensions: ${embedding.length}`);

    if (embedding.length !== 1536) {
      fail(`Wrong dimensions! Got ${embedding.length}, expected 1536`);
      info("Supabase vector column and RPC are set to 1536");
      return null;
    }

    return embedding;
  } catch (err) {
    fail(`Embedding failed: ${err.message}`);
    if (err.status === 401) {
      info("Invalid API key — check OPENROUTER_API_KEY in .env");
      info("Key should start with: sk-or-v1-...");
    }
    if (err.status === 402) {
      info("Insufficient credits on OpenRouter account");
    }
    return null;
  }
}

// ─── TEST 4: HYBRID SEARCH RPC ─────────────────────────────────────────────
async function testHybridSearch(embedding) {
  head("TEST 4: Hybrid Search RPC");

  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

  try {
    const { data, error } = await supabase.rpc("hybrid_search", {
      p_org_id:           ORG_ID,
      p_query_embedding:  embedding,
      p_language:         null,
      p_tags:             null,
      p_limit:            5,
    });

    if (error) throw new Error(error.message);

    ok(`RPC executed successfully`);
    ok(`Candidates returned: ${data?.length ?? 0}`);

    if (!data?.length) {
      fail("No results returned — is there data in the chunks table?");
      return null;
    }

    data.forEach((c, i) => {
      const similarity = (1 - c.cosine_distance).toFixed(3);
      info(`  [${i+1}] "${c.doc_title}" | section="${c.section_name}" | similarity=${similarity}`);
    });

    return data;
  } catch (err) {
    fail(`RPC failed: ${err.message}`);
    if (err.message.includes("does not exist")) {
      info("Run supabase/migrations/002_hybrid_search_rpc.sql in Supabase SQL editor");
    }
    if (err.message.includes("different vector dimensions")) {
      info("Dimension mismatch! Re-run 001_init.sql with vector(1536) and re-ingest docs");
    }
    return null;
  }
}

// ─── TEST 5: LLM ANSWER ────────────────────────────────────────────────────
async function testLLM(chunks) {
  head("TEST 5: LLM Answer Generation");

  const client = new OpenAI({
    apiKey: OPENROUTER_API_KEY,
    baseURL: "https://openrouter.ai/api/v1",
  });

  const context = chunks.slice(0, 2).map((c, i) =>
    `--- Chunk ${i+1} [${c.doc_title}] ---\n${c.content}`
  ).join("\n\n");

  try {
    const response = await client.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        {
          role: "system",
          content: "You are OrgMemory AI. Answer ONLY from the provided context. If not in context, say so.",
        },
        {
          role: "user",
          content: `Context:\n${context}\n\nQuestion: ${TEST_QUERY}`,
        },
      ],
      temperature: 0.1,
      max_tokens: 200,
    });

    const answer = response.choices[0].message.content.trim();
    ok(`LLM responded — model: ${LLM_MODEL}`);
    ok(`Tokens used: ${response.usage?.total_tokens}`);
    info(`Answer preview: "${answer.slice(0, 120)}..."`);
    return answer;
  } catch (err) {
    fail(`LLM failed: ${err.message}`);
    if (err.status === 401) info("Invalid OpenRouter API key");
    if (err.status === 429) info("Rate limited — wait a moment and retry");
    if (err.message.includes("model")) info(`Model "${LLM_MODEL}" may not be available on your OpenRouter plan`);
    return null;
  }
}

// ─── TEST 6: FULL END-TO-END ────────────────────────────────────────────────
async function testEndToEnd() {
  head("TEST 6: Full End-to-End RAG Pipeline");

  try {
    const response = await fetch("http://localhost:3001/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: TEST_QUERY, debug: true }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      fail(`HTTP ${response.status}: ${body.error || "Unknown error"}`);
      return;
    }

    const data = await response.json();
    ok(`API responded in ${data.latencyMs}ms`);
    ok(`Confidence: ${(data.confidence * 100).toFixed(0)}% (${data.confidenceLabel})`);
    ok(`Blocked: ${data.blocked}`);
    ok(`Sources: ${data.sources?.map(s => s.title).join(", ") || "none"}`);

    if (data.debug) {
      info(`Query tags: [${data.debug.queryAnalysis?.tags?.join(", ")}]`);
      info(`Candidates: ${data.debug.totalCandidates} → used: ${data.debug.chunksUsed}`);
    }

    console.log(`\n${BOLD}Answer:${RESET}\n${data.answer}\n`);
  } catch (err) {
    fail(`End-to-end failed: ${err.message}`);
    if (err.message.includes("ECONNREFUSED")) {
      info("Backend is not running! Run: cd backend && npm run dev");
    }
  }
}

// ─── MAIN ───────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\n${BOLD}${CYAN}OrgMemory RAG Diagnostic${RESET}`);
  console.log(`Test query: "${TEST_QUERY}"\n`);

  const envOk = await testEnv();
  if (!envOk) {
    console.log(`\n${RED}${BOLD}Fix .env vars first, then re-run.${RESET}\n`);
    process.exit(1);
  }

  const dbOk = await testSupabase();
  const embedding = await testEmbedding();

  if (embedding) {
    const chunks = await testHybridSearch(embedding);
    if (chunks?.length) {
      await testLLM(chunks);
    }
  }

  await testEndToEnd();

  console.log(`\n${BOLD}━━ DONE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}\n`);
}

main().catch(console.error);
