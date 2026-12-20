import supabase from './db-client.js';
import { all, check, conflict, ensure, respond, validAmount, validId } from '../server/ledger.js';

const table = 'bedroom_rates';
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.status(200).json(await all(supabase, table));
    const { id, revision, name, wrapping_rate, upholstery_rate, price_rate } = req.body || {};
    if (req.method !== 'POST') ensure(validId(id) && validId(revision), 'تحقق من بيانات المعدل.');
    if (req.method === 'DELETE') {
      const deleted = check(await supabase.from(table).delete().eq('id', id).eq('revision', revision).select('id').maybeSingle());
      conflict(deleted);
      return res.status(200).json({ ok: true });
    }
    if (!['POST', 'PUT'].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
    ensure(typeof name === 'string' && name.trim() && name.trim().length <= 80, 'أدخل اسمًا للمعدلات.');
    const rates = [wrapping_rate, upholstery_rate, price_rate].filter(n => n !== null);
    ensure(rates.length && rates.every(n => validAmount(n, 999999999.99)), 'أدخل معدل وحدة صالحًا واحدًا على الأقل.');
    const row = { name: name.trim(), wrapping_rate, upholstery_rate, price_rate };
    const duplicate = check(await supabase.from(table).select('id').eq('name', row.name).limit(1));
    ensure(!duplicate.length || (req.method === 'PUT' && duplicate[0].id === id), 'هذا الاسم مستخدم بالفعل.');
    if (req.method === 'POST') return res.status(201).json(check(await supabase.from(table).insert(row).select('*').single()));
    const updated = check(await supabase.from(table).update({ ...row, revision: revision + 1 }).eq('id', id).eq('revision', revision).select('*').maybeSingle());
    conflict(updated);
    return res.status(200).json(updated);
  } catch (err) { return respond(res, err); }
}
