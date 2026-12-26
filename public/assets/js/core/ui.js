/* رابط کاربری مشترک: هدر، منو، فوتر، انیمیشن ورود، بازگشت به بالا */
import { apiGet, esc } from './api.js';

const NAV_ITEMS = [
  { href: '/', label: 'صفحه اصلی', key: 'home' },
  { href: '/about', label: 'درباره حسینیه', key: 'about' },
  { href: '/news', label: 'اخبار و اطلاعیه‌ها', key: 'news' },
  { href: '/ceremonies', label: 'مراسم و مناسبت‌ها', key: 'ceremonies' },
  { href: '/gallery', label: 'گالری', key: 'gallery' },
  { href: '/donations', label: 'نذورات', key: 'donations' },
  { href: '/contact', label: 'ارتباط با ما', key: 'contact' },
];

const ICONS = {
  phone:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  instagram:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.5" fill="currentColor"/></svg>',
  telegram:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>',
  arrowUp:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>',
  chevron:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px"><path d="m15 18-6-6 6-6"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:22px;height:22px"><path d="M8 5v14l11-7z"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  empty:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.5"/></svg>',
};

export { ICONS };

function currentKey() {
  const path = location.pathname;
  if (path === '/') return 'home';
  if (path.startsWith('/about')) return 'about';
  if (path.startsWith('/news')) return 'news';
  if (path.startsWith('/ceremonies')) return 'ceremonies';
  if (path.startsWith('/gallery')) return 'gallery';
  if (path.startsWith('/donations')) return 'donations';
  if (path.startsWith('/contact')) return 'contact';
  return '';
}

export function mountChrome(settings) {
  const key = currentKey();
  const siteName = settings.site_name || 'حسینیه حضرت موسی‌بن‌جعفر (ع)';
  const tagline = settings.site_tagline || '';

  const navLinks = NAV_ITEMS.map(
    (i) => `<li><a href="${i.href}" class="${i.key === key ? 'active' : ''}">${i.label}</a></li>`
  ).join('');

  const mobileLinks = NAV_ITEMS.map(
    (i) => `<li><a href="${i.href}" class="${i.key === key ? 'active' : ''}">${i.label} ${ICONS.chevron}</a></li>`
  ).join('');

  const socials = [
    settings.social_instagram ? `<a href="${esc(settings.social_instagram)}" target="_blank" rel="noopener" aria-label="اینستاگرام">${ICONS.instagram}</a>` : '',
    settings.social_telegram ? `<a href="${esc(settings.social_telegram)}" target="_blank" rel="noopener" aria-label="تلگرام">${ICONS.telegram}</a>` : '',
  ]
    .filter(Boolean)
    .join('');

  const header = document.createElement('header');
  header.className = 'site-header';
  header.innerHTML = `
    ${settings.announcement ? `<div class="announcement">${esc(settings.announcement)}</div>` : ''}
    <div class="container header-row">
      <a class="brand" href="/" aria-label="${esc(siteName)}">
        <img src="/assets/img/logo.svg" alt="لوگوی حسینیه" width="40" height="40">
        <span>${esc(siteName)}<small>${esc(tagline)}</small></span>
      </a>
      <nav class="main-nav" aria-label="منوی اصلی"><ul>${navLinks}</ul></nav>
      <div class="header-actions">
        <a class="btn btn-gold btn-sm" href="/donations">نذورات</a>
        <button class="menu-toggle" id="menuToggle" aria-label="باز و بسته کردن منو" aria-expanded="false">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>`;

  const mobileNav = document.createElement('nav');
  mobileNav.className = 'mobile-nav';
  mobileNav.id = 'mobileNav';
  mobileNav.setAttribute('aria-label', 'منوی موبایل');
  mobileNav.innerHTML = `<ul>${mobileLinks}</ul><div class="container"><a class="btn btn-gold btn-block" href="/donations">نذورات و کمک‌های مردمی</a></div>`;

  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="container footer-grid">
      <div class="footer-brand">
        <img src="/assets/img/logo.svg" alt="لوگوی حسینیه" width="64" height="64">
        <h3>${esc(siteName)}</h3>
        <p>${esc(settings.footer_text || '')}</p>
        ${socials ? `<div class="socials">${socials}</div>` : ''}
      </div>
      <div class="footer-col">
        <h4>دسترسی سریع</h4>
        <ul>
          <li><a href="/about">درباره حسینیه</a></li>
          <li><a href="/news">اخبار و اطلاعیه‌ها</a></li>
          <li><a href="/ceremonies">مراسم و مناسبت‌ها</a></li>
          <li><a href="/gallery">گالری تصاویر</a></li>
          <li><a href="/donations">نذورات و کمک‌ها</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h4>پیوندها</h4>
        <ul>
          <li><a href="/contact">ارتباط با ما</a></li>
          <li><a href="/news">آخرین اخبار</a></li>
          <li><a href="/ceremonies">مراسم پیش‌رو</a></li>
          <li><a href="/admin">پنل مدیریت</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h4>تماس با حسینیه</h4>
        <ul class="footer-contact">
          ${settings.contact_address ? `<li>${ICONS.pin}<span>${esc(settings.contact_address)}</span></li>` : ''}
          ${settings.contact_phone ? `<li>${ICONS.phone}<span dir="ltr">${esc(settings.contact_phone)}</span></li>` : ''}
          ${settings.contact_email ? `<li>${ICONS.mail}<span dir="ltr">${esc(settings.contact_email)}</span></li>` : ''}
          ${settings.contact_hours ? `<li>${ICONS.clock}<span>${esc(settings.contact_hours)}</span></li>` : ''}
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <div class="container">© ${new Date().getFullYear()} ${esc(siteName)} — تمامی حقوق محفوظ است.</div>
    </div>`;

  const toTop = document.createElement('button');
  toTop.className = 'to-top';
  toTop.id = 'toTop';
  toTop.setAttribute('aria-label', 'بازگشت به بالای صفحه');
  toTop.innerHTML = ICONS.arrowUp;

  document.body.prepend(mobileNav);
  document.body.prepend(header);
  document.body.appendChild(footer);
  document.body.appendChild(toTop);

  // قرارگیری منوی موبایل دقیقاً زیر هدر (با احتساب نوار اطلاع‌رسانی)
  const syncMobileNavTop = () => {
    mobileNav.style.top = `${header.offsetHeight}px`;
    mobileNav.style.maxHeight = `calc(100dvh - ${header.offsetHeight}px)`;
  };
  syncMobileNavTop();
  window.addEventListener('resize', syncMobileNavTop);

  // هدر هنگام اسکرول
  const onScroll = () => {
    header.classList.toggle('scrolled', window.scrollY > 24);
    toTop.classList.toggle('show', window.scrollY > 500);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // منوی موبایل
  const toggle = header.querySelector('#menuToggle');
  toggle.addEventListener('click', () => {
    const open = mobileNav.classList.toggle('open');
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  });
  mobileNav.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => {
      mobileNav.classList.remove('open');
      toggle.classList.remove('open');
    })
  );

  toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

export function initReveal(scope = document) {
  const items = scope.querySelectorAll('.reveal');
  if (!items.length) return;
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );
  items.forEach((el) => io.observe(el));
}

export function stagger(container, selector = ':scope > *') {
  const children = container.querySelectorAll(selector);
  children.forEach((el, i) => {
    el.style.setProperty('--reveal-delay', `${Math.min(i * 70, 420)}ms`);
  });
}

export async function boot() {
  let settings = {};
  try {
    settings = await apiGet('/settings');
  } catch {
    settings = {};
  }
  mountChrome(settings);
  initReveal();
  return settings;
}
