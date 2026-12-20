import { createHash } from 'node:crypto';

export function ensure(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export const validId = x => Number.isSafeInteger(x) && x > 0;
export const validAmount = (n, max = 9999999.99) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max && Math.abs(n * 100 - Math.round(n * 100)) < 0.000001;
export function check(result) {
  if (result.error) throw result.error;
  return result.data;
}
export function conflict(ok) {
  ensure(ok, 'تغيّرت البيانات. راجع السجل المحدّث قبل المتابعة.', 409);
}
export function respond(res, err) {
  if (err.status === 409 || err.status === 400) return res.status(err.status).json({ error: err.message });
  if (err.code === '23503' || err.code === '23505') return res.status(409).json({ error: 'تعارض مع سجل موجود أو مرتبط. لم يُستبدل السجل.' });
  console.error('بن همام:', err.code, err.message);
  return res.status(500).json({ error: 'تعذّر إتمام العملية. حدّث السجل وتحقق من النتيجة قبل إعادة المحاولة.' });
}
export async function all(db, table, key = 'id', fields = '*') {
  const result = [];
  for (;;) {
    const page = check(await db.from(table).select(fields).order(key).range(result.length, result.length + 499));
    result.push(...page);
    if (page.length < 500) return result;
  }
}

// Short, expiring application write lease. Older clients' edits are additionally
// detected using both the original installation revision and its link revision.
export async function write(db, run) {
  const until = new Date(Date.now() + 60000).toISOString();
  const lease = check(await db.from('sitar_preferences').update({ busy_until: until }).eq('id', 1)
    .lt('busy_until', new Date().toISOString()).select('id').maybeSingle());
  ensure(lease, 'هناك عملية حفظ أخرى. انتظر قليلًا ثم حاول مجددًا.', 409);
  try { return await run(); }
  finally {
    const { error } = await db.from('sitar_preferences').update({ busy_until: new Date(0).toISOString() }).eq('id', 1).eq('busy_until', until).select('id');
    if (error) console.error('Write lease will expire:', error.code);
  }
}
export async function requireShop(db, id) {
  ensure(validId(id), 'اختيار المحل أو الجهة إلزامي.');
  const shop = check(await db.from('curtain_shops').select('id,active').eq('id', id).maybeSingle());
  ensure(shop?.active, 'اختر محلًا نشطًا. هذا المحل غير متاح للأعمال الجديدة.');
}
export async function overridePrice(db, method, body) {
  const { id, group, shop_id, price, revision } = body;
  ensure(['PUT', 'DELETE'].includes(method) && validId(id) && ['types','areas'].includes(group), 'تحقق من بيانات السعر الخاص.');
  await requireShop(db, shop_id);
  const key = `${shop_id}:${group}:${id}`;
  const existing = check(await db.from('shop_prices').select('*').eq('id', key).maybeSingle());
  conflict((existing?.revision || 0) === revision);
  if (method === 'DELETE') {
    ensure(existing, 'هذا السعر مشترك بالفعل.');
    check(await db.from('shop_prices').delete().eq('id', key).eq('revision', revision));
    return { ok: true };
  }
  ensure(validAmount(price) && (group === 'areas' || price > 0), 'السعر غير صالح.');
  const row = { id: key, price, shop_id, type_id: group === 'types' ? id : null, area_id: group === 'areas' ? id : null, revision: revision + 1 };
  return check(await db.from('shop_prices').upsert(row).select('*').single());
}
export async function preference(db) {
  return check(await db.from('sitar_preferences').select('id,currency,business,page_size,revision').eq('id', 1).single());
}
export const digest = body => createHash('sha256').update(body).digest('hex');
export const snapshotFields = 'id,created_at,reason,record_count';
export async function snapshot(db, reason) {
  const [curtain_types, installation_areas, installations, curtain_shops, installation_links, shop_prices, settings] = await Promise.all([
    all(db, 'curtain_types'), all(db, 'installation_areas'), all(db, 'installations'), all(db, 'curtain_shops'),
    all(db, 'installation_links', 'installation_id'), all(db, 'shop_prices'), preference(db),
  ]);
  const body = JSON.stringify({ curtain_types, installation_areas, installations, curtain_shops, installation_links, shop_prices, settings });
  const id = digest(body);
  const existing = check(await db.from('sitar_snapshots').select(snapshotFields).eq('id', id).maybeSingle());
  if (existing) return existing;
  const record_count = installations.length - installation_links.filter(l => l.archived).length;
  return check(await db.from('sitar_snapshots').insert({ id, body, reason, record_count }).select(snapshotFields).single());
}
