import supabase from './db-client.js';
import { all, check, conflict, ensure, requireShop, respond, validAmount, validId } from '../server/ledger.js';

const table = 'bedroom_jobs';
const max = 999999999.99;
const money = n => n === null || validAmount(n, max);

// Workbook columns are independent amounts. Only an explicitly entered unit
// rate makes a column quantity-based. A missing value is not a stored zero.
async function fields(body, previous) {
  const { name, quantity, reference, transport, notes, shop_id, photos } = body;
  ensure(typeof name === 'string' && name.trim() && name.length <= 500 && name.trim() !== '#VALUE!', 'أدخل اسمًا أو وصفًا صالحًا.');
  ensure(quantity === null || (validId(quantity) && quantity <= 999999), 'العدد يجب أن يكون عددًا صحيحًا موجبًا حتى 999,999.');
  ensure(reference === null || (validId(reference) && reference <= 999999999), 'رقم السجل غير صالح.');
  ensure(money(transport), 'مبلغ المواصلات غير صالح.');
  ensure(notes === null || (typeof notes === 'string' && notes.length <= 2000 && notes.trim() !== '#VALUE!'), 'تحقق من الملاحظات.');
  ensure(Array.isArray(photos) && photos.length <= 6 && photos.every(key => typeof key === 'string' && /^[a-f0-9]{64}\.(jpg|png|webp)$/.test(key)), 'تحقق من الصور المرفقة.');
  if (shop_id !== null && shop_id !== previous?.shop_id) await requireShop(supabase, shop_id);
  const row = { name, quantity, reference, shop_id, notes, transport, photos: [...new Set(photos)] };
  for (const key of ['wrapping', 'upholstery', 'price']) {
    const rate = body[key + '_rate'];
    ensure(money(rate) && money(body[key]), 'تحقق من المبالغ ومعدلات الوحدة.');
    if (rate !== null) {
      ensure(quantity !== null, 'أدخل العدد عند استخدام معدّل للوحدة.');
      const computed = Math.round(rate * 100) * quantity / 100;
      ensure(computed === body[key], 'المبلغ لا يطابق العدد ومعدل الوحدة.');
    }
    row[key + '_rate'] = rate;
    row[key] = body[key];
  }
  return row;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const [jobs, source] = await Promise.all([
        all(supabase, table),
        supabase.from('bedroom_imports').select('id,title,filename,sheet,audit:audit->scan').single(),
      ]);
      return res.status(200).json({ jobs, source: check(source) });
    }
    const body = req.body || {};
    if (req.method === 'POST') {
      const row = await fields(body);
      return res.status(201).json(check(await supabase.from(table).insert(row).select('*').single()));
    }
    if (req.method === 'PUT' || req.method === 'DELETE') {
      const { id, revision } = body;
      ensure(validId(id) && validId(revision), 'تحقق من رقم السجل.');
      const previous = check(await supabase.from(table).select('archived,shop_id').eq('id', id).eq('revision', revision).maybeSingle());
      conflict(previous);
      const restore = req.method === 'PUT' && body.restore === true;
      conflict(previous.archived === restore);
      const patch = req.method === 'DELETE' || restore ? { archived: !restore } : await fields(body, previous);
      const row = check(await supabase.from(table).update({ ...patch, revision: revision + 1 }).eq('id', id).eq('revision', revision).select('*').maybeSingle());
      conflict(row);
      return res.status(200).json(row);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) { return respond(res, err); }
}
