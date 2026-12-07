// 检查设置抽屉里所有控件都能点到(真实滚动)
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 860 });
await page.goto(BASE, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 400));

await page.click('#btn-settings');
await new Promise((r) => setTimeout(r, 500));

const ids = ['bg-url', 'bg-upload', 'bg-clear', 'bg-blur', 'bg-dim', 'bg-sat', 'theme-switch', 'size-switch', 'toggle-clock', 'toggle-newtab', 'site-title', 'import-replace', 'import-chrome', 'export-json', 'import-json', 'logout'];
for (const id of ids) {
  const result = await page.evaluate((elementId) => {
    const node = document.getElementById(elementId);
    if (!node) return 'missing';
    node.scrollIntoView({ block: 'center' });
    const rect = node.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    const reachable = Boolean(hit && (hit === node || node.contains(hit) || hit.contains(node)));
    return `${reachable ? 'ok' : 'covered by ' + (hit ? hit.className : 'null')} (${Math.round(rect.width)}x${Math.round(rect.height)} @ ${Math.round(y)})`;
  }, id);
  console.log(id.padEnd(15), result);
}

// 抽屉是否可滚动
const scroll = await page.evaluate(() => {
  const body = document.querySelector('.drawer__body');
  return { scrollHeight: body.scrollHeight, clientHeight: body.clientHeight };
});
console.log('drawer scroll:', scroll);

await browser.close();
