'use strict';
const store = require('./store');

function formatProjectForRubika(project) {
  let dateStr = project.createdAt || '';
  try {
    dateStr = new Date(project.createdAt).toLocaleString('fa-IR', {
      timeZone: 'Asia/Tehran',
      dateStyle: 'full',
      timeStyle: 'short',
    });
  } catch (_) {}

  const lines = [
    '🕌 پروژه جدیدی در سایت حسینیه ثبت شد',
    '',
    `📌 عنوان پروژه: ${project.title}`,
    `🔢 کد پیگیری: ${project.code}`,
  ];
  if (project.submitterName) lines.push(`👤 ثبت‌کننده: ${project.submitterName}`);
  if (project.mobile) lines.push(`📱 موبایل ثبت‌کننده: ${project.mobile}`);
  if (project.category) lines.push(`🗂 دسته پروژه: ${project.category}`);
  if (project.city) lines.push(`📍 شهر / محله: ${project.city}`);
  if (project.budget) lines.push(`💰 بودجه تقریبی: ${project.budget}`);
  if (project.startDate) lines.push(`🗓 تاریخ پیشنهادی شروع: ${project.startDate}`);
  if (project.description) lines.push('', '📝 توضیحات پروژه:', project.description);
  lines.push('', `⏰ زمان ثبت: ${dateStr}`);
  return lines.join('\n');
}

/**
 * تلاش برای ارسال اطلاع‌رسانی یک پروژه به مدیر در روبیکا.
 * اگر موفق شود پروژه notified=true می‌شود؛ اگر نشود، در صف می‌ماند
 * و polling دوره‌ای دوباره تلاش می‌کند (تا وقتی chat_id مدیر مشخص شود/سرور روبیکا در دسترس باشد).
 */
async function notifyProject(bot, project) {
  if (!bot.configured) {
    store.updateProject(project.id, { notifyError: 'توکن روبیکا روی سرور تنظیم نشده است' });
    return { sent: false, reason: 'not-configured' };
  }
  if (!bot.adminChatId) {
    // هنوز مدیر /start نفرستاده؛ معلق می‌ماند و بعد از فعال‌سازی بات، خودکار ارسال می‌شود.
    // یک بار هم getUpdates را امتحان می‌کنیم تا اگر مدیر همین الان /start فرستاده باشد پیداش کنیم.
    try { await bot.pollOnce(); } catch (_) {}
  }
  if (!bot.adminChatId) {
    store.updateProject(project.id, { notifyError: 'در انتظار فعال‌سازی بات توسط مدیر (/start در روبیکا)' });
    return { sent: false, reason: 'no-chat-id' };
  }
  try {
    await bot.sendToAdmin(formatProjectForRubika(project));
    store.updateProject(project.id, {
      notified: true,
      notifiedAt: new Date().toISOString(),
      notifyError: '',
      notifyAttempts: (project.notifyAttempts || 0) + 1,
    });
    return { sent: true };
  } catch (err) {
    store.updateProject(project.id, {
      notifyError: String(err && err.message ? err.message : err).slice(0, 300),
      notifyAttempts: (project.notifyAttempts || 0) + 1,
    });
    return { sent: false, reason: 'send-failed' };
  }
}

async function retryPending(bot) {
  if (!bot.configured || !bot.adminChatId) return;
  const pending = store.loadProjects().filter((p) => !p.notified).slice(0, 5);
  for (const p of pending) {
    // بین هر تلاش کمی مکث تا به API فشار نیاید
    await notifyProject(bot, p);
  }
}

module.exports = { formatProjectForRubika, notifyProject, retryPending };
