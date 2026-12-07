// 书签栏在编辑模式下的完整操作:点书签改它、面板里删除、对话框删除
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
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

await page.goto(BASE, { waitUntil: 'networkidle2' });
await sleep(400);
await page.click('#btn-edit');
await sleep(200);
await page.type('#login-password', PW);
await page.click('#login-submit');
await sleep(800);

// 顶栏的书签(非文件夹)点击 → 打开编辑对话框
const linkIndex = await page.evaluate(() => {
  const items = [...document.querySelectorAll('.bookmarks__items .bm')];
  return items.findIndex((n) => !n.hasAttribute('aria-haspopup'));
});
log('plain bookmark index:', linkIndex);
await page.evaluate((i) => {
  const items = [...document.querySelectorAll('.bookmarks__items .bm')];
  items[i].click();
}, linkIndex);
await sleep(400);
log(
  'bar link click ->',
  JSON.stringify(
    await page.evaluate(() => ({
      dialog: !document.querySelector('#overlay-bookmark').hidden,
      name: document.querySelector('#bookmark-name').value,
      canDelete: !document.querySelector('#bookmark-delete').hidden,
    })),
  ),
);

// 对话框里删除
const before = await page.evaluate(() => document.querySelectorAll('.bookmarks__items .bm').length);
await page.click('#bookmark-delete');
await sleep(900);
log(
  'after delete in dialog: bar items',
  before,
  '->',
  await page.evaluate(() => document.querySelectorAll('.bookmarks__items .bm').length),
);

// 面板里的删除按钮
await page.click('.bookmarks__items .bm[aria-haspopup]');
await sleep(350);
const rowsBefore = await page.evaluate(() => document.querySelectorAll('.bm-pop__row').length);
await page.click('.pop-layer .bm-pop__row:nth-of-type(2) .bm-pop__row-tools .tool-btn:nth-child(2)').catch(async () => {
  await page.evaluate(() => {
    const row = document.querySelectorAll('.bm-pop__row')[1];
    row.querySelectorAll('.bm-pop__row-tools .tool-btn')[1].click();
  });
});
await sleep(900);
log(
  'delete from menu: rows',
  rowsBefore,
  '->',
  await page.evaluate(() => document.querySelectorAll('.bm-pop__row').length),
  '| menus:',
  await page.evaluate(() => document.querySelectorAll('.pop-layer .bm-pop').length),
);

// 新增子文件夹后确认出现
await page.click('.bookmarks__items .bm[aria-haspopup]');
await sleep(300);
await page.click('.pop-layer .bm-pop__actions .chip:nth-child(2)');
await sleep(300);
await page.type('#bookmark-name', '面板新增');
await page.click('#overlay-bookmark .btn--primary');
await sleep(800);
await page.click('.bookmarks__items .bm[aria-haspopup]');
await sleep(350);
log(
  'menu rows after add:',
  JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.bm-pop__row')].map((r) => r.textContent.trim()))),
);

log('errors:', errors.length ? errors : 'none');
await browser.close();
