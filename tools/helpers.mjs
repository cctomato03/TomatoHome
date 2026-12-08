// 测试公共助手:统一处理"先登录整站、再打开编辑模式"
import puppeteer from 'puppeteer-core';

export const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const BASE = process.env.BASE || 'http://127.0.0.1:4173';
export const PW = process.env.PW || 'secret123';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function launch(options = {}) {
  return puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    ...options,
  });
}

/** 通过登录页完成鉴权,然后打开指定页面(默认首页)。已登录时会自动跳过登录表单 */
export async function loginAndOpen(page, path = '/', { base = BASE, pw = PW } = {}) {
  await page.goto(`${base}/login`, { waitUntil: 'networkidle2' });

  const passwordField = await page.$('#password');
  if (passwordField) {
    await passwordField.type(pw);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle2' }),
      page.click('#submit'),
    ]);
  }

  await sleep(400);
  if (path !== '/' && !page.url().endsWith(path)) {
    await page.goto(`${base}${path}`, { waitUntil: 'networkidle2' });
  }
  await sleep(300);
}

/** 打开编辑模式 */
export async function enterEditing(page) {
  await page.click('#btn-edit');
  await sleep(400);
}

/** 退出登录并回到登录页 */
export async function logout(page) {
  await page.evaluate(() => fetch('/api/logout', { method: 'POST' }).then(() => location.replace('/login')));
  await page.waitForNavigation({ waitUntil: 'networkidle2' });
}
