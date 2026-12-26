// Copies the self-hosted webfonts from node_modules into public/fonts.
// Typography system (inspired by fontchi.com / profarsi.com font guides):
//   - Estedad (Variable)  -> display/headings (Persian-designed, 100-900)
//   - Noto Naskh Arabic (Variable) -> body/UI text (excellent small-size
//     readability on phones; smaller optical size than Vazirmatn)
//   - Amiri               -> sacred Arabic text (Qur'an verses, du'a)
// All three are SIL Open Font License fonts; their license texts are
// copied next to the font files (OFL-*.txt).
// Run after `npm install`:  npm run copy-fonts
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DEST = path.join(ROOT, 'public', 'fonts');
fs.mkdirSync(DEST, { recursive: true });

const FILES = [
  // [source in node_modules, destination file name]
  ['@fontsource-variable/estedad/files/estedad-arabic-wght-normal.woff2', 'estedad-arabic-wght-normal.woff2'],
  ['@fontsource-variable/estedad/files/estedad-latin-wght-normal.woff2', 'estedad-latin-wght-normal.woff2'],
  ['@fontsource-variable/estedad/LICENSE', 'OFL-Estedad.txt'],
  ['@fontsource-variable/noto-naskh-arabic/files/noto-naskh-arabic-arabic-wght-normal.woff2', 'noto-naskh-arabic-arabic-wght-normal.woff2'],
  ['@fontsource-variable/noto-naskh-arabic/files/noto-naskh-arabic-latin-wght-normal.woff2', 'noto-naskh-arabic-latin-wght-normal.woff2'],
  ['@fontsource-variable/noto-naskh-arabic/LICENSE', 'OFL-NotoNaskhArabic.txt'],
  ['@fontsource/amiri/files/amiri-arabic-400-normal.woff2', 'amiri-arabic-400-normal.woff2'],
  ['@fontsource/amiri/files/amiri-arabic-700-normal.woff2', 'amiri-arabic-700-normal.woff2'],
  ['@fontsource/amiri/LICENSE', 'OFL-Amiri.txt']
];

for (const [src, dest] of FILES) {
  const from = path.join(ROOT, 'node_modules', src);
  if (!fs.existsSync(from)) {
    console.error(`Missing: ${src} — run "npm install" first.`);
    process.exitCode = 1;
    continue;
  }
  fs.copyFileSync(from, path.join(DEST, dest));
  console.log(`copied ${dest}`);
}

// Remove obsolete Vazirmatn files from the previous font setup.
for (const name of fs.readdirSync(DEST)) {
  if (/^vazirmatn-.+\.woff2$/.test(name)) {
    fs.unlinkSync(path.join(DEST, name));
    console.log(`removed obsolete ${name}`);
  }
}
