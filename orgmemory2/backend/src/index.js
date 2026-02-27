import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import queryRoutes from './routes/query.js';
import ingestRoutes from './routes/ingest.js';
import notionRoutes from './routes/notion.js';
import documentsRoutes from './routes/documents.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Validate required env vars at startup
const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'OPENROUTER_API_KEY', 'ORG_ID'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`❌ Missing required env var: ${key}`);
    process.exit(1);
  }
}

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));

// Rate limit query endpoint (LLM is expensive)
const queryLimiter = rateLimit({ windowMs: 60_000, max: 30 });

app.use('/api/query', queryLimiter, queryRoutes);
app.use('/api/ingest', ingestRoutes);
app.use('/api/notion', notionRoutes);
app.use('/api/documents', documentsRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', orgId: process.env.ORG_ID });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🧠 OrgMemory running → http://localhost:${PORT}`);
  console.log(`   org_id: ${process.env.ORG_ID}`);
});
