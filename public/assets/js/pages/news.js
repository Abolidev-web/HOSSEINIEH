/* صفحه اخبار — جست‌وجو، فیلتر دسته‌بندی، صفحه‌بندی */
import { boot, initReveal, ICONS } from '../core/ui.js';
import { apiGet, esc, faDate } from '../core/api.js';

const state = { page: 1, limit: 9, q: '', category: '' };
const grid = document.getElementById('newsGrid');
const pagination = document.getElementById('pagination');
const searchInput = document.getElementById('searchInput');
const chipsBox = document.getElementById('categoryChips');

function cardHTML(n) {
  return `
    <article class="card reveal">
      <a class="card-media" href="/news/${encodeURIComponent(n.slug)}">
        <img src="${esc(n.image || '/assets/img/placeholder.svg')}" alt="${esc(n.title)}" loading="lazy">
        ${n.category ? `<span class="card-tag">${esc(n.category)}</span>` : ''}
      </a>
      <div class="card-body">
        <h3><a href="/news/${encodeURIComponent(n.slug)}">${esc(n.title)}</a></h3>
        <p>${esc(n.summary || '')}</p>
        <div class="card-meta">
          <span>${faDate(n.published_at)}</span>
          <a class="more" href="/news/${encodeURIComponent(n.slug)}">ادامه مطلب ←</a>
        </div>
      </div>
    </article>`;
}

async function loadCategories() {
  try {
    const cats = await apiGet('/news-categories');
    chipsBox.innerHTML =
      `<button class="chip ${!state.category ? 'active' : ''}" data-cat="">همه</button>` +
      cats.map((c) => `<button class="chip ${state.category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    chipsBox.querySelectorAll('.chip').forEach((chip) =>
      chip.addEventListener('click', () => {
        state.category = chip.dataset.cat;
        state.page = 1;
        loadCategories();
        load();
      })
    );
  } catch {
    /* بدون دسته‌بندی هم کار می‌کند */
  }
}

async function load() {
  grid.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const res = await apiGet('/news', { page: state.page, limit: state.limit, q: state.q, category: state.category });
    if (!res.data.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${ICONS.empty}<p>خبری یافت نشد.</p></div>`;
      pagination.innerHTML = '';
      return;
    }
    grid.innerHTML = res.data.map(cardHTML).join('');
    renderPagination(res);
    initReveal(grid);
  } catch {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${ICONS.empty}<p>خطا در بارگذاری اخبار.</p></div>`;
  }
}

function renderPagination(res) {
  if (res.pages <= 1) {
    pagination.innerHTML = '';
    return;
  }
  let html = `<button ${res.page === 1 ? 'disabled' : ''} data-p="${res.page - 1}">قبلی</button>`;
  for (let p = 1; p <= res.pages; p++) {
    html += `<button class="${p === res.page ? 'active' : ''}" data-p="${p}">${p.toLocaleString('fa-IR')}</button>`;
  }
  html += `<button ${res.page === res.pages ? 'disabled' : ''} data-p="${res.page + 1}">بعدی</button>`;
  pagination.innerHTML = html;
  pagination.querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', () => {
      state.page = Number(b.dataset.p);
      load();
      window.scrollTo({ top: grid.offsetTop - 90, behavior: 'smooth' });
    })
  );
}

let debounce;
searchInput.addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    state.q = searchInput.value.trim();
    state.page = 1;
    load();
  }, 350);
});

boot().then(() => {
  loadCategories();
  load();
});
