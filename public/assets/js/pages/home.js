/* صفحه اصلی — هیرو سه‌بعدی، اخبار، مراسم، گالری */
import { boot, initReveal, stagger, ICONS } from '../core/ui.js';
import { apiGet, esc, faDate } from '../core/api.js';
import { initHero3D } from '../core/three-hero.js';
import { createLightbox } from '../core/lightbox.js';

const lightbox = createLightbox();

function newsCard(n) {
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

function eventItem(c) {
  const d = c.start_at ? new Date(c.start_at) : null;
  const day = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('fa-IR', { day: 'numeric' }) : '—';
  const month = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('fa-IR', { month: 'long' }) : '';
  return `
    <div class="event-item reveal">
      <div class="event-date"><span class="day">${day}</span><span class="month">${month}</span></div>
      <div class="event-info">
        <h3>${esc(c.title)}</h3>
        <div class="meta">
          ${c.persian_date ? `<span>${esc(c.persian_date)}</span>` : ''}
          ${c.time_note ? `<span>${esc(c.time_note)}</span>` : ''}
          ${c.location ? `<span>${esc(c.location)}</span>` : ''}
        </div>
      </div>
      ${c.is_featured ? '<span class="event-badge">ویژه</span>' : ''}
    </div>`;
}

async function loadHome(settings) {
  // متن‌های هیرو از تنظیمات
  document.getElementById('heroBadge').textContent = settings.hero_badge || 'تأسیس ۱۳۲۰ · سادات سیوجان';
  document.getElementById('heroTitle').textContent = settings.hero_title || 'حسینیه حضرت موسی‌بن‌جعفر (ع)';
  document.getElementById('heroSubtitle').textContent = settings.hero_subtitle || '';
  document.getElementById('statYears').textContent = settings.stat_years_value || '۸۵';
  document.getElementById('statYearsLbl').textContent = settings.stat_years_label || 'سال خدمت پیوسته';
  document.getElementById('statCer').textContent = settings.stat_ceremonies_value || '+۱۲۰';
  document.getElementById('statCerLbl').textContent = settings.stat_ceremonies_label || 'مراسم در سال';
  document.getElementById('statProg').textContent = settings.stat_programs_value || '+۴۰۰';
  document.getElementById('statProgLbl').textContent = settings.stat_programs_label || 'برنامه فرهنگی و عبادی';

  // اخبار
  const newsBox = document.getElementById('latestNews');
  try {
    const news = await apiGet('/news', { limit: 3 });
    newsBox.innerHTML = news.data.length
      ? news.data.map(newsCard).join('')
      : `<div class="empty-state">${ICONS.empty}<p>خبری منتشر نشده است.</p></div>`;
  } catch {
    newsBox.innerHTML = `<div class="empty-state">${ICONS.empty}<p>خطا در بارگذاری اخبار.</p></div>`;
  }

  // مراسم پیش‌رو
  const eventsBox = document.getElementById('upcomingEvents');
  try {
    const events = await apiGet('/ceremonies', { limit: 4, upcoming: 1 });
    eventsBox.innerHTML = events.data.length
      ? events.data.map(eventItem).join('')
      : `<div class="empty-state">${ICONS.empty}<p>مراسم پیش‌رویی ثبت نشده است.</p></div>`;
  } catch {
    eventsBox.innerHTML = `<div class="empty-state">${ICONS.empty}<p>خطا در بارگذاری مراسم.</p></div>`;
  }

  // گالری
  const galBox = document.getElementById('homeGallery');
  try {
    const gal = await apiGet('/gallery', { limit: 8 });
    galBox.innerHTML = gal.data
      .map(
        (g, i) => `
        <button class="gallery-item reveal" data-index="${i}" aria-label="${esc(g.title)}">
          ${g.type === 'video' ? `<video src="${esc(g.src)}" preload="metadata" muted playsinline></video><span class="play">${ICONS.play}</span>` : `<img src="${esc(g.src)}" alt="${esc(g.title)}" loading="lazy">`}
          <span class="cap">${esc(g.title)}</span>
        </button>`
      )
      .join('');
    galBox.querySelectorAll('.gallery-item').forEach((btn) =>
      btn.addEventListener('click', () => lightbox.open(gal.data, Number(btn.dataset.index)))
    );
  } catch {
    galBox.innerHTML = '';
  }

  stagger(newsBox);
  stagger(eventsBox);
  stagger(galBox);
  initReveal();
}

boot().then((settings) => {
  initHero3D(document.getElementById('heroCanvas'));
  loadHome(settings);
});
