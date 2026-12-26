import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'hosseinieh.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  display_name TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  csrf TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  summary TEXT,
  body TEXT,
  category TEXT DEFAULT 'اخبار',
  image TEXT,
  published_at TEXT,
  views INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_news_published ON news(published_at DESC);

CREATE TABLE IF NOT EXISTS ceremonies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  type TEXT DEFAULT 'مراسم',
  description TEXT,
  start_at TEXT,
  persian_date TEXT,
  time_note TEXT,
  location TEXT,
  is_featured INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ceremonies_start ON ceremonies(start_at);

CREATE TABLE IF NOT EXISTS gallery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  type TEXT DEFAULT 'image',
  category TEXT DEFAULT 'معماری',
  src TEXT NOT NULL,
  thumb TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_gallery_type ON gallery(type);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  subject TEXT,
  body TEXT NOT NULL,
  is_read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
`);

export function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function slugify(text) {
  let slug = String(text || '')
    .trim()
    .replace(/[ء-يٓ-ٕ]/g, (c) => c) // keep persian/arabic letters
    .replace(/[\s‌]+/g, '-')
    .replace(/[^\w\u0600-\u06FF\u200c\-.]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  if (!slug) slug = 'مطلب';
  return slug;
}

export function uniqueSlug(base, table, excludeId = null) {
  let slug = base;
  let i = 1;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const row = excludeId
      ? db.prepare(`SELECT id FROM ${table} WHERE slug = ? AND id != ?`).get(slug, excludeId)
      : db.prepare(`SELECT id FROM ${table} WHERE slug = ?`).get(slug);
    if (!row) return slug;
    i += 1;
    slug = `${base}-${i}`;
  }
}

const SETTINGS_SEED = {
  site_name: 'حسینیه حضرت موسی‌بن‌جعفر (ع)',
  site_tagline: 'سرای ایمان و یاد اهل‌بیت (ع)',
  announcement: '',
  hero_badge: 'تأسیس ۱۳۲۰ · سادات سیوجان',
  hero_title: 'حسینیه حضرت موسی‌بن‌جعفر (ع)',
  hero_subtitle:
    'مکانی برای یاد و عبادت؛ سرایی که از سال ۱۳۲۰ در سادات سیوجان به خدمت اهالی ایمان و فرهنگ ایستاده است.',
  stat_years_value: '۸۵',
  stat_years_label: 'سال خدمت پیوسته',
  stat_ceremonies_value: '+۱۲۰',
  stat_ceremonies_label: 'مراسم و مناسبت در سال',
  stat_programs_value: '+۴۰۰',
  stat_programs_label: 'برنامه فرهنگی و عبادی',
  about_title: 'درباره حسینیه حضرت موسی‌بن‌جعفر (ع)',
  about_intro:
    'حسینیه حضرت موسی‌بن‌جعفر (ع) در سال ۱۳۲۰ هجری شمسی در دل سادات سیوجان بنا شده و از آن زمان تاکنون مکانی برای عبادت، سوگواری اهل‌بیت (ع)، آموزش قرآن و گردهمایی‌های فرهنگی بوده است. این حسینیه با گنبد و مینارهای نمادین و نقوش هندسی اسلامی، نمادی آرام‌بخش در چشم‌انداز منطقه است.',
  about_history:
    'بنای حسینیه در سال ۱۳۲۰ با همکاری اهالی سادات سیوجان و دیگرخواهان منطقه و در محوطه‌ای داخل شهر شکل گرفت. در طول این دهه‌ها، این حسینیه چند بار بازسازی و آبادانی شده است؛ از جمله بازسازی سردر و رواق‌ها و نوسازی بخش‌های داخلی که باعث شد هم هنوز بوی قدمت این مکان بدهد و هم امکانات امروزی در اختیار اهالی باشد.\nامروزه حسینیه حضرت موسی‌بن‌جعفر (ع) علاوه بر برپایی مراسم مذهبی و سوگواری‌های ماه‌های محرم و رمضان، کلاس‌های قرآن‌آموزی نوجوانان، دوره‌های کتاب‌خوانی و برنامه‌های خیریه را در دست اجرا دارد. این همه کار با مشارکت مردم و خیرخواهان ممکن شده است.',
  about_timeline: JSON.stringify(
    [
      { year: '۱۳۲۰', title: 'تأسیس حسینیه', text: 'بنای اولیه حسینیه با همت اهالی سادات سیوجان بنا شد.' },
      { year: '۱۳۴۵', title: 'بازسازی و آبادانی', text: 'بازسازی بخش‌های اصلی و افزایش ظرفیت برای مراسم‌های سالانه.' },
      { year: '۱۳۷۰', title: 'توسعه رواق و سردر', text: 'گسترش رواق‌ها و ساخت سردر زیبا با نقوش هندسی اسلامی.' },
      { year: '۱۳۹۸', title: 'نوسازی و امروزی‌سازی', text: 'نوسازی بخش‌های داخلی و افزودن امکانات آموزشی و فرهنگی.' },
    ],
    null,
    2
  ),
  contact_phone: '۰۹۱۲-۳۴۵-۶۷۸۹',
  contact_mobile: '۰۹۱۲ ۳۴۵ ۶۷۸۹',
  contact_email: 'info@example.ir',
  contact_address: 'سادات سیوجان، خیابان امام، حسینیه حضرت موسی‌بن‌جعفر (ع)',
  contact_hours: 'هر روز از ساعت ۶:۳۰ تا ۲۳:۰۰',
  social_instagram: '',
  social_telegram: '',
  donation_name: 'امور مالی حسینیه حضرت موسی‌بن‌جعفر (ع)',
  donation_bank: 'بانک ملت',
  donation_card: '۶۱۰۴ ۳۳۷۸ ۹۰۱۲ ۳۴۵۶',
  donation_iban: 'IR۰۰ ۰۰۰۰ ۰۰۰۰ ۰۰۰۰ ۰۰۰۰ ۰۰',
  donation_note: 'اطلاعات پرداخت به‌صورت نمونه ثبت شده است؛ از پنل مدیریت ویرایش کنید.',
  donation_amounts: '۱۰۰۰۰,۵۰۰۰۰,۱۰۰۰۰۰,۲۰۰۰۰۰',
  nazr_types: 'نذرات نیت‌شده\nکفّارات\nنذر سلامتی\nنذر موفقیت و رزق\nنذرات عزاداری',
  footer_text: 'حسینیه حضرت موسی‌بن‌جعفر (ع) — سادات سیوجان · تأسیس ۱۳۲۰',
  meta_description:
    'وب‌سایت رسمی حسینیه حضرت موسی‌بن‌جعفر (ع) در سادات سیوجان؛ اخبار، مراسم مذهبی، گالری تصاویر، نذورات و ارتباط با حسینیه.',
};

const NEWS_SEED = [
  {
    title: 'برنامه‌های عبادی ماه رمضان ۱۴۴۸ آغاز شد',
    category: 'اطلاعیه',
    image: '/assets/img/gallery/lantern.svg',
    summary:
      'با فرا رسیدن ماه رمضان، برنامه‌های عبادی و قرآنی حسینیه حضرت موسی‌بن‌جعفر (ع) با مراسم افتتاحیه در حضور اهالی ایمان آغاز شد.',
    body: 'با فرا رسیدن ماه مبارک رمضان، برنامه‌های عبادی و قرآنی حسینیه حضرت موسی‌بن‌جعفر (ع) آغاز شد.\nدر این ماه، تراویح، مناجات شبانه، کلاس‌های تفسیر قرآن و برنامه‌های غذایی برای نیازمندان برگزار می‌شود. علاقمندان می‌توانند برای شرکت در برنامه‌ها و ثبت‌نام کلاس‌ها با دفتر حسینیه تماس بگیرند.\nلازم به ذکر است برنامه‌های خاص این ماه در اسرع وقت از طریق این صفحه و پنل اطلاع‌رسانی حسینیه اعلام خواهد شد.',
  },
  {
    title: 'بازسازی سردر و رواق‌های حسینیه به پایان رسید',
    category: 'اخبار حسینیه',
    image: '/assets/img/gallery/mihrab.svg',
    summary:
      'پس از ماه‌ها بازسازی، سردر و رواق‌های حسینیه با نقوش هندسی اسلامی به‌روزرسانی شد و آماده بهره‌برداری است.',
    body: 'بازسازی سردر و رواق‌های حسینیه حضرت موسی‌بن‌جعفر (ع) پس از ماه‌ها تلاش دست‌اندرکاران و همراهی خیرخواهان به پایان رسید.\nدر این بازسازی، نقوش هندسی اسلامی و کاشی‌کاری‌های سنتی با کیفیت بالا اجرا شد و رواق‌ها برای استفاده در مراسم‌های حاشیه‌دار آماده شد.\nاز تمام کسانی که در این کار مشارکت داشتند صمیمانه تشکر می‌کنیم.',
  },
  {
    title: 'کلاس‌های قرآن‌آموزی نوجوانان به‌راه افتاد',
    category: 'اطلاعیه',
    image: '/assets/img/gallery/quran.svg',
    summary:
      'کلاس‌های قرآن‌آموزی نوجوانان با هدف آشنایی نسل جوان با کتاب خدا و اخلاق اهل‌بیت (ع) در حسینیه آغاز به کار کرد.',
    body: 'کلاس‌های قرآن‌آموزی نوجوانان حسینیه حضرت موسی‌بن‌جعفر (ع) با حضور مدرسان متخصص آغاز به کار کرد.\nدر این کلاس‌ها علاوه بر قرائت و حفظ قرآن، داستان‌های اهل‌بیت (ع)، آداب خانواده و کارهای نیک آموزش داده می‌شود. ثبت‌نام برای آحاد نوجوانان از طریق دفتر حسینیه انجام می‌پذیرد.',
  },
  {
    title: 'زمان‌بندی نمازهای جمعه و جماعت‌های هفتگی اعلام شد',
    category: 'اطلاعیه',
    image: '/assets/img/gallery/majlis.svg',
    summary:
      'زمان‌بندی نمازهای جمعه و جماعت‌های هفتگی در حسینیه برای هفته‌های آینده اعلام شد؛ اهالی می‌توانند برنامه را ببینند.',
    body: 'زمان‌بندی نمازهای جمعه و جماعت‌های هفتگی در حسینیه حضرت موسی‌بن‌جعفر (ع) برای هفته‌های آینده مشخص شد.\nاقامه نماز جمعه و جماعت‌های هر روزه طبق برنامه همیشگی و با رعایت دستورالعمل‌ها برگزار می‌شود. برای اطلاع از جزئیات زمان‌بندی و خطیب هفته می‌توانید به صفحه مراسم و مناسبت‌ها مراجعه کنید.',
  },
  {
    title: 'ثبت‌نام مداحان و خطیبان برای دهه اول محرم',
    category: 'فراخوان',
    image: '/assets/img/gallery/minarets.svg',
    summary:
      'برای برپایی مراسم دهه اول محرم، از مداحان و خطیبان مقیم و مهمان دعوت به عمل می‌آید. ثبت‌نام از طریق دفتر حسینیه.',
    body: 'با فرا رسیدن ماه محرم، حسینیه حضرت موسی‌بن‌جعفر (ع) از مداحان، خطیبان و ذکره‌خوانان برای برپایی مراسم دهه اول محرم دعوت می‌کند.\nعلاقمندان می‌توانند با مراجعه به دفتر حسینیه یا ارسال پیام از طریق فرم ارتباط با ما، ثبت‌نام خود را انجام دهند. برنامه دقیق مراسم پس از نهایی شدن اعلام خواهد شد.',
  },
  {
    title: 'فهرست نذورات و کمک‌های مردمی به‌روزرسانی شد',
    category: 'نذورات',
    image: '/assets/img/gallery/beads.svg',
    summary:
      'فهرست نذورات و کمک‌های مردمی به‌روزرسانی شد. خیرخواهان می‌توانند برای نذرات و کمک به امور حسینیه اقدام کنند.',
    body: 'فهرست نذورات و کمک‌های مردمی حسینیه حضرت موسی‌بن‌جعفر (ع) به‌روزرسانی شد.\nخیرخواهان می‌توانند برای کمک به امور حسینیه، هزینه‌های آب و برق و خانه، کمک به برنامه‌های غذایی نیازمندان و سایر موارد، به شماره حساب‌های اعلامی در صفحه نذورات و کمک‌های مردمی رجوع کنند. از همراهی و نیات خیر همگان سپاسگزاریم.',
  },
];

const CEREMONIES_SEED = [
  {
    title: 'مراسم ولادت حضرت فاطمه زهرا (س)',
    type: 'مناسبت',
    start_at: '2027-01-14T18:00:00',
    persian_date: '۲۰ جمادی‌الثانی ۱۴۴۸',
    time_note: 'از ساعت ۱۸ تا ۲۱',
    location: 'صحن اصلی حسینیه',
    description:
      'گردهمایی شادی‌آمیز و مذهبی به مناسبت ولادت حضرت فاطمه زهرا (س) با قرائت قرآن، مداحی و سخنرانی.',
    is_featured: 1,
  },
  {
    title: 'عید مبعث و ولادت امام حسن مجتبی (ع)',
    type: 'مناسبت',
    start_at: '2027-02-16T18:00:00',
    persian_date: '۲۷ رجب ۱۴۴۸',
    time_note: 'از ساعت ۱۸',
    location: 'صحن اصلی حسینیه',
    description: 'احیای عید مبعث با برنامه‌های قرآنی، مداحی و تجلیل از ولادت امام حسن مجتبی (ع).',
    is_featured: 0,
  },
  {
    title: 'ولادت حجت بن الحسن (عج)',
    type: 'مناسبت',
    start_at: '2027-02-23T17:00:00',
    persian_date: '۱۵ شعبان ۱۴۴۸',
    time_note: 'از ساعت ۱۷ تا ۲۲',
    location: 'صحن و رواق‌های حسینیه',
    description:
      'بزرگ‌ترین مراسم شادی سال؛ ولادت حجت بن الحسن (عج) با برنامه‌های ویژه، آذین‌پردازی و مداحی.',
    is_featured: 1,
  },
  {
    title: 'احیای شب‌های قدر',
    type: 'مراسم',
    start_at: '2027-03-07T20:00:00',
    persian_date: '۱۹ تا ۲۳ رمضان ۱۴۴۸',
    time_note: 'از ساعت ۲۰ تا ۲۳',
    location: 'صحن اصلی و رواق زنان',
    description: 'احیای شب‌های قدر با مناجات، دعاء کمیل و جشن‌های شبانه در ایام ۱۹ تا ۲۳ رمضان.',
    is_featured: 1,
  },
  {
    title: 'شهادت امیرالمؤمنین علی (ع)',
    type: 'مناسبت',
    start_at: '2027-03-09T20:00:00',
    persian_date: '۲۱ رمضان ۱۴۴۸',
    time_note: 'از ساعت ۲۰',
    location: 'صحن اصلی حسینیه',
    description: 'برپایی مراسم سوگواری شهادت امیرالمؤمنین علی (ع) با برنامه‌های مذهبی و عزاداری.',
    is_featured: 0,
  },
  {
    title: 'آغاز دهه اول محرم و عزاداری',
    type: 'مراسم',
    start_at: '2027-06-26T19:00:00',
    persian_date: '۱ محرم ۱۴۴۹',
    time_note: 'روزانه از ساعت ۱۹',
    location: 'صحن و رواق‌های حسینیه',
    description: 'آغاز دهه اول محرم با مراسم عزاداری، روروایی و سخنرانی در حسینیه حضرت موسی‌بن‌جعفر (ع).',
    is_featured: 1,
  },
];

const GALLERY_SEED = [
  { title: 'گنبد و مینارهای حسینیه', type: 'image', category: 'معماری', src: '/assets/img/gallery/dome.svg' },
  { title: 'محراب و منبر صحن اصلی', type: 'image', category: 'معماری', src: '/assets/img/gallery/mihrab.svg' },
  { title: 'فانوس‌های شب‌های قدر', type: 'image', category: 'مراسم', src: '/assets/img/gallery/lantern.svg' },
  { title: 'کاشی‌کاری و نقوش هندسی اسلامی', type: 'image', category: 'معماری', src: '/assets/img/gallery/tile.svg' },
  { title: 'مراسم دعاء و سبحة', type: 'image', category: 'مراسم', src: '/assets/img/gallery/beads.svg' },
  { title: 'کتاب‌خوانی نوجوانان', type: 'image', category: 'مراسم', src: '/assets/img/gallery/quran.svg' },
  { title: 'مینارهای حسینیه در غروب', type: 'image', category: 'معماری', src: '/assets/img/gallery/minarets.svg' },
  { title: 'صحن و گردهمایی حسینیه', type: 'image', category: 'مراسم', src: '/assets/img/gallery/majlis.svg' },
];

function seed() {
  const adminCount = db.prepare('SELECT COUNT(*) AS c FROM admins').get().c;
  if (adminCount === 0) {
    const username = (process.env.ADMIN_USERNAME || 'admin').trim();
    const password = process.env.ADMIN_PASSWORD || 'admin123';
    const salt = randomToken(16);
    db.prepare(
      'INSERT INTO admins (username, password_hash, salt, display_name) VALUES (?, ?, ?, ?)'
    ).run(username, hashPassword(password, salt), salt, 'مدیر حسینیه');
  }

  const settingCount = db.prepare('SELECT COUNT(*) AS c FROM settings').get().c;
  if (settingCount === 0) {
    const insert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(SETTINGS_SEED)) {
      insert.run(key, String(value ?? ''));
    }
  }

  const newsCount = db.prepare('SELECT COUNT(*) AS c FROM news').get().c;
  if (newsCount === 0) {
    const insert = db.prepare(
      `INSERT INTO news (title, slug, summary, body, category, image, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const base = Date.now();
    NEWS_SEED.forEach((n, i) => {
      const slug = uniqueSlug(`${slugify(n.title)}`, 'news');
      const published = new Date(base - i * 3 * 24 * 3600 * 1000).toISOString().slice(0, 10);
      insert.run(n.title, slug, n.summary, n.body, n.category, n.image, published);
    });
  }

  const cerCount = db.prepare('SELECT COUNT(*) AS c FROM ceremonies').get().c;
  if (cerCount === 0) {
    const insert = db.prepare(
      `INSERT INTO ceremonies (title, type, description, start_at, persian_date, time_note, location, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of CEREMONIES_SEED) {
      insert.run(c.title, c.type, c.description, c.start_at, c.persian_date, c.time_note, c.location, c.is_featured);
    }
  }

  const galCount = db.prepare('SELECT COUNT(*) AS c FROM gallery').get().c;
  if (galCount === 0) {
    const insert = db.prepare(
      'INSERT INTO gallery (title, type, category, src, thumb) VALUES (?, ?, ?, ?, ?)'
    );
    for (const g of GALLERY_SEED) {
      insert.run(g.title, g.type, g.category, g.src, g.thumb || null);
    }
  }
}

seed();

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSettings(obj) {
  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const [key, value] of Object.entries(obj)) {
    stmt.run(key, String(value ?? ''));
  }
}

export { ROOT };
