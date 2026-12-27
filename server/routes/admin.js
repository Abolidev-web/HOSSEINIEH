// Protected admin CRUD API — connected to the real SQLite database
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const { db, slugify, setSetting } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { schedulePublish } = require('../publish');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'public', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
    const safe = Date.now() + '-' + Math.round(Math.random() * 1e6) + ext;
    cb(null, safe);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    // SVG uploads are intentionally excluded: served user files must never carry active content.
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
    if (!allowed.includes(path.extname(file.originalname).toLowerCase())) {
      return cb(new Error('فرمت تصویر پشتیبانی نمی‌شود (jpg/png/webp/gif).'));
    }
    cb(null, true);
  }
});

function safeUnlink(rel) {
  if (!rel) return;
  const p = path.join(UPLOAD_DIR, path.basename(rel));
  fs.unlink(p, () => {});
}
const toBool = (v) => v === '1' || v === 'true' || v === 'on' || v === true;
const str = (v, n = 2000) => (v == null ? '' : String(v).slice(0, n));

function uniqueSlug(title) {
  const base = slugify(title, 'news');
  let slug = base, i = 1;
  while (db.prepare('SELECT 1 FROM news WHERE slug=?').get(slug)) { slug = base + '-' + i; i++; }
  return slug;
}

router.use(requireAuth);

// Keep site-content.json (the file the GitHub Pages build seeds from) in
// sync with edits made in the live preview panel, so announcements written
// on the phone can be published to the public site by committing that file.
const CONTENT_FILE = path.join(__dirname, '..', '..', 'site-content.json');
const MIRROR_DIR = path.join(__dirname, '..', '..', 'public', 'assets', 'images', 'user-uploads');
function mirrorUpload(rel) {
  if (!rel || !String(rel).startsWith('/uploads/')) return rel || '';
  try {
    const src = path.join(__dirname, '..', '..', 'public', 'uploads', path.basename(rel));
    if (!fs.existsSync(src)) return rel;
    fs.mkdirSync(MIRROR_DIR, { recursive: true });
    const dest = path.join(MIRROR_DIR, path.basename(rel));
    if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
    return '/assets/images/user-uploads/' + path.basename(rel);
  } catch (e) { return rel; }
}
function syncContentFile() {
  try {
    const settings = {};
    for (const r of db.prepare('SELECT key, value FROM settings').all()) settings[r.key] = r.value;
    const content = {
      settings,
      news: db.prepare('SELECT title,summary,body,image,category,author,published_at,status FROM news ORDER BY id').all()
        .map(n => ({ ...n, image: mirrorUpload(n.image) })),
      ceremonies: db.prepare('SELECT title,description,type,date,time,location,recurring,image,status FROM ceremonies ORDER BY id').all()
        .map(c => ({ ...c, image: mirrorUpload(c.image) })),
      gallery: db.prepare('SELECT title,description,type,file_path,video_url,sort_order FROM gallery ORDER BY sort_order,id').all()
        .map(g => ({ ...g, file_path: mirrorUpload(g.file_path) })),
      donations: db.prepare('SELECT title,description,account_info,payment_methods,qr_image,sort_order FROM donations ORDER BY sort_order,id').all()
        .map(d => { let pm = d.payment_methods; try { pm = JSON.parse(pm || '[]'); } catch (e) {} return { ...d, payment_methods: pm, qr_image: mirrorUpload(d.qr_image) }; })
    };
    fs.writeFileSync(CONTENT_FILE, JSON.stringify(content, null, 2) + '\n', 'utf8');
    schedulePublish();
  } catch (e) { /* never break an admin request because of the sync copy */ }
}
router.use((req, res, next) => {
  res.on('finish', () => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && res.statusCode < 300) syncContentFile();
  });
  next();
});

/* Bulk content replace (used by the phone panel in the live preview):
   replaces news/ceremonies/gallery/donations + settings from one JSON
   payload, then the sync middleware above writes site-content.json. */
router.put('/content', express.json({ limit: '2mb' }), (req, res) => {
  const c = req.body || {};
  const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
  try {
    db.exec('BEGIN');
    if (c.settings && typeof c.settings === 'object') {
      for (const [k, v] of Object.entries(c.settings)) setSetting(k, v == null ? '' : String(v));
    }
    if (Array.isArray(c.news)) {
      db.prepare('DELETE FROM news').run();
      const ins = db.prepare(`INSERT INTO news(slug,title,summary,body,image,category,author,published_at,status,views)
        VALUES(?,?,?,?,?,?,?,?,?,0)`);
      for (const n of c.news) {
        if (!n || !n.title) continue;
        ins.run(uniqueSlug(String(n.title)), String(n.title), n.summary || '', n.body || '', n.image || '',
          n.category || 'اطلاعیه', n.author || 'مدیریت حسینیه', n.published_at || nowStr,
          n.status === 'draft' ? 'draft' : 'published');
      }
    }
    if (Array.isArray(c.ceremonies)) {
      db.prepare('DELETE FROM ceremonies').run();
      const ins = db.prepare(`INSERT INTO ceremonies(title,description,type,date,time,location,recurring,status)
        VALUES(?,?,?,?,?,?,?,?)`);
      for (const x of c.ceremonies) {
        if (!x || !x.title) continue;
        ins.run(String(x.title), x.description || '', x.type || 'عزاداری', x.date || '', x.time || '',
          x.location || '', x.recurring ? 1 : 0, x.status === 'inactive' ? 'inactive' : 'active');
      }
    }
    if (Array.isArray(c.gallery)) {
      db.prepare('DELETE FROM gallery').run();
      const ins = db.prepare(`INSERT INTO gallery(title,description,type,file_path,video_url,sort_order)
        VALUES(?,?,?,?,?,?)`);
      c.gallery.forEach((g, i) => {
        if (!g || (!g.file_path && !g.video_url)) return;
        ins.run(g.title || '', g.description || '', String(g.type || 'image').trim(),
          g.file_path || '', g.video_url || '', i + 1);
      });
    }
    if (Array.isArray(c.donations)) {
      db.prepare('DELETE FROM donations').run();
      const ins = db.prepare(`INSERT INTO donations(title,description,account_info,payment_methods,active,sort_order)
        VALUES(?,?,?,?,1,?)`);
      c.donations.forEach((d, i) => {
        if (!d || !d.title) return;
        const pm = typeof d.payment_methods === 'string' ? d.payment_methods : JSON.stringify(d.payment_methods || []);
        ins.run(String(d.title), d.description || '', d.account_info || '', pm, i + 1);
      });
    }
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    res.status(500).json({ error: 'ذخیره محتوا انجام نشد' });
  }
});

/* ---------------- Me ---------------- */
router.get('/me', (req, res) => {
  const a = db.prepare('SELECT id,username,full_name,must_change FROM admins WHERE id=?').get(req.session.adminId);
  res.json(a);
});

/* ---------------- News ---------------- */
router.get('/news', (req, res) => {
  res.json({ items: db.prepare('SELECT * FROM news ORDER BY created_at DESC').all() });
});
router.post('/news', upload.single('image'), (req, res) => {
  const { title, summary, body, category, status, author, published_at } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  const slug = uniqueSlug(title);
  const image = req.file ? '/uploads/' + req.file.filename : (req.body.image || '');
  db.prepare(`INSERT INTO news(slug, title, summary, body, image, category, author, published_at, status, updated_at)
    VALUES(?,?,?,?,?,?,?, COALESCE(NULLIF(?,''), datetime('now','localtime')), ?, datetime('now','localtime'))`)
    .run(slug, title.trim(), str(summary, 500), str(body, 20000), image, str(category, 60), str(author, 80),
      str(published_at, 30), status === 'draft' ? 'draft' : 'published');
  res.json({ ok: true, slug });
});
router.put('/news/:id', upload.single('image'), (req, res) => {
  const id = +req.params.id;
  const item = db.prepare('SELECT * FROM news WHERE id=?').get(id);
  if (!item) return res.status(404).json({ error: 'یافت نشد.' });
  const { title, summary, body, category, status, author, published_at } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  let image = item.image;
  if (req.file) { safeUnlink(item.image); image = '/uploads/' + req.file.filename; }
  else if (req.body.image !== undefined) { image = req.body.image; }
  db.prepare(`UPDATE news SET title=?, summary=?, body=?, image=?, category=?, author=?, published_at=?, status=?, updated_at=datetime('now','localtime') WHERE id=?`)
    .run(title.trim(), str(summary, 500), str(body, 20000), image, str(category, 60), str(author, 80),
      str(published_at, 30), status === 'draft' ? 'draft' : 'published', id);
  res.json({ ok: true });
});
router.delete('/news/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM news WHERE id=?').get(+req.params.id);
  if (item) { safeUnlink(item.image); db.prepare('DELETE FROM news WHERE id=?').run(item.id); }
  res.json({ ok: true });
});

/* ---------------- Ceremonies ---------------- */
router.get('/ceremonies', (req, res) => {
  res.json({ items: db.prepare('SELECT * FROM ceremonies ORDER BY recurring DESC, id').all() });
});
router.post('/ceremonies', upload.single('image'), (req, res) => {
  const { title, description, type, date, time, location, recurring, status } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  const image = req.file ? '/uploads/' + req.file.filename : (req.body.image || '');
  db.prepare(`INSERT INTO ceremonies(title, description, type, date, time, location, recurring, image, status)
    VALUES(?,?,?,?,?,?,?,?,?)`)
    .run(title.trim(), str(description, 2000), str(type, 60), str(date, 30), str(time, 30), str(location, 120),
      toBool(recurring) ? 1 : 0, image, status === 'inactive' ? 'inactive' : 'active');
  res.json({ ok: true });
});
router.put('/ceremonies/:id', upload.single('image'), (req, res) => {
  const id = +req.params.id;
  const item = db.prepare('SELECT * FROM ceremonies WHERE id=?').get(id);
  if (!item) return res.status(404).json({ error: 'یافت نشد.' });
  const { title, description, type, date, time, location, recurring, status } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  let image = item.image;
  if (req.file) { safeUnlink(item.image); image = '/uploads/' + req.file.filename; }
  else if (req.body.image !== undefined) { image = req.body.image; }
  db.prepare(`UPDATE ceremonies SET title=?, description=?, type=?, date=?, time=?, location=?, recurring=?, image=?, status=? WHERE id=?`)
    .run(title.trim(), str(description, 2000), str(type, 60), str(date, 30), str(time, 30), str(location, 120),
      toBool(recurring) ? 1 : 0, image, status === 'inactive' ? 'inactive' : 'active', id);
  res.json({ ok: true });
});
router.delete('/ceremonies/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM ceremonies WHERE id=?').get(+req.params.id);
  if (item) { safeUnlink(item.image); db.prepare('DELETE FROM ceremonies WHERE id=?').run(item.id); }
  res.json({ ok: true });
});

/* ---------------- Gallery ---------------- */
router.get('/gallery', (req, res) => {
  res.json({ items: db.prepare('SELECT * FROM gallery ORDER BY sort_order, id DESC').all() });
});
router.post('/gallery', upload.single('file'), (req, res) => {
  const { title, description, type, video_url, sort_order } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  if (type === 'video') {
    if (!video_url || !video_url.trim()) return res.status(400).json({ error: 'آدرس ویدئو الزامی است.' });
    db.prepare('INSERT INTO gallery(title, description, type, video_url, sort_order) VALUES(?,?,?,?,?)')
      .run(title.trim(), str(description, 1000), 'video', str(video_url, 500), +sort_order || 0);
  } else {
    if (!req.file) return res.status(400).json({ error: 'انتخاب تصویر الزامی است.' });
    db.prepare('INSERT INTO gallery(title, description, type, file_path, sort_order) VALUES(?,?,?,?,?)')
      .run(title.trim(), str(description, 1000), 'image', '/uploads/' + req.file.filename, +sort_order || 0);
  }
  res.json({ ok: true });
});
router.put('/gallery/:id', upload.single('file'), (req, res) => {
  const id = +req.params.id;
  const item = db.prepare('SELECT * FROM gallery WHERE id=?').get(id);
  if (!item) return res.status(404).json({ error: 'یافت نشد.' });
  const { title, description, type, video_url, sort_order } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  let type2 = type || item.type;
  let file_path = item.file_path, video_url2 = item.video_url;
  if (type2 === 'video') {
    video_url2 = str(video_url, 500) || item.video_url;
    if (req.file) { safeUnlink(item.file_path); file_path = '/uploads/' + req.file.filename; }
  } else {
    if (req.file) { safeUnlink(item.file_path); file_path = '/uploads/' + req.file.filename; }
    video_url2 = '';
  }
  db.prepare('UPDATE gallery SET title=?, description=?, type=?, file_path=?, video_url=?, sort_order=? WHERE id=?')
    .run(title.trim(), str(description, 1000), type2, file_path, video_url2, +sort_order || 0, id);
  res.json({ ok: true });
});
router.delete('/gallery/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM gallery WHERE id=?').get(+req.params.id);
  if (item) { safeUnlink(item.file_path); db.prepare('DELETE FROM gallery WHERE id=?').run(item.id); }
  res.json({ ok: true });
});

/* ---------------- Donations ---------------- */
router.get('/donations', (req, res) => {
  res.json({ items: db.prepare('SELECT * FROM donations ORDER BY sort_order, id').all() });
});
router.post('/donations', upload.single('qr'), (req, res) => {
  const { title, description, account_info, payment_methods, sort_order, active } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  const qr = req.file ? '/uploads/' + req.file.filename : (req.body.qr || '');
  db.prepare('INSERT INTO donations(title, description, account_info, payment_methods, qr_image, active, sort_order) VALUES(?,?,?,?,?,?,?)')
    .run(title.trim(), str(description, 2000), str(account_info, 1000), str(payment_methods, 4000), qr, toBool(active) ? 1 : 0, +sort_order || 0);
  res.json({ ok: true });
});
router.put('/donations/:id', upload.single('qr'), (req, res) => {
  const id = +req.params.id;
  const item = db.prepare('SELECT * FROM donations WHERE id=?').get(id);
  if (!item) return res.status(404).json({ error: 'یافت نشد.' });
  const { title, description, account_info, payment_methods, sort_order, active } = req.body;
  if (!title || !title.trim()) return res.status(400).json({ error: 'عنوان الزامی است.' });
  let qr = item.qr_image;
  if (req.file) { safeUnlink(item.qr_image); qr = '/uploads/' + req.file.filename; }
  else if (req.body.qr !== undefined) { qr = req.body.qr; }
  db.prepare('UPDATE donations SET title=?, description=?, account_info=?, payment_methods=?, qr_image=?, active=?, sort_order=? WHERE id=?')
    .run(title.trim(), str(description, 2000), str(account_info, 1000), str(payment_methods, 4000), qr, toBool(active) ? 1 : 0, +sort_order || 0, id);
  res.json({ ok: true });
});
router.delete('/donations/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM donations WHERE id=?').get(+req.params.id);
  if (item) { safeUnlink(item.qr_image); db.prepare('DELETE FROM donations WHERE id=?').run(item.id); }
  res.json({ ok: true });
});

/* ---------------- Settings ---------------- */
router.get('/settings', (req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const o = {}; for (const r of rows) o[r.key] = r.value;
  res.json(o);
});
router.put('/settings', express.json(), (req, res) => {
  const body = req.body || {};
  db.exec('BEGIN');
  for (const [k, v] of Object.entries(body)) {
    if (typeof k === 'string' && k.length <= 60) setSetting(k, v);
  }
  db.exec('COMMIT');
  res.json({ ok: true });
});

/* ---------------- Contact messages ---------------- */
router.get('/contacts', (req, res) => {
  res.json({ items: db.prepare('SELECT * FROM contacts ORDER BY created_at DESC').all() });
});
router.put('/contacts/:id/read', express.json(), (req, res) => {
  db.prepare('UPDATE contacts SET read=? WHERE id=?').run(req.body.read ? 1 : 0, +req.params.id);
  res.json({ ok: true });
});
router.delete('/contacts/:id', (req, res) => {
  db.prepare('DELETE FROM contacts WHERE id=?').run(+req.params.id);
  res.json({ ok: true });
});

/* ---------------- Admins ---------------- */
router.get('/admins', (req, res) => {
  res.json({ items: db.prepare('SELECT id, username, full_name, created_at FROM admins ORDER BY id').all() });
});
router.post('/admins', express.json(), (req, res) => {
  const { username, full_name, password } = req.body || {};
  if (!username || !username.trim()) return res.status(400).json({ error: 'نام‌کاربری الزامی است.' });
  if (username.trim().length > 50 || /\s/.test(username.trim())) return res.status(400).json({ error: 'نام‌کاربری باید حداکثر ۵۰ کاراکتر و بدون فاصله باشد.' });
  if (!password || password.length < 6) return res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
  if (db.prepare('SELECT 1 FROM admins WHERE username=?').get(username.trim())) {
    return res.status(400).json({ error: 'این نام‌کاربری قبلاً ثبت شده است.' });
  }
  db.prepare('INSERT INTO admins(username, password_hash, full_name, must_change) VALUES(?,?,?,0)')
    .run(username.trim(), bcrypt.hashSync(password, 10), str(full_name, 100));
  res.json({ ok: true });
});
router.put('/admins/:id', express.json(), (req, res) => {
  const id = +req.params.id;
  const item = db.prepare('SELECT * FROM admins WHERE id=?').get(id);
  if (!item) return res.status(404).json({ error: 'یافت نشد.' });
  const myId = req.session ? req.session.adminId : req.adminId;
  if (id === 1 && myId !== 1) return res.status(403).json({ error: 'حساب مدیر اصلی فقط توسط خودش قابل تغییر است.' });
  const { username, full_name, password } = req.body || {};
  if (username !== undefined) {
    const uname = String(username).trim();
    if (!uname) return res.status(400).json({ error: 'نام‌کاربری نمی‌تواند خالی باشد.' });
    if (uname.length > 50 || /\s/.test(uname)) return res.status(400).json({ error: 'نام‌کاربری باید حداکثر ۵۰ کاراکتر و بدون فاصله باشد.' });
    const dup = db.prepare('SELECT 1 FROM admins WHERE username=? AND id<>?').get(uname, id);
    if (dup) return res.status(400).json({ error: 'این نام‌کاربری قبلاً ثبت شده است.' });
    if (uname !== item.username) db.prepare('UPDATE admins SET username=? WHERE id=?').run(uname, id);
  }
  if (password && password.length > 0) {
    if (password.length < 6) return res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
    db.prepare('UPDATE admins SET password_hash=?, must_change=0 WHERE id=?').run(bcrypt.hashSync(password, 10), id);
  }
  if (full_name !== undefined) db.prepare('UPDATE admins SET full_name=? WHERE id=?').run(str(full_name, 100), id);
  res.json({ ok: true });
});
router.delete('/admins/:id', (req, res) => {
  if (+req.params.id === 1) return res.status(400).json({ error: 'حساب مدیر اصلی قابل حذف نیست.' });
  if (+req.params.id === req.session.adminId) return res.status(400).json({ error: 'نمی‌توانید حساب خود را حذف کنید.' });
  db.prepare('DELETE FROM admins WHERE id=?').run(+req.params.id);
  res.json({ ok: true });
});

// JSON-friendly upload/query errors for the admin SPA
router.use((err, req, res, next) => {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    const messages = {
      LIMIT_FILE_SIZE: 'حجم فایل بیشتر از حد مجاز (۲۰ مگابایت) است.',
      LIMIT_UNEXPECTED_FILE: 'فایل ارسال‌شده با فیلد مورد انتظار همخوان نیست.'
    };
    return res.status(400).json({ error: messages[err.code] || 'خطا در آپلود فایل.' });
  }
  if (err.message && /پشتیبانی نمی‌شود|فرمت تصویر/.test(err.message)) {
    return res.status(400).json({ error: err.message });
  }
  return next(err);
});

module.exports = router;
