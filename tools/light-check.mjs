// 浅色主题下面板观感:整页截图后用 Python 裁剪分析
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

/** 直接调接口拿 Cookie 再手工注入,避免多开页面 */
async function loginCookie() {
  const response = await fetch(`${BASE}/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: process.env.PW || 'secret123' }),
  });
  if (!response.ok) throw new Error(`登录失败:${response.status}`);
  return response.headers.get('set-cookie').split(';')[0];
}

const cookie = await loginCookie();
const [name, value] = cookie.split('=');

const patch = (body) =>
  fetch(`${BASE}/api/settings`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie },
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
await page.setCookie({ name, value, url: BASE });
await page.goto(BASE, { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 600));
