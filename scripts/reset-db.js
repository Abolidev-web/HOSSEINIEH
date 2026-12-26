/* بازنشانی کامل پایگاه داده و ایجاد مجدد داده‌های نمونه */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DB_PATH = process.env.DB_PATH || path.join(ROOT, 'data', 'hosseinieh.db');

for (const suffix of ['', '-wal', '-shm']) {
  const p = DB_PATH + suffix;
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

console.log('پایگاه داده حذف شد. در حال ایجاد مجدد…');
await import('../server/db.js');
console.log('پایگاه داده با داده‌های نمونه ایجاد شد.');
console.log('نام کاربری پیش‌فرض: admin');
console.log('گذرواژه پیش‌فرض: admin123 (از طریق متغیر محیطی ADMIN_PASSWORD قابل تغییر است)');
