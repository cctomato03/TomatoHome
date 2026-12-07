// 对齐校验取图:基线 / 隐藏图标 / 隐藏名称 三张,后面用差分算两个图形的重心
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DPR = Number(process.env.DPR || 4);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: DPR });
await page.goto(BASE, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 700));

const geo = await page.evaluate(() => {
  const btn = document.querySelector('.bookmarks__items .bm[aria-haspopup]');
  const icon = btn.querySelector('.bm__icon--folder');
  const label = btn.querySelector('.bm__label');
  const b = btn.getBoundingClientRect();
  const i = icon.getBoundingClientRect();
  const l = label.getBoundingClientRect();
  return {
    button: { x: b.x, y: b.y, w: b.width, h: b.height },
    icon: { x: i.x, y: i.y, w: i.width, h: i.height },
    label: { x: l.x, y: l.y, w: l.width, h: l.height },
    labelText: label.textContent.trim(),
  };
});
console.log('geometry:', JSON.stringify(geo));

const clip = {
  x: Math.floor(geo.button.x),
  y: Math.floor(geo.button.y),
  width: Math.ceil(geo.button.w),
  height: Math.ceil(geo.button.h),
};

const shot = async (name) => {
  await page.screenshot({ path: `tools/align-${name}-${DPR}x.png`, clip, captureBeyondViewport: false });
};

await shot('base');

await page.evaluate(() => {
  document.querySelector('.bookmarks__items .bm__icon--folder').style.visibility = 'hidden';
});
await new Promise((r) => setTimeout(r, 150));
await shot('noicon');

await page.evaluate(() => {
  document.querySelector('.bookmarks__items .bm__icon--folder').style.visibility = '';
  document.querySelector('.bookmarks__items .bm[aria-haspopup] .bm__label').style.visibility = 'hidden';
});
await new Promise((r) => setTimeout(r, 150));
await shot('nolabel');

console.log(`shots written for DPR ${DPR}; label="${geo.labelText}"`);
await browser.close();
