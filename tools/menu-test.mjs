// 书签文件夹面板:可见性、层级、定位、关闭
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

async function check(width, height, label) {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${label}: ${m.text()}`));
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await sleep(500);

  // 点第一个文件夹(常用)
  await page.click('.bookmarks__items .bm[aria-haspopup]');
  await sleep(350);
  const state = await page.evaluate(() => {
    const pops = [...document.querySelectorAll('.pop-layer .bm-pop')];
    const pop = pops[0];
    if (!pop) return { found: false };
    const rect = pop.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const inViewport = rect.top >= 0 && rect.left >= 0 && rect.bottom <= vh + 1 && rect.right <= vw + 1;
    // 检查面板中心点真的能命中面板(没有被裁掉/被别的元素盖住)
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + 20;
    const hit = document.elementFromPoint(cx, cy);
    const hitsPanel = Boolean(hit && hit.closest('.bm-pop'));
    return {
      found: true,
      items: [...pop.querySelectorAll('.bm-pop__item')].map((n) => n.textContent.trim()),
      rect: { top: Math.round(rect.top), left: Math.round(rect.left), w: Math.round(rect.width), h: Math.round(rect.height) },
      inViewport,
      hitsPanel,
      visible: getComputedStyle(pop).visibility === 'visible' && rect.width > 40,
    };
  });
  console.log(label, JSON.stringify(state));

  // 子菜单(宽屏才有)
  const hasSub = await page.$$eval('.pop-layer .bm-pop__item[aria-haspopup]', (n) => n.length);
  if (hasSub) {
    await page.click('.pop-layer .bm-pop__item[aria-haspopup]');
    await sleep(350);
    const sub = await page.evaluate(() => {
      const pops = [...document.querySelectorAll('.pop-layer .bm-pop')];
      const last = pops[pops.length - 1];
      const rect = last.getBoundingClientRect();
      return {
        count: pops.length,
        text: last.textContent.trim().slice(0, 60),
        inViewport: rect.left >= 0 && rect.right <= window.innerWidth + 1 && rect.top >= 0,
      };
    });
    console.log(label, 'submenu:', JSON.stringify(sub));
  }

  // 点外面关闭
  await page.mouse.click(width - 30, height - 120);
  await sleep(300);
  console.log(label, 'closed after outside click:', (await page.$$('.pop-layer .bm-pop')).length === 0);

  // Escape 关闭
  await page.click('.bookmarks__items .bm[aria-haspopup]');
  await sleep(250);
  const openNow = (await page.$$('.pop-layer .bm-pop')).length;
  await page.keyboard.press('Escape');
  await sleep(250);
  console.log(label, 'escape: opened=', openNow, 'after=', (await page.$$('.pop-layer .bm-pop')).length);

  await page.close();
}

await check(1440, 900, 'desktop');
await check(390, 844, 'phone');

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
