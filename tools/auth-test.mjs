// 整站鉴权验收:未登录全站拦截、Cookie 30 天、登录后编辑无需二次鉴权、退出后失效
const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const PW = process.env.PW || 'secret123';

let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`);
  if (!ok) failures += 1;
};

const noRedirect = { redirect: 'manual' };

async function get(path, headers = {}) {
  const res = await fetch(BASE + path, { headers, ...noRedirect });
  return res;
}

/* ---------------- 1. 未登录 ---------------- */
console.log('--- 未登录 ---');
let r = await get('/');
check('GET / 重定向到 /login', r.status === 302 && (r.headers.get('location') || '').startsWith('/login'));

r = await get('/login');
const loginHtml = await r.text();
check('GET /login 200 且返回登录页', r.status === 200 && loginHtml.includes('id="password"'));

check('登录页样式可访问', (await get('/css/login.css')).status === 200);
check('登录页脚本可访问', (await get('/js/login.js')).status === 200);
check('主样式表被拦截', (await get('/css/style.css')).status === 302);
check('首页脚本被拦截', (await get('/js/app.js')).status === 302);
check('api/site 返回 401', (await get('/api/site')).status === 401);
check('api/export 返回 401', (await get('/api/export')).status === 401);
const mediaStatus = (await get('/media/icons/x.png')).status;
check('媒体目录被拦截', mediaStatus === 401 || mediaStatus === 302, `status=${mediaStatus}`);
check('背景图可访问(登录页需要)', (await get('/assets/bg/aurora.jpg')).status === 200);
check('health 公开', (await get('/api/health')).status === 200);

const session0 = await (await get('/api/session')).json();
check('/api/session 未登录为 false', session0.authenticated === false, JSON.stringify(session0));

/* ---------------- 2. 错误密码 ---------------- */
console.log('--- 错误密码 ---');
r = await fetch(`${BASE}/api/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: 'wrong' }),
});
check('错误密码 401', r.status === 401);
check('错误密码不下发 Cookie', !r.headers.get('set-cookie'));

/* ---------------- 3. 正确密码 ---------------- */
console.log('--- 登录 ---');
r = await fetch(`${BASE}/api/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: PW }),
});
check('正确密码 200', r.status === 200);
const setCookie = r.headers.get('set-cookie') || '';
check('下发 HttpOnly Cookie', /tomato_session=/.test(setCookie) && /HttpOnly/i.test(setCookie), setCookie.replace(/=[^;]+/, '=<…>'));
check('Cookie 有效期 30 天', /Max-Age=2592000/.test(setCookie));
check('SameSite=Lax', /SameSite=Lax/i.test(setCookie));

const cookie = setCookie.split(';')[0];
const withCookie = { cookie };

r = await get('/', withCookie);
check('登录后 GET / 200', r.status === 200 && (await r.text()).includes('id="grid"'));

r = await get('/api/site', { ...withCookie, accept: 'application/json' });
check('登录后 api/site 200', r.status === 200);
const site = await r.json();
check('数据可读', Array.isArray(site.shortcuts) && site.shortcuts.length > 0, `${site.shortcuts?.length} shortcuts`);

const session1 = await (await get('/api/session', withCookie)).json();
check('/api/session 登录后为 true', session1.authenticated === true);

/* ---------------- 4. 登录后直接编辑(不再二次鉴权) ---------------- */
console.log('--- 登录后编辑 ---');
r = await fetch(`${BASE}/api/shortcuts`, {
  method: 'POST',
  headers: { ...withCookie, 'content-type': 'application/json' },
  body: JSON.stringify({ title: '鉴权测试', url: 'https://auth-test.example.com', color: 'teal' }),
});
check('创建快捷入口 201(无需额外 token)', r.status === 201);
const created = await r.json();

r = await fetch(`${BASE}/api/shortcuts/${created.id}`, {
  method: 'PATCH',
  headers: { ...withCookie, 'content-type': 'application/json' },
  body: JSON.stringify({ title: '鉴权测试-改' }),
});
check('修改快捷入口 200', r.status === 200 && (await r.json()).title === '鉴权测试-改');

r = await fetch(`${BASE}/api/settings`, {
  method: 'PATCH',
  headers: { ...withCookie, 'content-type': 'application/json' },
  body: JSON.stringify({ bgDim: 0.35 }),
});
check('修改设置 200', r.status === 200);

r = await fetch(`${BASE}/api/shortcuts/${created.id}`, { method: 'DELETE', headers: withCookie });
check('删除快捷入口 200', r.status === 200);

/* ---------------- 5. Cookie 安全性 ---------------- */
console.log('--- Cookie 校验 ---');
const [ts, sig] = cookie.split('tomato_session=')[1].split('.');
const tamperedTs = `${Number(ts) + 1000}.${sig}`;
check('篡改时间戳被拒', (await get('/api/site', { cookie: `tomato_session=${tamperedTs}` })).status === 401);
check('篡改签名被拒', (await get('/api/site', { cookie: `tomato_session=${ts}.deadbeef` })).status === 401);
check('伪造 Cookie 被拒', (await get('/api/site', { cookie: 'tomato_session=abc' })).status === 401);
const expiredTs = `${Date.now() - 31 * 24 * 3600 * 1000}.${sig}`;
check('30 天前的会话失效', (await get('/api/site', { cookie: `tomato_session=${expiredTs}` })).status === 401);

/* ---------------- 6. 退出 ---------------- */
console.log('--- 退出 ---');
r = await fetch(`${BASE}/api/logout`, { method: 'POST', headers: withCookie });
check('logout 200', r.status === 200);
const clearCookie = r.headers.get('set-cookie') || '';
check('logout 清除 Cookie', /Max-Age=0/.test(clearCookie));

console.log(`\n${failures === 0 ? '✅ 全部通过' : `❌ ${failures} 项失败`}`);
process.exit(failures === 0 ? 0 : 1);