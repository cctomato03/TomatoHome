// 调试:编辑模式下点击文件夹按钮到底发生了什么
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PW = process.env.PW || 'secret123';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(BASE, { waitUntil: 'networkidle2' });
await sleep(400);
await page.click('#btn-edit');
await sleep(200);
await page.type('#login-password', PW);
await page.click('#login-submit');
await sleep(800);

const info = await page.evaluate(() => {
  const btn = document.querySelector('.bookmarks__items .bm[aria-haspopup]');
  const r = btn.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const hit = document.elementFromPoint(cx, cy);
  return {
    rect: { left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
    hitTag: hit ? hit.tagName : null,
    hitClass: hit ? String(hit.className.baseVal ?? hit.className) : null,
    insideButton: Boolean(hit && hit.closest('.bm[aria-haspopup]')),
    expanded: btn.getAttribute('aria-expanded'),
    editing: document.body.classList.contains('editing'),
  };
});
console.log('before click:', JSON.stringify(info));

await page.mouse.click(info.rect.left + info.rect.w / 2, info.rect.top + info.rect.h / 2);
await sleep(500);
console.log(
  'after click:',
  JSON.stringify(
    await page.evaluate(() => ({
      menus: document.querySelectorAll('.pop-layer .bm-pop').length,
      expanded: document.querySelector('.bookmarks__items .bm[aria-haspopup]').getAttribute('aria-expanded'),
      layerExists: Boolean(document.getElementById('pop-layer')),
    })),
  ),
);

await browser.close();
