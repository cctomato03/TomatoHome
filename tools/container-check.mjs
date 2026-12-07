// 容器验收:公开接口、鉴权、静态资源、写入
const BASE = process.env.BASE || 'http://127.0.0.1:4190';
const PASSWORD = process.env.PW || 'verify123';

const j = async (path, options) => {
  const res = await fetch(BASE + path, options);
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data };
};

const site = await j('/api/site');
console.log('settings:', JSON.stringify(site.data.settings));
console.log('shortcuts:', site.data.shortcuts.length, '| bookmarks:', site.data.bookmarks.length);

const index = await fetch(BASE + '/');
const html = await index.text();
console.log(
  'index:',
  index.status,
  '| grid markup:',
  html.includes('id="grid"'),
  '| css:',
  (await fetch(BASE + '/css/style.css')).status,
  '| js:',
  (await fetch(BASE + '/js/app.js')).status,
  '| bg:',
  (await fetch(BASE + '/assets/bg/aurora.jpg')).status,
  '| favicon:',
  (await fetch(BASE + '/favicon.svg')).status,
);

const login = await j('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: PASSWORD }),
});
console.log('login:', login.status);
const H = { 'content-type': 'application/json', 'x-auth-token': login.data.token };

const bad = await j('/api/shortcuts', { method: 'POST', headers: H, body: JSON.stringify({ title: 'x', url: 'javascript:alert(1)' }) });
console.log('reject javascript:', bad.status, bad.data.error);

const created = await j('/api/shortcuts', {
  method: 'POST',
  headers: H,
  body: JSON.stringify({ title: '容器测试', url: 'example.com', color: 'violet' }),
});
console.log('create:', created.status, created.data.title, created.data.url);

const health = await j('/api/health');
console.log('health:', health.status);

const noAuth = await j('/api/settings', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"bgBlur":5}' });
console.log('patch without token:', noAuth.status);

console.log('404 page:', (await fetch(BASE + '/whatever')).status);
