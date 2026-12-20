import supabase from './db-client.js';
import { check, conflict, ensure, preference, respond, validId, write } from '../server/ledger.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.status(200).json(await preference(supabase));
    if (req.method !== 'PUT') return res.status(405).json({ error: 'الطلب غير مدعوم.' });
    const { revision, page_size, business, currency } = req.body || {};
    ensure(validId(revision) && [10,20,50,100].includes(page_size) && typeof business === 'string' && business.length <= 80 && typeof currency === 'string' && currency.length <= 12, 'تحقق من إعدادات العرض.');
    const result = await write(supabase, async () => {
      const next = check(await supabase.from('sitar_preferences').update({ currency: currency.trim(), business: business.trim(), page_size, revision: revision + 1 })
        .eq('id', 1).eq('revision', revision).select('currency,business,page_size,revision').maybeSingle());
      conflict(next);
      return next;
    });
    return res.status(200).json(result);
  } catch (err) { return respond(res, err); }
}
