import supabase from './db-client.js';
import { all, check, conflict, digest, ensure, respond, validAmount, validId } from '../server/ledger.js';

const table = 'freelance_jobs';
const clean = text => text?.normalize('NFKC').trim().replace(/\s+/gu, ' ') || '';
// Neither the workbook name nor its row order is part of a transaction's identity.
const identity = item => digest(JSON.stringify([clean(item.name), item.quantity, item.price, clean(item.notes)]));

async function fields(body, currentId) {
  const { name, quantity, price, notes, kind } = body;
  ensure(kind === 'work' || kind === 'purchase', 'حدّد إن كانت الحركة إيراد عمل أو مشتريات.');
  ensure(typeof name === 'string' && name.trim() && name.length <= 500 && !/^(المجموع|الإجمالي|الاجمالي)$/.test(clean(name)), 'أدخل اسمًا أو وصفًا للحركة، لا عنوان المجموع.');
  ensure(validAmount(quantity, 99999.99) && quantity > 0 && validAmount(price, 999999.99), 'تحقق من الأمتار أو العدد والسعر.');
  ensure(notes === null || (typeof notes === 'string' && notes.length <= 2000), 'تحقق من الملاحظات.');
  const total = Math.round(quantity * 100) * Math.round(price * 100) / 10000;
  ensure(body.total === total, 'المجموع لا يطابق الكمية مضروبة في السعر.');
  const item = { name, quantity, price, total, kind, notes: notes?.trim() ? notes : null };
  const key = identity(item);
  const similar = check(await supabase.from(table).select('id,name,quantity,price,notes,archived').eq('quantity', quantity).eq('price', price));
  const other = similar.find(row => row.id !== currentId && identity(row) === key);
  ensure(!other, other?.archived ? 'هذه الحركة مؤرشفة. يمكنك استعادتها بدلًا من تكرارها.' : 'هذه الحركة مسجّلة بالفعل. لم تُضف مرة أخرى.', 409);
  return item;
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
        all(supabase, table), supabase.from('freelance_imports').select('*').single(),
      ]);
      jobs.sort((a, b) => (a.sheet_row ?? 0) - (b.sheet_row ?? 0) || b.created_at.localeCompare(a.created_at));
      return res.status(200).json({ jobs, source: check(source) });
    }
    const body = req.body || {};
    if (req.method === 'POST') {
      const item = await fields(body);
      const row = check(await supabase.from(table).insert({ ...item, id: identity(item) }).select('*').single());
      return res.status(201).json(row);
    }
    if (req.method === 'PUT' || req.method === 'DELETE') {
      const { id, revision } = body;
      ensure(typeof id === 'string' && /^[a-f0-9]{64}$/.test(id) && validId(revision), 'معرّف الحركة غير صالح.');
      const restore = req.method === 'PUT' && body.restore === true;
      const patch = restore || req.method === 'DELETE' ? { archived: !restore } : await fields(body, id);
      const row = check(await supabase.from(table).update({ ...patch, revision: revision + 1 })
        .eq('id', id).eq('revision', revision).eq('archived', restore).select('*').maybeSingle());
      conflict(row);
      return res.status(200).json(row);
    }
    return res.status(405).json({ error: 'الطلب غير مدعوم.' });
  } catch (err) { return respond(res, err); }
}
