import { Router } from 'express';
import { syncNotionPage, syncNotionDatabase, searchNotionPages, listNotionDatabases } from '../services/ingestion/notionSync.js';

const router = Router();

// GET /api/notion/status — check if token is set
router.get('/status', (req, res) => {
  res.json({ connected: !!process.env.NOTION_TOKEN });
});

// GET /api/notion/databases — list accessible databases
router.get('/databases', async (req, res) => {
  try {
    const dbs = await listNotionDatabases();
    res.json(dbs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/notion/search?q=... — search pages
router.get('/search', async (req, res) => {
  const q = req.query.q || '';
  try {
    const pages = await searchNotionPages(q);
    res.json(pages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/notion/sync/page — sync one page
router.post('/sync/page', async (req, res) => {
  const { pageId } = req.body;
  if (!pageId) return res.status(400).json({ error: 'pageId required' });
  try {
    res.json({ message: 'Sync started' });
    syncNotionPage(pageId).catch(err => console.error('[NOTION/PAGE]', err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/notion/sync/database — sync all pages in a database
router.post('/sync/database', async (req, res) => {
  const { databaseId } = req.body;
  if (!databaseId) return res.status(400).json({ error: 'databaseId required' });
  try {
    res.json({ message: 'Database sync started' });
    syncNotionDatabase(databaseId).then(r => console.log('[NOTION/DB] Done:', r.length, 'pages'))
      .catch(err => console.error('[NOTION/DB]', err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
