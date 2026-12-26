import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import publicApi from './routes/public.js';
import adminApi from './routes/admin.js';
import { ROOT } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(ROOT, 'uploads');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

// ---------- امنیت و هدرها ----------
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' https:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self' https:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  next();
});

app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ---------- فایل‌های ایستا ----------
app.use(
  '/assets',
  express.static(path.join(PUBLIC_DIR, 'assets'), {
    maxAge: '7d',
    immutable: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.woff2')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  })
);
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

// ---------- API ----------
app.use('/api/public', publicApi);
app.use('/api/admin', adminApi);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, name: 'حسینیه حضرت موسی‌بن‌جعفر (ع)', time: new Date().toISOString() });
});

// ---------- صفحات فرانت‌اند ----------
const PAGES = {
  '/': 'index.html',
  '/about': 'about.html',
  '/news': 'news.html',
  '/news/:slug': 'news-detail.html',
  '/ceremonies': 'ceremonies.html',
  '/gallery': 'gallery.html',
  '/donations': 'donations.html',
  '/contact': 'contact.html',
};

for (const [route, file] of Object.entries(PAGES)) {
  app.get(route, (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, file));
  });
}

// ---------- پنل مدیریت ----------
app.use('/admin', express.static(path.join(PUBLIC_DIR, 'admin'), { index: false }));
app.get('/admin', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin', 'index.html')));
app.get('/admin/*', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin', 'index.html')));

// ---------- 404 ----------
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'یافت نشد' });
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

// ---------- خطای سراسری ----------
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'خطای داخلی سرور' });
});

app.listen(PORT, HOST, () => {
  console.log(`حسینیه حضرت موسی‌بن‌جعفر (ع) — سرور روی http://${HOST}:${PORT} در حال اجرا است`);
});
