const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const db = require('./db');
const auth = require('./auth');
const storage = require('./storage');

// sharp (conversão para WebP) é opcional: se não instalar ou estiver desligado, o app valida e guarda a imagem original.
let sharp = null;
if (process.env.IMAGE_PROCESSING !== 'off') {
  try { sharp = require('sharp'); sharp.concurrency(1); sharp.cache(false); }
  catch { console.warn('Aviso: sharp indisponível. Fotos serão guardadas sem conversão para WebP.'); }
}
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

const loginLimiter = rateLimit({ windowMs: 15 * 60e3, limit: 8, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas tentativas. Aguarde 15 minutos.' } });

router.post('/login', loginLimiter, wrap(async (req, res) => {
  const { username, password } = req.body || {};
  const u = await db.get('SELECT * FROM admin_users WHERE username = ?', [String(username || '')]);
  let ok = false;
  try { ok = !!u && auth.verifyPassword(String(password || ''), u.password_hash); } catch { ok = false; }
  if (!ok) return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
  await db.run('DELETE FROM sessions WHERE expires_at < ?', [Date.now()]);
  res.cookie('sid', await auth.createSession(u.id), { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: auth.TTL, path: '/' });
  res.json({ ok: true, username: u.username });
}));
router.post('/logout', wrap(async (req, res) => { await auth.destroySession(req); res.clearCookie('sid', { path: '/' }); res.json({ ok: true }); }));

router.use(auth.requireAdmin); // tudo abaixo exige login

router.get('/me', wrap(async (req, res) => res.json({ username: (await db.get('SELECT username FROM admin_users WHERE id = ?', [req.userId])).username })));

router.post('/password', wrap(async (req, res) => {
  const { current, next } = req.body || {};
  const u = await db.get('SELECT * FROM admin_users WHERE id = ?', [req.userId]);
  if (!auth.verifyPassword(String(current || ''), u.password_hash)) return res.status(400).json({ error: 'Senha atual incorreta.' });
  if (String(next || '').length < 10) return res.status(400).json({ error: 'A nova senha precisa ter ao menos 10 caracteres.' });
  await db.run('UPDATE admin_users SET password_hash = ? WHERE id = ?', [auth.hashPassword(String(next)), u.id]);
  await db.run('DELETE FROM sessions WHERE user_id = ?', [u.id]);
  res.clearCookie('sid', { path: '/' });
  res.json({ ok: true });
}));

// CRUD genérico: tabelas e colunas vêm de listas fixas no código (nunca do cliente); valores sempre por parâmetro.
const NUM = new Set(['duration_min', 'position', 'active', 'rating']);
function pick(cols, body) {
  const o = {};
  for (const c of cols) {
    if (body[c] === undefined) continue;
    let v = body[c];
    if (NUM.has(c)) { v = Number(v); if (!Number.isFinite(v)) throw new Error(`Campo inválido: ${c}`); v = Math.trunc(v); }
    else v = String(v).slice(0, 2000);
    o[c] = v;
  }
  return o;
}
function crud(table, cols, required) {
  const one = (id) => db.get(`SELECT * FROM ${table} WHERE id = ?`, [id]);
  router.get(`/${table}`, wrap(async (q, s) => s.json(await db.all(`SELECT * FROM ${table} ORDER BY \`position\`, id`))));
  router.post(`/${table}`, wrap(async (req, res) => {
    let o; try { o = pick(cols, req.body || {}); } catch (e) { return res.status(400).json({ error: e.message }); }
    if (required.some((k) => !o[k])) return res.status(400).json({ error: 'Preencha os campos obrigatórios.' });
    const k = Object.keys(o);
    const r = await db.run(`INSERT INTO ${table} (${k.map((c) => `\`${c}\``).join(', ')}) VALUES (${k.map(() => '?').join(', ')})`, Object.values(o));
    res.status(201).json(await one(r.insertId));
  }));
  router.put(`/${table}/:id`, wrap(async (req, res) => {
    const id = Number(req.params.id) || 0;
    let o; try { o = pick(cols, req.body || {}); } catch (e) { return res.status(400).json({ error: e.message }); }
    const k = Object.keys(o);
    if (!k.length) return res.status(400).json({ error: 'Nada para atualizar.' });
    if (!(await one(id))) return res.status(404).json({ error: 'Não encontrado.' });
    await db.run(`UPDATE ${table} SET ${k.map((c) => `\`${c}\` = ?`).join(', ')} WHERE id = ?`, [...Object.values(o), id]);
    res.json(await one(id));
  }));
  router.delete(`/${table}/:id`, wrap(async (req, res) => { await db.run(`DELETE FROM ${table} WHERE id = ?`, [Number(req.params.id) || 0]); res.json({ ok: true }); }));
}
crud('services', ['name', 'description', 'duration_min', 'price_text', 'icon', 'image', 'position', 'active'], ['name']);
crud('gallery', ['title', 'caption', 'image', 'position'], ['image']);
crud('reviews', ['author', 'rating', 'text', 'position', 'active'], ['author', 'text']);

router.get('/content', wrap(async (q, s) => { const o = {}; (await db.all('SELECT ckey, cvalue FROM content')).forEach((r) => { o[r.ckey] = r.cvalue; }); s.json(o); }));
router.put('/content', wrap(async (req, res) => {
  await db.tx(async (t) => {
    for (const [k, v] of Object.entries(req.body || {}))
      if (/^[a-z0-9_.]{1,60}$/.test(k)) await t.run('INSERT INTO content (ckey, cvalue) VALUES (?, ?) ON DUPLICATE KEY UPDATE cvalue = VALUES(cvalue)', [k, String(v).slice(0, 5000)]);
  });
  res.json({ ok: true });
}));

router.get('/hours', wrap(async (q, s) => s.json(await db.all('SELECT weekday, open_time AS `open`, close_time AS `close`, closed FROM business_hours ORDER BY weekday'))));
router.put('/hours', wrap(async (req, res) => {
  const rows = Array.isArray(req.body) ? req.body : [];
  const ok = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if (rows.length !== 7 || rows.some((r) => !ok(r.open) || !ok(r.close) || (!r.closed && r.open >= r.close) || !(Number(r.weekday) >= 0 && Number(r.weekday) <= 6)))
    return res.status(400).json({ error: 'Horários inválidos.' });
  await db.tx(async (t) => { for (const r of rows) await t.run('UPDATE business_hours SET open_time = ?, close_time = ?, closed = ? WHERE weekday = ?', [r.open, r.close, r.closed ? 1 : 0, Number(r.weekday)]); });
  res.json({ ok: true });
}));

router.get('/blocked', wrap(async (q, s) => s.json(await db.all('SELECT id, `date`, `time`, reason FROM blocked_slots ORDER BY `date`, `time`'))));
router.post('/blocked', wrap(async (req, res) => {
  const { date, time, reason } = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || (time && !/^\d{2}:\d{2}$/.test(time))) return res.status(400).json({ error: 'Data ou hora inválida.' });
  const r = await db.run('INSERT INTO blocked_slots (`date`, `time`, reason) VALUES (?, ?, ?)', [date, time || null, String(reason || '').slice(0, 200)]);
  res.status(201).json({ id: r.insertId });
}));
router.delete('/blocked/:id', wrap(async (req, res) => { await db.run('DELETE FROM blocked_slots WHERE id = ?', [Number(req.params.id) || 0]); res.json({ ok: true }); }));

router.get('/appointments', wrap(async (req, res) => {
  const { status, from, to } = req.query;
  const w = []; const p = [];
  if (['pending', 'confirmed', 'cancelled'].includes(status)) { w.push('status = ?'); p.push(status); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(from || '')) { w.push('`date` >= ?'); p.push(from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to || '')) { w.push('`date` <= ?'); p.push(to); }
  res.json(await db.all(`SELECT id, service_id, service_name, customer_name, phone, email, vehicle_make, vehicle_model, vehicle_year, plate, notes, \`date\`, \`time\`, status, created_at FROM appointments ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY \`date\`, \`time\``, p));
}));
router.patch('/appointments/:id', wrap(async (req, res) => {
  const { status } = req.body || {};
  const id = Number(req.params.id) || 0;
  if (!['pending', 'confirmed', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Status inválido.' });
  if (!(await db.get('SELECT id FROM appointments WHERE id = ?', [id]))) return res.status(404).json({ error: 'Não encontrado.' });
  await db.run('UPDATE appointments SET status = ? WHERE id = ?', [status, id]);
  res.json({ ok: true });
}));
router.delete('/appointments/:id', wrap(async (req, res) => { await db.run('DELETE FROM appointments WHERE id = ?', [Number(req.params.id) || 0]); res.json({ ok: true }); }));

// Upload: confere o tipo pelo conteúdo do arquivo (não pelo nome), converte para WebP quando possível e grava na pasta de fotos.
function sniff(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
router.post('/upload', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Envie um arquivo.' });
  const kind = sniff(req.file.buffer);
  if (!kind) return res.status(400).json({ error: 'Envie uma imagem JPG, PNG ou WebP.' });
  let buf = req.file.buffer; let ext = kind;
  if (sharp) {
    try { buf = await sharp(buf).rotate().resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(); ext = 'webp'; }
    catch { return res.status(400).json({ error: 'Arquivo de imagem inválido.' }); }
  } else if (buf.length > 5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Imagem muito grande (máximo 5 MB).' });
  }
  const name = crypto.randomBytes(12).toString('hex') + '.' + ext;
  await fs.writeFile(path.join(storage.dir, name), buf, { flag: 'wx' });
  res.status(201).json({ url: '/uploads/' + name });
}));
module.exports = router;
