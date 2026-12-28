// Main server for حسینیه حضرت موسی بن جعفر (ع)
const express = require('express');
const session = require('express-session');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const { render, renderError } = require('./render');
const publicRoutes = require('./routes/public');
const apiRoutes = require('./routes/api');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const { requirePageAuth } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'hosseinieh-secret-change-in-production';

if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
  console.warn('[WARN] SESSION_SECRET is not set in production. Set a strong random value via environment.');
}
app.set('trust proxy', 1);
app.use(compression()); // gzip responses: much smaller HTML/CSS/JS over the wire

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Panel pages must never be served from cache (stale JS would bounce the admin to login)
app.use((req, res, next) => {
  if (req.path.startsWith('/admin')) res.setHeader('Cache-Control', 'no-store');
  next();
});

// Template engine (we use a custom render() for layout support)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

// Sessions
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 12
  }
}));
// The live preview embeds this site in a cross-origin frame: browsers withhold
// SameSite=Lax cookies there, which would bounce the admin back to the login page.
// Over HTTPS use SameSite=None+Secure; plain HTTP keeps the Lax fallback.
app.use((req, res, next) => {
  if (req.session && req.session.cookie) {
    const proto = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const isHttps = req.secure || proto === 'https';
    if (isHttps) {
      req.session.cookie.secure = true;
      req.session.cookie.sameSite = 'none';
    }
  }
  next();
});

// Body parsers
app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

// Static assets
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '7d', etag: true }));

// The phone panel reads the current content snapshot from the same origin,
// so entering the panel never depends on the (rate-limited) GitHub API.
app.get('/site-content.json', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'site-content.json'), { headers: { 'Cache-Control': 'no-cache' } });
});

// 404 helper for use inside routes
app.use((req, res, next) => {
  res.notFound = (msg = 'صفحه مورد نظر یافت نشد.') => renderError(res, 404, msg);
  next();
});

// Public pages & APIs
app.use('/', publicRoutes);
app.use('/', apiRoutes);
app.use('/', authRoutes);
app.use('/api/admin', adminRoutes);

// Admin login (public)
app.get('/admin/login', (req, res) => {
  if (req.session && req.session.adminId) return res.redirect('/admin');
  render(res, 'admin/login', { activeNav: '', loginError: !!req.query.error }, 'admin/layout');
});

// Admin dashboard (protected SPA shell)
app.get(['/admin', '/admin/*'], requirePageAuth, (req, res) => {
  render(res, 'admin/dashboard', {
    activeNav: '',
    adminName: req.session.adminName,
    mustChange: !!req.session.mustChange
  }, 'admin/layout');
});

// 404
app.use((req, res) => {
  renderError(res, 404, 'صفحه مورد نظر یافت نشد.');
});

// 500
app.use((err, req, res, next) => {
  console.error('[ERROR]', err && err.stack ? err.stack : err);
  if (res.headersSent) return next(err);
  renderError(res, 500, 'خطای داخلی سرور رخ داده است. لطفاً دقایقی دیگر تلاش کنید.');
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  حسینیه حضرت موسی بن جعفر (ع) — سایت فعال شد`);
  console.log(`  آدرس: http://localhost:${PORT}`);
  console.log(`  پنل مدیریت: http://localhost:${PORT}/admin\n`);
});
