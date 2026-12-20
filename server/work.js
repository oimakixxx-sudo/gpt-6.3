import { all, check, conflict, ensure, requireShop, snapshot, validAmount, validId } from './ledger.js';

export const workSelect = '*,installation_links(shop_id,work_date,revision,archived)';
export function joined(row) {
  const { installation_links, ...record } = row;
  const link = Array.isArray(installation_links) ? installation_links[0] : installation_links;
  return { ...record, shop_id: link?.shop_id ?? null, work_date: link?.work_date ?? null, link_revision: link?.revision ?? 0, archived: !!link?.archived };
}
function fields(row) {
  const { name, meters, type_id, meter_price, area_id, transport, notes, extra, extra_notes, work_date } = row;
  ensure(typeof name === 'string' && name.trim() && name.length <= 120 && validAmount(meters, 99999.99) && meters > 0 && validId(type_id) && validAmount(meter_price) && meter_price > 0 &&
    (area_id == null || validId(area_id)) && validAmount(transport) && validAmount(extra) && [notes, extra_notes].every(n => typeof n === 'string' && n.length <= 1500), 'تحقق من الاسم والنوع والقياسات والمبالغ.');
  if (work_date != null) ensure(/^\d{4}-\d{2}-\d{2}$/.test(work_date) && work_date >= '0001-01-01' && Number.isFinite(Date.parse(work_date)) && new Date(work_date).toISOString().slice(0, 10) === work_date, 'تاريخ العمل غير صحيح.');
  return { name: name.trim(), meters, type_id, meter_price, area_id: area_id ?? null, transport, notes, extra, extra_notes };
}
function linkFor(row, id, revision) {
  return { installation_id: id, shop_id: row.shop_id ?? null, work_date: row.work_date ?? null, archived: false, revision };
}
const fingerprint = row => JSON.stringify([row.name.trim(), row.type_id, row.meters, row.meter_price, row.area_id, row.transport, row.notes, row.extra, row.extra_notes, row.shop_id, row.work_date]);
async function create(db, body) {
  const importing = Array.isArray(body.entries);
  const rows = importing ? body.entries : [body];
  ensure(rows.length > 0 && rows.length <= 250, 'يمكن استيراد ١ إلى ٢٥٠ عملًا في الدفعة الواحدة.');
  const values = rows.map(fields);
  const shops = await all(db, 'curtain_shops');
  ensure(rows.every(row => shops.some(s => s.id === row.shop_id && s.active)), 'اختيار محل أو جهة نشطة إلزامي لكل عمل جديد.');
  if (importing) {
    const before = (await all(db, 'installations', 'id', workSelect)).map(joined);
    const seen = new Set(before.map(fingerprint));
    for (const row of rows) {
      const hash = fingerprint(row);
      ensure(!seen.has(hash), 'أحد الأعمال مستورد مسبقًا. راجع الملف مجددًا لتفادي التكرار.', 409);
      seen.add(hash);
    }
    await snapshot(db, 'قبل استيراد Excel');
  }
  // Match returned IDs by the persisted fields, not by the server's implicit
  // row order. Identical physical jobs may have different owners or dates.
  const pending = new Map();
  values.forEach((value, i) => {
    const key = fingerprint(value);
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key).push(rows[i]);
  });
  const inserted = check(await db.from('installations').insert(values).select('*'));
  const links = inserted.map(r => {
    const matching = pending.get(fingerprint(r))?.shift();
    return matching && linkFor(matching, r.id, 1);
  });
  const result = links.every(Boolean) && links.length === rows.length
    ? await db.from('installation_links').insert(links).select('installation_id')
    : { error: new Error('Installation batch did not match the submitted fields') };
  if (result.error) {
    // A lost response may still mean the insert committed. Never undo an existing job.
    const ids = inserted.map(r => r.id);
    const saved = check(await db.from('installation_links').select('installation_id').in('installation_id', ids));
    if (!saved.length) {
      // Only compensate the new, uncommitted batch in this request.
      check(await db.from('installations').delete().in('id', ids).eq('revision', 1));
      throw result.error;
    }
    conflict(saved.length === inserted.length);
  }
  return importing ? { count: inserted.length } : joined({ ...inserted[0], installation_links: links[0] });
}
async function assign(db, body) {
  const { assign, shop_id } = body;
  await requireShop(db, shop_id);
  ensure(assign.length > 0 && assign.length <= 250 && assign.every(x => validId(x.id)), 'حدّد من ١ إلى ٢٥٠ عملًا.');
  const records = check(await db.from('installations').select(workSelect).in('id', assign.map(x => x.id))).map(joined);
  conflict(records.length === assign.length);
  const links = records.map(row => {
    const expected = assign.find(a => a.id === row.id);
    conflict(!row.archived && !row.shop_id && row.revision === expected.revision && row.link_revision === expected.link_revision);
    return linkFor({ ...row, shop_id }, row.id, row.link_revision + 1);
  });
  // One atomic upsert of the reviewed links; the financial rows are not touched.
  return check(await db.from('installation_links').upsert(links).select('*'));
}
export async function saveWork(db, method, body) {
  if (method === 'POST') return create(db, body);
  if (method === 'PUT' && Array.isArray(body.assign)) return assign(db, body);
  const { id, revision, link_revision } = body;
  ensure(validId(id) && validId(revision) && Number.isSafeInteger(link_revision), 'بيانات السجل غير صحيحة.');
  const stored = check(await db.from('installations').select(workSelect).eq('id', id).maybeSingle());
  conflict(stored);
  const old = joined(stored);
  conflict(!old.archived && old.revision === revision && old.link_revision === link_revision);
  if (method === 'DELETE') {
    await snapshot(db, 'قبل حذف عمل');
    return check(await db.from('installation_links').upsert({ ...linkFor(old, id, link_revision + 1), archived: true }).select('*').single());
  }
  ensure('shop_id' in body && 'work_date' in body, 'تحقق من جهة العمل وتاريخه.');
  const values = fields(body);
  if (body.shop_id !== old.shop_id) await requireShop(db, body.shop_id);
  const editLink = body.shop_id !== old.shop_id || body.work_date !== old.work_date;
  const editJob = Object.entries(values).some(([key, v]) => old[key] !== v);
  let next = old;
  if (editJob) {
    const updated = check(await db.from('installations').update({ ...values, revision: revision + 1 })
      .eq('id', id).eq('revision', revision).select('*').maybeSingle());
    conflict(updated);
    next = { ...old, ...updated };
  }
  if (!editLink) return next;
  const link = linkFor(body, id, link_revision + 1);
  const saved = await db.from('installation_links').upsert(link).select('*');
  if (saved.error) {
    const actual = check(await db.from('installation_links').select('*').eq('installation_id', id).maybeSingle());
    if (actual?.revision !== link.revision) {
      if (editJob) check(await db.from('installations').update({ ...fields(old), revision: revision + 2 }).eq('id', id).eq('revision', revision + 1).select('id'));
      conflict(false);
    }
  }
  return { ...next, shop_id: link.shop_id, work_date: link.work_date, link_revision: link.revision };
}
