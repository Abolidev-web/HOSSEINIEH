/* صفحه مراسم و مناسبت‌ها */
import { boot, initReveal, ICONS } from '../core/ui.js';
import { apiGet, esc } from '../core/api.js';

const state = { page: 1, limit: 10 };
const list = document.getElementById('eventsList');
const pagination = document.getElementById('pagination');

function itemHTML(c) {
  const d = c.start_at ? new Date(c.start_at) : null;
  const day = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('fa-IR', { day: 'numeric' }) : '—';
  const month = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('fa-IR', { month: 'long' }) : '';
  return `
    <div class="event-item reveal">
      <div class="event-date"><span class="day">${day}</span><span class="month">${month}</span></div>
      <div class="event-info">
        <h3>${esc(c.title)}</h3>
        ${c.description ? `<p style="margin:4px 0 0;font-size:0.92rem;color:var(--ink-soft)">${esc(c.description)}</p>` : ''}
        <div class="meta" style="margin-top:6px">
          ${c.type ? `<span>${esc(c.type)}</span>` : ''}
          ${c.persian_date ? `<span>${esc(c.persian_date)}</span>` : ''}
          ${c.time_note ? `<span>${esc(c.time_note)}</span>` : ''}
          ${c.location ? `<span>${esc(c.location)}</span>` : ''}
        </div>
      </div>
      ${c.is_featured ? '<span class="event-badge">ویژه</span>' : ''}
    </div>`;
}

async function load() {
  list.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const res = await apiGet('/ceremonies', { page: state.page, limit: state.limit });
    if (!res.data.length) {
      list.innerHTML = `<div class="empty-state">${ICONS.empty}<p>مراسمی ثبت نشده است.</p></div>`;
      pagination.innerHTML = '';
      return;
    }
    list.innerHTML = res.data.map(itemHTML).join('');
    renderPagination(res);
    initReveal(list);
  } catch {
    list.innerHTML = `<div class="empty-state">${ICONS.empty}<p>خطا در بارگذاری مراسم.</p></div>`;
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
      window.scrollTo({ top: list.offsetTop - 90, behavior: 'smooth' });
    })
  );
}

boot().then(load);
