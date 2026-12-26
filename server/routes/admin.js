import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { db, getSettings, setSettings, hashPassword, randomToken, slugify, uniqueSlug, ROOT } from '../db.js';
import {
  requireAuth,
  requireCsrf,
  verifyCredentials,
  createSession,
  getSession,
  destroySession,
  parseCookies,
  sessionCookie,
  clearSessionCookie,
  rateLimit,
} from '../auth.js';
import { cleanText, oneLine, isEmail, isPhone, isISODate, isHttpOrLocalUrl } from '../validate.js';

const router = Router();

const UPLOAD_DIR = path.join(ROOT, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      cb(null, `${Date.now()}-${randomToken(4)}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIMES.includes(file.mimetype)) cb(null, true);
    else cb(new Error('فرمت فایل مجاز نیست. فقط تصویر (jpg, png, webp, gif, svg) قابل بارگذاری است.'));
  },
});

function uploadSingle(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'خطا در بارگذاری فایل' });
    next();
  });
}

function parsePagination(req) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
}

function paged(res, rows, total, page, limit) {
  res.json({ data: rows, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
}

// ---------- احراز هویت ----------
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

router.post('/login', loginLimiter, (req, res) => {
  const username = oneLine(req.body?.username, 64);
  const password = String(req.body?.password || '');
  const admin = verifyCredentials(username, password);
  if (!admin) {
    return res.status(401).json({ error: 'نام کاربری یا گذرواژه اشتباه است.' });
  }
  const { token, csrf, expiresAt } = createSession();
  res.setHeader('Set-Cookie', sessionCookie(token, expiresAt, req.secure));
  res.json({ ok: true, csrf, admin });
});

router.post('/logout', (req, res) => {
  const token = parseCookies(req).hj_session;
  destroySession(token);
  res.setHeader('Set-Cookie', clearSessionCookie());
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const token = parseCookies(req).hj_session;
  const session = getSession(token);
  if (!session) return res.status(401).json({ error: 'unauthorized' });
  const admin = db.prepare('SELECT id, username, display_name FROM admins LIMIT 1').get();
  res.json({ ok: true, csrf: session.csrf, admin });
});

// بقیه مسیرها نیازمند احراز هویت و CSRF هستند
router.use(requireAuth, requireCsrf);

// ---------- داشبورد ----------
router.get('/dashboard', (req, res) => {
  const count = (sql) => db.prepare(sql).get().c;
  const recentNews = db
    .prepare('SELECT id, title, slug, category, published_at, views FROM news ORDER BY published_at DESC, id DESC LIMIT 5')
    .all();
  const upcoming = db
    .prepare(
      `SELECT id, title, start_at, persian_date, is_featured FROM ceremonies
       WHERE start_at >= datetime('now', '-1 day') ORDER BY start_at ASC LIMIT 5`
    )
    .all();
  const unreadMessages = db
    .prepare('SELECT id, name, subject, created_at FROM messages WHERE is_read = 0 ORDER BY id DESC LIMIT 5')
    .all();
  res.json({
    stats: {
      news: count('SELECT COUNT(*) AS c FROM news'),
      ceremonies: count('SELECT COUNT(*) AS c FROM ceremonies'),
      gallery: count('SELECT COUNT(*) AS c FROM gallery'),
      messages: count('SELECT COUNT(*) AS c FROM messages'),
      unread: count('SELECT COUNT(*) AS c FROM messages WHERE is_read = 0'),
    },
    recentNews,
    upcoming,
    unreadMessages,
  });
});

// ---------- اخبار ----------
router.get('/news', (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const q = oneLine(req.query.q, 120);
  const where = q ? 'WHERE (title LIKE ? OR summary LIKE ?)' : '';
  const params = q ? [`%${q}%`, `%${q}%`] : [];
  const total = db.prepare(`SELECT COUNT(*) AS c FROM news ${where}`).get(...params).c;
  const rows = db
    .prepare(`SELECT id, title, slug, summary, category, image, published_at, views FROM news ${where} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  paged(res, rows, total, page, limit);
});

router.get('/news/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM news WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'خبر یافت نشد' });
  res.json(row);
});

router.post('/news', uploadSingle, (req, res) => {
  const title = oneLine(req.body?.title, 300);
  if (!title) return res.status(400).json({ error: 'عنوان خبر الزامی است.' });
  const summary = cleanText(req.body?.summary, 1000);
  const body = cleanText(req.body?.body, 20000);
  const category = oneLine(req.body?.category, 60) || 'اخبار';
  const publishedAt = isISODate(req.body?.published_at) ? req.body.published_at : new Date().toISOString().slice(0, 10);
  let image = oneLine(req.body?.image, 500);
  if (req.file) image = `/uploads/${req.file.filename}`;
  if (image && !isHttpOrLocalUrl(image)) return res.status(400).json({ error: 'آدرس تصویر معتبر نیست.' });
  const slug = uniqueSlug(slugify(title), 'news');
  const info = db
    .prepare('INSERT INTO news (title, slug, summary, body, category, image, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(title, slug, summary, body, category, image || null, publishedAt);
  res.status(201).json({ ok: true, id: info.lastInsertRowid, slug });
});

router.put('/news/:id', uploadSingle, (req, res) => {
  const existing = db.prepare('SELECT * FROM news WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'خبر یافت نشد' });
  const title = oneLine(req.body?.title, 300) || existing.title;
  const summary = req.body?.summary !== undefined ? cleanText(req.body.summary, 1000) : existing.summary;
  const body = req.body?.body !== undefined ? cleanText(req.body.body, 20000) : existing.body;
  const category = oneLine(req.body?.category, 60) || existing.category;
  const publishedAt = isISODate(req.body?.published_at) ? req.body.published_at : existing.published_at;
  let image = existing.image;
  if (req.file) image = `/uploads/${req.file.filename}`;
  else if (req.body?.image !== undefined) {
    image = oneLine(req.body.image, 500) || null;
    if (image && !isHttpOrLocalUrl(image)) return res.status(400).json({ error: 'آدرس تصویر معتبر نیست.' });
  }
  db.prepare(
    `UPDATE news SET title = ?, summary = ?, body = ?, category = ?, image = ?, published_at = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(title, summary, body, category, image, publishedAt, existing.id);
  res.json({ ok: true, id: existing.id });
});

router.delete('/news/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM news WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'خبر یافت نشد' });
  db.prepare('DELETE FROM news WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ---------- مراسم ----------
router.get('/ceremonies', (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const total = db.prepare('SELECT COUNT(*) AS c FROM ceremonies').get().c;
  const rows = db
    .prepare('SELECT * FROM ceremonies ORDER BY start_at ASC, id ASC LIMIT ? OFFSET ?')
    .all(limit, offset);
  paged(res, rows, total, page, limit);
});

router.get('/ceremonies/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM ceremonies WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'مراسم یافت نشد' });
  res.json(row);
});

router.post('/ceremonies', (req, res) => {
  const title = oneLine(req.body?.title, 300);
  if (!title) return res.status(400).json({ error: 'عنوان مراسم الزامی است.' });
  const type = oneLine(req.body?.type, 60) || 'مراسم';
  const description = cleanText(req.body?.description, 5000);
  const startAt = isISODate(req.body?.start_at) ? req.body.start_at : null;
  const persianDate = oneLine(req.body?.persian_date, 120);
  const timeNote = oneLine(req.body?.time_note, 120);
  const location = oneLine(req.body?.location, 200);
  const featured = req.body?.is_featured ? 1 : 0;
  const info = db
    .prepare(
      `INSERT INTO ceremonies (title, type, description, start_at, persian_date, time_note, location, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(title, type, description, startAt, persianDate, timeNote, location, featured);
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

router.put('/ceremonies/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM ceremonies WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'مراسم یافت نشد' });
  const title = oneLine(req.body?.title, 300) || existing.title;
  const type = oneLine(req.body?.type, 60) || existing.type;
  const description = req.body?.description !== undefined ? cleanText(req.body.description, 5000) : existing.description;
  const startAt = req.body?.start_at !== undefined ? (isISODate(req.body.start_at) ? req.body.start_at : null) : existing.start_at;
  const persianDate = req.body?.persian_date !== undefined ? oneLine(req.body.persian_date, 120) : existing.persian_date;
  const timeNote = req.body?.time_note !== undefined ? oneLine(req.body.time_note, 120) : existing.time_note;
  const location = req.body?.location !== undefined ? oneLine(req.body.location, 200) : existing.location;
  const featured = req.body?.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : existing.is_featured;
  db.prepare(
    `UPDATE ceremonies SET title = ?, type = ?, description = ?, start_at = ?, persian_date = ?, time_note = ?, location = ?, is_featured = ? WHERE id = ?`
  ).run(title, type, description, startAt, persianDate, timeNote, location, featured, existing.id);
  res.json({ ok: true, id: existing.id });
});

router.delete('/ceremonies/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM ceremonies WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'مراسم یافت نشد' });
  db.prepare('DELETE FROM ceremonies WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ---------- گالری ----------
router.get('/gallery', (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const total = db.prepare('SELECT COUNT(*) AS c FROM gallery').get().c;
  const rows = db.prepare('SELECT * FROM gallery ORDER BY id DESC LIMIT ? OFFSET ?').all(limit, offset);
  paged(res, rows, total, page, limit);
});

router.post('/gallery', uploadSingle, (req, res) => {
  const title = oneLine(req.body?.title, 300) || 'بدون عنوان';
  const type = req.body?.type === 'video' ? 'video' : 'image';
  const category = oneLine(req.body?.category, 60) || 'معماری';
  let src = oneLine(req.body?.src, 500);
  if (req.file) src = `/uploads/${req.file.filename}`;
  if (!src) return res.status(400).json({ error: 'تصویر یا آدرس فایل الزامی است.' });
  if (!isHttpOrLocalUrl(src)) return res.status(400).json({ error: 'آدرس فایل معتبر نیست.' });
  const thumb = oneLine(req.body?.thumb, 500) || null;
  const info = db
    .prepare('INSERT INTO gallery (title, type, category, src, thumb) VALUES (?, ?, ?, ?, ?)')
    .run(title, type, category, src, thumb);
  res.status(201).json({ ok: true, id: info.lastInsertRowid });
});

router.put('/gallery/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM gallery WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'مورد یافت نشد' });
  const title = oneLine(req.body?.title, 300) || existing.title;
  const type = req.body?.type === 'video' ? 'video' : existing.type;
  const category = oneLine(req.body?.category, 60) || existing.category;
  const src = oneLine(req.body?.src, 500) || existing.src;
  if (!isHttpOrLocalUrl(src)) return res.status(400).json({ error: 'آدرس فایل معتبر نیست.' });
  const thumb = req.body?.thumb !== undefined ? oneLine(req.body.thumb, 500) || null : existing.thumb;
  db.prepare('UPDATE gallery SET title = ?, type = ?, category = ?, src = ?, thumb = ? WHERE id = ?')
    .run(title, type, category, src, thumb, existing.id);
  res.json({ ok: true, id: existing.id });
});

router.delete('/gallery/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM gallery WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'مورد یافت نشد' });
  db.prepare('DELETE FROM gallery WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ---------- تنظیمات ----------
const SETTINGS_KEYS = [
  'site_name', 'site_tagline', 'announcement', 'hero_badge', 'hero_title', 'hero_subtitle',
  'stat_years_value', 'stat_years_label', 'stat_ceremonies_value', 'stat_ceremonies_label',
  'stat_programs_value', 'stat_programs_label', 'about_title', 'about_intro', 'about_history',
  'about_timeline', 'contact_phone', 'contact_mobile', 'contact_email', 'contact_address',
  'contact_hours', 'social_instagram', 'social_telegram', 'donation_name', 'donation_bank',
  'donation_card', 'donation_iban', 'donation_note', 'donation_amounts', 'nazr_types',
  'footer_text', 'meta_description',
];

router.get('/settings', (req, res) => {
  res.json(getSettings());
});

router.put('/settings', (req, res) => {
  const patch = {};
  for (const key of SETTINGS_KEYS) {
    if (req.body && req.body[key] !== undefined) {
      patch[key] = cleanText(req.body[key], 20000);
    }
  }
  if (patch.contact_email && patch.contact_email && !isEmail(patch.contact_email)) {
    return res.status(400).json({ error: 'ایمیل تماس معتبر نیست.' });
  }
  if (patch.about_timeline) {
    try {
      const parsed = JSON.parse(patch.about_timeline);
      if (!Array.isArray(parsed)) throw new Error('bad');
    } catch {
      return res.status(400).json({ error: 'خط زمانی باید یک آرایه JSON معتبر باشد.' });
    }
  }
  setSettings(patch);
  res.json({ ok: true, updated: Object.keys(patch) });
});

// ---------- پیام‌ها ----------
router.get('/messages', (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const total = db.prepare('SELECT COUNT(*) AS c FROM messages').get().c;
  const rows = db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT ? OFFSET ?').all(limit, offset);
  paged(res, rows, total, page, limit);
});

router.get('/messages/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'پیام یافت نشد' });
  db.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').run(row.id);
  res.json({ ...row, is_read: 1 });
});

router.delete('/messages/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'پیام یافت نشد' });
  db.prepare('DELETE FROM messages WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ---------- تغییر گذرواژه ----------
router.post('/change-password', (req, res) => {
  const current = String(req.body?.current_password || '');
  const next = String(req.body?.new_password || '');
  if (next.length < 8) return res.status(400).json({ error: 'گذرواژه جدید باید حداقل ۸ کاراکتر باشد.' });
  const admin = db.prepare('SELECT id, username, password_hash, salt FROM admins LIMIT 1').get();
  if (!admin) return res.status(404).json({ error: 'مدیر یافت نشد' });
  const hash = hashPassword(current, admin.salt);
  if (hash !== admin.password_hash) return res.status(401).json({ error: 'گذرواژه فعلی اشتباه است.' });
  const salt = randomToken(16);
  db.prepare('UPDATE admins SET password_hash = ?, salt = ? WHERE id = ?')
    .run(hashPassword(next, salt), salt, admin.id);
  res.json({ ok: true, message: 'گذرواژه با موفقیت تغییر کرد.' });
});

export default router;
