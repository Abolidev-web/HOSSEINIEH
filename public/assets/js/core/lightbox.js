/* لایت‌باکس تمام‌صفحه برای گالری */
import { esc } from './api.js';

export function createLightbox() {
  const el = document.createElement('div');
  el.className = 'lightbox';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'نمایش تمام‌صفحه تصویر');
  el.innerHTML = `
    <button class="lb-close" aria-label="بستن">✕</button>
    <button class="lb-nav lb-prev" aria-label="قبلی">›</button>
    <button class="lb-nav lb-next" aria-label="بعدی">‹</button>
    <div class="lb-stage"></div>
    <div class="lb-cap"></div>`;
  document.body.appendChild(el);

  const stage = el.querySelector('.lb-stage');
  const cap = el.querySelector('.lb-cap');
  let items = [];
  let index = 0;

  function render() {
    const item = items[index];
    if (!item) return;
    stage.innerHTML =
      item.type === 'video'
        ? `<video src="${esc(item.src)}" controls autoplay playsinline></video>`
        : `<img src="${esc(item.src)}" alt="${esc(item.title)}">`;
    cap.textContent = item.title || '';
  }

  function open(list, start = 0) {
    items = list;
    index = start;
    render();
    el.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function close() {
    el.classList.remove('open');
    document.body.style.overflow = '';
    stage.innerHTML = '';
  }

  function step(dir) {
    index = (index + dir + items.length) % items.length;
    render();
  }

  el.querySelector('.lb-close').addEventListener('click', close);
  el.querySelector('.lb-prev').addEventListener('click', () => step(1));
  el.querySelector('.lb-next').addEventListener('click', () => step(-1));
  el.addEventListener('click', (e) => {
    if (e.target === el) close();
  });
  document.addEventListener('keydown', (e) => {
    if (!el.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });

  return { open, close };
}
