/* Public site interactions: header, mobile menu, reveal, lightbox, forms */
(function () {
  'use strict';

  /* ---------- Header shadow + back-to-top ---------- */
  var header = document.getElementById('siteHeader');
  var backToTop = document.getElementById('backToTop');
  function onScroll() {
    var y = window.scrollY || document.documentElement.scrollTop;
    if (header) header.classList.toggle('is-scrolled', y > 8);
    if (backToTop) backToTop.classList.toggle('is-visible', y > 520);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (backToTop) {
    backToTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- Mobile menu ---------- */
  var menuToggle = document.getElementById('menuToggle');
  var mobileNav = document.getElementById('mobileNav');
  var navOverlay = document.getElementById('navOverlay');
  var mobileClose = document.getElementById('mobileClose');

  function setMenuOpen(open) {
    if (!mobileNav || !menuToggle) return;
    mobileNav.classList.toggle('is-open', open);
    if (navOverlay) navOverlay.classList.toggle('is-open', open);
    menuToggle.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuToggle.setAttribute('aria-label', open ? 'بستن منو' : 'باز کردن منو');
    document.body.style.overflow = open ? 'hidden' : '';
    if (open && mobileClose) {
      try { mobileClose.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function menuIsOpen() { return mobileNav && mobileNav.classList.contains('is-open'); }

  if (menuToggle) menuToggle.addEventListener('click', function () { setMenuOpen(!menuIsOpen()); });
  if (mobileClose) mobileClose.addEventListener('click', function () { setMenuOpen(false); });
  if (navOverlay) navOverlay.addEventListener('click', function () { setMenuOpen(false); });
  if (mobileNav) {
    mobileNav.querySelectorAll('a[href]').forEach(function (a) {
      a.addEventListener('click', function () { setMenuOpen(false); });
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuIsOpen()) setMenuOpen(false);
  });
  window.addEventListener('resize', function () {
    if (window.innerWidth >= 992 && menuIsOpen()) setMenuOpen(false);
  });

  /* ---------- Reveal on scroll ---------- */
  var revealEls = document.querySelectorAll('.reveal:not(.is-visible)');
  if ('IntersectionObserver' in window && revealEls.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Lightbox gallery ---------- */
  var lightbox = document.getElementById('lightbox');
  var lbMedia = document.getElementById('lightboxMedia');
  var lbTitle = document.getElementById('lightboxTitle');
  var lbClose = document.getElementById('lightboxClose');
  var lbPrev = document.getElementById('lightboxPrev');
  var lbNext = document.getElementById('lightboxNext');
  var triggers = Array.prototype.slice.call(document.querySelectorAll('[data-lightbox]'));
  var currentIndex = 0;
  var lastTrigger = null;

  function youtubeId(url) {
    var m = String(url || '').match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    return m ? m[1] : '';
  }
  function vimeoId(url) {
    var m = String(url || '').match(/vimeo\.com\/(\d+)/);
    return m ? m[1] : '';
  }
  function isDirectVideo(url) {
    return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(String(url || ''));
  }

  function renderMedia(item) {
    lbMedia.innerHTML = '';
    if (!item) return;
    var type = item.getAttribute('data-type') || 'image';
    var src = item.getAttribute('data-src') || '';
    var poster = item.getAttribute('data-poster') || '';
    var title = item.getAttribute('data-title') || '';

    if (type === 'video' && src) {
      var yt = youtubeId(src);
      var vm = vimeoId(src);
      if (yt) {
        var iframe = document.createElement('iframe');
        iframe.src = 'https://www.youtube.com/embed/' + yt + '?autoplay=1&rel=0';
        iframe.title = title || 'ویدئو';
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        iframe.allowFullscreen = true;
        lbMedia.appendChild(iframe);
      } else if (vm) {
        var vf = document.createElement('iframe');
        vf.src = 'https://player.vimeo.com/video/' + vm + '?autoplay=1';
        vf.title = title || 'ویدئو';
        vf.allow = 'autoplay; fullscreen; picture-in-picture';
        vf.allowFullscreen = true;
        lbMedia.appendChild(vf);
      } else if (isDirectVideo(src)) {
        var video = document.createElement('video');
        video.src = src;
        video.controls = true;
        video.autoplay = true;
        video.playsInline = true;
        if (poster) video.poster = poster;
        lbMedia.appendChild(video);
      } else {
        var ext = document.createElement('iframe');
        ext.src = src;
        ext.title = title || 'ویدئو';
        ext.allowFullscreen = true;
        lbMedia.appendChild(ext);
      }
    } else {
      var img = document.createElement('img');
      img.src = src || poster || '/assets/images/placeholders/gallery-1.svg';
      img.alt = title || '';
      lbMedia.appendChild(img);
    }
    if (lbTitle) lbTitle.textContent = title || '';
    var showNav = triggers.length > 1;
    if (lbPrev) lbPrev.style.display = showNav ? '' : 'none';
    if (lbNext) lbNext.style.display = showNav ? '' : 'none';
  }

  function openLightbox(index, trigger) {
    if (!lightbox) return;
    currentIndex = index;
    lastTrigger = trigger || triggers[index];
    renderMedia(triggers[index]);
    lightbox.hidden = false;
    requestAnimationFrame(function () { lightbox.classList.add('is-open'); });
    document.body.style.overflow = 'hidden';
    if (lbClose) { try { lbClose.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove('is-open');
    lbMedia.innerHTML = '';
    document.body.style.overflow = '';
    setTimeout(function () { lightbox.hidden = true; }, 240);
    if (lastTrigger) { try { lastTrigger.focus({ preventScroll: true }); } catch (e) {} }
  }
  function step(dir) {
    if (!triggers.length) return;
    currentIndex = (currentIndex + dir + triggers.length) % triggers.length;
    renderMedia(triggers[currentIndex]);
  }

  triggers.forEach(function (trigger, idx) {
    trigger.addEventListener('click', function () { openLightbox(idx, trigger); });
  });
  if (lbClose) lbClose.addEventListener('click', closeLightbox);
  if (lbPrev) lbPrev.addEventListener('click', function () { step(-1); });
  if (lbNext) lbNext.addEventListener('click', function () { step(1); });
  if (lightbox) {
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) closeLightbox();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (!lightbox || lightbox.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') step(1);  // RTL: left = next
    if (e.key === 'ArrowRight') step(-1);
    if (e.key === 'Tab') {
      var focusables = [lbPrev, lbNext, lbClose].filter(Boolean);
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- Copy buttons ---------- */
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy') || '';
      var original = btn.innerHTML;
      function done() {
        btn.textContent = 'کپی شد ✓';
        setTimeout(function () { btn.innerHTML = original; }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
      } else {
        fallbackCopy(text); done();
      }
    });
  });
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }


  /* ---------- 3D tilt: logo follows the mouse ---------- */
  var tiltEls = document.querySelectorAll('[data-tilt]');
  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (finePointer && !reducedMotion) {
    tiltEls.forEach(function (el) {
      var strength = parseFloat(el.getAttribute('data-tilt-strength') || '12');
      el.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / Math.max(r.width, 1);
        var py = (e.clientY - r.top) / Math.max(r.height, 1);
        var ry = (px - 0.5) * strength;
        var rx = (0.5 - py) * strength;
        el.classList.add('is-tilting');
        el.style.setProperty('--mx', (px * 100) + '%');
        el.style.setProperty('--my', (py * 100) + '%');
        el.style.transform = 'perspective(900px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) scale3d(1.025,1.025,1.025)';
      });
      el.addEventListener('pointerleave', function () {
        el.classList.remove('is-tilting');
        el.style.transform = '';
      });
    });
  }

  /* ---------- Contact form (AJAX) ---------- */
  var contactForm = document.getElementById('contactForm');
  var contactAlert = document.getElementById('contactAlert');
  function showContactAlert(msg, ok) {
    if (!contactAlert) return;
    contactAlert.textContent = msg;
    contactAlert.className = 'alert show ' + (ok ? 'alert-success' : 'alert-error');
  }
  if (contactForm) {
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = new FormData(contactForm);
      var name = String(data.get('name') || '').trim();
      var message = String(data.get('message') || '').trim();
      if (!name || !message) {
        showContactAlert('لطفاً نام و متن پیام را کامل کنید.', false);
        return;
      }
      var email = String(data.get('email') || '').trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showContactAlert('فرمت پست الکترونیکی نامعتبر است.', false);
        return;
      }
      var btn = contactForm.querySelector('button[type="submit"]');
      var old = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.textContent = 'در حال ارسال…'; }
      fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name,
          phone: String(data.get('phone') || '').trim(),
          email: email,
          subject: String(data.get('subject') || '').trim(),
          message: message
        })
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); })
        .then(function (res) {
          if (res.ok && res.data && res.data.ok) {
            showContactAlert(res.data.message || 'پیام شما با موفقیت ارسال شد.', true);
            contactForm.reset();
          } else {
            showContactAlert((res.data && res.data.error) || 'ارسال پیام ناموفق بود. دوباره تلاش کنید.', false);
          }
        })
        .catch(function () {
          var isStatic = /github\.io$/.test(window.location.hostname);
          showContactAlert(isStatic
            ? 'ارسال فرم در نسخه آنلاین فعال نیست؛ لطفاً با دکمه تماس یا ایتا و روبیکا در همین صفحه پیام دهید.'
            : 'ارتباط با سرور برقرار نشد. لطفاً دقایقی دیگر تلاش کنید.', false);
        })
        .finally(function () {
          if (btn) { btn.disabled = false; btn.innerHTML = old; }
        });
    });
  }
})();
