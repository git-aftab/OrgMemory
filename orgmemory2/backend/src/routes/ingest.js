import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { supabase, ORG_ID } from '../lib/supabase.js';
import { ingestPDF } from '../services/ingestion/pdfIngest.js';
import { chunkText } from '../services/ingestion/chunker.js';
import { buildMetadata } from '../services/ingestion/metadata.js';
import { embedBatch } from '../services/ingestion/embedder.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are supported'));
    }
  },
});

// POST /api/ingest/pdf
router.post('/pdf', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file provided' });

  const filename = req.file.originalname;
  console.log(`[INGEST] Received PDF: "${filename}" (${(req.file.size / 1024).toFixed(1)} KB)`);

  // Create document record
  const { data: doc, error: docErr } = await supabase
    .from('documents')
    .insert({ org_id: ORG_ID, source: 'pdf', title: filename.replace(/\.pdf$/i, ''), status: 'pending' })
    .select()
    .single();

  if (docErr) return res.status(500).json({ error: docErr.message });

  // Respond immediately so UI shows "processing"
  res.json({ success: true, documentId: doc.id, message: 'Processing started' });

  // Process — errors are written to document.error_message in DB
  // so frontend polling will show them
  try {
    await ingestPDF({ buffer: req.file.buffer, filename, docId: doc.id });
  } catch (err) {
    console.error('[INGEST/PDF] Failed:', err.message);
    // error_message already written to DB inside ingestPDF
  }
});

// POST /api/ingest/manual
router.post('/manual', async (req, res) => {
  const schema = z.object({
    title: z.string().min(1).max(200),
    content: z.string().min(10).max(200000),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const { title, content } = parsed.data;

  const { data: doc, error: docErr } = await supabase
    .from('documents')
    .insert({ org_id: ORG_ID, source: 'manual', title, status: 'processing' })
    .select()
    .single();

  if (docErr) return res.status(500).json({ error: docErr.message });

  try {
    const raw = chunkText(content, title);
    const enriched = raw.map(c => ({
      ...c,
      ...buildMetadata({ content: c.content, filename: title, sectionName: c.section_name }),
    }));

    const embeddings = await embedBatch(enriched.map(c => c.content));

    await supabase.from('chunks').insert(
      enriched.map((c, i) => ({
        org_id: ORG_ID,
        document_id: doc.id,
        content: c.content,
        embedding: embeddings[i],
        language: c.language,
        tags: c.tags,
        token_count: c.token_count,
        chunk_index: c.chunk_index,
        section_name: c.section_name,
      }))
    );

    await supabase.from('documents').update({
      status: 'ready',
      chunk_count: enriched.length,
    }).eq('id', doc.id);

    res.json({ success: true, documentId: doc.id, chunkCount: enriched.length });
  } catch (err) {
    await supabase.from('documents').update({
      status: 'error',
      error_message: err.message,
    }).eq('id', doc.id);
    res.status(500).json({ error: err.message });
  }
});

export default router;