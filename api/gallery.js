const crypto = require('crypto');
const FOLDER = 'dameli-gappar';
const same = (a, b) => { a = Buffer.from(String(a || '')); b = Buffer.from(String(b || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const body = (req) => { try { return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}; } catch (_) { return {}; } };
function configured() { return !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET); }
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!configured()) return res.status(503).json({ ok: false, error: 'gallery_storage_not_configured' });
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  try {
    if (req.method === 'GET') {
      const auth = 'Basic ' + Buffer.from(process.env.CLOUDINARY_API_KEY + ':' + process.env.CLOUDINARY_API_SECRET).toString('base64');
      const types = ['image', 'video'];
      const lists = await Promise.all(types.map(async (type) => {
        const u = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/resources/${type}/upload?prefix=${FOLDER}/&max_results=100`;
        const r = await fetch(u, { headers: { Authorization: auth } });
        if (!r.ok) throw new Error('cloudinary_list_failed');
        const j = await r.json();
        return (j.resources || []).map(x => ({ url: x.secure_url, type: x.resource_type, format: x.format, createdAt: x.created_at, publicId: x.public_id }));
      }));
      return res.status(200).json({ ok: true, items: lists.flat().sort((a,b) => b.createdAt.localeCompare(a.createdAt)) });
    }
    if (req.method === 'POST') {
      const key = process.env.ADMIN_KEY;
      if (!key) return res.status(503).json({ ok: false, error: 'admin_not_configured' });
      if (!same(req.headers['x-admin-key'], key)) return res.status(401).json({ ok: false, error: 'unauthorized' });
      const timestamp = Math.floor(Date.now() / 1000);
      const params = `folder=${FOLDER}&timestamp=${timestamp}`;
      const signature = crypto.createHash('sha1').update(params + process.env.CLOUDINARY_API_SECRET).digest('hex');
      return res.status(200).json({ ok: true, cloud, apiKey: process.env.CLOUDINARY_API_KEY, timestamp, folder: FOLDER, signature });
    }
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  } catch (e) { console.error('[api/gallery]', e.message); return res.status(502).json({ ok: false, error: 'gallery_service_unavailable' }); }
};
