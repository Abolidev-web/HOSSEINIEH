/**
 * Database layer for حسینیه حضرت موسی بن جعفر (ع)
 * Uses Node.js built-in `node:sqlite` (real SQLite file, no native build needed).
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'hosseinieh.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

/* ----------------------------- Schema ----------------------------- */
function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS admins (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name     TEXT,
      must_change   INTEGER DEFAULT 1,
      created_at    TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS news (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      slug         TEXT UNIQUE,
      title        TEXT NOT NULL,
      summary      TEXT,
      body         TEXT,
      image        TEXT,
      category     TEXT DEFAULT 'عمومی',
      author       TEXT DEFAULT 'مدیریت حسینیه',
      published_at TEXT,
      status       TEXT DEFAULT 'published',
      views        INTEGER DEFAULT 0,
      created_at   TEXT DEFAULT (datetime('now','localtime')),
      updated_at   TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS ceremonies (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      description TEXT,
      type        TEXT DEFAULT 'عزاداری',
      date        TEXT,
      time        TEXT,
      location    TEXT,
      recurring   INTEGER DEFAULT 0,
      image       TEXT,
      status      TEXT DEFAULT 'active',
      created_at  TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS gallery (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      description TEXT,
      type        TEXT DEFAULT 'image',
      file_path   TEXT,
      video_url   TEXT,
      sort_order  INTEGER DEFAULT 0,
      created_at  TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS donations (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      title          TEXT NOT NULL,
      description    TEXT,
      account_info   TEXT,
      payment_methods TEXT,
      qr_image       TEXT,
      active         INTEGER DEFAULT 1,
      sort_order     INTEGER DEFAULT 0,
      created_at     TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      name      TEXT NOT NULL,
      phone     TEXT,
      email     TEXT,
      subject   TEXT,
      message   TEXT NOT NULL,
      read      INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_news_status ON news(status);
    CREATE INDEX IF NOT EXISTS idx_news_published ON news(published_at);
    CREATE INDEX IF NOT EXISTS idx_ceremonies_status ON ceremonies(status);
    CREATE INDEX IF NOT EXISTS idx_gallery_type ON gallery(type);
  `);
  // Rubika was removed from the site; purge any legacy setting row.
  db.prepare("DELETE FROM settings WHERE key = 'contact_rubika'").run();
}

/* --------------------------- Settings helpers --------------------------- */
function getSetting(key, def = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : def;
}
function setSetting(key, value) {
  db.prepare(`INSERT INTO settings(key, value) VALUES(?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, value == null ? '' : String(value));
}
function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const o = {};
  for (const r of rows) o[r.key] = r.value;
  return o;
}

/* ------------------------------ Utilities ------------------------------ */
function slugify(input, fallback) {
  const s = String(input || '').trim().toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return s || fallback || ('item-' + Date.now());
}

/* ------------------------------- Seed ------------------------------- */
function seed() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM settings').get().c;
  if (count > 0) return;

  const settings = {
    site_name: 'حسینیه حضرت موسی بن جعفر (ع)',
    site_name_en: 'Hosseinieh Hazrat Musa ibn Jaafar (AS)',
    founding_year: '۱۳۲۰',
    location: 'سادات سیوجان',
    motto: 'خادمان اهل‌بیت علیهم‌السلام',
    hero_title: 'حسینیه حضرت موسی بن جعفر (ع)',
    hero_subtitle: 'پایگاهی برای عبادت، عزاداری و خدمت به اهل‌بیت علیهم‌السلام در سادات سیوجان از سال ۱۳۲۰',
    hero_cta_primary: 'مراسم پیش‌رو',
    hero_cta_secondary: 'درباره ما',
    about_intro: 'حسینیه حضرت موسی بن جعفر (ع) از سال ۱۳۲۰ هجری شمسی در سادات سیوجان، میعادگاه دوستداران اهل‌بیت علیهم‌السلام برای برگزاری آیین‌های مذهبی، عزاداری‌ها و برنامه‌های فرهنگی است.',
    about_history: 'حسینیهٔ حضرت موسی بن جعفر (ع) در سال ۱۳۲۰ هجری شمسی به همت خیران و اهالی متدین روستای سادات سیوجان بنیان نهاده شد؛ روستایی در مسیر بیرجند–خوسف که بیشتر مردمش از سادات موسوی، از نسل امام موسی کاظم (ع)، هستند.\n\nاین حسینیه از همان سال‌های نخست، خانهٔ عزاداری سیدالشهدا (ع) و برپایی آیین‌های دینی روستا بوده و با همت نسل‌های پی‌درپی اهالی تا امروز پابرجا مانده است؛ میزبان مراسمات عزاداری و جشن.',
    about_mission: 'ترویج فرهنگ اهل‌بیت علیهم‌السلام، گسترش معارف دینی، خدمت به زائران و نیازمندان، و پاسداشت آیین‌های عزاداری حسینی با رویکردی نوین و در عین حال سنتی.',
    about_values: '[' +
      JSON.stringify({ icon: 'mosque', title: 'عبادت و معنویت', text: 'تقویت پیوند با خداوند متعال از طریق نماز، دعا و قرآن.' }) + ',' +
      JSON.stringify({ icon: 'heart', title: 'خدمت‌رسانی', text: 'خدمت بی‌منت به زائران و نیازمندان جامعه.' }) + ',' +
      JSON.stringify({ icon: 'book', title: 'آموزه‌های دینی', text: 'ترویج معارف اهل‌بیت علیهم‌السلام در میان نسل جوان.' }) + ',' +
      JSON.stringify({ icon: 'users', title: 'همبستگی', text: 'گردهم‌آوردن اهالی منطقه در کانون وحدت و برادری.' }) +
      ']',
    contact_address: 'روستای سادات سیوجان خیابان جمهوری جنب مسجد جامع',
    contact_phone: '09155624955',
    contact_eitaa: 'https://eitaa.com/joinchat/2772566496C4211481790',
    contact_map_url: 'https://www.google.com/maps?q=32.87111,58.96444&z=16',
    contact_map_embed: 'https://www.google.com/maps?q=32.87111,58.96444&z=16&output=embed',
    donation_intro: 'مشارکت‌های خیران و عزاداران، چراغ این حسینیه را روشن نگه می‌دارد. نذورات و کمک‌های شما صرف امور عمرانی، خدمات‌رسانی و برنامه‌های فرهنگی می‌شود.',
    footer_about: 'حسینیه حضرت موسی بن جعفر (ع)، میعادگاه دوستداران اهل‌بیت علیهم‌السلام در سادات سیوجان از سال ۱۳۲۰.',
    seo_title: 'حسینیه حضرت موسی بن جعفر (ع) | سادات سیوجان',
    seo_description: 'وب‌سایت رسمی حسینیه حضرت موسی بن جعفر (ع) در سادات سیوجان؛ اخبار، مراسم مذهبی، گالری و نذورات.',
    seo_keywords: 'حسینیه, موسی بن جعفر, سادات سیوجان, عزاداری, مراسم مذهبی, هیئت'
  };

  // Content managed by the phone panel on GitHub Pages lives in
  // site-content.json (repo root) and overrides the built-in defaults.
  let siteContent = null;
  try {
    const contentPath = path.join(__dirname, '..', 'site-content.json');
    if (fs.existsSync(contentPath)) siteContent = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  } catch (e) { siteContent = null; }
  if (siteContent && siteContent.settings) Object.assign(settings, siteContent.settings);

  const ins = db.prepare('INSERT INTO settings(key, value) VALUES(?, ?)');
  db.exec('BEGIN');
  for (const [k, v] of Object.entries(settings)) ins.run(k, v);
  db.exec('COMMIT');

  // Default admin (must change password on first login)
  // Initial admin password: ADMIN_PASSWORD env (hosting dashboards) or the
  // local default, which must be changed on first login.
  const initialPassword = process.env.ADMIN_PASSWORD || 'admin12345';
  const hash = bcrypt.hashSync(initialPassword, 10);
  db.prepare('INSERT INTO admins(username, password_hash, full_name, must_change) VALUES(?, ?, ?, ?)')
    .run('admin', hash, 'مدیر حسینیه', process.env.ADMIN_PASSWORD ? 0 : 1);

  // Sample news
  const newsRows = [
    {
      title: 'اطلاعیه برنامه‌های دهه اول محرم',
      summary: 'جدول زمان‌بندی مجالس عزاداری دهه اول محرم اعلام شد.',
      body: 'برنامه‌های عزاداری دهه اول محرم‌الحرام امسال با شکوه هرچه تمام‌تر در حسینیه برگزار خواهد شد.\n\nساعت برگزاری مجالس هر شب پس از نماز مغرب و عشا خواهد بود. جزئیات دقیق در بخش «مراسم و مناسبت‌ها» منتشر می‌شود.\n\n(محتوای نمونه — قابل ویرایش در پنل مدیریت)',
      category: 'اطلاعیه',
      image: '/assets/images/news/news-moharram-hourglass.jpg'
    },
    {
      title: 'اطلاعیه مراسم عید سعید غدیر خم',
      summary: 'مراسم عید سعید غدیر خم در حسینیه برگزار می‌شود.',
      body: 'به اطلاع عزاداران و ارادتمندان اهل‌بیت علیهم‌السلام می‌رساند، مراسم عید سعید غدیر خم در حسینیه حضرت موسی بن جعفر (ع) برگزار خواهد شد.\n\nبرنامه شامل سخنرانی و جشن می‌باشد. حضور تمامی علاقه‌مندان گرامی آزاد و موجب امتنان است.\n\n(محتوای نمونه — قابل ویرایش در پنل مدیریت)',
      category: 'اطلاعیه',
      image: '/assets/images/news/news-ghadir-hourglass.jpg'
    }
  ];
  if (siteContent && Array.isArray(siteContent.news) && siteContent.news.length) {
    newsRows.length = 0;
    for (const n of siteContent.news) {
      if (!n || !n.title) continue;
      newsRows.push({
        title: String(n.title),
        summary: n.summary || '',
        body: n.body || '',
        category: n.category || 'اطلاعیه',
        image: n.image || ''
      });
    }
  }
  const newsIns = db.prepare(`INSERT INTO news(slug, title, summary, body, image, category, published_at, status)
    VALUES(?, ?, ?, ?, ?, ?, datetime('now','localtime'), 'published')`);
  newsRows.forEach((n, i) => newsIns.run(slugify(n.title, 'news-' + (i + 1)), n.title, n.summary, n.body, n.image, n.category));

  // Sample ceremonies
  const cerRows = [
    { title: 'شب‌های محرم', description: 'برگزاری مراسم عزاداری و سوگواری سیدالشهدا (ع) در شب‌های دههٔ محرم.', type: 'عزاداری', date: '', time: '۲۰:۰۰', location: '', recurring: 0 },
    { title: 'عید غدیر', description: 'مراسم عید سعید غدیر خم با سخنرانی و جشن.', type: 'جشن', date: '۱۸ ذی‌الحجه', time: '۱۹:۰۰', location: '', recurring: 0 }
  ];
  if (siteContent && Array.isArray(siteContent.ceremonies) && siteContent.ceremonies.length) {
    cerRows.length = 0;
    for (const c of siteContent.ceremonies) {
      if (!c || !c.title) continue;
      cerRows.push({
        title: String(c.title),
        description: c.description || '',
        type: c.type || 'عزاداری',
        date: c.date || '',
        time: c.time || '',
        location: c.location || '',
        recurring: c.recurring ? 1 : 0,
        image: c.image || '',
        status: c.status || 'active'
      });
    }
  }
  const cerIns = db.prepare(`INSERT INTO ceremonies(title, description, type, date, time, location, recurring, image, status)
    VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  cerRows.forEach(c => cerIns.run(c.title, c.description, c.type, c.date, c.time, c.location, c.recurring, c.image || '', c.status === 'inactive' ? 'inactive' : 'active'));

  // Sample gallery
  const galRows = [
    { title: 'مراسم عزاداری در شبستان حسینیه', description: 'حضور عزاداران و برپایی آیین عزاداری در حسینیه حضرت موسی بن جعفر (ع).', type: 'image', file_path: '/assets/images/real/gallery-real-1.jpg' },
    { title: 'آیین عزاداری و سینه‌زنی', description: 'مجالس عزاداری حسینیه با حضور اهالی و جوانان سادات سیوجان.', type: 'image', file_path: '/assets/images/real/gallery-real-2.jpg' },
    { title: 'مراسم سخنرانی و جشن در حسینیه', description: 'سخنرانی در مراسم حسینیه با حضور پرشور مردم.', type: 'image', file_path: '/assets/images/real/gallery-real-3.jpg' },
    { title: 'عملیات عمرانی حسینیه', description: 'بتن‌ریزی و آغاز عملیات توسعه و عمران محوطهٔ حسینیه.', type: 'image', file_path: '/assets/images/real/gallery-real-4.jpg' },
    { title: 'گردهمایی عزاداران در محوطهٔ حسینیه', description: 'تجمع عزاداران در محوطه و سازهٔ فلزی حسینیه.', type: 'image', file_path: '/assets/images/real/gallery-real-5.jpg' },
  ];
  if (siteContent && Array.isArray(siteContent.gallery) && siteContent.gallery.length) {
    galRows.length = 0;
    for (const g of siteContent.gallery) {
      if (!g || (!g.file_path && !g.video_url)) continue;
      galRows.push({
        title: g.title || '',
        description: g.description || '',
        type: String(g.type || 'image').trim(),
        file_path: g.file_path || '',
        video_url: g.video_url || ''
      });
    }
  }
  const galIns = db.prepare(`INSERT INTO gallery(title, description, type, file_path, video_url, sort_order) VALUES(?, ?, ?, ?, ?, ?)`);;
  galRows.forEach((g, i) => galIns.run(g.title, g.description, g.type.trim(), g.file_path || '', g.video_url || '', i + 1));

  // Sample donations
  const donRows = [
    { title: 'کمک به هزینه‌های جاری', description: 'مشارکت در پرداخت هزینه‌های حسینیه — با یاری شما هزینه‌های جاری حسینیه تأمین و چراغ این خانهٔ اهل‌بیت (ع) همیشه روشن می‌ماند.', account_info: '', payment_methods: JSON.stringify([{ name: 'شماره کارت', value: '6037997599781953' }, { name: 'شماره حساب', value: '0178787979007' }, { name: 'شماره شبا', value: 'IR690170000000178787979007' }]), qr_image: '', sort_order: 1 },
  ];
  if (siteContent && Array.isArray(siteContent.donations) && siteContent.donations.length) {
    donRows.length = 0;
    siteContent.donations.forEach((d, i) => {
      if (!d || !d.title) return;
      donRows.push({
        title: String(d.title),
        description: d.description || '',
        account_info: d.account_info || '',
        qr_image: d.qr_image || '',
        payment_methods: typeof d.payment_methods === 'string' ? d.payment_methods : JSON.stringify(d.payment_methods || []),
        sort_order: i + 1
      });
    });
  }
  const donIns = db.prepare(`INSERT INTO donations(title, description, account_info, payment_methods, qr_image, active, sort_order) VALUES(?, ?, ?, ?, ?, 1, ?)`);
  donRows.forEach(d => donIns.run(d.title, d.description, d.account_info, d.payment_methods, d.qr_image || '', d.sort_order));
}

/* ------------------------------- Init ------------------------------- */
initSchema();
seed();

module.exports = {
  db,
  getSetting,
  setSetting,
  getAllSettings,
  slugify
};
