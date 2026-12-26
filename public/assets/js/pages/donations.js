/* صفحه نذورات و کمک‌های مردمی */
import { boot } from '../core/ui.js';
import { esc } from '../core/api.js';

function faDigits(s) {
  return String(s ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

function formatAmount(n) {
  return faDigits(Number(n).toLocaleString('en-US')) + ' تومان';
}

async function load(settings) {
  document.getElementById('donationName').textContent = settings.donation_name || '';
  document.getElementById('donationBank').textContent = settings.donation_bank || '';
  document.getElementById('donationCard').textContent = settings.donation_card || '';
  document.getElementById('donationIban').textContent = settings.donation_iban || '';
  document.getElementById('donationNote').textContent = settings.donation_note || '';

  // مبالغ پیشنهادی
  const amounts = String(settings.donation_amounts || '')
    .split(',')
    .map((a) => Number(String(a).trim()))
    .filter((a) => a > 0);
  const chipsBox = document.getElementById('amountChips');
  chipsBox.innerHTML = amounts.map((a) => `<button class="amount-chip" data-amount="${a}">${formatAmount(a)}</button>`).join('');

  const customInput = document.getElementById('customAmount');
  chipsBox.querySelectorAll('.amount-chip').forEach((chip) =>
    chip.addEventListener('click', () => {
      chipsBox.querySelectorAll('.amount-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      customInput.value = chip.dataset.amount;
      updatePayLink();
    })
  );
  customInput.addEventListener('input', () => {
    chipsBox.querySelectorAll('.amount-chip').forEach((c) => c.classList.remove('active'));
    updatePayLink();
  });

  function updatePayLink() {
    const amount = Number(customInput.value);
    const link = document.getElementById('payLink');
    link.textContent = amount > 0 ? `پرداخت ${formatAmount(amount)}` : 'پرداخت نذورات';
  }
  updatePayLink();

  // انواع نذورات
  const nazrTypes = String(settings.nazr_types || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  document.getElementById('nazrList').innerHTML = nazrTypes.map((t) => `<li>${esc(t)}</li>`).join('');

  // دکمه‌های کپی
  document.querySelectorAll('[data-copy]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.copy);
      const text = target ? target.textContent.trim() : '';
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'کپی شد ✓';
      } catch {
        btn.textContent = 'کپی نشد';
      }
      setTimeout(() => (btn.textContent = 'کپی'), 2000);
    })
  );
}

boot().then(load);
