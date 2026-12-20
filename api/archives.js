import supabase from './db-client.js';
import { all, check, conflict, digest, ensure, preference, respond, snapshot, snapshotFields, write } from '../server/ledger.js';

async function backup(id) {
  ensure(typeof id === 'string' && /^[a-f0-9]{64}$/.test(id), 'ملف النسخة غير صالح.');
  const row = check(await supabase.from('sitar_snapshots').select('*').eq('id', id).maybeSingle());
  ensure(row && digest(row.body) === id, 'لم يُعثر على نسخة سليمة مطابقة لهذا المشروع.');
  return row;
}

// Only server-issued snapshots are accepted. Never replace the database or
// overwrite a newer record. Recover missing records and reverse soft deletions.
async function recovery(id, apply, restoreSettings = false, expected) {
  const source = JSON.parse((await backup(id)).body);
  const tables = ['curtain_types', 'installation_areas', 'curtain_shops', 'shop_prices', 'installations', 'installation_links'];
  const current = await Promise.all(tables.map(t => all(supabase, t, t === 'installation_links' ? 'installation_id' : 'id')));
  const additions = new Map();
  let skipped = 0;
  const beforeLinks = new Map((source.installation_links ?? []).map(l => [l.installation_id, l]));
  const activeLinks = new Map(current[5].map(l => [l.installation_id, l]));
  const revived = [];
  for (const [index, table] of tables.entries()) {
    if (table === 'installation_links') continue;
    const live = new Map(current[index].map(r => [r.id, r]));
    const add = [];
    for (const row of source[table] ?? []) {
      const now = live.get(row.id);
      if (table === 'installations' && beforeLinks.get(row.id)?.archived) continue;
      if (!now) {
        ensure(table === 'installations' || !row.name || !current[index].some(r => r.name === row.name), 'يوجد بند جديد بنفس الاسم ومعرّف مختلف. راجع الدليل قبل الاستعادة.');
        add.push(row);
      } else if (table === 'installations' && activeLinks.get(row.id)?.archived) {
        const link = activeLinks.get(row.id);
        revived.push({ ...link, archived: false, revision: link.revision + 1 });
        if (row.revision !== now.revision) skipped++;
      } else if (row.revision !== now.revision || (table === 'installations' && (activeLinks.get(row.id)?.revision ?? 0) !== (beforeLinks.get(row.id)?.revision ?? 0))) skipped++;
    }
    additions.set(table, add);
  }
  const missing = additions.get('installations');
  const links = missing.map(row => beforeLinks.get(row.id)).filter(Boolean);
  const originals = new Map(source.installations.map(row => [row.id, row]));
  const missingLinks = current[4].filter(row => !activeLinks.has(row.id) && originals.get(row.id)?.revision === row.revision)
    .map(row => beforeLinks.get(row.id)).filter(link => link && !link.archived);
  const settings = await preference(supabase);
  // Do not apply a different set of changes from the one the user reviewed.
  const token = digest(JSON.stringify([id, ...additions.values(), revived, missingLinks, settings.revision]));
  const review = {
    token,
    jobs: missing.length + revived.length,
    links: missingLinks.length,
    catalog: additions.get('curtain_types').length + additions.get('installation_areas').length + additions.get('shop_prices').length,
    shops: additions.get('curtain_shops').length,
    hasSettings: !!source.settings,
    skipped,
  };
  if (!apply) return review;
  ensure(expected === token, 'تغيّر نطاق الاستعادة. أغلق النافذة وراجع النسخة مجددًا.', 409);
  await snapshot(supabase, 'قبل الاستعادة');
  for (const [table, rows] of additions) {
    if (rows.length) check(await supabase.from(table).insert(rows).select('id'));
  }
  if (links.length || missingLinks.length) check(await supabase.from('installation_links').insert([...links, ...missingLinks]).select('installation_id'));
  if (revived.length) check(await supabase.from('installation_links').upsert(revived).select('installation_id'));
  if (source.settings && restoreSettings) {
    const { currency, business, page_size } = source.settings;
    const { revision } = settings;
    conflict(check(await supabase.from('sitar_preferences').update({ currency, business, page_size, revision: revision + 1 }).eq('id', 1).eq('revision', revision).select('id').maybeSingle()));
  }
  return review;
}
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (req.query.release === '2') {
        const original = check(await supabase.from('sitar_snapshots').select('id,created_at,body')
          .eq('reason', 'قبل الترقية إلى الإصدار الثاني').order('created_at').limit(1).maybeSingle());
        ensure(original && digest(original.body) === original.id, 'تعذّر التحقق من نسخة ما قبل الترقية.');
        const source = JSON.parse(original.body);
        // Show historical measurements without disclosing names or notes in the report.
        const jobs = source.installations.map(({ created_at, meters, meter_price, transport, extra }) => ({ created_at, meters, meter_price, transport, extra }));
        return res.status(200).json({ captured: original.created_at, sha256: original.id, jobs, types: source.curtain_types.length, areas: source.installation_areas.length });
      }
      const { id, preview } = req.query;
      if (!id) return res.status(200).json(check(await supabase.from('sitar_snapshots').select(snapshotFields).order('created_at', { ascending: false }).limit(500)));
      if (preview === '1') return res.status(200).json(await recovery(id, false));
      const row = await backup(id);
      res.setHeader('Content-Disposition', `attachment; filename="Bin-Hammam-${id.slice(0,10)}.json"; filename*=UTF-8''${encodeURIComponent('بن همام')}-${id.slice(0,10)}.json`);
      return res.status(200).json({ sha256: row.id, captured: row.created_at, data: JSON.parse(row.body) });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'الطلب غير مدعوم.' });
    const { action, id, restoreSettings, token } = req.body || {};
    ensure(action === 'create' || action === 'restore', 'اختر عملية صحيحة.');
    const result = await write(supabase, () => action === 'create' ? snapshot(supabase, 'نسخة يدوية') : recovery(id, true, restoreSettings === true, token));
    return res.status(action === 'create' ? 201 : 200).json(result);
  } catch (err) { return respond(res, err); }
}
