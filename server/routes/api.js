// Public JSON API (used by AJAX / progressive enhancement)
const express = require('express');
const router = express.Router();
const { db } = require('../db');

// Public settings subset
router.get('/api/site', (req, res) => {
  const s = db.prepare('SELECT key,value FROM settings').all();
  const o = {};
  for (const r of s) o[r.key] = r.value;
  res.json({
    site_name: o.site_name, location: o.location, founding_year: o.founding_year,
    contact_phone: o.contact_phone, contact_eitaa: o.contact_eitaa, contact_rubika: o.contact_rubika,
    contact_address: o.contact_address, contact_map_url: o.contact_map_url
  });
});

// News list (ajax)
router.get('/api/news', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 6, 50);
  const offset = parseInt(req.query.offset) || 0;
  const q = (req.query.q || '').trim();
  let rows, count;
  if (q) {
    rows = db.prepare("SELECT id,slug,title,summary,image,category,published_at FROM news WHERE status='published' AND (title LIKE ? OR summary LIKE ? OR body LIKE ?) ORDER BY published_at DESC LIMIT ? OFFSET ?")
      .all('%' + q + '%', '%' + q + '%', '%' + q + '%', limit, offset);
    count = db.prepare("SELECT COUNT(*) c FROM news WHERE status='published' AND (title LIKE ? OR summary LIKE ? OR body LIKE ?)")
      .get('%' + q + '%', '%' + q + '%', '%' + q + '%').c;
  } else {
    rows = db.prepare("SELECT id,slug,title,summary,image,category,published_at FROM news WHERE status='published' ORDER BY published_at DESC LIMIT ? OFFSET ?")
      .all(limit, offset);
    count = db.prepare("SELECT COUNT(*) c FROM news WHERE status='published'").get().c;
  }
  res.json({ items: rows, total: count, hasMore: offset + rows.length < count });
});

// Ceremonies
router.get('/api/ceremonies', (req, res) => {
  const rows = db.prepare("SELECT * FROM ceremonies WHERE status='active' ORDER BY recurring DESC, id").all();
  res.json({ items: rows });
});

// Gallery
router.get('/api/gallery', (req, res) => {
  const type = (req.query.type || '').trim();
  const rows = type
    ? db.prepare('SELECT * FROM gallery WHERE type=? ORDER BY sort_order, id DESC').all(type)
    : db.prepare('SELECT * FROM gallery ORDER BY sort_order, id DESC').all();
  res.json({ items: rows });
});

// Donations
router.get('/api/donations', (req, res) => {
  const rows = db.prepare('SELECT * FROM donations WHERE active=1 ORDER BY sort_order, id').all();
  res.json({ items: rows });
});

// Contact form submission
router.post('/api/contact', express.json(), (req, res) => {
  const { name, phone, email, subject, message } = req.body || {};
  if (!name || !name.trim() || !message || !message.trim()) {
    return res.status(400).json({ error: 'نام و متن پیام الزامی است.' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'فرمت ایمیل نامعتبر است.' });
  }
  db.prepare('INSERT INTO contacts(name, phone, email, subject, message) VALUES(?,?,?,?,?)')
    .run(name.trim().slice(0, 120), (phone || '').toString().slice(0, 40),
      (email || '').toString().slice(0, 120), (subject || '').toString().slice(0, 160),
      message.trim().slice(0, 4000));
  res.json({ ok: true, message: 'پیام شما با موفقیت ارسال شد. با تشکر از همراهی شما.' });
});

module.exports = router;
