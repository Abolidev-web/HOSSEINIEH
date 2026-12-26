const CONTROL_CHARS = new RegExp(
  '[' +
    String.fromCharCode(0) + '-' + String.fromCharCode(8) +
    String.fromCharCode(11) + String.fromCharCode(12) +
    String.fromCharCode(14) + '-' + String.fromCharCode(31) +
    String.fromCharCode(127) + String.fromCharCode(173) +
    ']',
  'g'
);

export function cleanText(value, max = 20000) {
  if (value == null) return '';
  return String(value)
    .replace(CONTROL_CHARS, '')
    .trim()
    .slice(0, max);
}

export function oneLine(value, max = 300) {
  return cleanText(value, max).replace(/\s+/g, ' ');
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function isPhone(value) {
  const v = String(value || '').replace(/[\s\-ـ]/g, '');
  return /^(\+98|0098|0)?9\d{9}$/.test(v) || /^\d{8,14}$/.test(v);
}

export function isISODate(value) {
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(value || '')) return false;
  return !Number.isNaN(Date.parse(value));
}

export function isHttpOrLocalUrl(value) {
  const v = String(value || '').trim();
  if (!v) return true;
  if (v.startsWith('/')) return /^\/[a-zA-Z0-9_\-./%آ-ی ]*$/.test(v);
  return /^https?:\/\/[^\s]+$/i.test(v);
}
