-- OrgMemory AI — Hackathon Schema (No Auth)
-- Run this in Supabase SQL Editor

-- Enable pgvector
create extension if not exists vector;

-- Documents
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  org_id text not null,
  source text not null check (source in ('notion', 'pdf', 'manual')),
  title text not null,
  notion_page_id text,
  notion_last_edited text,
  status text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'error')),
  chunk_count int default 0,
  error_message text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Chunks (RAG units)
create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  org_id text not null,
  document_id uuid not null references documents(id) on delete cascade,
  content text not null,
  embedding vector(3072),
  language text not null default 'general',
  tags text[] not null default '{}',
  token_count int,
  chunk_index int,
  section_name text,
  created_at timestamptz default now()
);

-- Indexes
create index if not exists chunks_org_idx on chunks(org_id);
create index if not exists chunks_doc_idx on chunks(document_id);
create index if not exists chunks_tags_idx on chunks using gin(tags);
create index if not exists chunks_lang_idx on chunks(language);

-- Vector index (IVFFlat — recreate after bulk inserts for best performance)
create index if not exists chunks_embedding_idx
  on chunks using ivfflat (embedding vector_cosine_ops)
  with (lists = 50);

-- Query logs (for the debug panel)
create table if not exists query_logs (
  id uuid primary key default gen_random_uuid(),
  org_id text not null,
  query text not null,
  answer text,
  confidence float,
  top_score float,
  chunks_retrieved int,
  chunks_used int,
  sources jsonb,
  latency_ms int,
  blocked boolean default false,
  created_at timestamptz default now()
);

-- Auto-update updated_at
create or replace function update_updated_at()
returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger docs_updated_at
  before update on documents
  for each row execute function update_updated_at();
