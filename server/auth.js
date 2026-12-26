import crypto from 'node:crypto';
import { db, hashPassword, randomToken } from './db.js';

export const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 12);

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

export function createSession() {
  const token = randomToken(32);
  const csrf = randomToken(24);
  const expires = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, csrf, expires_at) VALUES (?, ?, ?)').run(token, csrf, expires);
  return { token, csrf, expiresAt: SESSION_TTL_HOURS * 3600 };
}

export function getSession(token) {
  if (!token) return null;
  const row = db.prepare('SELECT token, csrf, expires_at FROM sessions WHERE token = ?').get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return row;
}

export function destroySession(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function verifyCredentials(username, password) {
  const admin = db
    .prepare('SELECT id, username, password_hash, salt, display_name FROM admins WHERE username = ?')
    .get(String(username || '').trim().slice(0, 64));
  if (!admin) return null;
  const hash = hashPassword(String(password || ''), admin.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(admin.password_hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { id: admin.id, username: admin.username, display_name: admin.display_name || admin.username };
}

export function sessionCookie(token, maxAgeSec, secure = false) {
  const parts = [
    `hj_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie() {
  return 'hj_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}

export function requireAuth(req, res, next) {
  const token = parseCookies(req).hj_session;
  const session = getSession(token);
  if (!session) return res.status(401).json({ error: 'unauthorized' });
  req.session = session;
  next();
}

export function requireCsrf(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const session = req.session;
  if (!session) return res.status(401).json({ error: 'unauthorized' });
  const header = req.headers['x-csrf-token'];
  if (!header || header !== session.csrf) return res.status(403).json({ error: 'csrf' });
  const origin = req.headers.origin;
  if (origin) {
    try {
      const o = new URL(origin);
      if (o.host !== req.headers.host) return res.status(403).json({ error: 'csrf' });
    } catch {
      return res.status(403).json({ error: 'csrf' });
    }
  }
  next();
}

export function rateLimit({
  windowMs = 60 * 1000,
  max = 5,
  keyFn = (req) => req.ip,
  message = 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
}) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k);
  }, windowMs);
  timer.unref?.();
  return (req, res, next) => {
    const key = String(keyFn(req));
    const now = Date.now();
    let rec = hits.get(key);
    if (!rec || rec.resetAt < now) {
      rec = { count: 0, resetAt: now + windowMs };
      hits.set(key, rec);
    }
    rec.count += 1;
    if (rec.count > max) {
      return res.status(429).json({
        error: message,
        retryAfter: Math.ceil((rec.resetAt - now) / 1000),
      });
    }
    next();
  };
}
