'use strict';
/**
 * اتصال به بات روبیکا
 * مستندات رسمی: https://rubika.ir/botapi
 * الگو: POST https://botapi.rubika.ir/v3/{token}/{method}
 *  - getMe       : بررسی توکن و اطلاعات بات
 *  - getUpdates  : دریافت پیام‌های جدید (Long Polling) -> از این راه chat_id مدیر پیدا می‌شود
 *  - sendMessage : ارسال پیام به چت مدیر { chat_id, text }
 */
const store = require('./store');

function sanitize(text, token) {
  if (!text) return text;
  let out = String(text);
  if (token) out = out.split(token).join('***');
  return out;
}

class RubikaBot {
  constructor() {
    this.token = process.env.RUBIKA_BOT_TOKEN || '';
    this.base = this.token ? `https://botapi.rubika.ir/v3/${this.token}` : '';
    this.lastError = '';
    this.lastCheckedAt = null;
    this.botInfo = null;
    this._meCacheAt = 0;
    this._pollingStarted = false;
    this._pollInFlight = false;
    this._lastLogAt = 0;
  }

  get configured() {
    return Boolean(this.token);
  }

  get adminChatId() {
    const settings = store.loadSettings();
    return settings.rubikaChatId || process.env.RUBIKA_CHAT_ID || '';
  }

  setAdminChatId(chatId) {
    return store.saveSettings({ rubikaChatId: String(chatId) });
  }

  _fail(err) {
    const message = sanitize(err && err.message ? err.message : err, this.token);
    this.lastError = message;
    this.lastCheckedAt = new Date().toISOString();
    // لاگ را اسپم نکن: حداکثر هر ۶۰ ثانیه یک بار
    const now = Date.now();
    if (now - this._lastLogAt > 60000) {
      this._lastLogAt = now;
      console.warn('[rubika] خطا:', message);
    }
    return message;
  }

  async api(method, body = {}) {
    if (!this.configured) throw new Error('توکن بات روبیکا تنظیم نشده است (RUBIKA_BOT_TOKEN)');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetch(`${this.base}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
        signal: controller.signal,
      });
    } catch (err) {
      // خطای شبکه (مثلاً در محیط تست فایروال، یا قطعی موقت اینترنت سرور)
      const reason = err && err.cause ? (err.cause.message || err.cause.code || '') : '';
      throw new Error(`اتصال به سرور روبیکا ناموفق بود${reason ? ` (${reason})` : ''}`);
    } finally {
      clearTimeout(timer);
    }

    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = null; }

    if (!res.ok) {
      throw new Error(`روبیکا خطای HTTP ${res.status} داد: ${sanitize(text.slice(0, 300), this.token)}`);
    }
    // پاسخ API روبیکا معمولاً { status: "OK", data: {...} } است؛ هر دو شکل را پوشش می‌دهیم.
    if (data && typeof data === 'object' && 'status' in data && data.status !== 'OK') {
      throw new Error(`روبیکا پاسخ ناموفق داد: ${sanitize(JSON.stringify(data).slice(0, 300), this.token)}`);
    }
    this.lastError = '';
    this.lastCheckedAt = new Date().toISOString();
    if (data && typeof data === 'object' && 'data' in data) return data.data;
    return data || {};
  }

  async getMe(force = false) {
    if (!this.configured) return null;
    if (!force && this.botInfo && Date.now() - this._meCacheAt < 60000) return this.botInfo;
    try {
      const data = await this.api('getMe', {});
      const bot = (data && (data.bot || data)) || {};
      this.botInfo = {
        username: bot.username || bot.user_name || '',
        name: bot.name || bot.first_name || '',
        id: bot.id || '',
      };
      this._meCacheAt = Date.now();
      if (this.botInfo.username || this.botInfo.name) {
        store.saveSettings({ botUsername: this.botInfo.username, botName: this.botInfo.name });
      }
      return this.botInfo;
    } catch (err) {
      this._fail(err);
      return null;
    }
  }

  async sendMessage(chatId, text) {
    if (!this.configured) throw new Error('توکن بات روبیکا تنظیم نشده است');
    if (!chatId) throw new Error('chat_id مدیر هنوز مشخص نشده است');
    return this.api('sendMessage', {
      chat_id: String(chatId),
      text: String(text).slice(0, 4000),
    });
  }

  async sendToAdmin(text) {
    const chatId = this.adminChatId;
    if (!chatId) throw new Error('chat_id مدیر هنوز مشخص نشده است؛ مدیر باید در روبیکا به بات /start بفرستد');
    return this.sendMessage(chatId, text);
  }

  /**
   * یک بار getUpdates را صدا بزن، پیام‌های جدید را پردازش کن.
   * اگر هنوز chat_id مدیر مشخص نیست، اولین کسی که /start یا «سلام» بفرستد مدیر می‌شود
   * و بات به او پیام «فعال شد» می‌فرستد.
   * برمی‌گرداند: { found: bool, chatId, handled: n }
   */
  async pollOnce() {
    if (!this.configured || this._pollInFlight) return { found: false, handled: 0, skipped: true };
    this._pollInFlight = true;
    let found = false;
    let handled = 0;
    try {
      const settings = store.loadSettings();
      const body = { limit: 20 };
      if (settings.rubikaOffsetId) body.offset_id = settings.rubikaOffsetId;
      const data = await this.api('getUpdates', body);
      const updates = Array.isArray(data && data.updates) ? data.updates : [];
      const nextOffset = data && data.next_offset_id ? data.next_offset_id : settings.rubikaOffsetId;

      for (const update of updates) {
        handled += 1;
        const chatId = update && update.chat_id ? String(update.chat_id) : '';
        const msg = (update && update.new_message) || {};
        const text = String(msg.text || '').trim();
        if (!chatId) continue;

        const isStart = text.startsWith('/start') || text === 'سلام' || text === 'شروع';
        const currentAdmin = store.loadSettings().rubikaChatId || this.adminChatId;

        if (isStart && !currentAdmin) {
          this.setAdminChatId(chatId);
          found = true;
          await this.sendMessage(chatId,
            '✅ اطلاع‌رسانی پروژه‌های حسینیه فعال شد!\n\n' +
            'از این بعد، هر وقت پروژه جدیدی در سایت ثبت شود، پیام آن فوراً همین‌جا برای شما ارسال می‌شود.\n\n' +
            'دستورها:\n' +
            '• وضعیت ← مشاهده وضعیت بات و پروژه‌ها\n' +
            '• تست ← ارسال پیام تست\n' +
            '• پروژه‌ها ← مشاهده آخرین پروژه‌های ثبت‌شده');
          continue;
        }

        if (isStart && currentAdmin === chatId) {
          await this.sendMessage(chatId, '✅ اطلاع‌رسانی پروژه‌های حسینیه برای شما فعال است. هر پروژه جدید همین‌جا ارسال می‌شود.');
          continue;
        }

        // فقط پیام‌های مدیر پردازش می‌شوند
        if (currentAdmin && chatId !== currentAdmin) continue;
        if (!currentAdmin) continue;

        if (text === 'وضعیت' || text === '/status') {
          const projects = store.loadProjects();
          const pending = projects.filter((p) => !p.notified).length;
          await this.sendMessage(chatId,
            `📊 وضعیت بات حسینیه\n\n` +
            `• پروژه‌های ثبت‌شده: ${projects.length}\n` +
            `• اطلاع‌رسانی‌های معلق: ${pending}\n` +
            `• اتصال مدیر: فعال ✅`);
        } else if (text === 'تست' || text === '/test') {
          await this.sendMessage(chatId, '✅ تست موفق بود؛ بات روبیکای حسینیه به سایت متصل است.');
        } else if (text === 'پروژه‌ها' || text === '/projects') {
          const projects = store.loadProjects().slice(0, 5);
          const list = projects.length
            ? projects.map((p, i) => `${i + 1}. ${p.title} (${p.category || 'بدون دسته'})`).join('\n')
            : 'هنوز پروژه‌ای ثبت نشده است.';
          await this.sendMessage(chatId, `🗂 آخرین پروژه‌ها:\n\n${list}`);
        }
      }
      if (nextOffset && nextOffset !== settings.rubikaOffsetId) {
        store.saveSettings({ rubikaOffsetId: nextOffset });
      }
    } catch (err) {
      this._fail(err);
    } finally {
      this._pollInFlight = false;
    }
    return { found, handled, chatIdSet: Boolean(this.adminChatId) };
  }

  /** شروع polling دوره‌ای (هر ۶ ثانیه) + تلاش دوباره برای اطلاع‌رسانی‌های ناموفق */
  startPolling(onTick) {
    if (this._pollingStarted || !this.configured) return;
    this._pollingStarted = true;
    const tick = async () => {
      try {
        await this.pollOnce();
        if (typeof onTick === 'function') await onTick();
      } catch (err) {
        this._fail(err);
      }
    };
    tick();
    setInterval(tick, 6000);
    console.log('[rubika] polling فعال شد؛ منتظر /start مدیر در بات...');
  }

  /** پردازش آپدیت دریافتی از Webhook (اگر مدیر وب‌هوک تنظیم کرده باشد) */
  async handleWebhook(payload) {
    const update = payload && payload.update ? payload.update : payload;
    if (!update || !update.chat_id) return;
    const chatId = String(update.chat_id);
    const msg = update.new_message || {};
    const text = String(msg.text || '').trim();
    const isStart = text.startsWith('/start') || text === 'سلام' || text === 'شروع';
    const currentAdmin = this.adminChatId;
    if (isStart && !currentAdmin) {
      this.setAdminChatId(chatId);
      await this.sendMessage(chatId, '✅ اطلاع‌رسانی پروژه‌های حسینیه فعال شد! هر پروژه جدید همین‌جا ارسال می‌شود.');
    } else if (isStart && currentAdmin === chatId) {
      await this.sendMessage(chatId, '✅ اطلاع‌رسانی پروژه‌های حسینیه برای شما فعال است.');
    }
  }

  status() {
    const settings = store.loadSettings();
    return {
      configured: this.configured,
      chatIdSet: Boolean(settings.rubikaChatId || process.env.RUBIKA_CHAT_ID),
      botUsername: this.botInfo && this.botInfo.username ? this.botInfo.username : (settings.botUsername || ''),
      botName: this.botInfo && this.botInfo.name ? this.botInfo.name : (settings.botName || ''),
      lastError: this.lastError,
      lastCheckedAt: this.lastCheckedAt,
    };
  }
}

module.exports = { RubikaBot };
