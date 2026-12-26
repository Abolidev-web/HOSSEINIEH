// Small shared helpers (Persian digits, Jalali calendar)

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function persianDigits(input) {
  return String(input == null ? '' : input).replace(/[0-9]/g, d => FA_DIGITS[+d]);
}

// Gregorian -> Jalali
function toJalali(gy, gm, gd) {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) + gd + g_d_m[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let jm, jd;
  if (days < 186) { jm = 1 + Math.floor(days / 31); jd = 1 + (days % 31); }
  else { jm = 7 + Math.floor((days - 186) / 30); jd = 1 + ((days - 186) % 30); }
  return { y: jy, m: jm, d: jd };
}

function jalaliYear(date = new Date()) {
  return toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate()).y;
}

function jalaliDate(date = new Date()) {
  const j = toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  return `${persianDigits(j.d)} ${months[j.m - 1]} ${persianDigits(j.y)}`;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Builds a tappable tel: URI (international format) from any stored phone string,
// handling Persian/Arabic digits. e.g. 09155624955 -> tel:+989155624955
function phoneHref(phone) {
  const fa = '۰۱۲۳۴۵۶۷۸۹', ar = '٠١٢٣٤٥٦٧٨٩';
  let d = String(phone || '')
    .replace(/[۰-۹]/g, c => fa.indexOf(c))
    .replace(/[٠-٩]/g, c => ar.indexOf(c))
    .replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0098')) d = d.slice(2);
  if (d.length === 12 && d.startsWith('98')) return 'tel:+' + d;
  if (d.startsWith('0')) d = d.slice(1);
  return 'tel:+98' + d;
}

// Reverses a common typing accident: Latin text typed while the keyboard was in
// Persian layout (e.g. "admin" -> "شیپهد", digits -> ۱۲۳۴۵). Used only as a login FALLBACK.
const FA_LAYOUT_REVERSE = {
  'ض': 'q', 'ص': 'w', 'ث': 'e', 'ق': 'r', 'ف': 't', 'غ': 'y', 'ع': 'u', 'ه': 'i', 'خ': 'o', 'ح': 'p', 'ج': '[', 'چ': ']',
  'ش': 'a', 'س': 's', 'ی': 'd', 'ب': 'f', 'ل': 'g', 'ا': 'h', 'ت': 'j', 'ن': 'k', 'م': 'l', 'ک': ';', 'گ': "'",
  'ظ': 'z', 'ط': 'x', 'ز': 'c', 'ر': 'v', 'ذ': 'b', 'د': 'n', 'پ': 'm', 'و': ',',
};
function normalizeLayoutInput(v) {
  let s = String(v == null ? '' : v)
    .replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))
    .replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[أإآ]/g, 'ا');
  return s.split('').map(c => FA_LAYOUT_REVERSE[c] || c).join('');
}

module.exports = { persianDigits, toJalali, jalaliYear, jalaliDate, escapeHtml, phoneHref, normalizeLayoutInput };
