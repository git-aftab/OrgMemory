# OrgMemory AI — Hackathon Edition (No Auth)

Hybrid RAG system. No login. No roles. Just works.

## Setup (5 minutes)

### 1. Supabase
1. New project at https://supabase.com
2. Run `supabase/migrations/001_init.sql` in SQL Editor
3. Run `supabase/migrations/002_hybrid_search_rpc.sql` in SQL Editor

### 2. Backend
```bash
cd backend
cp .env.example .env
# Fill in your 4 keys
npm install
npm run dev
```

### 3. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:5173 — no login required.

## Environment Variables

### backend/.env
```
PORT=3001
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_KEY=your_service_role_key
OPENAI_API_KEY=sk-...
ORG_ID=hackathon-org          # any string, used to namespace data
NOTION_TOKEN=secret_xxx       # from Notion integration page (optional)
```

### frontend/.env
```
VITE_API_URL=http://localhost:3001
```

## Architecture

```
React UI → Express API → Supabase (pgvector)
                       → OpenAI (embeddings + GPT-4o)
                       → Notion API (sync)
```

## RAG Accuracy Layers
1. Metadata SQL filter (language + tags) — removes 70-80% noise
2. pgvector cosine similarity
3. Hybrid re-ranking (semantic + tag bonus + keyword bonus)
4. Confidence gate (threshold 0.72) — blocks LLM if no good match
5. Strict system prompt — LLM cannot use external knowledge
