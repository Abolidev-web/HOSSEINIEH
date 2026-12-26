import { Router } from 'express';
import { db, getSettings } from '../db.js';
import { cleanText, oneLine, isEmail, isPhone } from '../validate.js';
import { rateLimit } from '../auth.js';

const router = Router();

const PUBLIC_SETTINGS_KEYS = [
  'site_name',
  'site_tagline',
  'announcement',
  'hero_badge',
  'hero_title',
  'hero_subtitle',
  'stat_years_value',
  'stat_years_label',
  'stat_ceremonies_value',
  'stat_ceremonies_label',
  'stat_programs_value',
  'stat_programs_label',
  'about_title',
  'about_intro',
  'about_history',
  'about_timeline',
  'contact_phone',
  'contact_mobile',
  'contact_email',
  'contact_address',
  'contact_hours',
  'social_instagram',
  'social_telegram',
  'donation_name',
  'donation_bank',
  'donation_card',
  'donation_iban',
  'donation_note',
  'donation_amounts',
  'nazr_types',
  'footer_text',
  'meta_description',
];

function publicSettings() {
  const all = getSettings();
  const out = {};
  for (const key of PUBLIC_SETTINGS_KEYS) out[key] = all[key] ?? '';
  return out;
}

function parsePagination(req) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
  return { page, limit, offset: (page - 1) * limit };
}

function paged(res, rows, total, page, limit) {
  res.json({ data: rows, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
}

// ---------- تنظیمات عمومی ----------
router.get('/settings', (req, res) => {
  res.json(publicSettings());
});

// ---------- اخبار ----------
router.get('/news', (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const q = oneLine(req.query.q, 120);
  const category = oneLine(req.query.category, 60);
  const where = [];
  const params = [];
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ? OR body LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM news ${whereSql}`).get(...params).c;
  const rows = db
    .prepare(
      `SELECT id, title, slug, summary, category, image, published_at, views
       FROM news ${whereSql} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);
  paged(res, rows, total, page, limit);
});

router.get('/news/:slug', (req, res) => {
  const row = db.prepare('SELECT * FROM news WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'خبر یافت نشد' });
  db.prepare('UPDATE news SET views = views + 1 WHERE id = ?').run(row.id);
  res.json({ ...row, views: row.views + 1 });
});

router.get('/news-categories', (req, res) => {
  const rows = db
    .prepare('SELECT DISTINCT category FROM news WHERE category IS NOT NULL AND category != "" ORDER BY category')
    .all();
  res.json(rows.map((r) => r.category));
});

// ---------- مراسم ----------
router.get('/ceremonies', (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const upcoming = req.query.upcoming === '1';
  const where = upcoming ? "WHERE start_at >= datetime('now', '-1 day')" : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM ceremonies ${where}`).get().c;
  const rows = db
    .prepare(
      `SELECT id, title, type, description, start_at, persian_date, time_note, location, is_featured
       FROM ceremonies ${where} ORDER BY start_at ASC, id ASC LIMIT ? OFFSET ?`
    )
    .all(limit, offset);
  paged(res, rows, total, page, limit);
});

router.get('/ceremonies/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM ceremonies WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'مراسم یافت نشد' });
  res.json(row);
});

// ---------- گالری ----------
router.get('/gallery', (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const type = oneLine(req.query.type, 20);
  const category = oneLine(req.query.category, 60);
  const where = [];
  const params = [];
  if (type === 'image' || type === 'video') {
    where.push('type = ?');
    params.push(type);
  }
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM gallery ${whereSql}`).get(...params).c;
  const rows = db
    .prepare(`SELECT id, title, type, category, src, thumb, created_at FROM gallery ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  paged(res, rows, total, page, limit);
});

router.get('/gallery-categories', (req, res) => {
  const rows = db
    .prepare('SELECT DISTINCT category FROM gallery WHERE category IS NOT NULL AND category != "" ORDER BY category')
    .all();
  res.json(rows.map((r) => r.category));
});

// ---------- فرم تماس ----------
const contactLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 5 });

router.post('/contact', contactLimiter, (req, res) => {
  const name = oneLine(req.body?.name, 120);
  const phone = oneLine(req.body?.phone, 30);
  const email = oneLine(req.body?.email, 120);
  const subject = oneLine(req.body?.subject, 200);
  const body = cleanText(req.body?.body, 5000);

  if (!name) return res.status(400).json({ error: 'نام را وارد کنید.' });
  if (!body) return res.status(400).json({ error: 'متن پیام را وارد کنید.' });
  if (email && !isEmail(email)) return res.status(400).json({ error: 'ایمیل معتبر نیست.' });
  if (phone && !isPhone(phone)) return res.status(400).json({ error: 'شماره تماس معتبر نیست.' });

  db.prepare('INSERT INTO messages (name, phone, email, subject, body) VALUES (?, ?, ?, ?, ?)')
    .run(name, phone || null, email || null, subject || null, body);

  res.status(201).json({ ok: true, message: 'پیام شما با موفقیت ثبت شد. از تماس شما سپاسگزاریم.' });
});

export default router;
