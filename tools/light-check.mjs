// 浅色主题下面板观感:整页截图后用 Python 裁剪分析
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const login = await fetch(BASE + '/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: process.env.PW || 'secret123' }),
});
const { token } = await login.json();
const patch = (body) =>
  fetch(BASE + '/api/settings', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'x-auth-token': token },
    body: JSON.stringify(body),
  });

await patch({ theme: 'light', bgDim: 0.15 });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto(BASE, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 600));

await page.click('.bookmarks__items .bm[aria-haspopup]');
await new Promise((r) => setTimeout(r, 400));
console.log('menus open before shot:', await page.evaluate(() => document.querySelectorAll('.pop-layer .bm-pop').length));

// 用 CDP 直接截图,避免 clip 引起的 resize/scroll 让面板关闭
await page.screenshot({ path: 'tools/light-full.png' });
const rect = await page.evaluate(() => {
  const pop = document.querySelector('.pop-layer .bm-pop');
  if (!pop) return null;
  const r = pop.getBoundingClientRect();
  return {
    x: Math.round(r.x),
    y: Math.round(r.y),
    w: Math.round(r.width),
    h: Math.round(r.height),
    bg: getComputedStyle(pop).backgroundColor,
    color: getComputedStyle(pop).color,
  };
});
console.log('panel rect:', JSON.stringify(rect));
console.log('menus open after shot:', await page.evaluate(() => document.querySelectorAll('.pop-layer .bm-pop').length));
console.log(JSON.stringify({ crop: rect }));

await patch({ theme: 'dark', bgDim: 0.3 });
await browser.close();
