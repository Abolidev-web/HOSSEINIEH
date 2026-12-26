// Session-based authentication middleware (+ bearer-token fallback for embeds
// that drop cookies, e.g. the live-preview iframe or in-app webviews).
const crypto = require('crypto');
const { db } = require('../db');

const SECRET = process.env.SESSION_SECRET || 'hosseinieh-secret-change-in-production';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function signAuthToken(adminId) {
  const payload = Buffer.from(JSON.stringify({ id: adminId, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifyAuthToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const expected = crypto.createHmac('sha256', SECRET).update(parts[0]).digest('base64url');
    const a = Buffer.from(parts[1]);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!data.id || !data.exp || Date.now() > data.exp) return null;
    return data;
  } catch (e) {
    return null;
  }
}

function requireAuth(req, res, next) {
  if (req.session && req.session.adminId) return next();
  const header = req.headers.authorization || '';
  const bearerToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  // The preview proxy strips Authorization headers, so also accept a custom header / query param.
  const candidate = bearerToken || req.headers['x-admin-token'] || (req.query && req.query.t) || '';
  if (candidate) {
    const verified = verifyAuthToken(candidate);
    if (verified) {
      const admin = db.prepare('SELECT * FROM admins WHERE id=?').get(verified.id);
      if (admin) {
        if (req.session) {
          req.session.adminId = admin.id;
          req.session.adminName = admin.full_name;
          req.session.mustChange = !!admin.must_change;
        }
        req.adminId = admin.id;
        return next();
      }
    }
  }
  return res.status(401).json({ error: 'دسترسی غیرمجاز است. لطفاً وارد شوید.' });
}

// The dashboard shell is always rendered; its JS verifies the session/token via
// /api/admin/me and redirects to /admin/login when unauthenticated. This keeps
// login working in embeds that drop cookies (preview iframe, in-app browsers).
function requirePageAuth(req, res, next) {
  return next();
}

module.exports = { requireAuth, requirePageAuth, signAuthToken, verifyAuthToken };
