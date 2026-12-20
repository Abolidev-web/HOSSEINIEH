(function () {
  'use strict';

  function toEnglishDigits(s) {
    return String(s || '')
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    setTimeout(function () { el.hidden = true; }, 4500);
  }
  function faDate(iso) {
    try {
      return new Date(iso).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' });
    } catch (_) { return ''; }
  }

  // ---------- Projects ----------
  var grid = document.getElementById('projectsGrid');
  var statProjects = document.getElementById('statProjects');

  function renderProjects(projects) {
    statProjects.textContent = projects.length.toLocaleString('fa-IR');
    if (!projects.length) {
      grid.innerHTML = '<div class="empty">هنوز پروژه‌ای ثبت نشده است.<br>اولین پروژه را از فرم ثبت پروژه ثبت کنید.</div>';
      return;
    }
    grid.innerHTML = projects.map(function (p) {
      return '<article class="project-card">' +
        '<h3>' + esc(p.title) + '</h3>' +
        '<div class="project-meta">' +
          (p.category ? '<span class="pill">' + esc(p.category) + '</span>' : '') +
          esc(faDate(p.createdAt)) +
          (p.city ? ' • ' + esc(p.city) : '') +
        '</div>' +
        '<p>' + esc(p.description) + '</p>' +
        (p.budget ? '<p>💰 بودجه تقریبی: ' + esc(p.budget) + '</p>' : '') +
        '<p class="code">کد پیگیری: ' + esc(p.code) + '</p>' +
        '</article>';
    }).join('');
  }

  function loadProjects() {
    grid.innerHTML = '<div class="empty">در حال دریافت پروژه‌ها…</div>';
    return fetch('/api/projects')
      .then(function (r) { return r.json(); })
      .then(function (data) { renderProjects(data.projects || []); })
      .catch(function () { grid.innerHTML = '<div class="empty">دریافت پروژه‌ها ناموفق بود؛ دکمه به‌روزرسانی را بزنید.</div>'; });
  }
  document.getElementById('refreshProjects').addEventListener('click', loadProjects);

  // ---------- Rubika status ----------
  var rubikaText = document.getElementById('rubikaStatusText');
  var rubikaDetail = document.getElementById('rubikaDetail');
  var rubikaDot = document.getElementById('rubikaDot');
  var statRubika = document.getElementById('statRubika');
  var botNameLine = document.getElementById('botNameLine');
  var rubikaResult = document.getElementById('rubikaResult');

  function showRubikaResult(text, ok) {
    rubikaResult.hidden = false;
    rubikaResult.className = 'alert ' + (ok ? 'alert-success' : 'alert-error');
    rubikaResult.textContent = text;
  }

  function renderRubikaStatus(st) {
    if (!st.configured) {
      rubikaDot.className = 'dot dot-off';
      rubikaText.textContent = 'توکن بات روی سرور تنظیم نشده است';
      rubikaDetail.textContent = 'مدیر سرور باید RUBIKA_BOT_TOKEN را در متغیرهای محیطی هاست قرار دهد.';
      statRubika.textContent = 'تنظیم نشده';
      statRubika.className = 'stat-rubika is-wait';
      return;
    }
    var botLabel = st.botUsername ? ('@' + st.botUsername) : (st.botName || 'بات شما');
    botNameLine.textContent = 'بات «' + botLabel + '» را در روبیکا باز کنید و دکمه «شروع» (Start) را بزنید یا «سلام» بفرستید.';
    if (st.chatIdSet) {
      rubikaDot.className = 'dot dot-on';
      rubikaText.textContent = '✅ فعال است — اطلاع پروژه‌ها به روبیکای مدیر می‌رسد';
      rubikaDetail.textContent = 'chat_id مدیر ذخیره شده و هر پروژه جدید فوراً در روبیکا ارسال می‌شود.' +
        (st.lastError && !st.chatIdSet ? '' : '');
      statRubika.textContent = 'فعال ✅';
      statRubika.className = 'stat-rubika is-on';
    } else {
      rubikaDot.className = 'dot dot-wait';
      rubikaText.textContent = 'در انتظار /start مدیر در بات…';
      rubikaDetail.textContent = 'توکن درست است، اما سایت هنوز chat_id مدیر را ندارد. در روبیکا بات را باز کنید، «شروع/سلام» بفرستید، چند ثانیه صبر کنید و دوباره بررسی کنید.' +
        (st.lastError ? '\nآخرین خطای اتصال: ' + st.lastError : '');
      statRubika.textContent = 'در انتظار فعال‌سازی';
      statRubika.className = 'stat-rubika is-wait';
    }
  }

  function loadRubikaStatus() {
    return fetch('/api/rubika/status')
      .then(function (r) { return r.json(); })
      .then(function (data) { renderRubikaStatus(data); })
      .catch(function () {
        rubikaText.textContent = 'بررسی اتصال بات ناموفق بود';
        statRubika.textContent = 'نامشخص';
      });
  }

  document.getElementById('checkRubikaBtn').addEventListener('click', function (ev) {
    var btn = ev.currentTarget;
    btn.disabled = true;
    showRubikaResult('در حال بررسی پیام‌های بات… اگر در روبیکا «شروع/سلام» فرستاده باشید، الان شناسایی می‌شود.', true);
    fetch('/api/rubika/discover', { method: 'POST' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        renderRubikaStatus(data);
        if (data.chatIdSet) {
          showRubikaResult('✅ فعال شد! پروژه‌های معلقی که قبلاً ثبت شده بودند هم الان برایتان در روبیکا ارسال می‌شوند.', true);
        } else if (!data.configured) {
          showRubikaResult('توکن بات روی سرور تنظیم نشده است.', false);
        } else {
          showRubikaResult('هنوز پیام «شروع/سلام» از شما در بات پیدا نشد. در روبیکا بات را باز کنید، دکمه شروع را بزنید یا «سلام» بفرستید، چند ثانیه صبر کنید و دوباره این دکمه را بزنید.', false);
        }
      })
      .catch(function () { showRubikaResult('بررسی ناموفق بود؛ اتصال اینترنت سرور را چک کنید.', false); })
      .finally(function () { btn.disabled = false; });
  });

  document.getElementById('testRubikaBtn').addEventListener('click', function (ev) {
    var btn = ev.currentTarget;
    btn.disabled = true;
    fetch('/api/rubika/test', { method: 'POST' })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        showRubikaResult(res.data.message || res.data.error || 'انجام شد.', res.ok);
        if (res.ok) toast('پیام تست در روبیکا ارسال شد ✅');
      })
      .catch(function () { showRubikaResult('ارسال پیام تست ناموفق بود.', false); })
      .finally(function () { btn.disabled = false; });
  });

  // ---------- Project form ----------
  var form = document.getElementById('projectForm');
  var submitBtn = document.getElementById('submitBtn');
  var formError = document.getElementById('formError');
  var formSuccess = document.getElementById('formSuccess');

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    formError.hidden = true;
    formSuccess.hidden = true;

    var fd = new FormData(form);
    var payload = {
      title: String(fd.get('title') || '').trim(),
      category: String(fd.get('category') || '').trim(),
      submitterName: String(fd.get('submitterName') || '').trim(),
      mobile: toEnglishDigits(fd.get('mobile') || '').replace(/[\s-]/g, ''),
      city: String(fd.get('city') || '').trim(),
      budget: String(fd.get('budget') || '').trim(),
      startDate: String(fd.get('startDate') || '').trim(),
      description: String(fd.get('description') || '').trim(),
    };

    if (payload.title.length < 3) { formError.textContent = 'عنوان پروژه را کامل بنویسید.'; formError.hidden = false; return; }
    if (payload.submitterName.length < 2) { formError.textContent = 'نام ثبت‌کننده را بنویسید.'; formError.hidden = false; return; }
    if (!/^09\d{9}$/.test(payload.mobile)) { formError.textContent = 'شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد. مثال: 09123456789'; formError.hidden = false; return; }
    if (payload.description.length < 10) { formError.textContent = 'توضیحات پروژه را کامل‌تر بنویسید (حداقل ۱۰ حرف).'; formError.hidden = false; return; }

    submitBtn.disabled = true;
    submitBtn.textContent = 'در حال ثبت و ارسال به روبیکا…';

    fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        if (!res.ok) {
          formError.textContent = res.data.error || 'ثبت پروژه ناموفق بود.';
          formError.hidden = false;
          return;
        }
        var p = res.data.project || {};
        formSuccess.textContent = (res.data.message || 'پروژه ثبت شد.') + (p.code ? ' کد پیگیری: ' + p.code : '');
        formSuccess.hidden = false;
        form.reset();
        loadProjects();
        loadRubikaStatus();
        toast('پروژه ثبت شد ✅ کد پیگیری: ' + (p.code || ''));
      })
      .catch(function () {
        formError.textContent = 'اتصال به سرور برقرار نشد؛ دوباره تلاش کنید.';
        formError.hidden = false;
      })
      .finally(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = 'ثبت پروژه و ارسال اطلاع به مدیریت در روبیکا';
      });
  });

  loadProjects();
  loadRubikaStatus();
})();
