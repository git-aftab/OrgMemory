-- OrgMemory AI — Hybrid Search RPC
-- Run AFTER 001_init.sql

create or replace function hybrid_search(
  p_org_id text,
  p_query_embedding vector(3072),
  p_language text default null,
  p_tags text[] default null,
  p_limit int default 12
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  tags text[],
  language text,
  section_name text,
  token_count int,
  chunk_index int,
  cosine_distance float,
  doc_title text,
  doc_source text
)
language sql stable
as $$
  select
    c.id,
    c.document_id,
    c.content,
    c.tags,
    c.language,
    c.section_name,
    c.token_count,
    c.chunk_index,
    (c.embedding <=> p_query_embedding) as cosine_distance,
    d.title as doc_title,
    d.source as doc_source
  from chunks c
  join documents d on d.id = c.document_id
  where
    c.org_id = p_org_id
    and (p_language is null or c.language = p_language or c.language = 'general')
    and (p_tags is null or c.tags && p_tags)
    and d.status = 'ready'
  order by c.embedding <=> p_query_embedding
  limit p_limit;
$$;
