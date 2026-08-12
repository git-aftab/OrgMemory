# 🧠 OrgMemory AI — Enterprise Hybrid RAG System

OrgMemory AI is a production-ready, grounded Knowledge Retrieval Augmented Generation (RAG) platform. It allows organizations to ingest internal documentation (PDFs, Notion databases, manual knowledge entries), index them via vector embeddings and metadata tags, and query them with strict hallucination-prevention confidence gating.

---

## ✨ Features

- **🔒 Enterprise Authentication & Multi-Tenancy**: Secured with JWT authentication and `bcryptjs` password hashing. Data is isolated per organization (`org_id`).
- **🛡️ Robust Input Validation**: Powered by Zod schemas across all backend endpoints.
- **⚡ Hybrid RAG Accuracy Pipeline**:
  1. Metadata SQL Pre-Filtering (language + tags).
  2. `pgvector` Cosine Similarity Search.
  3. LLM Query Expansion (3 alternate phrasings per question).
  4. Hybrid Re-Ranking (Semantic score + Tag bonus + Keyword hits + Variant hit bonuses).
  5. MMR (Maximal Marginal Relevance) Diversification.
  6. Confidence Gating (threshold check to block hallucinations).
- **📚 Multi-Source Knowledge Ingestion**:
  - PDF document parsing and text extraction.
  - Live Notion database and page synchronization.
  - Direct manual text input.
- **🐛 Retrieval Debugger Panel**: Inspect query expansion, retrieved candidates, tag matches, and latency metrics in real-time.
- **🚀 Production Ready**: Pre-configured for deployment on **Render** (Backend) and **Vercel** (Frontend).

---

## 🏗 Architecture

```
┌─────────────────┐       ┌─────────────────┐       ┌────────────────────────┐
│  React 18 + UI  │ ────> │   Express API   │ ────> │  Supabase (pgvector)   │
│ (Vite + Tailwind│ <──── │  (JWT + Zod)    │ <──── │ (Docs, Chunks, Users)  │
└─────────────────┘       └────────┬────────┘       └────────────────────────┘
                                   │
                                   ├──────────────> OpenAI / OpenRouter (LLM & Embeddings)
                                   │
                                   └──────────────> Notion API (Sync)
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- Node.js (v18 or higher)
- A Supabase Project with `pgvector` enabled

---

### 1. Database Setup (Supabase)

Log in to your [Supabase Dashboard](https://supabase.com), open the **SQL Editor**, and run the migrations in order:

1. `supabase/migrations/001_init.sql` (Creates documents, chunks, and query_logs tables)
2. `supabase/migrations/002_hybrid_search_rpc.sql` (Creates `hybrid_search` RPC function)
3. `supabase/migrations/003_auth_tables.sql` (Creates `users` table and indexes)

---

### 2. Backend Setup

```bash
cd backend

# Copy environment variables template
cp .env.example .env

# Fill in your Supabase & OpenAI/OpenRouter credentials in .env

# Install dependencies
npm install

# Start development server
npm run dev
```
The backend API server will start at `http://localhost:3001`.

---

### 3. Frontend Setup

```bash
cd frontend

# Copy environment variables template
cp .env.example .env

# Install dependencies
npm install

# Start development server
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## 🔑 Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `PORT` | API server port | `3001` |
| `NODE_ENV` | Environment mode | `development` |
| `FRONTEND_URL` | Allowed CORS origin | `http://localhost:5173` |
| `SUPABASE_URL` | Supabase Project URL | `https://xyz.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Supabase Service Role API Key | `your_service_role_key` |
| `OPENROUTER_API_KEY` | OpenRouter API Key (or OpenAI Key) | `sk-or-v1-...` |
| `OPENAI_API_KEY` | OpenAI API Key (optional fallback) | `sk-...` |
| `JWT_SECRET` | Secret key for JWT token signing | `your_super_secret_jwt_key` |
| `ORG_ID` | Default organization fallback identifier | `hackathon-org` |
| `NOTION_TOKEN` | Notion Integration Secret (optional) | `secret_...` |

### Frontend (`frontend/.env`)

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `VITE_API_URL` | URL of the backend API server | `http://localhost:3001` |

---

## 🌐 API Reference

### Auth Routes
- `POST /api/auth/register` — Register a new account (`email`, `password`, `name`, `orgId`). Returns JWT token.
- `POST /api/auth/login` — Sign in with `email` and `password`. Returns JWT token.
- `GET /api/auth/me` — Fetch authenticated user profile details.

### Query Route
- `POST /api/query` — Execute hybrid RAG query (`query`, optional `debug: true`). Requires `Authorization: Bearer <token>`.

### Ingestion Routes
- `POST /api/ingest/pdf` — Upload & process PDF document (`multipart/form-data`).
- `POST /api/ingest/manual` — Ingest raw text document (`title`, `content`).

### Documents Routes
- `GET /api/documents` — List all ingested documents for the user's organization.
- `DELETE /api/documents/:id` — Delete a document and its chunks.

### Notion Routes
- `GET /api/notion/status` — Check Notion integration status.
- `GET /api/notion/databases` — List accessible Notion databases.
- `GET /api/notion/search?q=...` — Search Notion pages.
- `POST /api/notion/sync/page` — Ingest specific Notion page (`pageId`).
- `POST /api/notion/sync/database` — Ingest all pages in a Notion database (`databaseId`).

---

## ☁️ Production Deployment

### 1. Deploy Backend on Render

The repository includes a pre-configured `backend/render.yaml` blueprint.

1. Connect your repository to [Render](https://render.com).
2. Create a **New Blueprint Instance**.
3. Render will parse `render.yaml` and configure the Web Service automatically.
4. Set your production environment variables (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `OPENROUTER_API_KEY`, `JWT_SECRET`, `FRONTEND_URL`) in the Render Dashboard.

### 2. Deploy Frontend on Vercel

The repository includes a pre-configured `frontend/vercel.json` for SPA rewrites.

1. Import the repository into [Vercel](https://vercel.com).
2. Set the **Root Directory** to `frontend`.
3. Framework Preset: **Vite**.
4. Build Command: `npm run build`, Output Directory: `dist`.
5. Add the environment variable `VITE_API_URL` set to your Render backend URL (e.g. `https://orgmemory-api.onrender.com`).

---

## 📄 License

MIT
