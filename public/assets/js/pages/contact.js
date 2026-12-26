/* صفحه ارتباط با ما — اطلاعات تماس + فرم فعال */
import { boot, ICONS } from '../core/ui.js';
import { apiPost, esc } from '../core/api.js';

async function load(settings) {
  const items = [
    { icon: ICONS.pin, title: 'نشانی', value: settings.contact_address },
    { icon: ICONS.phone, title: 'تلفن تماس', value: settings.contact_phone, ltr: true },
    { icon: ICONS.mail, title: 'پست الکترونیکی', value: settings.contact_email, ltr: true },
    { icon: ICONS.clock, title: 'ساعات کاری', value: settings.contact_hours },
  ].filter((i) => i.value);

  document.getElementById('contactItems').innerHTML = items
    .map(
      (i) => `
      <div class="contact-item reveal">
        <div class="icon">${i.icon}</div>
        <div><h4>${i.title}</h4><p ${i.ltr ? 'dir="ltr" style="text-align:right"' : ''}>${esc(i.value)}</p></div>
      </div>`
    )
    .join('');

  const form = document.getElementById('contactForm');
  const msg = document.getElementById('formMsg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'در حال ارسال…';
    msg.className = 'form-msg';
    msg.textContent = '';
    try {
      const data = await apiPost('/contact', {
        name: form.name.value,
        phone: form.phone.value,
        email: form.email.value,
        subject: form.subject.value,
        body: form.body.value,
      });
      msg.className = 'form-msg ok show';
      msg.textContent = data.message || 'پیام شما ثبت شد.';
      form.reset();
    } catch (err) {
      msg.className = 'form-msg err show';
      msg.textContent = err.message || 'خطا در ارسال پیام.';
    } finally {
      btn.disabled = false;
      btn.textContent = 'ارسال پیام';
    }
  });
}

boot().then(load);
