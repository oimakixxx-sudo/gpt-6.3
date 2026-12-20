import supabase from './db-client.js';
import { check, digest, ensure, respond } from '../server/ledger.js';

const formats = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
// The workbook's original rich-image bytes are import evidence, not a
// user attachment. They stay with the import even if a job is edited.
async function embedded(file) {
  const source = check(await supabase.from('bedroom_imports').select('jpeg:audit->>embedded')
    .eq('audit->scan->image->>file', file).maybeSingle());
  if (!source?.jpeg) return null;
  const image = Buffer.from(source.jpeg, 'base64');
  ensure(`${digest(image)}.jpg` === file, 'تعذّر التحقق من أصل الصورة.');
  return image;
}
function imageFormat(bytes) {
  if (bytes.length < 16) return null;
  if (bytes.readUIntBE(0, 3) === 0xffd8ff) return 'jpg';
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const bucket = supabase.storage.from('bedroom-photos');
    if (req.method === 'GET') {
      const file = req.query.file;
      ensure(typeof file === 'string' && /^[0-9a-f]{64}\.(jpg|png|webp)$/.test(file), 'اسم الصورة غير صالح.');
      let bytes = await embedded(file);
      if (!bytes) {
        const { data, error } = await bucket.download(file);
        ensure(!error && data, 'تعذّر العثور على الصورة.');
        bytes = Buffer.from(await data.arrayBuffer());
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
      res.setHeader('Content-Type', formats[file.split('.')[1]]);
      return res.status(200).send(bytes);
    }
    if (req.method === 'POST') {
      const { fileBase64, contentType } = req.body || {};
      ensure(typeof fileBase64 === 'string' && fileBase64.length <= 2796204, 'الحد الأقصى لحجم الصورة 2 ميغابايت.');
      const bytes = Buffer.from(fileBase64, 'base64');
      const format = imageFormat(bytes);
      ensure(format && formats[format] === contentType && bytes.length <= 2097152, 'اختر صورة JPEG أو PNG أو WebP سليمة.');
      const key = `${digest(bytes)}.${format}`;
      if (!await embedded(key)) {
        const { error } = await bucket.upload(key, bytes, { contentType, upsert: true });
        ensure(!error, 'تعذّر رفع الصورة. لم يتم حفظ العمل. تحقق من الاتصال وحاول مجددًا.');
      }
      return res.status(201).json({ key });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) { return respond(res, err); }
}
