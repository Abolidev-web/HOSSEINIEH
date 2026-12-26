// Tiny layout renderer: renders a page template then wraps it in layout.ejs
const ejs = require('ejs');
const fs = require('fs');
const path = require('path');
const { getAllSettings } = require('./db');
const { persianDigits, jalaliYear, jalaliDate, phoneHref } = require('./utils');

const VIEWS = path.join(__dirname, '..', 'views');

const NAV = [
  { href: '/', key: 'home', label: 'خانه' },
  { href: '/about', key: 'about', label: 'درباره ما' },
  { href: '/news', key: 'news', label: 'اخبار' },
  { href: '/ceremonies', key: 'ceremonies', label: 'مراسم' },
  { href: '/gallery', key: 'gallery', label: 'گالری' },
  { href: '/donations', key: 'donations', label: 'نذورات' },
  { href: '/contact', key: 'contact', label: 'ارتباط با ما' }
];

function render(res, view, locals = {}, layoutName = 'layout') {
  const viewPath = path.join(VIEWS, view + '.ejs');
  const layoutPath = path.join(VIEWS, layoutName + '.ejs');
  const tpl = fs.readFileSync(viewPath, 'utf8');
  const layoutTpl = fs.readFileSync(layoutPath, 'utf8');

  const settings = getAllSettings();
  const common = {
    settings,
    nav: NAV,
    pd: persianDigits,
    phoneHref,
    jy: jalaliYear(),
    jd: jalaliDate(),
    fd: jalaliDate
  };

  const data = { ...common, ...locals };
  if (!data.canonical && settings.site_url && res.req) {
    data.canonical = String(settings.site_url).replace(/\/+$/, '') + (res.req.path || '/');
  }
  if (!data.title && locals.activeNav) {
    const pageTitles = {
      home: 'خانه', about: 'درباره حسینیه', news: 'اخبار و اطلاعیه‌ها',
      ceremonies: 'مراسم و مناسبت‌ها', gallery: 'گالری تصاویر و ویدئوها',
      donations: 'نذورات و کمک‌های مردمی', contact: 'ارتباط با ما'
    };
    if (pageTitles[locals.activeNav]) data.title = pageTitles[locals.activeNav];
  }
  const inner = ejs.render(tpl, data, { filename: viewPath });
  const html = ejs.render(layoutTpl, { ...data, body: inner }, { filename: layoutPath });
  res.type('html').send(html);
}

function renderError(res, status, message) {
  const settings = getAllSettings();
  const viewPath = path.join(VIEWS, 'error.ejs');
  const layoutPath = path.join(VIEWS, 'layout.ejs');
  const common = { settings, nav: NAV, pd: persianDigits, phoneHref, jy: jalaliYear(), jd: jalaliDate(), fd: jalaliDate, activeNav: '' };
  const tpl = fs.readFileSync(viewPath, 'utf8');
  const layoutTpl = fs.readFileSync(layoutPath, 'utf8');
  const inner = ejs.render(tpl, { ...common, status, message }, { filename: viewPath });
  const html = ejs.render(layoutTpl, { ...common, status, message, body: inner }, { filename: layoutPath });
  res.status(status).type('html').send(html);
}

module.exports = { render, renderError, NAV };
