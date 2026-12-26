/* صفحه گالری — فیلتر دسته‌بندی + لایت‌باکس */
import { boot, initReveal, ICONS } from '../core/ui.js';
import { apiGet, esc } from '../core/api.js';
import { createLightbox } from '../core/lightbox.js';

const state = { page: 1, limit: 12, category: '', type: '', items: [] };

const grid = document.getElementById('galleryGrid');
const chipsBox = document.getElementById('categoryChips');
const typeChips = document.getElementById('typeChips');
const pagination = document.getElementById('pagination');
const lightbox = createLightbox();

function itemHTML(item, i) {
  const media =
    item.type === 'video'
      ? `<video src="${esc(item.src)}" preload="metadata" muted playsinline></video><span class="play">${ICONS.play}</span>`
      : `<img src="${esc(item.src)}" alt="${esc(item.title)}" loading="lazy">`;
  return `
    <button class="gallery-item" data-index="${i}" aria-label="${esc(item.title)}">
      ${media}
      <span class="cap">${esc(item.title)}</span>
    </button>`;
}

async function loadCategories() {
  try {
    const cats = await apiGet('/gallery-categories');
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
    const res = await apiGet('/gallery', { page: state.page, limit: state.limit, category: state.category, type: state.type });
    state.items = res.data;
    if (!res.data.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${ICONS.empty}<p>موردی برای نمایش وجود ندارد.</p></div>`;
      pagination.innerHTML = '';
      return;
    }
    grid.innerHTML = res.data.map(itemHTML).join('');
    grid.querySelectorAll('.gallery-item').forEach((btn) =>
      btn.addEventListener('click', () => lightbox.open(state.items, Number(btn.dataset.index)))
    );
    renderPagination(res);
    initReveal(grid);
  } catch {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${ICONS.empty}<p>خطا در بارگذاری گالری.</p></div>`;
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

typeChips.querySelectorAll('.chip').forEach((chip) =>
  chip.addEventListener('click', () => {
    typeChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    state.type = chip.dataset.type;
    state.page = 1;
    load();
  })
);

boot().then(() => {
  loadCategories();
  load();
});
