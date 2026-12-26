/* Admin panel: login + real CRUD against /api/admin (SQLite-backed) */
(function () {
  'use strict';

  var FA = '۰۱۲۳۴۵۶۷۸۹';
  function pd(v) { return String(v == null ? '' : v).replace(/[0-9]/g, function (d) { return FA[+d]; }); }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function faDate(v) {
    if (!v) return '—';
    var d = new Date(String(v).replace(' ', 'T'));
    if (isNaN(d.getTime())) return String(v);
    try { return new Intl.DateTimeFormat('fa-IR').format(d); } catch (e) { return String(v).slice(0, 10); }
  }
  function $(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ============ Login page ============ */
  var loginForm = $('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var alert = $('loginAlert');
      function show(msg, ok) {
        if (!alert) return;
        alert.textContent = msg;
        alert.className = 'alert show ' + (ok ? 'alert-success' : 'alert-error');
      }
      var username = loginForm.username.value.trim();
      var password = loginForm.password.value;
      if (!username || !password) { show('نام کاربری و رمز عبور را وارد کنید.', false); return; }
      fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username, password: password })
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); })
        .then(function (res) {
          if (res.ok && res.data.ok) {
            if (res.data.token) { try { localStorage.setItem('hosseinieh_admin_token', res.data.token); } catch (e) {} }
            var target = res.data.redirect || '/admin';
            if (res.data.token && target.indexOf('t=') === -1) target += (target.indexOf('?') === -1 ? '?' : '&') + 't=' + encodeURIComponent(res.data.token);
            window.location.href = target;
          } else {
            show((res.data && res.data.error) || 'ورود ناموفق بود.', false);
          }
        })
        .catch(function () { loginForm.submit(); });
    });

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

  // Already signed in (token kept from a previous visit)? Go straight to the panel.
  var existingToken = '';
  try { existingToken = localStorage.getItem('hosseinieh_admin_token') || ''; } catch (e) {}
  if (existingToken) {
    fetch('/api/admin/me?t=' + encodeURIComponent(existingToken), { headers: { 'X-Admin-Token': existingToken }, credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (me) {
        if (!me) return;
        var box = $('existingSession');
        if (!box) { window.location.href = '/admin'; return; }
        var label = me.full_name || me.username || '';
        var txt = $('existingSessionText');
        if (txt) txt.textContent = 'شما با حساب «' + label + '» وارد شده‌اید.';
        box.style.display = 'block';
        var sw = $('switchAccountBtn');
        if (sw) sw.addEventListener('click', function () {
          try { localStorage.removeItem('hosseinieh_admin_token'); } catch (e) {}
          fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
            .then(function () { window.location.reload(); })
            .catch(function () { window.location.reload(); });
        });
      })
      .catch(function () {});
  }
    return;
  }

  /* ============ Dashboard ============ */
  var adminAlert = $('adminAlert');
  var toastWrap = $('toastWrap');
  var state = {
    me: null,
    news: [], ceremonies: [], gallery: [], donations: [], contacts: [], admins: [], settings: {},
    editing: {} // formId -> current item for edit (keeps existing image paths)
  };

  function toast(msg, isError) {
    if (!toastWrap) return;
    var t = document.createElement('div');
    t.className = 'toast' + (isError ? ' error' : '');
    t.textContent = msg;
    toastWrap.appendChild(t);
    setTimeout(function () { t.remove(); }, 3400);
  }
  function showAlert(msg, ok) {
    if (!adminAlert) return;
    adminAlert.textContent = msg;
    adminAlert.className = 'alert show ' + (ok ? 'alert-success' : 'alert-error');
    if (ok) setTimeout(function () { adminAlert.className = 'alert'; }, 4200);
  }

  var memoryAdminToken = '';
  function getAdminToken() {
    if (memoryAdminToken) return memoryAdminToken;
    try { return localStorage.getItem('hosseinieh_admin_token') || ''; } catch (e) { return ''; }
  }
  function setAdminToken(t) {
    if (t) memoryAdminToken = t;
    try { if (t) localStorage.setItem('hosseinieh_admin_token', t); } catch (e) {}
  }
  function clearAdminToken() {
    memoryAdminToken = '';
    try { localStorage.removeItem('hosseinieh_admin_token'); } catch (e) {}
  }
  (function consumeUrlToken() {
    var rawHash = window.location.hash || '';
    var fromHash = rawHash.match(/t=([^&]+)/);
    var fromQuery = null;
    try { fromQuery = new URLSearchParams(window.location.search).get('t'); } catch (e) {}
    if (fromQuery) setAdminToken(fromQuery);
    else if (fromHash) setAdminToken(decodeURIComponent(fromHash[1]));
    if (fromHash) { try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {} }
  })();

  function api(path, options) {
    options = options || {};
    options.credentials = 'same-origin';
    var tk = getAdminToken();
    if (tk) {
      options.headers = Object.assign({}, options.headers || {}, { 'X-Admin-Token': tk });
      path += (path.indexOf('?') === -1 ? '?' : '&') + 't=' + encodeURIComponent(tk);
    }
    return fetch(path, options).then(function (r) {
      return r.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = { error: text }; }
        if (r.status === 401) {
          clearAdminToken();
          window.location.href = '/admin/login';
          throw new Error('نشست شما پایان یافته است.');
        }
        if (!r.ok) throw new Error((data && data.error) || 'خطایی رخ داده است.');
        return data;
      });
    });
  }
  function jsonOpts(method, body) {
    return { method: method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  }

  /* ---------- Section routing ---------- */
  var TITLES = {
    dashboard: 'داشبورد', news: 'اخبار و اطلاعیه‌ها', ceremonies: 'مراسم و مناسبت‌ها',
    gallery: 'گالری تصاویر و ویدئوها', donations: 'نذورات و اطلاعات پرداخت',
    contacts: 'دریافت پیام', settings: 'تنظیمات سایت و محتوا',
    admins: 'مدیران سیستم', security: 'تغییر رمز عبور'
  };
  function activateSection(key) {
    if (!TITLES[key]) key = 'dashboard';
    qsa('.admin-section').forEach(function (s) {
      s.classList.toggle('hidden', s.id !== 'section-' + key);
    });
    qsa('[data-section-link]').forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('data-section-link') === key);
    });
    var title = $('pageTitle');
    if (title) title.textContent = TITLES[key];
    closeSidebar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  window.addEventListener('hashchange', function () {
    activateSection((window.location.hash || '#dashboard').slice(1));
  });

  /* ---------- Sidebar (mobile) ---------- */
  var sidebar = $('adminSidebar');
  var sideOverlay = $('sideOverlay');
  function closeSidebar() {
    if (sidebar) sidebar.classList.remove('is-open');
    if (sideOverlay) sideOverlay.classList.remove('is-open');
  }
  var sideToggle = $('sideToggle');
  if (sideToggle) sideToggle.addEventListener('click', function () {
    if (!sidebar) return;
    var open = sidebar.classList.toggle('is-open');
    if (sideOverlay) sideOverlay.classList.toggle('is-open', open);
  });
  if (sideOverlay) sideOverlay.addEventListener('click', closeSidebar);

  /* ---------- Generic entity helpers ---------- */
  function setField(form, name, value) {
    var el = form.elements.namedItem(name);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!value;
    else el.value = value == null ? '' : value;
  }
  function getField(form, name) {
    var el = form.elements.namedItem(name);
    return el ? el.value : '';
  }
  function resetForm(form) {
    form.reset();
    qsa('input[type="hidden"]', form).forEach(function (i) { i.value = ''; });
  }
  function showForm(id) { var f = $(id); if (f) f.classList.remove('hidden'); }
  function hideForm(id) { var f = $(id); if (f) f.classList.add('hidden'); }

  qsa('[data-toggle-form]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-toggle-form');
      var form = $(id);
      if (!form) return;
      var willShow = form.classList.contains('hidden');
      if (willShow) { resetForm(form); syncGalleryType(form); }
      form.classList.toggle('hidden', !willShow);
      if (willShow) {
        var first = qs('input[name="title"], input[name="username"]', form);
        if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
      }
    });
  });
  qsa('[data-cancel-form]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-cancel-form');
      var form = $(id);
      if (form) resetForm(form);
      hideForm(id);
      delete state.editing[id];
    });
  });

  function confirmDelete(label) {
    return window.confirm('آیا از حذف «' + label + '» مطمئن هستید؟ این عمل قابل بازگشت نیست.');
  }

  /* ---------- Stats ---------- */
  function renderStats() {
    var published = state.news.filter(function (n) { return n.status === 'published'; }).length;
    var active = state.ceremonies.filter(function (c) { return c.status === 'active'; }).length;
    var unread = state.contacts.filter(function (c) { return !c.read; }).length;
    if ($('statNews')) $('statNews').textContent = pd(published);
    if ($('statCeremonies')) $('statCeremonies').textContent = pd(active);
    if ($('statGallery')) $('statGallery').textContent = pd(state.gallery.length);
    if ($('statContacts')) $('statContacts').textContent = pd(unread);
    var badge = $('unreadBadge');
    if (badge) {
      badge.classList.toggle('hidden', unread === 0);
      badge.textContent = pd(unread);
    }
  }

  function rowButtons(kind, id, extra) {
    return '<button class="btn btn-outline btn-sm" type="button" data-action="edit" data-kind="' + kind + '" data-id="' + id + '">ویرایش</button>' +
      (extra || '') +
      '<button class="btn btn-danger btn-sm" type="button" data-action="delete" data-kind="' + kind + '" data-id="' + id + '">حذف</button>';
  }

  /* ---------- News ---------- */
  function renderNews() {
    var wrap = $('newsList');
    if (!wrap) return;
    if (!state.news.length) { wrap.innerHTML = '<p class="muted">هنوز خبری ثبت نشده است.</p>'; return; }
    wrap.innerHTML = state.news.map(function (n) {
      var thumb = n.image
        ? '<img class="entity-thumb" src="' + esc(n.image) + '" alt="">'
        : '<span class="entity-thumb" style="display:grid;place-items:center;color:var(--muted)">✦</span>';
      var meta = [n.category || '', n.status === 'draft' ? 'پیش‌نویس' : 'منتشرشده', faDate(n.published_at), 'بازدید: ' + pd(n.views || 0)]
        .filter(Boolean).join(' • ');
      return '<div class="entity-row">' + thumb +
        '<div class="entity-main"><div class="entity-title">' + esc(n.title) + '</div><div class="entity-meta">' + esc(meta) + '</div></div>' +
        '<div class="row-actions">' + rowButtons('news', n.id) + '</div></div>';
    }).join('');
  }
  function loadNews() {
    return api('/api/admin/news').then(function (d) { state.news = d.items || []; renderNews(); renderStats(); });
  }
  function fillNews(item) {
    var form = $('newsForm');
    state.editing.newsForm = item;
    setField(form, 'id', item.id);
    setField(form, 'title', item.title);
    setField(form, 'category', item.category);
    setField(form, 'author', item.author);
    setField(form, 'summary', item.summary);
    setField(form, 'body', item.body);
    setField(form, 'status', item.status || 'published');
    if (item.published_at) setField(form, 'published_at', String(item.published_at).replace(' ', 'T').slice(0, 16));
    setField(form, 'image_url', '');
    showForm('newsForm');
  }

  /* ---------- Ceremonies ---------- */
  function renderCeremonies() {
    var wrap = $('ceremonyList');
    if (!wrap) return;
    if (!state.ceremonies.length) { wrap.innerHTML = '<p class="muted">مراسمی ثبت نشده است.</p>'; return; }
    wrap.innerHTML = state.ceremonies.map(function (c) {
      var thumb = c.image
        ? '<img class="entity-thumb" src="' + esc(c.image) + '" alt="">'
        : '<span class="entity-thumb" style="display:grid;place-items:center;color:var(--muted)">✦</span>';
      var meta = [c.type || '', c.recurring ? 'برنامه ثابت هفتگی' : (c.date ? pd(c.date) : ''), c.time ? 'ساعت ' + pd(c.time) : '', c.location || '', c.status === 'inactive' ? 'غیرفعال' : 'فعال']
        .filter(Boolean).join(' • ');
      return '<div class="entity-row">' + thumb +
        '<div class="entity-main"><div class="entity-title">' + esc(c.title) + '</div><div class="entity-meta">' + esc(meta) + '</div></div>' +
        '<div class="row-actions">' + rowButtons('ceremonies', c.id) + '</div></div>';
    }).join('');
  }
  function loadCeremonies() {
    return api('/api/admin/ceremonies').then(function (d) { state.ceremonies = d.items || []; renderCeremonies(); renderStats(); });
  }
  function fillCeremony(item) {
    var form = $('ceremonyForm');
    state.editing.ceremonyForm = item;
    setField(form, 'id', item.id);
    setField(form, 'title', item.title);
    setField(form, 'type', item.type);
    setField(form, 'date', item.date);
    setField(form, 'time', item.time);
    setField(form, 'location', item.location);
    setField(form, 'description', item.description);
    setField(form, 'recurring', item.recurring);
    setField(form, 'status', item.status || 'active');
    setField(form, 'image_url', '');
    showForm('ceremonyForm');
  }

  /* ---------- Gallery ---------- */
  function syncGalleryType(form) {
    if (!form) return;
    var typeEl = form.elements.namedItem('type');
    var type = typeEl ? typeEl.value : 'image';
    var fileWrap = $('galleryFileWrap');
    var videoWrap = $('galleryVideoWrap');
    if (fileWrap) fileWrap.classList.toggle('hidden', type === 'video');
    if (videoWrap) videoWrap.classList.toggle('hidden', type !== 'video');
  }
  function renderGallery() {
    var wrap = $('galleryList');
    if (!wrap) return;
    if (!state.gallery.length) { wrap.innerHTML = '<p class="muted">گالری خالی است.</p>'; return; }
    wrap.innerHTML = state.gallery.map(function (g) {
      var thumb = (g.type === 'image' && g.file_path)
        ? '<img class="entity-thumb" src="' + esc(g.file_path) + '" alt="">'
        : '<span class="entity-thumb" style="display:grid;place-items:center;color:var(--muted);font-weight:800">▶</span>';
      var meta = [(g.type === 'video' ? 'ویدئو' : 'تصویر'), g.description || ''].filter(Boolean).join(' • ');
      return '<div class="entity-row">' + thumb +
        '<div class="entity-main"><div class="entity-title">' + esc(g.title) + '</div><div class="entity-meta">' + esc(meta) + '</div></div>' +
        '<div class="row-actions">' + rowButtons('gallery', g.id) + '</div></div>';
    }).join('');
  }
  function loadGallery() {
    return api('/api/admin/gallery').then(function (d) { state.gallery = d.items || []; renderGallery(); renderStats(); });
  }
  function fillGallery(item) {
    var form = $('galleryForm');
    state.editing.galleryForm = item;
    setField(form, 'id', item.id);
    setField(form, 'title', item.title);
    setField(form, 'type', item.type || 'image');
    setField(form, 'description', item.description);
    setField(form, 'video_url', item.video_url);
    setField(form, 'sort_order', item.sort_order || 0);
    syncGalleryType(form);
    showForm('galleryForm');
  }

  /* ---------- Donations ---------- */
  function renderDonations() {
    var wrap = $('donationList');
    if (!wrap) return;
    if (!state.donations.length) { wrap.innerHTML = '<p class="muted">موردی ثبت نشده است.</p>'; return; }
    wrap.innerHTML = state.donations.map(function (d) {
      var thumb = d.qr_image
        ? '<img class="entity-thumb" src="' + esc(d.qr_image) + '" alt="">'
        : '<span class="entity-thumb" style="display:grid;place-items:center;color:var(--muted)">✦</span>';
      var meta = [d.active ? 'فعال' : 'غیرفعال', (d.account_info || '').slice(0, 42)].filter(Boolean).join(' • ');
      return '<div class="entity-row">' + thumb +
        '<div class="entity-main"><div class="entity-title">' + esc(d.title) + '</div><div class="entity-meta">' + esc(meta) + '</div></div>' +
        '<div class="row-actions">' + rowButtons('donations', d.id) + '</div></div>';
    }).join('');
  }
  function loadDonations() {
    return api('/api/admin/donations').then(function (d) { state.donations = d.items || []; renderDonations(); });
  }
  function fillDonation(item) {
    var form = $('donationForm');
    state.editing.donationForm = item;
    setField(form, 'id', item.id);
    setField(form, 'title', item.title);
    setField(form, 'description', item.description);
    setField(form, 'account_info', item.account_info);
    setField(form, 'payment_methods', item.payment_methods);
    setField(form, 'sort_order', item.sort_order || 0);
    setField(form, 'active', item.active);
    setField(form, 'qr_url', '');
    showForm('donationForm');
  }

  /* ---------- Contacts ---------- */
  function renderContacts() {
    var wrap = $('contactList');
    if (!wrap) return;
    if (!state.contacts.length) { wrap.innerHTML = '<p class="muted">پیامی دریافت نشده است.</p>'; }
    else {
      wrap.innerHTML = state.contacts.map(function (c) {
        var meta = [c.phone || '', c.email || '', faDate(c.created_at), c.read ? 'خوانده‌شده' : 'خوانده‌نشده'].filter(Boolean).join(' • ');
        return '<div class="entity-row' + (c.read ? '' : ' entity-unread') + '">' +
          '<div class="entity-main">' +
            '<div class="entity-title">' + esc(c.name) + (c.subject ? ' — ' + esc(c.subject) : '') + '</div>' +
            '<div class="entity-meta">' + esc(meta) + '</div>' +
            '<details style="margin-top:5px"><summary style="cursor:pointer;color:var(--emerald-800);font-weight:700;font-size:.85rem">متن پیام</summary>' +
            '<div style="margin-top:6px;white-space:pre-wrap;color:#3c5046">' + esc(c.message) + '</div></details>' +
          '</div>' +
          '<div class="row-actions">' +
            '<button class="btn btn-outline btn-sm" type="button" data-action="toggle-read" data-id="' + c.id + '">' + (c.read ? 'خوانده‌نشده کردن' : 'خواندم') + '</button>' +
            '<button class="btn btn-danger btn-sm" type="button" data-action="delete-contact" data-id="' + c.id + '">حذف</button>' +
          '</div></div>';
      }).join('');
    }
    var recent = $('recentContacts');
    if (recent) {
      recent.innerHTML = state.contacts.length
        ? state.contacts.slice(0, 4).map(function (c) {
            return '<div class="mini-row"><strong>' + esc(c.name) + '</strong>' +
              (c.subject ? ' — ' + esc(c.subject) : '') +
              '<div class="muted" style="font-size:.82rem">' + esc((c.message || '').slice(0, 90)) + '…</div></div>';
          }).join('')
        : '<p class="muted">پیامی دریافت نشده است.</p>';
    }
    renderStats();
  }
  function loadContacts() {
    return api('/api/admin/contacts').then(function (d) { state.contacts = d.items || []; renderContacts(); });
  }

  /* ---------- Settings ---------- */
  function loadSettings() {
    return api('/api/admin/settings').then(function (s) {
      state.settings = s || {};
      var form = $('settingsForm');
      if (!form) return;
      Object.keys(state.settings).forEach(function (key) {
        var el = form.elements.namedItem(key);
        if (el) el.value = state.settings[key] == null ? '' : state.settings[key];
      });
    });
  }

  /* ---------- Admins ---------- */
  function renderAdmins() {
    var wrap = $('adminList');
    if (!wrap) return;
    if (!state.admins.length) { wrap.innerHTML = '<p class="muted">مدیر‌ی ثبت نشده است.</p>'; return; }
    wrap.innerHTML = state.admins.map(function (a) {
      var isSelf = state.me && a.id === state.me.id;
      var del = isSelf ? '' : '<button class="btn btn-danger btn-sm" type="button" data-action="delete-admin" data-id="' + a.id + '">حذف</button>';
      return '<div class="entity-row">' +
        '<div class="entity-main"><div class="entity-title">' + esc(a.full_name || a.username) + (isSelf ? ' (حساب شما)' : '') + '</div>' +
        '<div class="entity-meta">' + esc(a.username) + ' • ' + faDate(a.created_at) + '</div></div>' +
        '<div class="row-actions">' +
          '<button class="btn btn-outline btn-sm" type="button" data-action="edit-admin" data-id="' + a.id + '">ویرایش</button>' + del +
        '</div></div>';
    }).join('');
  }
  function loadAdmins() {
    return api('/api/admin/admins').then(function (d) { state.admins = d.items || []; renderAdmins(); });
  }

  /* ---------- Form submissions ---------- */
  function buildImageFormData(form, fileName, urlName, currentPath) {
    var fd = new FormData(form);
    var fileInput = form.elements.namedItem(fileName);
    var urlInput = form.elements.namedItem(urlName);
    var hasFile = fileInput && fileInput.files && fileInput.files.length;
    var urlVal = urlInput ? urlInput.value.trim() : '';
    if (urlInput) fd.delete(urlName);
    if (!hasFile) {
      // Keep existing image on edit, or use pasted URL on create
      fd.set(fileName === 'image' ? 'image' : fileName, urlVal || currentPath || '');
    }
    return fd;
  }

  var newsForm = $('newsForm');
  if (newsForm) newsForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = getField(newsForm, 'id');
    var current = state.editing.newsForm;
    var fd = buildImageFormData(newsForm, 'image', 'image_url', current && current.image);
    var url = '/api/admin/news' + (id ? '/' + id : '');
    api(url, { method: id ? 'PUT' : 'POST', body: fd })
      .then(function () {
        toast(id ? 'خبر به‌روزرسانی شد.' : 'خبر منتشر شد.');
        hideForm('newsForm'); resetForm(newsForm); delete state.editing.newsForm;
        return loadNews();
      })
      .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
  });

  var ceremonyForm = $('ceremonyForm');
  if (ceremonyForm) ceremonyForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = getField(ceremonyForm, 'id');
    var current = state.editing.ceremonyForm;
    var fd = buildImageFormData(ceremonyForm, 'image', 'image_url', current && current.image);
    // Checkbox -> 1/0 handled by backend; ensure explicit value
    fd.set('recurring', ceremonyForm.elements.namedItem('recurring').checked ? '1' : '0');
    api('/api/admin/ceremonies' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: fd })
      .then(function () {
        toast(id ? 'مراسم به‌روزرسانی شد.' : 'مراسم ثبت شد.');
        hideForm('ceremonyForm'); resetForm(ceremonyForm); delete state.editing.ceremonyForm;
        return loadCeremonies();
      })
      .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
  });

  var galleryForm = $('galleryForm');
  if (galleryForm) {
    var gt = galleryForm.elements.namedItem('type');
    if (gt) gt.addEventListener('change', function () { syncGalleryType(galleryForm); });
    galleryForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var id = getField(galleryForm, 'id');
      var fd = new FormData(galleryForm);
      api('/api/admin/gallery' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: fd })
        .then(function () {
          toast(id ? 'مورد گالری به‌روزرسانی شد.' : 'به گالری افزوده شد.');
          hideForm('galleryForm'); resetForm(galleryForm); syncGalleryType(galleryForm); delete state.editing.galleryForm;
          return loadGallery();
        })
        .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
    });
  }

  var donationForm = $('donationForm');
  if (donationForm) donationForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = getField(donationForm, 'id');
    var current = state.editing.donationForm;
    var fd = buildImageFormData(donationForm, 'qr', 'qr_url', current && current.qr_image);
    fd.set('active', donationForm.elements.namedItem('active').checked ? '1' : '0');
    api('/api/admin/donations' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: fd })
      .then(function () {
        toast('اطلاعات نذورات ذخیره شد.');
        hideForm('donationForm'); resetForm(donationForm); delete state.editing.donationForm;
        return loadDonations();
      })
      .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
  });

  var settingsForm = $('settingsForm');
  if (settingsForm) settingsForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var body = {};
    qsa('input[name], textarea[name], select[name]', settingsForm).forEach(function (el) {
      body[el.name] = el.value;
    });
    api('/api/admin/settings', jsonOpts('PUT', body))
      .then(function () { toast('تنظیمات سایت ذخیره شد.'); showAlert('تنظیمات با موفقیت ذخیره شد و در سایت اعمال می‌شود.', true); })
      .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
  });

  var adminCreateForm = $('adminCreateForm');
  if (adminCreateForm) adminCreateForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var body = {
      username: getField(adminCreateForm, 'username'),
      full_name: getField(adminCreateForm, 'full_name'),
      password: getField(adminCreateForm, 'password')
    };
    api('/api/admin/admins', jsonOpts('POST', body))
      .then(function () { toast('حساب مدیر جدید ایجاد شد.'); resetForm(adminCreateForm); return loadAdmins(); })
      .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
  });

  var adminEditForm = $('adminEditForm');
  if (adminEditForm) adminEditForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = getField(adminEditForm, 'id');
    var body = { username: getField(adminEditForm, 'username'), full_name: getField(adminEditForm, 'full_name'), password: getField(adminEditForm, 'password') };
    api('/api/admin/admins/' + id, jsonOpts('PUT', body))
      .then(function () { toast('حساب مدیر به‌روزرسانی شد.'); hideForm('adminEditForm'); resetForm(adminEditForm); return loadAdmins(); })
      .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
  });

  var changeForm = $('changePasswordForm');
  if (changeForm) changeForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var current = getField(changeForm, 'current');
    var next = getField(changeForm, 'next');
    var confirmVal = getField(changeForm, 'confirm');
    if (next.length < 6) { toast('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.', true); return; }
    if (next !== confirmVal) { toast('تکرار رمز عبور جدید همخوانی ندارد.', true); return; }
    api('/api/auth/change-password', jsonOpts('POST', { current: current, next: next }))
      .then(function () {
        toast('رمز عبور با موفقیت تغییر یافت.');
        showAlert('رمز عبور با موفقیت تغییر یافت.', true);
        resetForm(changeForm);
        var mc = $('mustChangeAlert');
        if (mc) mc.className = 'alert alert-error';
        loadMe();
      })
      .catch(function (err) { toast(err.message, true); showAlert(err.message, false); });
  });

  /* ---------- Delegated row actions ---------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!btn) return;
    var action = btn.getAttribute('data-action');
    var kind = btn.getAttribute('data-kind');
    var id = +btn.getAttribute('data-id');

    function find(list) { return list.filter(function (x) { return x.id === id; })[0]; }

    if (action === 'edit') {
      if (kind === 'news') fillNews(find(state.news));
      else if (kind === 'ceremonies') fillCeremony(find(state.ceremonies));
      else if (kind === 'gallery') fillGallery(find(state.gallery));
      else if (kind === 'donations') fillDonation(find(state.donations));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (action === 'delete') {
      var item = find(state[kind]);
      if (!item || !confirmDelete(item.title || 'این مورد')) return;
      api('/api/admin/' + kind + '/' + id, { method: 'DELETE' })
        .then(function () {
          toast('حذف شد.');
          if (kind === 'news') return loadNews();
          if (kind === 'ceremonies') return loadCeremonies();
          if (kind === 'gallery') return loadGallery();
          if (kind === 'donations') return loadDonations();
        })
        .catch(function (err) { toast(err.message, true); });
    }
    if (action === 'toggle-read') {
      var c = find(state.contacts);
      if (!c) return;
      api('/api/admin/contacts/' + id + '/read', jsonOpts('PUT', { read: !c.read }))
        .then(function () { return loadContacts(); })
        .catch(function (err) { toast(err.message, true); });
    }
    if (action === 'delete-contact') {
      var cc = find(state.contacts);
      if (!cc || !confirmDelete('پیام «' + (cc.name || '') + '»')) return;
      api('/api/admin/contacts/' + id, { method: 'DELETE' })
        .then(function () { toast('پیام حذف شد.'); return loadContacts(); })
        .catch(function (err) { toast(err.message, true); });
    }
    if (action === 'edit-admin') {
      var a = find(state.admins);
      if (!a) return;
      var form = $('adminEditForm');
      setField(form, 'id', a.id);
      setField(form, 'username', a.username);
      setField(form, 'full_name', a.full_name);
      setField(form, 'password', '');
      showForm('adminEditForm');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (action === 'delete-admin') {
      var aa = find(state.admins);
      if (!aa || !confirmDelete('حساب «' + aa.username + '»')) return;
      api('/api/admin/admins/' + id, { method: 'DELETE' })
        .then(function () { toast('مدیر حذف شد.'); return loadAdmins(); })
        .catch(function (err) { toast(err.message, true); });
    }
  });

  var reloadContacts = $('reloadContacts');
  if (reloadContacts) reloadContacts.addEventListener('click', function () { loadContacts(); });

  var logoutBtn = $('logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', function () {
    clearAdminToken();
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
      .then(function () { window.location.href = '/admin/login'; })
      .catch(function () { window.location.href = '/admin/login'; });
  });

  /* ---------- Init ---------- */
  function loadMe() {
    return api('/api/admin/me').then(function (me) {
      state.me = me;
      var welcome = $('adminWelcome');
      if (welcome && me && me.full_name) welcome.textContent = 'خوش آمدید، ' + me.full_name;
      var mc = $('mustChangeAlert');
      if (mc) {
        var params = new URLSearchParams(window.location.search);
        var forced = me && me.must_change;
        mc.classList.toggle('show', !!(forced || params.get('change') === '1'));
      }
      return me;
    }).catch(function () { /* api() redirects on 401 */ });
  }

  function init() {
    activateSection((window.location.hash || '#dashboard').slice(1));
    loadMe().then(function (me) {
      if (!me) return; // unauthenticated: api() has already redirected to /admin/login
      return Promise.allSettled([loadNews(), loadCeremonies(), loadGallery(), loadDonations(), loadContacts(), loadSettings(), loadAdmins()])
        .then(function () { renderStats(); });
    });
  }
  init();
})();
