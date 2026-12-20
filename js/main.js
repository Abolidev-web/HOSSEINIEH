/* ============================================================
   حسینیه حضرت موسی بن جعفر (ع) — رفتارهای سایت
   ============================================================ */
(function () {
  'use strict';

  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

  /* ---------- پیام (toast) ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    $('span', t).textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3600);
  }

  /* ---------- هدر و بازگشت به بالا ---------- */
  const header = $('.site-header');
  const toTop = $('.to-top');
  function onScroll() {
    header.classList.toggle('scrolled', window.scrollY > 10);
    toTop.classList.toggle('show', window.scrollY > 500);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  /* ---------- منوی موبایل ---------- */
  const nav = $('.nav');
  const toggle = $('.nav-toggle');
  if (toggle && nav) {
    const use = $('use', toggle);
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      if (use) use.setAttribute('href', open ? '#ic-close' : '#ic-menu');
    });
    $$('.nav a', nav).forEach((a) =>
      a.addEventListener('click', () => {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        if (use) use.setAttribute('href', '#ic-menu');
      })
    );
  }

  /* ---------- نشانگر بخش فعال (اسکرول‌اسپای) ---------- */
  const navLinks = $$('.nav a');
  const spy = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          navLinks.forEach((a) =>
            a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id)
          );
        }
      });
    },
    { rootMargin: '-38% 0px -55% 0px' }
  );
  $$('section[id]').forEach((s) => spy.observe(s));

  /* ---------- انیمیشن ورود عناصر ---------- */
  const reveal = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          reveal.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  $$('.reveal').forEach((el) => reveal.observe(el));

  /* ---------- تاریخ شمسی و هجری ---------- */
  const dateEl = $('#topDate');
  if (dateEl) {
    let parts = [];
    try {
      parts.push(
        new Intl.DateTimeFormat('fa-IR', {
          year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
        }).format(new Date())
      );
    } catch (e) { /* مرورگر قدیمی */ }
    try {
      parts.push(
        new Intl.DateTimeFormat('fa-IR-u-ca-islamic-umalqura', {
          year: 'numeric', month: 'long', day: 'numeric'
        }).format(new Date()) + ' ه‍.ق'
      );
    } catch (e) { /* مرورگر قدیمی */ }
    dateEl.textContent = parts.join(' ◆ ');
  }

  /* ---------- ساعت فعلی ---------- */
  const clockEl = $('#clockNow');
  function updateClock() {
    if (!clockEl) return;
    try {
      clockEl.textContent = new Intl.DateTimeFormat('fa-IR', {
        hour: '2-digit', minute: '2-digit'
      }).format(new Date());
    } catch (e) {
      const d = new Date();
      clockEl.textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
    }
  }
  updateClock();
  setInterval(updateClock, 30000);

  /* ---------- مشخص‌کردن نماز بعدی (اوقات نمونه) ---------- */
  const prayerTimes = ['05:12', '06:34', '12:15', '17:58', '19:16'];
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  let nextIdx = prayerTimes.findIndex((t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m > nowMins;
  });
  if (nextIdx < 0) nextIdx = 0;
  $$('.prayer-item[data-idx]').forEach((el) => {
    if (Number(el.dataset.idx) === nextIdx) el.classList.add('next');
  });

  /* ---------- کپی شماره کارت ---------- */
  $$('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = btn.dataset.copy || '';
      if (!val) {
        toast('شماره کارت هنوز ثبت نشده است — به‌زودی اعلام می‌شود');
        return;
      }
      try {
        await navigator.clipboard.writeText(val);
        toast('شماره کارت با موفقیت کپی شد');
      } catch (e) {
        toast('امکان کپی خودکار نبود');
      }
    });
  });

  /* ---------- دکمه‌های «به‌زودی» ---------- */
  $$('[data-soon]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      toast('این بخش به‌زودی راه‌اندازی می‌شود');
    })
  );

  /* ---------- فرم تماس ---------- */
  const form = $('#contactForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      toast('پیام شما ثبت شد؛ به‌زودی با شما تماس می‌گیریم (نسخه نمونه)');
      form.reset();
    });
  }

  /* ---------- لایت‌باکس گالری ---------- */
  const figures = $$('.gallery-item');
  const lb = $('.lightbox');
  if (lb && figures.length) {
    const lbImg = $('#lbImg');
    const lbCount = $('#lbCounter');
    let idx = 0;

    function show(i) {
      idx = (i + figures.length) % figures.length;
      const img = $('img', figures[idx]);
      lbImg.src = img.src;
      lbImg.alt = img.alt || '';
      lbCount.textContent = idx + 1 + ' از ' + figures.length;
      lb.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
    function hide() {
      lb.classList.remove('open');
      document.body.style.overflow = '';
    }

    figures.forEach((fig, i) => fig.addEventListener('click', () => show(i)));
    $('.lb-close').addEventListener('click', hide);
    $('.lb-prev').addEventListener('click', (e) => { e.stopPropagation(); show(idx - 1); });
    $('.lb-next').addEventListener('click', (e) => { e.stopPropagation(); show(idx + 1); });
    lb.addEventListener('click', (e) => { if (e.target === lb) hide(); });
    document.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') hide();
      if (e.key === 'ArrowLeft') show(idx + 1);   // در چیدمان راست‌چین، چپ = بعدی
      if (e.key === 'ArrowRight') show(idx - 1);
    });
  }
})();
