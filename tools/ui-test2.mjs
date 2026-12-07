// 第二轮 UI 测试:书签文件夹、背景上传、备份导出/导入
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DOWNLOAD_DIR = path.resolve('tools/downloads');

fs.rmSync(DOWNLOAD_DIR, { recursive: true, force: true });
fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
page.on('dialog', async (dialog) => {
  console.log('  dialog:', dialog.type(), dialog.message().slice(0, 40));
  await dialog.accept();
});

const client = await page.createCDPSession();
await client.send('Browser.setDownloadBehavior', {
  behavior: 'allow',
  downloadPath: DOWNLOAD_DIR,
  eventsEnabled: true,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

await page.goto(BASE, { waitUntil: 'networkidle2' });
await sleep(400);

// 登录
await page.click('#btn-edit');
await sleep(200);
await page.type('#login-password', 'secret123');
await page.click('#login-submit');
await sleep(700);
log('editing:', await page.evaluate(() => document.body.classList.contains('editing')));

// 新建文件夹(顶栏)
await page.click('#bookmark-tools [data-action="add-folder"]');
await sleep(300);
await page.type('#bookmark-name', '新文件夹');
await page.click('#overlay-bookmark .btn--primary');
await sleep(700);
const barTitles = await page.$$eval('.bookmarks__items > .bm-wrap > .bm', (nodes) =>
  nodes.map((n) => n.textContent.trim()),
);
log('bar after folder add:', barTitles);

// 在该文件夹里添加书签(面板现在渲染在 .pop-layer 里)
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('.bookmarks__items .bm[aria-haspopup]')];
  buttons[buttons.length - 1].click();
});
await sleep(300);
await page.evaluate(() => {
  document.querySelector('.pop-layer .bm-pop .bm-pop__actions .chip').click();
});
await sleep(300);
log('parent hint:', await page.$eval('#bookmark-parent-hint', (n) => (!n.hidden ? n.textContent : '(none)')));
await page.type('#bookmark-name', '子书签');
await page.type('#bookmark-url', 'https://example.net');
await page.click('#overlay-bookmark .btn--primary');
await sleep(700);

// 重新打开该文件夹确认内容
await page.keyboard.press('Escape');
await sleep(250);
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('.bookmarks__items .bm[aria-haspopup]')];
  buttons[buttons.length - 1].click();
});
await sleep(350);
const pop = await page.evaluate(() =>
  [...document.querySelectorAll('.pop-layer .bm-pop')].map((n) => ({
    rows: [...n.querySelectorAll('.bm-pop__row')].map((r) => r.textContent.trim()),
  })),
);
log('menu rows:', JSON.stringify(pop));

// 上传背景图
const png = path.resolve('tools/test-bg.png');
fs.writeFileSync(
  png,
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAHElEQVQ4jWP8z8Dwn4EIwESMolEDRg0YNQAVAAChmQIBv7y0BwAAAABJRU5ErkJggg==',
    'base64',
  ),
);
await page.keyboard.press('Escape');
await sleep(250);
await page.click('#btn-settings');
await sleep(500);
const [chooser] = await Promise.all([page.waitForFileChooser(), page.click('#bg-upload')]);
await chooser.accept([png]);
await sleep(2500);
log('bgImage:', await page.evaluate(() => document.querySelector('#backdrop-image').style.backgroundImage.slice(-42)));

// 滑块
await page.$eval('#bg-dim', (n) => {
  n.value = '55';
  n.dispatchEvent(new Event('input', { bubbles: true }));
  n.dispatchEvent(new Event('change', { bubbles: true }));
});
await sleep(700);
log('dim:', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-dim')));

// 导出备份
await page.evaluate(() => document.querySelector('#export-json').click());
await sleep(2500);
const files = fs.readdirSync(DOWNLOAD_DIR);
log('downloaded:', files);
if (files[0]) {
  const backup = JSON.parse(fs.readFileSync(path.join(DOWNLOAD_DIR, files[0]), 'utf8'));
  log('backup:', Object.keys(backup).join(','), 'shortcuts:', backup.shortcuts.length, 'bookmarks:', backup.bookmarks.length);
}

// 导入备份
const importInput = await page.$('#import-json-file');
await importInput.uploadFile(path.join(DOWNLOAD_DIR, files[0]));
await sleep(2000);
log('after import tiles:', await page.$$eval('.tile', (n) => n.length));

// 删除一个快捷入口
await page.click('#overlay-settings [data-close]');
await sleep(300);
const before = await page.$$eval('.tile', (n) => n.length);
await page.click('.tile__tools .tool-btn[aria-label="删除"]');
await sleep(900);
log('tiles before/after delete:', before, await page.$$eval('.tile', (n) => n.length));

await page.screenshot({ path: 'tools/shot-editing.png' });
log('errors:', errors.length ? errors : 'none');

await browser.close();
