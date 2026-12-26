/* پنل مدیریت حسینیه — SPA متصل به API */

const API = '/api/admin';
let csrfToken = '';
let currentView = 'dashboard';

const $ = (sel) => document.querySelector(sel);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const faNum = (n) => Number(n ?? 0).toLocaleString('fa-IR');
const faDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fa-IR');
};

async function api(path, { method = 'GET', body, formData } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken;
  let payload;
  if (formData) payload = formData;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(API + path, { method, headers, body: payload, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    showLogin();
    throw new Error('نشست شما منقضی شده است. دوباره وارد شوید.');
  }
  if (!res.ok) throw new Error(data.error || 'خطا در انجام عملیات');
  return data;
}

function toast(message, isErr = false) {
  const t = $('#toast');
  t.textContent = message;
  t.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3200);
}

function showLogin() {
  $('#loginScreen').style.display = 'flex';
  $('#adminShell').classList.remove('on');
}

function showApp() {
  $('#loginScreen').style.display = 'none';
  $('#adminShell').classList.add('on');
  navigate('dashboard');
  refreshUnread();
}

async function refreshUnread() {
  try {
    const d = await api('/dashboard');
    const badge = $('#unreadBadge');
    if (d.stats.unread > 0) {
      badge.style.display = '';
      badge.textContent = faNum(d.stats.unread);
    } else {
      badge.style.display = 'none';
    }
  } catch {
    /* بی‌صدا */
  }
}

// ---------- ورود / خروج ----------
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#loginMsg');
  const btn = $('#loginBtn');
  msg.className = 'form-msg';
  msg.textContent = '';
  btn.disabled = true;
  btn.textContent = 'در حال ورود…';
  try {
    const data = await api('/login', {
      method: 'POST',
      body: { username: $('#username').value, password: $('#password').value },
    });
    csrfToken = data.csrf;
    showApp();
    toast('خوش آمدید!');
  } catch (err) {
    msg.className = 'form-msg err show';
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'ورود به پنل';
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  try {
    await api('/logout', { method: 'POST' });
  } catch {
    /* بی‌صدا */
  }
  csrfToken = '';
  showLogin();
});

async function checkSession() {
  try {
    const data = await api('/me');
    csrfToken = data.csrf;
    showApp();
  } catch {
    showLogin();
  }
}

// ---------- ناوبری ----------
$('#adminSide').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-view]');
  if (btn) navigate(btn.dataset.view);
});

function navigate(view) {
  currentView = view;
  $('#adminSide').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  const renderers = { dashboard: viewDashboard, news: viewNews, ceremonies: viewCeremonies, gallery: viewGallery, messages: viewMessages, settings: viewSettings, security: viewSecurity };
  (renderers[view] || viewDashboard)();
}

// ---------- مودال ----------
function openModal(title, bodyHTML, actionsHTML) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = bodyHTML;
  $('#modalActions').innerHTML = actionsHTML;
  $('#modalBackdrop').classList.add('open');
}

function closeModal() {
  $('#modalBackdrop').classList.remove('open');
}

$('#modalBackdrop').addEventListener('click', (e) => {
  if (e.target === $('#modalBackdrop')) closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

function confirmAction(message) {
  return new Promise((resolve) => {
    openModal(
      'تأیید عملیات',
      `<p style="color:var(--ink-soft)">${esc(message)}</p>`,
      `<button class="btn btn-ghost" id="cfNo">انصراف</button><button class="btn btn-gold" id="cfYes">تأیید</button>`
    );
    $('#cfNo').addEventListener('click', () => {
      closeModal();
      resolve(false);
    });
    $('#cfYes').addEventListener('click', () => {
      closeModal();
      resolve(true);
    });
  });
}

function fieldHTML(label, inner, full = false) {
  return `<div class="field ${full ? 'full' : ''}"><label>${label}</label>${inner}</div>`;
}

// ---------- داشبورد ----------
async function viewDashboard() {
  const main = $('#adminMain');
  main.innerHTML = '<h2>داشبورد</h2><div class="skeleton"></div>';
  try {
    const d = await api('/dashboard');
    main.innerHTML = `
      <h2>داشبورد</h2>
      <div class="stat-cards">
        <div class="stat-card"><span class="num">${faNum(d.stats.news)}</span><span class="lbl">خبر منتشرشده</span></div>
        <div class="stat-card"><span class="num">${faNum(d.stats.ceremonies)}</span><span class="lbl">مراسم ثبت‌شده</span></div>
        <div class="stat-card"><span class="num">${faNum(d.stats.gallery)}</span><span class="lbl">مورد گالری</span></div>
        <div class="stat-card"><span class="num">${faNum(d.stats.messages)}</span><span class="lbl">پیام دریافتی (${faNum(d.stats.unread)} خوانده‌نشده)</span></div>
      </div>
      <div class="panel">
        <h3>آخرین اخبار</h3>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>عنوان</th><th>دسته</th><th>تاریخ</th><th>بازدید</th></tr></thead>
          <tbody>${d.recentNews.map((n) => `<tr><td>${esc(n.title)}</td><td>${esc(n.category)}</td><td>${faDate(n.published_at)}</td><td>${faNum(n.views)}</td></tr>`).join('') || '<tr><td colspan="4">خبری ثبت نشده است.</td></tr>'}</tbody>
        </table></div>
      </div>
      <div class="panel">
        <h3>مراسم پیش‌رو</h3>
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>عنوان</th><th>تاریخ شمسی</th><th>ویژه</th></tr></thead>
          <tbody>${d.upcoming.map((c) => `<tr><td>${esc(c.title)}</td><td>${esc(c.persian_date || faDate(c.start_at))}</td><td>${c.is_featured ? '<span class="badge">ویژه</span>' : '—'}</td></tr>`).join('') || '<tr><td colspan="3">مراسم پیش‌رویی ثبت نشده است.</td></tr>'}</tbody>
        </table></div>
      </div>`;
  } catch (err) {
    main.innerHTML = `<h2>داشبورد</h2><p style="color:#8c2f2f">${esc(err.message)}</p>`;
  }
}

// ---------- اخبار ----------
async function viewNews() {
  const main = $('#adminMain');
  main.innerHTML = `
    <h2>مدیریت اخبار</h2>
    <div class="toolbar-row">
      <div class="search-box">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="search" id="newsSearch" placeholder="جست‌وجو…">
      </div>
      <button class="btn btn-gold" id="addNewsBtn">+ خبر جدید</button>
    </div>
    <div class="panel"><div class="table-wrap" id="newsTable"></div></div>`;
  let page = 1;
  let q = '';

  async function load() {
    const box = $('#newsTable');
    box.innerHTML = '<div class="skeleton"></div>';
    try {
      const res = await api(`/news?page=${page}&limit=15&q=${encodeURIComponent(q)}`);
      box.innerHTML = `
        <table class="admin-table">
          <thead><tr><th>تصویر</th><th>عنوان</th><th>دسته</th><th>تاریخ</th><th>بازدید</th><th>عملیات</th></tr></thead>
          <tbody>${res.data.map((n) => `
            <tr>
              <td>${n.image ? `<img class="thumb" src="${esc(n.image)}" alt="">` : '—'}</td>
              <td>${esc(n.title)}</td>
              <td>${esc(n.category)}</td>
              <td>${faDate(n.published_at)}</td>
              <td>${faNum(n.views)}</td>
              <td><div class="row-actions">
                <button class="icon-btn" data-edit="${n.id}">ویرایش</button>
                <button class="icon-btn danger" data-del="${n.id}">حذف</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="6">خبری یافت نشد.</td></tr>'}</tbody>
        </table>
        ${res.pages > 1 ? `<div class="pagination">
          <button ${page === 1 ? 'disabled' : ''} data-p="${page - 1}">قبلی</button>
          <span style="align-self:center;font-size:0.9rem">صفحه ${faNum(page)} از ${faNum(res.pages)}</span>
          <button ${page === res.pages ? 'disabled' : ''} data-p="${page + 1}">بعدی</button>
        </div>` : ''}`;
      box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editNews(b.dataset.edit)));
      box.querySelectorAll('[data-del]').forEach((b) =>
        b.addEventListener('click', async () => {
          if (await confirmAction('این خبر حذف شود؟')) {
            try {
              await api(`/news/${b.dataset.del}`, { method: 'DELETE' });
              toast('خبر حذف شد.');
              load();
            } catch (err) {
              toast(err.message, true);
            }
          }
        })
      );
      box.querySelectorAll('.pagination button').forEach((b) =>
        b.addEventListener('click', () => {
          page = Number(b.dataset.p);
          load();
        })
      );
    } catch (err) {
      box.innerHTML = `<p style="color:#8c2f2f">${esc(err.message)}</p>`;
    }
  }

  let debounce;
  $('#newsSearch').addEventListener('input', (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      q = e.target.value.trim();
      page = 1;
      load();
    }, 350);
  });
  $('#addNewsBtn').addEventListener('click', () => editNews(null));
  load();
}

function editNews(id) {
  const isNew = !id;
  const formHTML = `
    <form id="newsForm">
      <div class="form-grid">
        ${fieldHTML('عنوان خبر *', '<input type="text" name="title" required maxlength="300">', true)}
        ${fieldHTML('دسته‌بندی', '<input type="text" name="category" maxlength="60" placeholder="اخبار">')}
        ${fieldHTML('تاریخ انتشار', '<input type="date" name="published_at">')}
        ${fieldHTML('خلاصه خبر', '<textarea name="summary" maxlength="1000" rows="3"></textarea>', true)}
        ${fieldHTML('متن کامل خبر', '<textarea name="body" maxlength="20000" rows="8"></textarea>', true)}
        ${fieldHTML('آدرس تصویر (اختیاری)', '<input type="text" name="image" maxlength="500" placeholder="/assets/img/…">', true)}
        ${fieldHTML('بارگذاری تصویر', '<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml">')}
      </div>
    </form>`;
  openModal(isNew ? 'افزودن خبر جدید' : 'ویرایش خبر', formHTML, `
    <button class="btn btn-ghost" id="mCancel">انصراف</button>
    <button class="btn btn-gold" id="mSave">ذخیره</button>`);
  $('#mCancel').addEventListener('click', closeModal);

  const form = $('#newsForm');
  if (!isNew) {
    api(`/news/${id}`).then((n) => {
      form.title.value = n.title || '';
      form.category.value = n.category || '';
      form.published_at.value = (n.published_at || '').slice(0, 10);
      form.summary.value = n.summary || '';
      form.body.value = n.body || '';
      form.image.value = n.image || '';
    });
  } else {
    form.published_at.value = new Date().toISOString().slice(0, 10);
  }

  $('#mSave').addEventListener('click', async () => {
    if (!form.title.value.trim()) {
      toast('عنوان خبر الزامی است.', true);
      return;
    }
    const fd = new FormData();
    fd.append('title', form.title.value);
    fd.append('category', form.category.value);
    fd.append('published_at', form.published_at.value);
    fd.append('summary', form.summary.value);
    fd.append('body', form.body.value);
    fd.append('image', form.image.value);
    if (form.image_file.files[0]) fd.append('image', form.image_file.files[0]);
    try {
      if (isNew) await api('/news', { method: 'POST', formData: fd });
      else await api(`/news/${id}`, { method: 'PUT', formData: fd });
      closeModal();
      toast('خبر ذخیره شد.');
      viewNews();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// ---------- مراسم ----------
async function viewCeremonies() {
  const main = $('#adminMain');
  main.innerHTML = `
    <h2>مدیریت مراسم و مناسبت‌ها</h2>
    <div class="toolbar-row">
      <button class="btn btn-gold" id="addCerBtn">+ مراسم جدید</button>
    </div>
    <div class="panel"><div class="table-wrap" id="cerTable"></div></div>`;
  let page = 1;

  async function load() {
    const box = $('#cerTable');
    box.innerHTML = '<div class="skeleton"></div>';
    try {
      const res = await api(`/ceremonies?page=${page}&limit=20`);
      box.innerHTML = `
        <table class="admin-table">
          <thead><tr><th>عنوان</th><th>نوع</th><th>تاریخ شمسی</th><th>ساعت</th><th>مکان</th><th>ویژه</th><th>عملیات</th></tr></thead>
          <tbody>${res.data.map((c) => `
            <tr>
              <td>${esc(c.title)}</td>
              <td>${esc(c.type)}</td>
              <td>${esc(c.persian_date || faDate(c.start_at))}</td>
              <td>${esc(c.time_note || '—')}</td>
              <td>${esc(c.location || '—')}</td>
              <td>${c.is_featured ? '<span class="badge">ویژه</span>' : '—'}</td>
              <td><div class="row-actions">
                <button class="icon-btn" data-edit="${c.id}">ویرایش</button>
                <button class="icon-btn danger" data-del="${c.id}">حذف</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="7">مراسمی ثبت نشده است.</td></tr>'}</tbody>
        </table>
        ${res.pages > 1 ? `<div class="pagination">
          <button ${page === 1 ? 'disabled' : ''} data-p="${page - 1}">قبلی</button>
          <span style="align-self:center;font-size:0.9rem">صفحه ${faNum(page)} از ${faNum(res.pages)}</span>
          <button ${page === res.pages ? 'disabled' : ''} data-p="${page + 1}">بعدی</button>
        </div>` : ''}`;
      box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editCeremony(b.dataset.edit)));
      box.querySelectorAll('[data-del]').forEach((b) =>
        b.addEventListener('click', async () => {
          if (await confirmAction('این مراسم حذف شود؟')) {
            try {
              await api(`/ceremonies/${b.dataset.del}`, { method: 'DELETE' });
              toast('مراسم حذف شد.');
              load();
            } catch (err) {
              toast(err.message, true);
            }
          }
        })
      );
      box.querySelectorAll('.pagination button').forEach((b) =>
        b.addEventListener('click', () => {
          page = Number(b.dataset.p);
          load();
        })
      );
    } catch (err) {
      box.innerHTML = `<p style="color:#8c2f2f">${esc(err.message)}</p>`;
    }
  }

  $('#addCerBtn').addEventListener('click', () => editCeremony(null));
  load();
}

function editCeremony(id) {
  const isNew = !id;
  const formHTML = `
    <form id="cerForm">
      <div class="form-grid">
        ${fieldHTML('عنوان مراسم *', '<input type="text" name="title" required maxlength="300">', true)}
        ${fieldHTML('نوع', '<input type="text" name="type" maxlength="60" placeholder="مراسم">')}
        ${fieldHTML('تاریخ میلادی (برای مرتب‌سازی)', '<input type="datetime-local" name="start_at">')}
        ${fieldHTML('تاریخ شمسی (نمایشی)', '<input type="text" name="persian_date" maxlength="120" placeholder="۲۰ جمادی‌الثانی ۱۴۴۸">')}
        ${fieldHTML('ساعت / زمان', '<input type="text" name="time_note" maxlength="120" placeholder="از ساعت ۱۸ تا ۲۱">')}
        ${fieldHTML('مکان', '<input type="text" name="location" maxlength="200">')}
        ${fieldHTML('توضیحات', '<textarea name="description" maxlength="5000" rows="4"></textarea>', true)}
        <div class="field full"><label><input type="checkbox" name="is_featured" style="width:auto"> مراسم ویژه</label></div>
      </div>
    </form>`;
  openModal(isNew ? 'افزودن مراسم جدید' : 'ویرایش مراسم', formHTML, `
    <button class="btn btn-ghost" id="mCancel">انصراف</button>
    <button class="btn btn-gold" id="mSave">ذخیره</button>`);
  $('#mCancel').addEventListener('click', closeModal);

  const form = $('#cerForm');
  if (!isNew) {
    api(`/ceremonies/${id}`).then((c) => {
      form.title.value = c.title || '';
      form.type.value = c.type || '';
      form.start_at.value = (c.start_at || '').slice(0, 16);
      form.persian_date.value = c.persian_date || '';
      form.time_note.value = c.time_note || '';
      form.location.value = c.location || '';
      form.description.value = c.description || '';
      form.is_featured.checked = !!c.is_featured;
    });
  }

  $('#mSave').addEventListener('click', async () => {
    if (!form.title.value.trim()) {
      toast('عنوان مراسم الزامی است.', true);
      return;
    }
    const payload = {
      title: form.title.value,
      type: form.type.value,
      start_at: form.start_at.value || null,
      persian_date: form.persian_date.value,
      time_note: form.time_note.value,
      location: form.location.value,
      description: form.description.value,
      is_featured: form.is_featured.checked ? 1 : 0,
    };
    try {
      if (isNew) await api('/ceremonies', { method: 'POST', body: payload });
      else await api(`/ceremonies/${id}`, { method: 'PUT', body: payload });
      closeModal();
      toast('مراسم ذخیره شد.');
      viewCeremonies();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// ---------- گالری ----------
async function viewGallery() {
  const main = $('#adminMain');
  main.innerHTML = `
    <h2>مدیریت گالری</h2>
    <div class="toolbar-row">
      <button class="btn btn-gold" id="addGalBtn">+ افزودن تصویر / ویدئو</button>
    </div>
    <div class="gallery-admin-grid" id="galGrid"></div>
    <div class="pagination" id="galPagination"></div>`;
  let page = 1;

  async function load() {
    const box = $('#galGrid');
    box.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
    try {
      const res = await api(`/gallery?page=${page}&limit=20`);
      box.innerHTML =
        res.data
          .map(
            (g) => `
          <div class="gallery-admin-item">
            ${g.type === 'video' ? `<video src="${esc(g.src)}" preload="metadata"></video>` : `<img src="${esc(g.src)}" alt="${esc(g.title)}" loading="lazy">`}
            <div class="meta">
              <b>${esc(g.title)}</b>
              <span>${esc(g.category)} · ${g.type === 'video' ? 'ویدئو' : 'تصویر'}</span>
              <div class="row-actions">
                <button class="icon-btn" data-edit="${g.id}">ویرایش</button>
                <button class="icon-btn danger" data-del="${g.id}">حذف</button>
              </div>
            </div>
          </div>`
          )
          .join('') || '<p style="grid-column:1/-1;color:var(--ink-soft)">موردی در گالری ثبت نشده است.</p>';
      box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => editGallery(b.dataset.edit)));
      box.querySelectorAll('[data-del]').forEach((b) =>
        b.addEventListener('click', async () => {
          if (await confirmAction('این مورد از گالری حذف شود؟')) {
            try {
              await api(`/gallery/${b.dataset.del}`, { method: 'DELETE' });
              toast('حذف شد.');
              load();
            } catch (err) {
              toast(err.message, true);
            }
          }
        })
      );
      const pag = $('#galPagination');
      if (res.pages > 1) {
        pag.innerHTML = `
          <button ${page === 1 ? 'disabled' : ''} data-p="${page - 1}">قبلی</button>
          <span style="align-self:center;font-size:0.9rem">صفحه ${faNum(page)} از ${faNum(res.pages)}</span>
          <button ${page === res.pages ? 'disabled' : ''} data-p="${page + 1}">بعدی</button>`;
        pag.querySelectorAll('button').forEach((b) =>
          b.addEventListener('click', () => {
            page = Number(b.dataset.p);
            load();
          })
        );
      } else {
        pag.innerHTML = '';
      }
    } catch (err) {
      box.innerHTML = `<p style="color:#8c2f2f">${esc(err.message)}</p>`;
    }
  }

  $('#addGalBtn').addEventListener('click', () => editGallery(null));
  load();
}

function editGallery(id) {
  const isNew = !id;
  const formHTML = `
    <form id="galForm">
      <div class="form-grid">
        ${fieldHTML('عنوان', '<input type="text" name="title" maxlength="300" placeholder="عنوان تصویر">', true)}
        ${fieldHTML('نوع', '<select name="type"><option value="image">تصویر</option><option value="video">ویدئو</option></select>')}
        ${fieldHTML('دسته‌بندی', '<input type="text" name="category" maxlength="60" placeholder="معماری">')}
        ${fieldHTML('آدرس فایل (اختیاری)', '<input type="text" name="src" maxlength="500" placeholder="/assets/img/… یا https://…">', true)}
        ${fieldHTML('بارگذاری فایل تصویر', '<input type="file" name="image_file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml">')}
      </div>
    </form>`;
  openModal(isNew ? 'افزودن به گالری' : 'ویرایش مورد گالری', formHTML, `
    <button class="btn btn-ghost" id="mCancel">انصراف</button>
    <button class="btn btn-gold" id="mSave">ذخیره</button>`);
  $('#mCancel').addEventListener('click', closeModal);

  const form = $('#galForm');
  if (!isNew) {
    api(`/gallery?page=1&limit=100`).then((res) => {
      const g = res.data.find((x) => x.id === Number(id));
      if (g) {
        form.title.value = g.title || '';
        form.type.value = g.type || 'image';
        form.category.value = g.category || '';
        form.src.value = g.src || '';
      }
    });
  }

  $('#mSave').addEventListener('click', async () => {
    try {
      if (isNew) {
        const fd = new FormData();
        fd.append('title', form.title.value || 'بدون عنوان');
        fd.append('type', form.type.value);
        fd.append('category', form.category.value || 'معماری');
        fd.append('src', form.src.value);
        if (form.image_file.files[0]) fd.append('image', form.image_file.files[0]);
        await api('/gallery', { method: 'POST', formData: fd });
      } else {
        await api(`/gallery/${id}`, {
          method: 'PUT',
          body: { title: form.title.value, type: form.type.value, category: form.category.value, src: form.src.value },
        });
      }
      closeModal();
      toast('ذخیره شد.');
      viewGallery();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// ---------- پیام‌ها ----------
async function viewMessages() {
  const main = $('#adminMain');
  main.innerHTML = `
    <h2>پیام‌های فرم تماس</h2>
    <div class="panel"><div class="table-wrap" id="msgTable"></div></div>`;
  let page = 1;

  async function load() {
    const box = $('#msgTable');
    box.innerHTML = '<div class="skeleton"></div>';
    try {
      const res = await api(`/messages?page=${page}&limit=20`);
      box.innerHTML = `
        <table class="admin-table">
          <thead><tr><th>نام</th><th>موضوع</th><th>تلفن</th><th>تاریخ</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody>${res.data.map((m) => `
            <tr>
              <td>${esc(m.name)}</td>
              <td>${esc(m.subject || '—')}</td>
              <td dir="ltr">${esc(m.phone || '—')}</td>
              <td>${faDate(m.created_at)}</td>
              <td>${m.is_read ? 'خوانده‌شده' : '<span class="badge unread">خوانده‌نشده</span>'}</td>
              <td><div class="row-actions">
                <button class="icon-btn" data-view="${m.id}">مشاهده</button>
                <button class="icon-btn danger" data-del="${m.id}">حذف</button>
              </div></td>
            </tr>`).join('') || '<tr><td colspan="6">پیامی ثبت نشده است.</td></tr>'}</tbody>
        </table>
        ${res.pages > 1 ? `<div class="pagination">
          <button ${page === 1 ? 'disabled' : ''} data-p="${page - 1}">قبلی</button>
          <span style="align-self:center;font-size:0.9rem">صفحه ${faNum(page)} از ${faNum(res.pages)}</span>
          <button ${page === res.pages ? 'disabled' : ''} data-p="${page + 1}">بعدی</button>
        </div>` : ''}`;
      box.querySelectorAll('[data-view]').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            const m = await api(`/messages/${b.dataset.view}`);
            openModal('پیام', `
              <p><b>نام:</b> ${esc(m.name)}</p>
              <p><b>تلفن:</b> <span dir="ltr">${esc(m.phone || '—')}</span></p>
              <p><b>ایمیل:</b> <span dir="ltr">${esc(m.email || '—')}</span></p>
              <p><b>موضوع:</b> ${esc(m.subject || '—')}</p>
              <p><b>تاریخ:</b> ${faDate(m.created_at)}</p>
              <hr style="border:none;border-top:1px solid var(--line);margin:14px 0">
              <p style="white-space:pre-wrap">${esc(m.body)}</p>`,
              `<button class="btn btn-ghost" id="mClose">بستن</button>`);
            $('#mClose').addEventListener('click', closeModal);
            refreshUnread();
          } catch (err) {
            toast(err.message, true);
          }
        })
      );
      box.querySelectorAll('[data-del]').forEach((b) =>
        b.addEventListener('click', async () => {
          if (await confirmAction('این پیام حذف شود؟')) {
            try {
              await api(`/messages/${b.dataset.del}`, { method: 'DELETE' });
              toast('پیام حذف شد.');
              load();
              refreshUnread();
            } catch (err) {
              toast(err.message, true);
            }
          }
        })
      );
      box.querySelectorAll('.pagination button').forEach((b) =>
        b.addEventListener('click', () => {
          page = Number(b.dataset.p);
          load();
        })
      );
    } catch (err) {
      box.innerHTML = `<p style="color:#8c2f2f">${esc(err.message)}</p>`;
    }
  }

  load();
}

// ---------- تنظیمات ----------
const SETTINGS_FIELDS = [
  { key: 'site_name', label: 'نام سایت', group: 'هویت' },
  { key: 'site_tagline', label: 'شعار سایت', group: 'هویت' },
  { key: 'announcement', label: 'نوار اطلاع‌رسانی (خالی = مخفی)', group: 'هویت' },
  { key: 'hero_badge', label: 'نشان هیرو', group: 'صفحه اصلی' },
  { key: 'hero_title', label: 'عنوان هیرو', group: 'صفحه اصلی' },
  { key: 'hero_subtitle', label: 'زیرعنوان هیرو', group: 'صفحه اصلی', textarea: true },
  { key: 'stat_years_value', label: 'آمار: مقدار سال‌ها', group: 'صفحه اصلی' },
  { key: 'stat_years_label', label: 'آمار: برچسب سال‌ها', group: 'صفحه اصلی' },
  { key: 'stat_ceremonies_value', label: 'آمار: مقدار مراسم', group: 'صفحه اصلی' },
  { key: 'stat_ceremonies_label', label: 'آمار: برچسب مراسم', group: 'صفحه اصلی' },
  { key: 'stat_programs_value', label: 'آمار: مقدار برنامه‌ها', group: 'صفحه اصلی' },
  { key: 'stat_programs_label', label: 'آمار: برچسب برنامه‌ها', group: 'صفحه اصلی' },
  { key: 'about_title', label: 'عنوان درباره', group: 'درباره' },
  { key: 'about_intro', label: 'مقدمه درباره', group: 'درباره', textarea: true },
  { key: 'about_history', label: 'تاریخچه', group: 'درباره', textarea: true },
  { key: 'about_timeline', label: 'خط زمانی (JSON)', group: 'درباره', textarea: true, hint: 'آرایه‌ای از {year, title, text}' },
  { key: 'contact_phone', label: 'تلفن تماس', group: 'تماس' },
  { key: 'contact_mobile', label: 'تلفن همراه', group: 'تماس' },
  { key: 'contact_email', label: 'پست الکترونیکی', group: 'تماس' },
  { key: 'contact_address', label: 'نشانی', group: 'تماس' },
  { key: 'contact_hours', label: 'ساعات کاری', group: 'تماس' },
  { key: 'social_instagram', label: 'آدرس اینستاگرام', group: 'تماس' },
  { key: 'social_telegram', label: 'آدرس تلگرام', group: 'تماس' },
  { key: 'donation_name', label: 'نام صاحب حساب', group: 'نذورات' },
  { key: 'donation_bank', label: 'بانک', group: 'نذورات' },
  { key: 'donation_card', label: 'شماره کارت', group: 'نذورات' },
  { key: 'donation_iban', label: 'شماره شبا', group: 'نذورات' },
  { key: 'donation_note', label: 'یادداشت نذورات', group: 'نذورات', textarea: true },
  { key: 'donation_amounts', label: 'مبالغ پیشنهادی (با کاما)', group: 'نذورات', hint: 'مثلاً: 10000,50000,100000' },
  { key: 'nazr_types', label: 'انواع نذورات (هر خط یک مورد)', group: 'نذورات', textarea: true },
  { key: 'footer_text', label: 'متن فوتر', group: 'سایر', textarea: true },
  { key: 'meta_description', label: 'توضیحات سئو', group: 'سایر', textarea: true },
];

async function viewSettings() {
  const main = $('#adminMain');
  main.innerHTML = '<h2>تنظیمات سایت</h2><div class="skeleton"></div>';
  try {
    const s = await api('/settings');
    const groups = [...new Set(SETTINGS_FIELDS.map((f) => f.group))];
    main.innerHTML = `
      <h2>تنظیمات سایت</h2>
      <form id="settingsForm">
        ${groups
          .map(
            (g) => `
          <div class="panel">
            <h3>${g}</h3>
            <div class="settings-grid">
              ${SETTINGS_FIELDS.filter((f) => f.group === g)
                .map(
                  (f) => `
                <div class="field ${f.textarea ? 'full' : ''}">
                  <label for="sf_${f.key}">${f.label}</label>
                  ${f.textarea ? `<textarea id="sf_${f.key}" name="${f.key}" rows="3">${esc(s[f.key] || '')}</textarea>` : `<input type="text" id="sf_${f.key}" name="${f.key}" value="${esc(s[f.key] || '')}">`}
                  ${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}
                </div>`
                )
                .join('')}
            </div>
          </div>`
          )
          .join('')}
        <button type="submit" class="btn btn-gold btn-block" style="max-width:280px">ذخیره تنظیمات</button>
      </form>`;
    $('#settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {};
      SETTINGS_FIELDS.forEach((f) => {
        payload[f.key] = document.getElementById(`sf_${f.key}`).value;
      });
      try {
        await api('/settings', { method: 'PUT', body: payload });
        toast('تنظیمات ذخیره شد.');
      } catch (err) {
        toast(err.message, true);
      }
    });
  } catch (err) {
    main.innerHTML = `<h2>تنظیمات سایت</h2><p style="color:#8c2f2f">${esc(err.message)}</p>`;
  }
}

// ---------- امنیت ----------
async function viewSecurity() {
  const main = $('#adminMain');
  main.innerHTML = `
    <h2>امنیت و گذرواژه</h2>
    <div class="panel" style="max-width:520px">
      <h3>تغییر گذرواژه مدیر</h3>
      <div class="form-msg" id="pwMsg" role="alert"></div>
      <form id="pwForm">
        <div class="field">
          <label for="curPw">گذرواژه فعلی</label>
          <input type="password" id="curPw" autocomplete="current-password" required>
        </div>
        <div class="field">
          <label for="newPw">گذرواژه جدید (حداقل ۸ کاراکتر)</label>
          <input type="password" id="newPw" autocomplete="new-password" required minlength="8">
        </div>
        <button type="submit" class="btn btn-gold btn-block">تغییر گذرواژه</button>
      </form>
    </div>
    <div class="panel" style="max-width:520px">
      <h3>اطلاعات نشست</h3>
      <p style="color:var(--ink-soft);font-size:0.92rem">نشست شما با توکن امن و محافظت CSRF مدیریت می‌شود. برای خروج کامل از همه دستگاه‌ها، پس از تغییر گذرواژه دوباره وارد شوید.</p>
    </div>`;
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#pwMsg');
    msg.className = 'form-msg';
    try {
      const data = await api('/change-password', {
        method: 'POST',
        body: { current_password: $('#curPw').value, new_password: $('#newPw').value },
      });
      msg.className = 'form-msg ok show';
      msg.textContent = data.message;
      e.target.reset();
    } catch (err) {
      msg.className = 'form-msg err show';
      msg.textContent = err.message;
    }
  });
}

// ---------- شروع ----------
checkSession();
