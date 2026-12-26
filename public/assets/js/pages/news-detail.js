/* صفحه جزئیات خبر */
import { boot, ICONS } from '../core/ui.js';
import { apiGet, esc, faDate, faNum } from '../core/api.js';

const slug = location.pathname.replace('/news/', '').replace(/\/$/, '');

async function load() {
  const box = document.getElementById('articleBox');
  try {
    const n = await apiGet(`/news/${encodeURIComponent(slug)}`);
    document.title = `${n.title} | حسینیه حضرت موسی‌بن‌جعفر (ع)`;
    box.innerHTML = `
      <div class="article">
        ${n.image ? `<div class="article-hero"><img src="${esc(n.image)}" alt="${esc(n.title)}"></div>` : ''}
        <h1>${esc(n.title)}</h1>
        <div class="meta">
          ${n.category ? `<span>${esc(n.category)}</span>` : ''}
          <span>${faDate(n.published_at)}</span>
          <span>${faNum(n.views)} بازدید</span>
        </div>
        <div class="body">${esc(n.body || n.summary || '')}</div>
        <div style="margin-top:36px;text-align:center">
          <a class="btn btn-ghost" href="/news">← بازگشت به اخبار</a>
        </div>
      </div>`;
  } catch {
    box.innerHTML = `<div class="empty-state">${ICONS.empty}<p>خبر موردنظر یافت نشد.</p><a class="btn btn-green" href="/news">بازگشت به اخبار</a></div>`;
  }
}

boot().then(load);
