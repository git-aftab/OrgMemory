import { Router } from 'express';
import { supabase, ORG_ID } from '../lib/supabase.js';

const router = Router();

router.get('/', async (req, res) => {
  const { data, error } = await supabase
    .from('documents')
    .select('id, title, source, status, chunk_count, error_message, created_at')
    .eq('org_id', ORG_ID)
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

router.delete('/:id', async (req, res) => {
  const { error } = await supabase
    .from('documents')
    .delete()
    .eq('id', req.params.id)
    .eq('org_id', ORG_ID);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ success: true });
});

export default router;
