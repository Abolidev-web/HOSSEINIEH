// Static export for GitHub Pages.
// Boots the real Express server on a scratch port, crawls the public pages,
// rewrites root-relative URLs under the Pages project sub-path (/HOSSEINIEH),
// and writes a deployable `dist/` folder. Run by GitHub Actions (see
// .github/workflows/deploy-pages.yml). Dynamic features (admin panel, contact
// form submission) are server-only and are not part of the static export.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PAGES_BASE = '/HOSSEINIEH';
const PUBLIC_ORIGIN = 'https://abolidev-web.github.io' + PAGES_BASE;
const PORT = 3100;
const BASE = 'http://127.0.0.1:' + PORT;

process.env.PORT = String(PORT);
require('../server/index'); // starts listening
const { db } = require('../server/db');

function rewrite(html) {
  return html
    // Admin panel is server-only: strip its links from the static Pages
    // version so visitors never land on a 404 from a dead button.
    .replace(/<a\b[^>]*href=(["'])\/admin\/login\1[^>]*>[\s\S]*?<\/a>/g, '')
    .replace(/(href|src|action|content)="\//g, '$1="' + PAGES_BASE + '/')
    .replace(/(href|src|action|content)='\//g, "$1='" + PAGES_BASE + '/')
    .replace(/url\(\//g, 'url(' + PAGES_BASE + '/')
    .split('http://127.0.0.1:' + PORT).join(PUBLIC_ORIGIN)
    .split('http://localhost:' + PORT).join(PUBLIC_ORIGIN)
    .split('http://127.0.0.1:3000').join(PUBLIC_ORIGIN)
    .split('http://localhost:3000').join(PUBLIC_ORIGIN);
}

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + '/');
      if (r.ok) return;
    } catch (e) { /* server not up yet */ }
    await new Promise((res) => setTimeout(res, 250));
  }
  throw new Error('Export server did not start on port ' + PORT);
}

async function savePage(urlPath, outFile) {
  const res = await fetch(BASE + urlPath);
  const text = await res.text();
  const outPath = path.join(DIST, outFile);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, rewrite(text), 'utf8');
  console.log('exported', urlPath, '->', outFile, '(' + res.status + ')');
}

(async () => {
  await waitUp();

  // static assets (css/js/fonts/images/uploads)
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });

  // CSS files reference assets with absolute paths (/fonts/...); rewrite them
  // under the Pages sub-path so fonts/backgrounds resolve on the project site.
  for (const file of fs.readdirSync(path.join(DIST, 'css'))) {
    if (!file.endsWith('.css')) continue;
    const cssPath = path.join(DIST, 'css', file);
    const css = fs.readFileSync(cssPath, 'utf8')
      .replace(/url\((['"]?)\/(?!HOSSEINIEH\/)/g, 'url($1' + PAGES_BASE + '/');
    fs.writeFileSync(cssPath, css);
  }

  const pages = [
    ['/', 'index.html'],
    ['/about', 'about/index.html'],
    ['/news', 'news/index.html'],
    ['/ceremonies', 'ceremonies/index.html'],
    ['/gallery', 'gallery/index.html'],
    ['/donations', 'donations/index.html'],
    ['/contact', 'contact/index.html'],
    ['/robots.txt', 'robots.txt'],
    ['/sitemap.xml', 'sitemap.xml'],
  ];

  // news detail pages from the database
  const slugs = db.prepare("SELECT slug FROM news WHERE status='published' ORDER BY id").all();
  for (const row of slugs) {
    pages.push(['/news/' + row.slug, 'news/' + row.slug + '/index.html']);
  }

  for (const [urlPath, outFile] of pages) {
    await savePage(urlPath, outFile);
  }

  // GitHub Pages custom 404
  await savePage('/__pages_404_probe__', '404.html');

  console.log('Static export complete ->', DIST);
  process.exit(0);
})().catch((err) => {
  console.error('Export failed:', err);
  process.exit(1);
});
