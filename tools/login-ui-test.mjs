// 登录页交互验收:未登录跳转、错误提示、登录后回到原页面、会话保持、退出后再次拦截
import { BASE, PW, launch } from './helpers.mjs';

const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });

const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`);
  if (!ok) failures += 1;
};

/* 1. 未登录访问首页 → 登录页,并带上 next */
await page.goto(`${BASE}/`, { waitUntil: 'networkidle2' });
check('未登录访问首页被送到 /login', page.url().includes('/login'), page.url());
check('next 参数保留原地址', page.url().includes('next=%2F') || page.url().includes('next=/'));

const hasForm = Boolean(await page.$('#password'));
check('登录表单存在', hasForm);

/* 2. 错误密码 */
await page.type('#password', 'wrong-password');
await page.click('#submit');
await sleep(700);
const errorText = await page.$eval('#login-error', (n) => (n.hidden ? '' : n.textContent.trim()));
check('错误密码给出提示', /密码/.test(errorText), errorText);
check('错误后仍停留在登录页', page.url().includes('/login'));

/* 3. 正确密码 → 回到首页 */
await page.$eval('#password', (n) => (n.value = ''));
await page.type('#password', PW);
await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }), page.click('#submit')]);
await sleep(800);
check('登录后回到首页', new URL(page.url()).pathname === '/', page.url());
check('首页渲染出快捷入口', (await page.$$('.tile')).length > 0);

const cookie = (await page.cookies()).find((c) => c.name === 'tomato_session');
check('会话 Cookie 存在', Boolean(cookie));
if (cookie) {
  const days = Math.round((cookie.expires * 1000 - Date.now()) / 86400000);
  check('Cookie 有效期约 30 天', days >= 29 && days <= 31, `${days} 天`);
  check('Cookie HttpOnly', cookie.httpOnly === true);
}

/* 4. 新开标签页无需再次登录(模拟 30 天免登录) */
const second = await browser.newPage();
await second.goto(`${BASE}/`, { waitUntil: 'networkidle2' });
check('新标签页直接进入首页', new URL(second.url()).pathname === '/' && (await second.$$('.tile')).length > 0);

/* 5. 编辑模式不需要再次鉴权 */
await second.click('#btn-edit');
await sleep(500);
check('点击铅笔直接进入编辑模式', await second.evaluate(() => document.body.classList.contains('editing')));
check('编辑模式出现添加入口', (await second.$$('.tile--add')).length === 1);

/* 6. 退出登录 → 会话清除,首页重新被拦截 */
second.on('dialog', (d) => d.accept());
await second.goto(`${BASE}/`, { waitUntil: 'networkidle2' });
await second.click('#btn-settings');
await sleep(400);
await second.click('#logout');
await second.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {});
await sleep(600);
check('退出后回到登录页', second.url().includes('/login'), second.url());

const third = await browser.newPage();
await third.goto(`${BASE}/`, { waitUntil: 'networkidle2' });
check('退出后首页再次被拦截', third.url().includes('/login'));

console.log(`\n${failures === 0 ? '✅ 全部通过' : `❌ ${failures} 项失败`}`);
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(failures === 0 ? 0 : 1);