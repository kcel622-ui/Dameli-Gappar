const crypto = require('crypto');
const { adminCheck } = require('./_guard');
const FOLDER = 'dameli-gappar';
const same = (a, b) => { a = Buffer.from(String(a || '')); b = Buffer.from(String(b || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const body = (req) => { try { return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}; } catch (_) { return {}; } };
function configured() { return !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET); }
function authorized(req) {
  const key = process.env.ADMIN_KEY;
  return !!key && same(req.headers['x-admin-key'], key);
}
function cloudAuth() {
  return 'Basic ' + Buffer.from(process.env.CLOUDINARY_API_KEY + ':' + process.env.CLOUDINARY_API_SECRET).toString('base64');
}
function validAsset(publicId, type) {
  return typeof publicId === 'string' && publicId.length <= 240 && new RegExp('^' + FOLDER + '/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$').test(publicId) && (type === 'image' || type === 'video'); // без «..», пробелов и спецсимволов
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!configured()) return res.status(503).json({ ok: false, error: 'gallery_storage_not_configured' });
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  try {
    if (req.method === 'GET') {
      const types = ['image', 'video'];
      const lists = await Promise.all(types.map(async (type) => {
        const u = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/resources/${type}/upload?prefix=${FOLDER}/&max_results=100&context=true`;
        const r = await fetch(u, { headers: { Authorization: cloudAuth() } });
        if (!r.ok) throw new Error('cloudinary_list_failed');
        const j = await r.json();
        return (j.resources || []).map(x => {
          const custom = x.context && x.context.custom ? x.context.custom : {};
          return { url: x.secure_url, type: x.resource_type, format: x.format, createdAt: x.created_at, publicId: x.public_id,
            title: typeof custom.title === 'string' ? custom.title : '', description: typeof custom.description === 'string' ? custom.description : '', label: typeof custom.label === 'string' ? custom.label : '', metadataSet: custom.metadataSet === '1' };
        });
      }));
      return res.status(200).json({ ok: true, items: lists.flat().sort((a,b) => b.createdAt.localeCompare(a.createdAt)) });
    }
    if (req.method === 'POST') {
      { const a = await adminCheck(req, req.headers['x-admin-key']); if (!a.ok) return res.status(a.status).json({ ok: false, error: a.error }); }
      const timestamp = Math.floor(Date.now() / 1000);
      const params = `folder=${FOLDER}&timestamp=${timestamp}`;
      const signature = crypto.createHash('sha1').update(params + process.env.CLOUDINARY_API_SECRET).digest('hex');
      return res.status(200).json({ ok: true, cloud, apiKey: process.env.CLOUDINARY_API_KEY, timestamp, folder: FOLDER, signature });
    }
    if (req.method === 'PATCH') {
      { const a = await adminCheck(req, req.headers['x-admin-key']); if (!a.ok) return res.status(a.status).json({ ok: false, error: a.error }); }
      const b = body(req), publicId = b.publicId, type = b.type;
      if (!validAsset(publicId, type)) return res.status(400).json({ ok: false, error: 'invalid_asset' });
      const title = String(b.title || '').trim().slice(0, 100);
      const description = String(b.description == null ? '' : b.description).trim().slice(0, 500);
      const label = String(b.label == null ? '' : b.label).trim().slice(0, 80);
      const clean = value => value.replace(/[|=]/g, ' ');
      const context = `title=${clean(title)}|description=${clean(description)}|label=${clean(label)}|metadataSet=1`;
      const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/resources/${type}/upload/${publicId.split('/').map(encodeURIComponent).join('/')}`;
      const form = new URLSearchParams({ context });
      const r = await fetch(endpoint, { method: 'POST', headers: { Authorization: cloudAuth(), 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString() });
      if (!r.ok) { console.error('[api/gallery] metadata update failed', r.status); return res.status(502).json({ ok: false, error: 'metadata_update_failed' }); }
      return res.status(200).json({ ok: true, title, description, label });
    }
    if (req.method === 'DELETE') {
      { const a = await adminCheck(req, req.headers['x-admin-key']); if (!a.ok) return res.status(a.status).json({ ok: false, error: a.error }); }
      const b = body(req), publicId = b.publicId, type = b.type;
      if (!validAsset(publicId, type)) return res.status(400).json({ ok: false, error: 'invalid_asset' });
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = crypto.createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}` + process.env.CLOUDINARY_API_SECRET).digest('hex');
      const form = new URLSearchParams({ public_id: publicId, timestamp: String(timestamp), api_key: process.env.CLOUDINARY_API_KEY, signature });
      const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/${type}/destroy`;
      const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString() });
      const result = await r.json().catch(() => ({}));
      if (!r.ok || result.result !== 'ok' && result.result !== 'not found') return res.status(502).json({ ok: false, error: 'delete_failed' });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  } catch (e) { console.error('[api/gallery]', e.message); return res.status(502).json({ ok: false, error: 'gallery_service_unavailable' }); }
};
