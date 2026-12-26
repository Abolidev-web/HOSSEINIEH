// Public, server-rendered pages (SEO-friendly)
const express = require('express');
const router = express.Router();
const { db, getSetting } = require('../db');
const { render } = require('../render');

// Helper: format date for cards
function fmt(dateStr) {
  if (!dateStr) return '';
  return dateStr.replace('T', ' ').slice(0, 16);
}

function baseUrl(req) {
  const configured = (getSetting('site_url', '') || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return `${req.protocol}://${req.get('host')}`;
}

// Dynamic robots.txt (keeps /api and /admin out of search results)
router.get('/robots.txt', (req, res) => {
  const base = baseUrl(req);
  res.type('text/plain').send([
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    'Disallow: /api/',
    `Sitemap: ${base}/sitemap.xml`,
    ''
  ].join('\n'));
});

// Dynamic sitemap from real database content
router.get('/sitemap.xml', (req, res) => {
  const base = baseUrl(req);
  const staticPages = ['/', '/about', '/news', '/ceremonies', '/gallery', '/donations', '/contact'];
  const urls = staticPages.map(p => ({ loc: base + p, lastmod: '' }));
  try {
    const rows = db.prepare("SELECT slug, published_at, updated_at FROM news WHERE status='published' ORDER BY published_at DESC").all();
    rows.forEach(r => {
      if (!r.slug) return;
      urls.push({ loc: `${base}/news/${encodeURIComponent(r.slug)}`, lastmod: (r.updated_at || r.published_at || '').slice(0, 10) });
    });
  } catch (e) { /* sitemap still lists static pages */ }
  const body = urls.map(u =>
    `  <url>\n    <loc>${u.loc.replace(/&/g, '&amp;')}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''}\n  </url>`
  ).join('\n');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
});

// Home
router.get('/', (req, res) => {
  const news = db.prepare(
    "SELECT id,slug,title,summary,image,category,published_at FROM news WHERE status='published' ORDER BY published_at DESC LIMIT 3"
  ).all();
  const ceremonies = db.prepare(
    "SELECT id,title,type,date,time,location FROM ceremonies WHERE status='active' ORDER BY recurring DESC, id LIMIT 4"
  ).all();
  const gallery = db.prepare(
    "SELECT id,title,file_path,type FROM gallery ORDER BY sort_order, id DESC LIMIT 6"
  ).all();
  res.locals.fmt = fmt;
  render(res, 'home', { news, ceremonies, gallery, activeNav: 'home' });
});

// About
router.get('/about', (req, res) => {
  render(res, 'about', { activeNav: 'about' });
});

// News list (with search)
router.get('/news', (req, res) => {
  const q = (req.query.q || '').trim();
  let rows;
  if (q) {
    rows = db.prepare(
      "SELECT id,slug,title,summary,image,category,published_at FROM news WHERE status='published' AND (title LIKE ? OR summary LIKE ? OR body LIKE ?) ORDER BY published_at DESC"
    ).all('%' + q + '%', '%' + q + '%', '%' + q + '%');
  } else {
    rows = db.prepare(
      "SELECT id,slug,title,summary,image,category,published_at FROM news WHERE status='published' ORDER BY published_at DESC"
    ).all();
  }
  render(res, 'news', { news: rows, q, activeNav: 'news' });
});

// News detail
router.get('/news/:slug', (req, res) => {
  const item = db.prepare("SELECT * FROM news WHERE slug=? AND status='published'").get(req.params.slug);
  if (!item) return res.notFound('خبر مورد نظر یافت نشد.');
  db.prepare('UPDATE news SET views = views + 1 WHERE id=?').run(item.id);
  const related = db.prepare(
    "SELECT id,slug,title,image,category FROM news WHERE status='published' AND id!=? ORDER BY published_at DESC LIMIT 3"
  ).all(item.id);
  render(res, 'news-detail', { item, related, activeNav: 'news', title: item.title, description: item.summary || '' });
});

// Ceremonies
router.get('/ceremonies', (req, res) => {
  const type = (req.query.type || '').trim();
  let rows;
  if (type) {
    rows = db.prepare("SELECT * FROM ceremonies WHERE status='active' AND type=? ORDER BY recurring DESC, id").all(type);
  } else {
    rows = db.prepare("SELECT * FROM ceremonies WHERE status='active' ORDER BY recurring DESC, id").all();
  }
  const types = db.prepare("SELECT DISTINCT type FROM ceremonies WHERE status='active' ORDER BY type").all().map(r => r.type);
  render(res, 'ceremonies', { ceremonies: rows, types, activeType: type, activeNav: 'ceremonies' });
});

// Gallery
router.get('/gallery', (req, res) => {
  const type = (req.query.type || '').trim();
  let rows;
  if (type) {
    rows = db.prepare("SELECT * FROM gallery WHERE type=? ORDER BY sort_order, id DESC").all(type);
  } else {
    rows = db.prepare("SELECT * FROM gallery ORDER BY sort_order, id DESC").all();
  }
  render(res, 'gallery', { gallery: rows, activeType: type, activeNav: 'gallery' });
});

// Donations
router.get('/donations', (req, res) => {
  const rows = db.prepare("SELECT * FROM donations WHERE active=1 ORDER BY sort_order, id").all();
  render(res, 'donations', { donations: rows, activeNav: 'donations' });
});

// Contact
router.get('/contact', (req, res) => {
  render(res, 'contact', { activeNav: 'contact' });
});

module.exports = router;
