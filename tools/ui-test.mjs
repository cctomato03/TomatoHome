// UI 冒烟测试:用本机 Chrome 打开首页,验证渲染与编辑流程
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PW = process.env.PW || 'secret123';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
});

const page = await browser.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

const log = (...args) => console.log(...args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(BASE, { waitUntil: 'networkidle2' });
await sleep(400);

log('title:', await page.title());
log('tiles:', await page.$$eval('.tile', (nodes) => nodes.length));
log('bar items:', await page.$$eval('.bookmarks__items > .bm-wrap', (nodes) => nodes.map((n) => n.textContent.trim())));
log('backdrop:', await page.$eval('#backdrop-image', (node) => getComputedStyle(node).backgroundImage.slice(0, 60)));
log('blur:', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-blur')));

// 文件夹面板
await page.click('.bookmarks__items .bm[aria-haspopup]');
await sleep(250);
const popInfo = await page.evaluate(() => {
  const pops = [...document.querySelectorAll('.pop-layer .bm-pop')];
  const pop = pops[0];
  if (!pop) return { open: false, items: [] };
  const rect = pop.getBoundingClientRect();
  return {
    open: rect.width > 40,
    rect: { top: Math.round(rect.top), left: Math.round(rect.left), h: Math.round(rect.height) },
    items: [...pop.querySelectorAll('.bm-pop__row')].map((n) => n.textContent.trim()),
  };
});
log('folder menu:', JSON.stringify(popInfo));

// 嵌套子文件夹(宽屏从侧边展开)
const hasNested = await page.$$eval('.pop-layer .bm-pop__item[aria-haspopup]', (n) => n.length);
if (hasNested) {
  await page.click('.pop-layer .bm-pop__item[aria-haspopup]');
  await sleep(300);
}
log('nested menus:', await page.evaluate(() => document.querySelectorAll('.pop-layer .bm-pop').length));

await page.mouse.click(700, 780);
await sleep(250);
log('menus closed after outside click:', await page.evaluate(() => document.querySelectorAll('.pop-layer .bm-pop').length === 0));

// 编辑模式:先点铅笔 → 出现登录框
await page.click('#btn-edit');
await sleep(250);
log('login overlay shown:', await page.$eval('#overlay-login', (n) => !n.hidden));

await page.type('#login-password', 'wrong-password');
await page.click('#login-submit');
await sleep(500);
log('login error shown:', await page.$eval('#login-error', (n) => (!n.hidden ? n.textContent : '(none)')));

await page.$eval('#login-password', (n) => (n.value = ''));
await page.type('#login-password', PW);
await page.click('#login-submit');
await sleep(600);
log('editing class:', await page.evaluate(() => document.body.classList.contains('editing')));
log('add tile present:', (await page.$$('.tile--add')).length === 1);
log('bar tools visible:', await page.$eval('#bookmark-tools', (n) => !n.hidden));

// 新增一个快捷入口
await page.click('.tile--add');
await sleep(300);
await page.type('#shortcut-name', 'Puppeteer 测试');
await page.type('#shortcut-url', 'https://example.com');
await page.click('#shortcut-auto');
await sleep(1800);
const autoIcon = await page.$eval('#shortcut-icon', (n) => n.value);
log('auto icon:', autoIcon || '(none)');
await page.click('#overlay-shortcut .btn--primary');
await sleep(700);
const names = await page.$$eval('.tile__name', (nodes) => nodes.map((n) => n.textContent));
log('tile count after add:', names.length, names.slice(-3));

// 拖拽排序不测(HTML5 DnD 在无头下不稳),只测编辑/删除按钮
await page.click('.tile__tools .tool-btn');
await sleep(300);
log('shortcut dialog reopened with:', await page.$eval('#shortcut-name', (n) => n.value));
await page.click('#overlay-shortcut [data-close]');
await sleep(200);

// 设置抽屉
await page.click('#btn-settings');
await sleep(400);
log('settings open:', await page.$eval('#overlay-settings', (n) => !n.hidden));
log('presets:', (await page.$$('.preset')).length);

await page.click('#theme-switch [data-value="light"]');
await sleep(600);
log('theme now:', await page.evaluate(() => document.body.dataset.theme));
log('brand color sample:', await page.$eval('.brand', (n) => getComputedStyle(n).color));

await page.click('#size-switch [data-value="lg"]');
await sleep(500);
log('tile size:', await page.evaluate(() => getComputedStyle(document.querySelector('.tile')).width));

await page.click('#bg-presets .preset:nth-child(2)');
await sleep(600);
log('bg after preset:', await page.evaluate(() => document.querySelector('#backdrop-image').style.backgroundImage));

// 滑杆
await page.$eval('#bg-blur', (n) => {
  n.value = '10';
  n.dispatchEvent(new Event('input', { bubbles: true }));
  n.dispatchEvent(new Event('change', { bubbles: true }));
});
await sleep(500);
log('blur after slider:', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-blur')));

await page.click('#overlay-settings [data-close]');
await sleep(300);

// 截图留档(仅确认无异常)
await page.screenshot({ path: 'tools/preview.png' });
log('errors:', errors.length ? errors : 'none');

await browser.close();

// 收尾:退出编辑模式(不改数据)
