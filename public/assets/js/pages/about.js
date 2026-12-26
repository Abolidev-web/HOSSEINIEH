/* صفحه درباره حسینیه — تاریخچه و خط زمانی */
import { boot } from '../core/ui.js';
import { esc } from '../core/api.js';

async function load(settings) {
  document.getElementById('aboutTitle').textContent = settings.about_title || 'درباره حسینیه';
  document.getElementById('aboutIntro').textContent = settings.about_intro || '';
  document.getElementById('aboutHistory').textContent = settings.about_history || '';

  let timeline = [];
  try {
    timeline = JSON.parse(settings.about_timeline || '[]');
  } catch {
    timeline = [];
  }
  document.getElementById('timeline').innerHTML = timeline
    .map(
      (t) => `
      <div class="timeline-item reveal">
        <span class="year">${esc(t.year || '')}</span>
        <h4>${esc(t.title || '')}</h4>
        <p>${esc(t.text || '')}</p>
      </div>`
    )
    .join('');
}

boot().then(load);
