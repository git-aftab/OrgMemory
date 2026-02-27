import { supabase, ORG_ID } from '../../lib/supabase.js';
import { chunkText } from './chunker.js';
import { buildMetadata } from './metadata.js';
import { embedBatch } from './embedder.js';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Extract plain text from a PDF buffer using pdfjs-dist.
 * Works reliably on Windows + ES modules (unlike pdf-parse).
 */
async function extractTextFromPDF(buffer) {
  const uint8Array = new Uint8Array(buffer);

  const loadingTask = getDocument({
    data: uint8Array,
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;
  const pageTexts = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map(item => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) pageTexts.push(pageText);
  }

  return { text: pageTexts.join('\n\n'), numPages };
}

export async function ingestPDF({ buffer, filename, docId }) {
  await supabase.from('documents')
    .update({ status: 'processing', error_message: null })
    .eq('id', docId);

  let extracted;
  try {
    extracted = await extractTextFromPDF(buffer);
  } catch (err) {
    const msg = `PDF extraction failed: ${err.message}`;
    console.error('[PDF]', msg);
    await supabase.from('documents')
      .update({ status: 'error', error_message: msg })
      .eq('id', docId);
    throw new Error(msg);
  }

  const { text, numPages } = extracted;
  console.log(`[PDF] "${filename}" → ${numPages} pages, ${text.length} chars`);

  if (!text.trim()) {
    await supabase.from('documents')
      .update({ status: 'error', error_message: 'No text could be extracted. PDF may be scanned/image-based.' })
      .eq('id', docId);
    throw new Error('No extractable text in PDF');
  }

  const title = filename.replace(/\.pdf$/i, '');
  const rawChunks = chunkText(text, title);
  console.log(`[PDF] → ${rawChunks.length} chunks`);

  const enriched = rawChunks.map(c => ({
    ...c,
    ...buildMetadata({ content: c.content, filename, sectionName: c.section_name }),
  }));

  let embeddings;
  try {
    embeddings = await embedBatch(enriched.map(c => c.content));
  } catch (err) {
    const msg = `Embedding failed: ${err.message}`;
    await supabase.from('documents').update({ status: 'error', error_message: msg }).eq('id', docId);
    throw new Error(msg);
  }

  // Clear old chunks then insert new ones
  await supabase.from('chunks').delete().eq('document_id', docId);

  const { error: insertErr } = await supabase.from('chunks').insert(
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

  if (insertErr) {
    await supabase.from('documents').update({ status: 'error', error_message: insertErr.message }).eq('id', docId);
    throw new Error(`DB insert failed: ${insertErr.message}`);
  }

  await supabase.from('documents').update({
    status: 'ready',
    chunk_count: enriched.length,
    error_message: null,
  }).eq('id', docId);

  console.log(`[PDF] ✓ "${filename}" ingested — ${enriched.length} chunks`);
  return { chunkCount: enriched.length, numPages };
}