import supabase from './db-client.js';
import { all, check, conflict, ensure, preference, respond, validId, write } from '../server/ledger.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const [shops, overrides, settings] = await Promise.all([all(supabase, 'curtain_shops'), all(supabase, 'shop_prices'), preference(supabase)]);
      return res.status(200).json({ shops, overrides, settings });
    }
    if (!['PUT','POST'].includes(req.method)) return res.status(405).json({ error: 'لحماية السجلات يمكن إيقاف المحل بدلًا من حذفه.' });
    const { name, active, id, revision } = req.body || {};
    const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
    const key = s => s.toLowerCase().normalize('NFKD').replace(/[\s\u064b-\u065fـ]/g, '');
    ensure(clean && clean.length <= 80 && key(clean) && !['غيرمحدد','جميعالمحلات','كلالمحلات'].includes(key(clean)), 'أدخل اسمًا مميزًا للمحل أو الجهة.');
    const result = await write(supabase, async () => {
      const shops = await all(supabase, 'curtain_shops');
      ensure(!shops.some(s => key(s.name) === key(clean) && (req.method === 'POST' || s.id !== id)), 'يوجد محل أو جهة بهذا الاسم.');
      if (req.method === 'POST') return check(await supabase.from('curtain_shops').insert({ name: clean }).select('*').single());
      ensure(validId(id) && validId(revision) && typeof active === 'boolean', 'تحقق من بيانات المحل.');
      const updated = check(await supabase.from('curtain_shops').update({ name: clean, active, revision: revision + 1 }).eq('id', id).eq('revision', revision).select('*').maybeSingle());
      conflict(updated);
      return updated;
    });
    return res.status(req.method === 'POST' ? 201 : 200).json(result);
  } catch (err) { return respond(res, err); }
}
