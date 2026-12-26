// Authentication: login / logout / change-password
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { normalizeLayoutInput } = require('../utils');
const { signAuthToken } = require('../middleware/auth');

// Authenticates with the exact credentials first; if that fails, retries with the
// Persian-keyboard-layout-reversed form (covers the "typed admin as شیپهد" accident).
function authenticate(username, password) {
  const u0 = String(username || '').trim();
  const p0 = String(password || '');
  const usernames = [...new Set([u0, u0.toLowerCase(), normalizeLayoutInput(u0), normalizeLayoutInput(u0).toLowerCase()])];
  const passwords = [...new Set([p0, normalizeLayoutInput(p0)])];
  for (const u of usernames) {
    if (!u) continue;
    const admin = db.prepare('SELECT * FROM admins WHERE username=?').get(u);
    if (!admin) continue;
    for (const p of passwords) {
      if (bcrypt.compareSync(p, admin.password_hash)) return admin;
    }
  }
  return null;
}

router.post('/api/auth/login', express.json(), (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'نام‌کاربری و رمز عبور الزامی است.' });
  const admin = authenticate(username, password);
  if (!admin) {
    return res.status(401).json({ error: 'نام‌کاربری یا رمز عبور اشتباه است.' });
  }
  req.session.adminId = admin.id;
  req.session.adminName = admin.full_name;
  req.session.mustChange = !!admin.must_change;
  res.json({
    ok: true,
    mustChange: !!admin.must_change,
    name: admin.full_name,
    redirect: admin.must_change ? '/admin?change=1' : '/admin',
    token: signAuthToken(admin.id)
  });
});

// Native form login (fallback when fetch is unavailable): redirects instead of JSON.
router.post('/api/auth/login-form', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.redirect('/admin/login?error=1');
  const admin = authenticate(username, password);
  if (!admin) {
    return res.redirect('/admin/login?error=1');
  }
  req.session.adminId = admin.id;
  req.session.adminName = admin.full_name;
  req.session.mustChange = !!admin.must_change;
  const target = admin.must_change ? '/admin?change=1' : '/admin';
  const sep = target.includes('?') ? '&' : '?';
  return res.redirect(target + sep + 't=' + signAuthToken(admin.id));
});

router.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.post('/api/auth/change-password', express.json(), (req, res) => {
  if (!req.session || !req.session.adminId) return res.status(401).json({ error: 'وارد نشده‌اید.' });
  const { current, next } = req.body || {};
  if (!next || next.length < 6) return res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
  const admin = db.prepare('SELECT * FROM admins WHERE id=?').get(req.session.adminId);
  if (!admin) return res.status(401).json({ error: 'حساب کاربری یافت نشد.' });
  const currentOk = admin.password_hash && (bcrypt.compareSync(current || '', admin.password_hash) || bcrypt.compareSync(normalizeLayoutInput(current || ''), admin.password_hash));
  if (admin.password_hash && !currentOk) {
    return res.status(400).json({ error: 'رمز عبور فعلی اشتباه است.' });
  }
  const hash = bcrypt.hashSync(next, 10);
  db.prepare('UPDATE admins SET password_hash=?, must_change=0 WHERE id=?').run(hash, admin.id);
  req.session.mustChange = false;
  res.json({ ok: true, message: 'رمز عبور با موفقیت تغییر یافت.' });
});

module.exports = router;
