// 校验:① 秒与时分同字号;② 书签栏文件夹按钮不再有上下箭头;③ 窄屏不溢出
import { BASE, PW, loginAndOpen, launch } from './helpers.mjs';


const browser = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

for (const [w, h] of [[1440, 900], [834, 1112], [390, 844], [360, 640]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h });
  page.on('pageerror', (e) => errors.push(`${w}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${w}: ${m.text()}`));
  await loginAndOpen(page, '/');
  await sleep(500);

  const info = await page.evaluate(() => {
    const hm = document.querySelector('#clock-hm');
    const sec = document.querySelector('#clock-sec');
    const colon = document.querySelector('.hero__colon');
    const time = document.querySelector('#clock-time');
    const doc = document.documentElement;

    const folderBtn = document.querySelector('.bookmarks__items .bm[aria-haspopup]');
    return {
      text: time.textContent.replace(/\s+/g, ''),
      fontHm: getComputedStyle(hm).fontSize,
      fontSec: getComputedStyle(sec).fontSize,
      fontColon: getComputedStyle(colon).fontSize,
      weightSec: getComputedStyle(sec).fontWeight,
      opacitySec: getComputedStyle(sec).opacity,
      secWidth: Math.round(sec.getBoundingClientRect().width),
      timeWidth: Math.round(time.getBoundingClientRect().width),
      timeOverflow: doc.scrollWidth - window.innerWidth,
      folderChevrons: folderBtn.querySelectorAll('.bm__chev').length,
      folderHasSvg: folderBtn.querySelectorAll('svg').length,
      folderLabel: folderBtn.textContent.trim(),
    };
  });
  console.log(`${w}x${h}`, JSON.stringify(info));

  // 点一下文件夹,确认去掉箭头后依然能弹出面板
  await page.click('.bookmarks__items .bm[aria-haspopup]');
  await sleep(350);
  const menu = await page.evaluate(() => ({
    menus: document.querySelectorAll('.pop-layer .bm-pop').length,
    rows: [...document.querySelectorAll('.pop-layer .bm-pop__row')].map((r) => r.textContent.trim()).slice(0, 4),
  }));
  console.log(`${w}x${h} folder click ->`, JSON.stringify(menu));

  await page.close();
}

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
