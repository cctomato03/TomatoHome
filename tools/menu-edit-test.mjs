// 编辑模式下:面板内的编辑/删除按钮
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(BASE, { waitUntil: 'networkidle2' });
await sleep(400);
await page.click('#btn-edit');
await sleep(200);
await page.type('#login-password', PW);
await page.click('#login-submit');
await sleep(700);

await page.click('.bookmarks__items .bm[aria-haspopup]');
await sleep(350);

const tools = await page.evaluate(() => {
  const pop = document.querySelector('.pop-layer .bm-pop');
  const rows = [...pop.querySelectorAll('.bm-pop__row')];
  return {
    rows: rows.length,
    toolsVisible: rows.map((r) => {
      const t = r.querySelector('.bm-pop__row-tools');
      return t ? getComputedStyle(t).display !== 'none' : false;
    }),
    actions: [...pop.querySelectorAll('.bm-pop__actions .chip')].map((c) => c.textContent.trim()),
  };
});
console.log('menu in edit mode:', JSON.stringify(tools));

// 点第一行的编辑按钮
await page.click('.pop-layer .bm-pop__row .bm-pop__row-tools .tool-btn');
await sleep(400);
const dialog = await page.evaluate(() => ({
  open: !document.querySelector('#overlay-bookmark').hidden,
  name: document.querySelector('#bookmark-name').value,
  kind: document.querySelector('#bookmark-kind .is-active')?.dataset.kind,
  menuClosed: document.querySelectorAll('.pop-layer .bm-pop').length === 0,
}));
console.log('edit dialog:', JSON.stringify(dialog));
await page.click('#overlay-bookmark [data-close]');
await sleep(200);

// 新增文件夹按钮
await page.click('.bookmarks__items .bm[aria-haspopup]');
await sleep(300);
await page.click('.pop-layer .bm-pop__actions .chip:nth-child(2)');
await sleep(350);
console.log(
  'new folder dialog:',
  JSON.stringify(
    await page.evaluate(() => ({
      open: !document.querySelector('#overlay-bookmark').hidden,
      heading: document.querySelector('#bookmark-heading').textContent,
      parentHint: document.querySelector('#bookmark-parent-hint').textContent,
    })),
  ),
);
await page.keyboard.press('Escape');
await sleep(200);
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
