'use strict';
/**
 * سایت حسینیه — سرور بدون وابستگی (فقط Node.js نسخه ۱۸ به بالا)
 * اجرای محلی:  npm start
 * روی هاست: PORT و RUBIKA_BOT_TOKEN را در متغیرهای محیطی سرور بگذارید.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

// --- خواندن .env (اگر وجود داشته باشد) بدون نیاز به پکیج اضافی ---
(function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/);
      if (!m) continue;
      const key = m[1];
      if (process.env[key] !== undefined) continue;
      let val = (m[2] || '').trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
      process.env[key] = val;
    }
  } catch (_) {}
})();

const store = require('./lib/store');
const { RubikaBot } = require('./lib/rubika');
const { notifyProject, retryPending } = require('./lib/notify');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const publicDir = path.join(__dirname, 'public');
const bot = new RubikaBot();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('بدنه درخواست بزرگ است')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function normalizeDigits(s) {
  if (s === undefined || s === null) return '';
  return String(s)
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim();
}

const CATEGORIES = ['ساختمانی', 'تعمیر و نگهداری', 'فرهنگی و مذهبی', 'تجهیزات', 'خدماتی', 'هیئت و مراسم', 'سایر'];

function validateProject(input) {
  const errors = {};
  const data = {
    title: String(input.title || '').trim().slice(0, 120),
    submitterName: String(input.submitterName || '').trim().slice(0, 80),
    mobile: normalizeDigits(input.mobile).replace(/[\s-]/g, ''),
    category: String(input.category || '').trim().slice(0, 60),
    city: String(input.city || '').trim().slice(0, 80),
    budget: String(input.budget || '').trim().slice(0, 80),
    startDate: String(input.startDate || '').trim().slice(0, 40),
    description: String(input.description || '').trim().slice(0, 2000),
  };
  if (data.title.length < 3) errors.title = 'عنوان پروژه را کامل بنویسید.';
  if (data.submitterName.length < 2) errors.submitterName = 'نام ثبت‌کننده را بنویسید.';
  if (!/^09\d{9}$/.test(data.mobile)) errors.mobile = 'شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد.';
  if (data.category && !CATEGORIES.includes(data.category)) errors.category = 'دسته پروژه معتبر نیست.';
  if (data.description.length < 10) errors.description = 'توضیحات پروژه را کامل‌تر بنویسید (حداقل ۱۰ حرف).';
  return { data, errors };
}

function makeCode() {
  const n = store.loadProjects().length + 1;
  return `HOS-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`;
}

// محدودیت ساده ضد اسپم: هر IP حداکثر ۱۰ ثبت در دقیقه
const rateMap = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const arr = (rateMap.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  rateMap.set(ip, arr);
  return arr.length > 10;
}

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, rubika: bot.status() });
  }

  if (req.method === 'GET' && pathname === '/api/projects') {
    const projects = store.loadProjects().map((p) => ({
      id: p.id, code: p.code, title: p.title, category: p.category, city: p.city,
      budget: p.budget, startDate: p.startDate, description: p.description,
      createdAt: p.createdAt,
    }));
    return sendJson(res, 200, { projects });
  }

  if (req.method === 'POST' && pathname === '/api/projects') {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || '';
    if (rateLimited(ip)) return sendJson(res, 429, { error: 'تعداد ثبت‌ها زیاد است؛ کمی صبر کنید و دوباره تلاش کنید.' });
    let input;
    try { input = JSON.parse((await readBody(req)) || '{}'); }
    catch (_) { return sendJson(res, 400, { error: 'اطلاعات ارسالی معتبر نیست.' }); }

    const { data, errors } = validateProject(input);
    if (Object.keys(errors).length) return sendJson(res, 400, { error: Object.values(errors)[0], errors });

    const project = {
      id: crypto.randomUUID(),
      code: makeCode(),
      ...data,
      createdAt: new Date().toISOString(),
      notified: false,
      notifiedAt: null,
      notifyError: '',
      notifyAttempts: 0,
    };
    store.addProject(project);

    // ارسال اطلاع به مدیر در روبیکا (اگر خطا داد، پروژه ذخیره می‌ماند و بعداً خودکار دوباره تلاش می‌شود)
    let notification = 'queued';
    try {
      const result = await notifyProject(bot, project);
      notification = result.sent ? 'sent' : result.reason;
    } catch (_) { notification = 'queued'; }

    const fresh = store.loadProjects().find((p) => p.id === project.id) || project;
    return sendJson(res, 201, {
      ok: true,
      project: fresh,
      notification,
      message: notification === 'sent'
        ? 'پروژه با موفقیت ثبت شد و اطلاع آن به مدیریت در روبیکا ارسال گردید.'
        : 'پروژه با موفقیت ثبت شد. اطلاع‌رسانی به مدیریت در صف ارسال قرار گرفت.',
    });
  }

  if (req.method === 'GET' && pathname === '/api/rubika/status') {
    // وضعیت بات را تازه بررسی کن (getMe)؛ توکن هرگز برگردانده نمی‌شود.
    await bot.getMe(true).catch(() => null);
    return sendJson(res, 200, { ok: true, ...bot.status() });
  }

  if (req.method === 'POST' && pathname === '/api/rubika/discover') {
    const result = await bot.pollOnce();
    await retryPending(bot).catch(() => {});
    return sendJson(res, 200, { ok: true, ...result, ...bot.status() });
  }

  if (req.method === 'POST' && pathname === '/api/rubika/test') {
    if (!bot.configured) return sendJson(res, 400, { error: 'توکن بات روبیکا روی سرور تنظیم نشده است.' });
    if (!bot.adminChatId) return sendJson(res, 400, { error: 'chat_id مدیر هنوز مشخص نیست. در روبیکا بات را باز کنید و /start بفرستید، بعد دوباره تلاش کنید.' });
    try {
      await bot.sendToAdmin('✅ پیام تست: اتصال سایت حسینیه به بات روبیکا برقرار است. از این بعد اطلاع پروژه‌ها همین‌جا می‌آید.');
      return sendJson(res, 200, { ok: true, message: 'پیام تست به روبیکای مدیر ارسال شد.' });
    } catch (err) {
      return sendJson(res, 502, { error: `ارسال پیام ناموفق بود: ${err.message}` });
    }
  }

  if (req.method === 'POST' && pathname === '/api/rubika/webhook') {
    try {
      const payload = JSON.parse((await readBody(req)) || '{}');
      await bot.handleWebhook(payload);
    } catch (_) {}
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'یافت نشد' });
}

function serveStatic(req, res, pathname) {
  const clean = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(publicDir, path.normalize(clean));
  if (!filePath.startsWith(publicDir)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(filePath, (err, content) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('یافت نشد'); }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end('Method Not Allowed'); }
    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: 'خطای داخلی سرور' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`سایت حسینیه روی http://${HOST}:${PORT} اجرا شد`);
  if (bot.configured) {
    bot.getMe(true).then((me) => {
      if (me) console.log(`[rubika] بات متصل شد: ${me.name || ''} ${me.username ? '@' + me.username : ''}`.trim());
    });
    bot.startPolling(() => retryPending(bot));
  } else {
    console.warn('[rubika] توکن تنظیم نشده است؛ اطلاع‌رسانی روبیکا غیرفعال است. RUBIKA_BOT_TOKEN را در .env یا متغیرهای محیطی سرور بگذارید.');
  }
});
