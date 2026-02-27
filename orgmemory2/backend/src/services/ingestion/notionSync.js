import { Client } from '@notionhq/client';
import { supabase, ORG_ID } from '../../lib/supabase.js';
import { chunkText } from './chunker.js';
import { buildMetadata } from './metadata.js';
import { embedBatch } from './embedder.js';

function getNotion() {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error('NOTION_TOKEN not set in .env');
  return new Client({ auth: token });
}

function flattenBlocks(blocks) {
  const lines = [];
  for (const block of blocks) {
    const type = block.type;
    const rt = block[type]?.rich_text || [];
    const text = rt.map(r => r.plain_text).join('');
    switch (type) {
      case 'heading_1': lines.push(`# ${text}`); break;
      case 'heading_2': lines.push(`## ${text}`); break;
      case 'heading_3': lines.push(`### ${text}`); break;
      case 'paragraph': if (text) lines.push(text); break;
      case 'bulleted_list_item': if (text) lines.push(`• ${text}`); break;
      case 'numbered_list_item': if (text) lines.push(`- ${text}`); break;
      case 'code': if (text) lines.push(`\`\`\`\n${text}\n\`\`\``); break;
      case 'quote': if (text) lines.push(`> ${text}`); break;
      case 'callout': if (text) lines.push(`[Note] ${text}`); break;
      default: if (text) lines.push(text);
    }
    if (block.children?.length) lines.push(...flattenBlocks(block.children));
  }
  return lines;
}

async function fetchAllBlocks(notion, pageId) {
  const blocks = [];
  let cursor;
  do {
    const r = await notion.blocks.children.list({ block_id: pageId, start_cursor: cursor, page_size: 100 });
    for (const b of r.results) {
      if (b.has_children) b.children = await fetchAllBlocks(notion, b.id);
    }
    blocks.push(...r.results);
    cursor = r.next_cursor;
  } while (cursor);
  return blocks;
}

async function ingestPage(notion, pageId, docId, title) {
  await supabase.from('documents').update({ status: 'processing' }).eq('id', docId);
  const blocks = await fetchAllBlocks(notion, pageId);
  const text = flattenBlocks(blocks).join('\n');

  if (!text.trim()) {
    await supabase.from('documents').update({ status: 'ready', chunk_count: 0 }).eq('id', docId);
    return { skipped: true, reason: 'empty' };
  }

  const rawChunks = chunkText(text, title);
  const enriched = rawChunks.map(c => ({ ...c, ...buildMetadata({ content: c.content, filename: title, sectionName: c.section_name }) }));
  const embeddings = await embedBatch(enriched.map(c => c.content));

  await supabase.from('chunks').delete().eq('document_id', docId);

  await supabase.from('chunks').insert(
    enriched.map((c, i) => ({
      org_id: ORG_ID,
      document_id: docId,
      content: c.content,
      embedding: embeddings[i],
      language: c.language,
      tags: c.tags,
      token_count: c.token_count,
      chunk_index: c.chunk_index,
      section_name: c.section_name,
    }))
  );

  await supabase.from('documents').update({ status: 'ready', chunk_count: enriched.length }).eq('id', docId);
  console.log(`[NOTION] ✓ "${title}" → ${enriched.length} chunks`);
  return { success: true, chunkCount: enriched.length };
}

/**
 * Sync a specific Notion page by ID.
 */
export async function syncNotionPage(pageId) {
  const notion = getNotion();
  const page = await notion.pages.retrieve({ page_id: pageId });
  const title = page.properties?.title?.title?.[0]?.plain_text
    || page.properties?.Name?.title?.[0]?.plain_text
    || 'Untitled';

  const { data: doc } = await supabase
    .from('documents')
    .upsert({ org_id: ORG_ID, source: 'notion', title, notion_page_id: pageId, status: 'pending' },
      { onConflict: 'notion_page_id' })
    .select().single();

  return ingestPage(notion, pageId, doc.id, title);
}

/**
 * Sync all pages from a Notion database.
 */
export async function syncNotionDatabase(databaseId) {
  const notion = getNotion();
  const results = [];
  let cursor;

  do {
    const r = await notion.databases.query({ database_id: databaseId, start_cursor: cursor, page_size: 100 });
    for (const page of r.results) {
      const title = page.properties?.title?.title?.[0]?.plain_text
        || page.properties?.Name?.title?.[0]?.plain_text
        || 'Untitled';
      try {
        const { data: doc } = await supabase
          .from('documents')
          .upsert({ org_id: ORG_ID, source: 'notion', title, notion_page_id: page.id, status: 'pending' },
            { onConflict: 'notion_page_id' })
          .select().single();

        const result = await ingestPage(notion, page.id, doc.id, title);
        results.push({ title, ...result });
      } catch (err) {
        console.error(`[NOTION] Error on "${title}":`, err.message);
        results.push({ title, error: err.message });
      }
    }
    cursor = r.next_cursor;
  } while (cursor);

  return results;
}

/**
 * Search Notion workspace for pages (for the UI search box).
 */
export async function searchNotionPages(query) {
  const notion = getNotion();
  const r = await notion.search({ query, filter: { property: 'object', value: 'page' }, page_size: 20 });
  return r.results.map(p => ({
    id: p.id,
    title: p.properties?.title?.title?.[0]?.plain_text
      || p.properties?.Name?.title?.[0]?.plain_text
      || 'Untitled',
    url: p.url,
    lastEdited: p.last_edited_time,
  }));
}

/**
 * List all Notion databases accessible to the integration.
 */
export async function listNotionDatabases() {
  const notion = getNotion();
  const r = await notion.search({ filter: { property: 'object', value: 'database' }, page_size: 20 });
  return r.results.map(db => ({
    id: db.id,
    title: db.title?.[0]?.plain_text || 'Untitled Database',
    url: db.url,
  }));
}
