import supabase from './db-client.js';
import { all, check, conflict, ensure, overridePrice, respond, snapshot, validAmount, validId, write } from '../server/ledger.js';

async function commonPrice(method, { group, id, revision, name, price }) {
  const table = group === 'types' ? 'curtain_types' : group === 'areas' ? 'installation_areas' : null;
  const field = group === 'types' ? 'type_id' : 'area_id';
  ensure(table && (method === 'POST' || (validId(id) && validId(revision))), 'بيانات التسعير غير صحيحة.');
  const cleanName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (method !== 'POST') {
    const current = check(await supabase.from(table).select('name,revision').eq('id', id).maybeSingle());
    conflict(current && current.revision === revision);
    if (method === 'DELETE' || current.name !== cleanName) {
      // Check the entire historical table, including archived jobs. Never rely
      // on an existing database's ON DELETE action to protect the old values.
      const linked = check(await supabase.from('installations').select('id').eq(field, id).limit(1));
      ensure(!linked.length, 'هذا البند مرتبط بأعمال سابقة. لا يمكن حذفه أو تغيير اسمه.');
      const custom = check(await supabase.from('shop_prices').select('id').eq(field, id).limit(1));
      ensure(!custom.length, 'لهذا البند أسعار خاصة. أعدها إلى السعر المشترك قبل حذفه أو تغيير اسمه.');
    }
  }
  if (method === 'DELETE') {
    await snapshot(supabase, 'قبل حذف بند من دليل الأسعار');
    conflict(check(await supabase.from(table).delete().eq('id', id).eq('revision', revision).select('id')).length);
    return { ok: true };
  }
  ensure(cleanName && cleanName.length <= 80 && validAmount(price) && (group === 'areas' || price > 0), 'تحقق من الاسم والسعر.');
  const existing = check(await supabase.from(table).select('id').eq('name', cleanName));
  ensure(!existing.some(row => method === 'POST' || row.id !== id), 'هذا الاسم مستخدم في دليل الأسعار.');
  if (method === 'POST') return check(await supabase.from(table).insert({ name: cleanName, price }).select('*').single());
  const row = check(await supabase.from(table).update({ name: cleanName, price, revision: revision + 1 })
    .eq('id', id).eq('revision', revision).select('*').maybeSingle());
  conflict(row);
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
      const [types, areas] = await Promise.all([all(supabase, 'curtain_types'), all(supabase, 'installation_areas')]);
      return res.status(200).json({ types, areas });
    }
    if (!['POST', 'PUT', 'DELETE'].includes(req.method)) return res.status(405).json({ error: 'الطلب غير مدعوم.' });
    const result = await write(supabase, () => req.body?.shop_id != null
      ? overridePrice(supabase, req.method, req.body)
      : commonPrice(req.method, req.body || {}));
    return res.status(req.method === 'POST' ? 201 : 200).json(result);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ error: 'هذا البند مرتبط بأعمال في السجل، ولا يمكن حذفه.' });
    return respond(res, err);
  }
}
