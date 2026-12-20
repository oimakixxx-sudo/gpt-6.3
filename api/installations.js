import supabase from './db-client.js';
import { respond, write } from '../server/ledger.js';
import { joined, saveWork, workSelect } from '../server/work.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const offset = Number(req.query.offset ?? 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return res.status(400).json({ error: 'رقم الصفحة غير صحيح.' });
      const { data, error } = await supabase.from('installations').select(workSelect)
        .order('created_at', { ascending: false }).order('id', { ascending: true }).range(offset, offset + 499);
      if (error) throw error;
      return res.status(200).json(data.map(joined));
    }
    if (!['POST', 'PUT', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'الطلب غير مدعوم.' });
    const result = await write(supabase, () => saveWork(supabase, req.method, req.body || {}));
    return res.status(req.method === 'POST' ? 201 : 200).json(result);
  } catch (err) { return respond(res, err); }
}
