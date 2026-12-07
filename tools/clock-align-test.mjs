// 校验:① 时间精确到秒并每秒跳动;② 文件夹图标与名称垂直居中对齐
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 4 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(BASE, { waitUntil: 'networkidle2' });
await sleep(600);

/* ---------------- 时钟 ---------------- */
const read = () =>
  page.evaluate(() => ({
    hm: document.querySelector('#clock-hm')?.textContent,
    sec: document.querySelector('#clock-sec')?.textContent,
    text: document.querySelector('#clock-time')?.textContent.replace(/\s+/g, ''),
  }));

const samples = [];
for (let i = 0; i < 4; i += 1) {
  samples.push(await read());
  await sleep(1000);
}
console.log('clock samples:', JSON.stringify(samples));
const pattern = /^\d{2}:\d{2}:\d{2}$/;
console.log('format ok:', samples.every((s) => pattern.test(s.text)));
const seq = samples.map((s) => Number(s.sec));
const deltas = seq.slice(1).map((v, i) => (v - seq[i] + 60) % 60);
console.log('second deltas (~1s):', deltas);

/* ---------------- 图标对齐 ---------------- */
const box = await page.evaluate(() => {
  const btn = document.querySelector('.bookmarks__items .bm[aria-haspopup]');
  const icon = btn.querySelector('.bm__icon--folder');
  const label = btn.querySelector('.bm__label');
  const r = btn.getBoundingClientRect();
  const i = icon.getBoundingClientRect();
  const l = label.getBoundingClientRect();
  return {
    button: { x: r.x, y: r.y, w: r.width, h: r.height },
    icon: { x: i.x, y: i.y, w: i.width, h: i.height },
    label: { x: l.x, y: l.y, w: l.width, h: l.height },
    iconCenter: i.y + i.height / 2,
    labelCenter: l.y + l.height / 2,
  };
});
console.log('layout:', JSON.stringify(box));
console.log('box-center delta (px):', (box.iconCenter - box.labelCenter).toFixed(2));

// 截取按钮区域,用像素找出"蓝色图形"与"文字"各自的重心,做真实视觉对齐校验
await page.screenshot({
  path: 'tools/align.png',
  clip: { x: Math.floor(box.button.x), y: Math.floor(box.button.y), width: Math.ceil(box.button.w), height: Math.ceil(box.button.h) },
  captureBeyondViewport: false,
});
console.log(
  'clip meta:',
  JSON.stringify({
    cropX: Math.floor(box.button.x),
    cropY: Math.floor(box.button.y),
    iconX: Math.round((box.icon.x - box.button.x) * 4),
    iconW: Math.round(box.icon.w * 4),
    labelX: Math.round((box.label.x - box.button.x) * 4),
    labelW: Math.round(box.label.w * 4),
  }),
);
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
