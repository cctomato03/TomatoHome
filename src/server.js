import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import {
  DIRS,
  DEFAULT_SETTINGS,
  clearAll,
  db,
  deleteBookmarkStmt,
  deleteShortcutStmt,
  getSettings,
  insertBookmark,
  insertShortcut,
  listBookmarks,
  listShortcuts,
  nextBookmarkOrder,
  nextShortcutOrder,
  reorderBookmarks,
  reorderShortcuts,
  transaction,
  updateBookmarkStmt,
  updateSettings,
  updateShortcutStmt,
} from './db.js';
import {
  SESSION_MAX_AGE_SECONDS,
  USING_DEFAULT_PASSWORD,
  checkPassword,
  clearAttempts,
  clearSessionCookie,
  isAuthenticated,
  isRateLimited,
  issueSession,
  noteFailedAttempt,
  parseCookies,
  requireSession,
  setSessionCookie,
} from './auth.js';
import { fetchSiteIcon } from './favicon.js';
import { countNodes, parseChromeBookmarks } from './chrome-import.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));
app.use((req, res, next) => {
  req.cookies = parseCookies(req.headers.cookie);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

/* ------------------------------------------------------------------ */
/* 登录页与无需登录的资源                                               */
/* ------------------------------------------------------------------ */

/** 未登录也能访问:登录页本身 + 它用到的静态资源 */
function isPublicPath(urlPath) {
  return (
    urlPath === '/login' ||
    urlPath === '/login/' ||
    urlPath === '/favicon.svg' ||
    urlPath === '/css/login.css' ||
    urlPath === '/js/login.js' ||
    urlPath === '/api/health' ||
    urlPath === '/api/login' ||
    urlPath === '/api/logout' ||
    urlPath === '/api/session' ||
    urlPath.startsWith('/assets/bg/')
  );
}

app.get('/login', (req, res) => {
  if (isAuthenticated(req)) return res.redirect(302, '/');
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(PUBLIC_DIR, 'login.html'));
});

/**
 * 整站鉴权:除了登录页和它的资源,其余全部要求已登录会话。
 * 会话 Cookie 有效期为 30 天,所以正常使用期间不会反复要求密码。
 */
app.use((req, res, next) => {
  if (isPublicPath(req.path)) return next();
  return requireSession(req, res, next);
});

/* ------------------------------------------------------------------ */
/* 静态资源                                                             */
/* ------------------------------------------------------------------ */

app.use('/media/uploads', express.static(DIRS.uploads, { maxAge: '30d', fallthrough: false }));
app.use('/media/icons', express.static(DIRS.icons, { maxAge: '7d', fallthrough: false }));
app.use(
  express.static(PUBLIC_DIR, {
    maxAge: '1h',
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  }),
);

/* ------------------------------------------------------------------ */
/* 工具函数                                                             */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value, max = 200) {
  return String(value ?? '').trim().slice(0, max);
}

/** 允许 http(s)、mailto 等,禁止 javascript: 之类 */
function normalizeUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  if (/^(javascript|data|vbscript):/i.test(raw)) throw new HttpError(400, '链接协议不被允许');
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return raw.slice(0, 2000);
  return `https://${raw}`.slice(0, 2000);
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '') || url;
  } catch {
    return url;
  }
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, '无效的 ID');
  return id;
}

function getBookmark(id) {
  const row = db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '书签不存在');
  return row;
}

function isDescendant(candidateId, ancestorId) {
  let current = candidateId;
  for (let depth = 0; depth < 12 && current != null; depth += 1) {
    if (current === ancestorId) return true;
    const row = db.prepare('SELECT parent_id FROM bookmarks WHERE id = ?').get(current);
    current = row?.parent_id ?? null;
  }
  return false;
}

function assertFolderParent(parentId) {
  if (parentId == null) return null;
  const parent = getBookmark(parentId);
  if (parent.kind !== 'folder') throw new HttpError(400, '父级不是文件夹');
  return parent.id;
}

/** 上传的图片文件,按类型保存到 data/uploads 或 data/icons */
const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, req.query.kind === 'background' ? DIRS.uploads : DIRS.icons);
  },
  filename(req, file, cb) {
    const ext = (path.extname(file.originalname) || '.png').toLowerCase().slice(0, 6);
    cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    if (!/^image\//i.test(file.mimetype)) return cb(new HttpError(400, '只支持图片文件'));
    cb(null, true);
  },
});

/** 书签 HTML / JSON 备份这类文本文件直接放内存里 */
const textUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function mediaUrl(file, kind) {
  return `/media/${kind === 'background' ? 'uploads' : 'icons'}/${file.filename}`;
}

/* ------------------------------------------------------------------ */
/* 公开接口                                                             */
/* ------------------------------------------------------------------ */

const api = express.Router();

api.get('/health', (req, res) => res.json({ ok: true }));

/** 前端可用它判断当前会话是否有效 */
api.get('/session', (req, res) => {
  res.json({ authenticated: isAuthenticated(req) });
});

api.post('/login', (req, res) => {
  const ip = req.ip || 'unknown';
  if (isRateLimited(ip)) throw new HttpError(429, '尝试次数过多,请 10 分钟后再试');
  if (!checkPassword(req.body?.password ?? '')) {
    noteFailedAttempt(ip);
    throw new HttpError(401, '密码不对');
  }
  clearAttempts(ip);

  // 会话有效 30 天;HttpOnly 防止脚本读取
  setSessionCookie(req, res, issueSession());
  res.json({ ok: true, expiresIn: SESSION_MAX_AGE_SECONDS });
});

api.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

api.get('/site', (req, res) => {
  res.json({
    settings: getSettings(),
    shortcuts: listShortcuts(),
    bookmarks: listBookmarks(),
  });
});

/* ------------------------------------------------------------------ */
/* 设置                                                                */
/* ------------------------------------------------------------------ */

api.patch('/settings', (req, res) => {
  const body = req.body ?? {};
  const previous = getSettings();
  const applied = updateSettings(body);

  // 换掉背景图时清掉上一张上传的图片,避免数据目录里堆垃圾
  if (applied.bgImage !== undefined && previous.bgImage !== applied.bgImage) {
    removeUploadedMedia(previous.bgImage);
  }
  res.json({ settings: getSettings() });
});

/** 只删 data/uploads 里的文件,预设图和本地图标不动 */
function removeUploadedMedia(url) {
  const prefix = '/media/uploads/';
  if (typeof url !== 'string' || !url.startsWith(prefix)) return;
  const name = path.basename(url);
  if (!/^[\w.-]+$/.test(name)) return;
  const file = path.join(DIRS.uploads, name);
  if (path.dirname(path.resolve(file)) !== path.resolve(DIRS.uploads)) return;
  fs.promises.unlink(file).catch(() => {});
}

api.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) throw new HttpError(400, '没有收到文件');
  res.json({ url: mediaUrl(req.file, req.query.kind) });
});

api.post('/favicon', async (req, res, next) => {
  try {
    const url = await fetchSiteIcon(req.body?.url);
    res.json({ url });
  } catch (error) {
    next(new HttpError(400, error.message || '获取图标失败'));
  }
});

/* ------------------------------------------------------------------ */
/* 快捷入口                                                            */
/* ------------------------------------------------------------------ */

api.post('/shortcuts', (req, res) => {
  const body = req.body ?? {};
  const url = normalizeUrl(body.url);
  if (!url) throw new HttpError(400, '请填写链接');
  const title = text(body.title, 60) || hostnameOf(url);
  const info = insertShortcut.run(title, url, text(body.icon, 2000), text(body.color, 30), nextShortcutOrder());
  const created = db.prepare('SELECT * FROM shortcuts WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

api.patch('/shortcuts/:id', (req, res) => {
  const id = parseId(req.params.id);
  const existing = db.prepare('SELECT * FROM shortcuts WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, '快捷入口不存在');
  const body = req.body ?? {};
  const url = body.url === undefined ? existing.url : normalizeUrl(body.url);
  if (!url) throw new HttpError(400, '请填写链接');
  const title = body.title === undefined ? existing.title : text(body.title, 60) || existing.title;
  const icon = body.icon === undefined ? existing.icon : text(body.icon, 2000);
  const color = body.color === undefined ? existing.color : text(body.color, 30);
  updateShortcutStmt.run(title, url, icon, color, id);
  res.json(db.prepare('SELECT * FROM shortcuts WHERE id = ?').get(id));
});

api.delete('/shortcuts/:id', (req, res) => {
  const id = parseId(req.params.id);
  const existing = db.prepare('SELECT * FROM shortcuts WHERE id = ?').get(id);
  if (existing) removeUploadedMedia(existing.icon);
  deleteShortcutStmt.run(id);
  res.json({ ok: true });
});

api.put('/shortcuts/order', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isInteger) : [];
  if (!ids.length) throw new HttpError(400, '缺少排序数据');
  reorderShortcuts(ids);
  res.json({ shortcuts: listShortcuts() });
});

/* ------------------------------------------------------------------ */
/* 书签                                                                */
/* ------------------------------------------------------------------ */

api.post('/bookmarks', (req, res) => {
  const body = req.body ?? {};
  const kind = body.kind === 'folder' ? 'folder' : 'link';
  const parentId = assertFolderParent(body.parent_id == null ? null : parseId(body.parent_id));
  const title = text(body.title, 80) || (kind === 'folder' ? '新建文件夹' : '新书签');
  const url = kind === 'folder' ? '' : normalizeUrl(body.url);
  if (kind === 'link' && !url) throw new HttpError(400, '请填写链接');
  const info = insertBookmark.run(
    parentId,
    kind,
    title,
    url,
    text(body.icon, 2000),
    nextBookmarkOrder(parentId),
  );
  res.status(201).json(db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(info.lastInsertRowid));
});

api.patch('/bookmarks/:id', (req, res) => {
  const id = parseId(req.params.id);
  const existing = getBookmark(id);
  const body = req.body ?? {};
  const title = body.title === undefined ? existing.title : text(body.title, 80) || existing.title;
  const url =
    existing.kind === 'folder'
      ? ''
      : body.url === undefined
        ? existing.url
        : normalizeUrl(body.url) || existing.url;
  const icon = body.icon === undefined ? existing.icon : text(body.icon, 2000);
  updateBookmarkStmt.run(title, url, icon, id);
  res.json(db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(id));
});

api.delete('/bookmarks/:id', (req, res) => {
  deleteBookmarkStmt.run(parseId(req.params.id));
  res.json({ ok: true });
});

api.put('/bookmarks/order', (req, res) => {
  const parentId = req.body?.parent_id == null ? null : parseId(req.body.parent_id);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isInteger) : [];
  if (!ids.length) throw new HttpError(400, '缺少排序数据');
  for (const id of ids) {
    const row = getBookmark(id);
    if ((row.parent_id ?? null) !== parentId) throw new HttpError(400, '只能在同一层级内排序');
    if (parentId != null && isDescendant(parentId, id)) throw new HttpError(400, '不能移动到自己的子文件夹');
  }
  reorderBookmarks(ids, parentId);
  res.json({ bookmarks: listBookmarks() });
});

/* ------------------------------------------------------------------ */
/* 导入 / 导出                                                          */
/* ------------------------------------------------------------------ */

function saveIconDataUri(dataUri) {
  const match = /^data:([^;,]+);base64,(.+)$/i.exec(String(dataUri || '').trim());
  if (!match) return '';
  const mime = match[1].toLowerCase();
  const ext = { 'image/png': '.png', 'image/x-icon': '.ico', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg' }[mime];
  if (!ext) return '';
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > 512 * 1024) return '';
  const name = `bm-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  try {
    fs.writeFileSync(path.join(DIRS.icons, name), buffer);
    return `/media/icons/${name}`;
  } catch {
    return '';
  }
}

api.post('/import/chrome', textUpload.single('file'), (req, res) => {
  if (!req.file) throw new HttpError(400, '没有收到书签文件');
  const html = req.file.buffer.toString('utf8');

  const nodes = parseChromeBookmarks(html);
  const total = countNodes(nodes);
  if (!total) throw new HttpError(400, '这个文件里没有解析到书签');

  const replace = req.body?.replace === '1' || req.body?.replace === 'true' || req.query.replace === '1';

  const run = transaction(() => {
    if (replace) db.exec('DELETE FROM bookmarks');
    let order = replace ? 0 : nextBookmarkOrder(null);

    const insertTree = (items, parentId, depth) => {
      for (const node of items) {
        if (node.kind === 'folder') {
          if (depth >= 8) continue;
          const info = insertBookmark.run(parentId, 'folder', node.title, '', '', order);
          order += 1;
          insertTree(node.children, info.lastInsertRowid, depth + 1);
        } else {
          const icon = node.icon && node.icon.startsWith('data:') ? saveIconDataUri(node.icon) : '';
          insertBookmark.run(parentId, 'link', node.title, normalizeUrl(node.url), icon, order);
          order += 1;
        }
      }
    };

    insertTree(nodes, null, 0);
  });

  run();
  res.json({ ok: true, count: total, bookmarks: listBookmarks() });
});

api.get('/export', (req, res) => {
  res.setHeader('Content-Disposition', `attachment; filename="tomato-home-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json({
    app: 'tomato-home',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: getSettings(),
    shortcuts: listShortcuts(),
    bookmarks: listBookmarks(),
  });
});

api.post('/import/json', (req, res) => {
  const data = req.body?.data ?? req.body;
  if (!data || typeof data !== 'object') throw new HttpError(400, '备份内容无效');

  const run = transaction(() => {
    clearAll();
    for (const item of Array.isArray(data.shortcuts) ? data.shortcuts : []) {
      const url = normalizeUrl(item.url);
      if (!url) continue;
      insertShortcut.run(
        text(item.title, 60) || url,
        url,
        text(item.icon, 2000),
        text(item.color, 30),
        Number(item.sort_order) || 0,
      );
    }

    const items = Array.isArray(data.bookmarks) ? data.bookmarks : [];
    const idMap = new Map();
    const pending = [...items].sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
    // 多轮插入:父节点先落地
    let guard = 0;
    while (pending.length && guard < 20) {
      guard += 1;
      for (let i = pending.length - 1; i >= 0; i -= 1) {
        const item = pending[i];
        const parentKey = item.parent_id == null ? null : idMap.get(Number(item.parent_id));
        if (item.parent_id != null && parentKey == null) continue;
        const kind = item.kind === 'folder' ? 'folder' : 'link';
        const url = kind === 'folder' ? '' : normalizeUrl(item.url);
        if (kind === 'link' && !url) {
          pending.splice(i, 1);
          continue;
        }
        const info = insertBookmark.run(
          parentKey ?? null,
          kind,
          text(item.title, 80) || '未命名',
          url,
          text(item.icon, 2000),
          Number(item.sort_order) || 0,
        );
        idMap.set(Number(item.id), Number(info.lastInsertRowid));
        pending.splice(i, 1);
      }
    }

    if (data.settings && typeof data.settings === 'object') {
      const patch = {};
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (key in data.settings) patch[key] = data.settings[key];
      }
      updateSettings(patch);
    }
  });

  run();
  res.json({ ok: true, settings: getSettings(), shortcuts: listShortcuts(), bookmarks: listBookmarks() });
});

app.use('/api', api);

/* ------------------------------------------------------------------ */
/* 收尾                                                                */
/* ------------------------------------------------------------------ */

app.use('/api', (req, res) => res.status(404).json({ error: '接口不存在' }));

app.use((req, res) => {
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'), (error) => {
    if (error) res.status(404).type('text').send('Not found');
  });
});

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  const status = error instanceof HttpError ? error.status : error.status || 500;
  if (status >= 500) console.error('[error]', error);
  if (res.headersSent) return;
  res.status(status).json({ error: error.message || '服务器错误' });
});

app.listen(PORT, HOST, () => {
  console.log(`🍅 Tomato Home 运行中: http://localhost:${PORT}`);
  console.log(`   数据目录: ${DIRS.root}`);
  console.log('   整站需要登录,会话有效期 30 天');
  if (USING_DEFAULT_PASSWORD) {
    console.warn('   ⚠️  正在使用默认访问密码 "tomato",部署到公网前请通过环境变量 PASSWORD 修改');
  }
});