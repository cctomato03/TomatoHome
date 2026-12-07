// 嵌套文件夹:宽屏侧边展开 / 窄屏缩进铺开
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

async function run(width, height, label) {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${label}: ${m.text()}`));
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await sleep(500);

  // 打开"工具"文件夹(含子文件夹)
  await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.bookmarks__items .bm[aria-haspopup]')];
    const target = buttons.find((b) => b.textContent.includes('工具')) || buttons[0];
    target.click();
  });
  await sleep(350);

  const before = await page.evaluate(() => {
    const pop = document.querySelector('.pop-layer .bm-pop');
    return {
      rows: [...pop.querySelectorAll('.bm-pop__row')].map((r) => r.textContent.trim()),
      groups: pop.querySelectorAll('.bm-pop__group').length,
      submenuButtons: pop.querySelectorAll('.bm-pop__item[aria-haspopup]').length,
    };
  });
  console.log(label, 'root menu:', JSON.stringify(before));

  if (before.submenuButtons) {
    await page.click('.pop-layer .bm-pop__item[aria-haspopup]');
    await sleep(350);
    const after = await page.evaluate(() => {
      const pops = [...document.querySelectorAll('.pop-layer .bm-pop')];
      const last = pops[pops.length - 1];
      const rect = last.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + 15);
      return {
        popCount: pops.length,
        text: last.textContent.trim(),
        inViewport: rect.left >= 0 && rect.right <= window.innerWidth + 1 && rect.top >= 0 && rect.bottom <= window.innerHeight + 1,
        hits: Boolean(hit && hit.closest('.bm-pop')),
        expandedRowHighlighted: Boolean(document.querySelector('.bm-pop__row.is-expanded')),
      };
    });
    console.log(label, 'submenu:', JSON.stringify(after));

    // 再点一次同一个文件夹应收起子菜单
    await page.click('.pop-layer .bm-pop__item[aria-haspopup]');
    await sleep(300);
    console.log(label, 'toggle off -> pops:', (await page.$$('.pop-layer .bm-pop')).length);
  }

  await page.close();
}

await run(1440, 900, 'desktop');
await run(390, 844, 'phone');
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
