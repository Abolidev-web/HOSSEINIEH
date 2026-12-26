/* کپی دارایی‌های شخص‌ثالث (فونت وزیرمتن و Three.js) از node_modules به public/assets
 * اجرا: npm run vendor   (پس از npm install)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NM = path.join(ROOT, 'node_modules');
const OUT = path.join(ROOT, 'public', 'assets');

const jobs = [
  {
    from: path.join(NM, 'vazirmatn', 'fonts', 'webfonts'),
    to: path.join(OUT, 'fonts'),
    filter: (f) => f.endsWith('.woff2'),
    label: 'فونت وزیرمتن',
  },
  {
    from: path.join(NM, 'three', 'build'),
    to: path.join(OUT, 'vendor'),
    filter: (f) => f === 'three.module.min.js' || f === 'three.core.min.js',
    label: 'Three.js',
  },
];

let missing = false;
for (const job of jobs) {
  if (!fs.existsSync(job.from)) {
    console.error(`✖ پوشه پیدا نشد: ${job.from} — ابتدا npm install را اجرا کنید.`);
    missing = true;
    continue;
  }
  fs.mkdirSync(job.to, { recursive: true });
  const files = fs.readdirSync(job.from).filter(job.filter);
  for (const f of files) {
    fs.copyFileSync(path.join(job.from, f), path.join(job.to, f));
  }
  console.log(`✔ ${job.label}: ${files.length} فایل کپی شد → ${path.relative(ROOT, job.to)}`);
}

if (missing) process.exit(1);
