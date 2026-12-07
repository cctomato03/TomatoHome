// 临时接口冒烟测试(node 里跑,避免控制台编码干扰)
const BASE = 'http://127.0.0.1:4173';

const json = async (path, options = {}) => {
  const res = await fetch(BASE + path, options);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
};

const login = await json('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: 'secret123' }),
});
const H = { 'x-auth-token': login.data.token, 'content-type': 'application/json' };

// 中文往返
const created = await json('/api/shortcuts', {
  method: 'POST',
  headers: H,
  body: JSON.stringify({ title: '中文测试 · 油管', url: 'https://youtube.com', color: 'red' }),
});
console.log('created:', created.status, created.data.title, created.data.url);

const site = await json('/api/site');
console.log('seeded titles:', site.data.shortcuts.map((s) => s.title).join(' | '));
console.log('folder titles:', site.data.bookmarks.filter((b) => b.kind === 'folder').map((b) => b.title).join(' | '));

// 上传一张图
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const form = new FormData();
form.append('file', new Blob([png], { type: 'image/png' }), 'dot.png');
const up = await fetch(`${BASE}/api/upload?kind=icon`, {
  method: 'POST',
  headers: { 'x-auth-token': login.data.token },
  body: form,
});
const upData = await up.json();
console.log('upload:', up.status, upData.url);

const fetched = await fetch(BASE + upData.url);
console.log('serve upload:', fetched.status, fetched.headers.get('content-type'));

// 自动抓图标(需要外网)
const fav = await json('/api/favicon', { method: 'POST', headers: H, body: JSON.stringify({ url: 'https://github.com' }) });
console.log('favicon:', fav.status, JSON.stringify(fav.data).slice(0, 120));

// Chrome 书签导入
const bookmarkHtml = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1700000000" PERSONAL_TOOLBAR_FOLDER="true">书签栏</H3>
    <DL><p>
        <DT><H3 ADD_DATE="1700000001">前端</H3>
        <DL><p>
            <DT><A HREF="https://developer.mozilla.org/zh-CN/" ADD_DATE="1700000002">MDN 中文</A>
            <DT><H3>框架</H3>
            <DL><p>
                <DT><A HREF="https://cn.vuejs.org/" ADD_DATE="1700000003">Vue &amp; Docs</A>
            </DL><p>
        </DL><p>
        <DT><A HREF="https://github.com/explore" ADD_DATE="1700000004">GitHub Explore</A>
        <DT><A HREF="https://www.figma.com/" ADD_DATE="1700000005">Figma</A>
    </DL><p>
    <DT><H3 ADD_DATE="1700000006">其他书签</H3>
    <DL><p>
        <DT><A HREF="https://news.ycombinator.com/" ADD_DATE="1700000007">Hacker News</A>
    </DL><p>
</DL><p>`;
const importForm = new FormData();
importForm.append('file', new Blob([bookmarkHtml], { type: 'text/html' }), 'bookmarks.html');
importForm.append('replace', '1');
const imported = await fetch(`${BASE}/api/import/chrome`, {
  method: 'POST',
  headers: { 'x-auth-token': login.data.token },
  body: importForm,
});
const impData = await imported.json();
console.log('import chrome:', imported.status, 'count=', impData.count);
const tree = (parent, depth = 0) =>
  impData.bookmarks
    .filter((b) => (b.parent_id ?? null) === parent)
    .map((b) => `${'  '.repeat(depth)}${b.kind === 'folder' ? '📁' : '🔗'} ${b.title} ${b.url || ''}`)
    .join('\n');
console.log(tree(null));

// 非法链接
const bad = await json('/api/shortcuts', {
  method: 'POST',
  headers: H,
  body: JSON.stringify({ title: 'xss', url: 'javascript:alert(1)' }),
});
console.log('reject javascript url:', bad.status, bad.data.error);

// 清空测试数据(保留示例),稍后手动删 data 目录
console.log('ok');
