import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** 所有数据(数据库 + 上传的图片)都放在同一个文件夹里,方便备份/挂载 */
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));

export const DIRS = {
  root: DATA_DIR,
  uploads: path.join(DATA_DIR, 'uploads'),
  icons: path.join(DATA_DIR, 'icons'),
};

for (const dir of Object.values(DIRS)) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new DatabaseSync(path.join(DATA_DIR, 'home.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shortcuts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT    NOT NULL,
    url        TEXT    NOT NULL,
    icon       TEXT    NOT NULL DEFAULT '',
    color      TEXT    NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id  INTEGER REFERENCES bookmarks(id) ON DELETE CASCADE,
    kind       TEXT    NOT NULL DEFAULT 'link',
    title      TEXT    NOT NULL,
    url        TEXT    NOT NULL DEFAULT '',
    icon       TEXT    NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_bookmarks_parent ON bookmarks(parent_id, sort_order);
`);

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

/** node:sqlite 没有内置 transaction 包装,自己来一个(支持嵌套:内层直接执行,由最外层提交) */
let txDepth = 0;

export function transaction(fn) {
  return (...args) => {
    if (txDepth > 0) return fn(...args);

    db.exec('BEGIN');
    txDepth += 1;
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      txDepth -= 1;
    }
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function number(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/* ------------------------------------------------------------------ */
/* 设置项                                                              */
/* ------------------------------------------------------------------ */

export const DEFAULT_SETTINGS = {
  siteTitle: 'Tomato Home',
  bgImage: '/assets/bg/aurora.jpg',
  bgBlur: 32,
  bgDim: 0.3,
  bgSaturation: 1.2,
  theme: 'dark',
  showClock: true,
  iconSize: 'md',
  openInNewTab: true,
};

/** 每个设置项的校验/归一化函数,决定 PATCH /api/settings 能改什么 */
export const SETTING_RULES = {
  siteTitle: (v) => String(v).slice(0, 60).trim() || DEFAULT_SETTINGS.siteTitle,
  bgImage: (v) => String(v).slice(0, 2000).trim(),
  bgBlur: (v) => clamp(number(v, 32), 0, 80),
  bgDim: (v) => clamp(number(v, 0.3), 0, 0.85),
  bgSaturation: (v) => clamp(number(v, 1.2), 0.4, 2),
  theme: (v) => (v === 'light' ? 'light' : 'dark'),
  showClock: (v) => Boolean(v),
  iconSize: (v) => (['sm', 'md', 'lg'].includes(v) ? v : 'md'),
  openInNewTab: (v) => Boolean(v),
};

export function getSettings() {
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare('SELECT key, value FROM settings').all()) {
    if (!(row.key in DEFAULT_SETTINGS)) continue;
    try {
      settings[row.key] = JSON.parse(row.value);
    } catch {
      /* 忽略损坏的行 */
    }
  }
  return settings;
}

const upsertSetting = db.prepare(
  'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
);

const applySettings = transaction((changes) => {
  const applied = {};
  for (const [key, value] of Object.entries(changes)) {
    const rule = SETTING_RULES[key];
    if (!rule) continue;
    applied[key] = rule(value);
    upsertSetting.run(key, JSON.stringify(applied[key]));
  }
  return applied;
});

export function updateSettings(patch) {
  return applySettings(patch);
}

/* ------------------------------------------------------------------ */
/* 快捷入口                                                            */
/* ------------------------------------------------------------------ */

const selectShortcuts = db.prepare(
  'SELECT id, title, url, icon, color, sort_order FROM shortcuts ORDER BY sort_order, id',
);

export function listShortcuts() {
  return selectShortcuts.all();
}

export function nextShortcutOrder() {
  const row = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM shortcuts').get();
  return Number(row.m) + 1;
}

export const insertShortcut = db.prepare(
  'INSERT INTO shortcuts (title, url, icon, color, sort_order) VALUES (?, ?, ?, ?, ?)',
);

export const updateShortcutStmt = db.prepare(
  'UPDATE shortcuts SET title = ?, url = ?, icon = ?, color = ? WHERE id = ?',
);

export const deleteShortcutStmt = db.prepare('DELETE FROM shortcuts WHERE id = ?');

export const reorderShortcuts = transaction((ids) => {
  const stmt = db.prepare('UPDATE shortcuts SET sort_order = ? WHERE id = ?');
  ids.forEach((id, index) => stmt.run(index, Number(id)));
});

/* ------------------------------------------------------------------ */
/* 书签                                                                */
/* ------------------------------------------------------------------ */

const selectBookmarks = db.prepare(
  'SELECT id, parent_id, kind, title, url, icon, sort_order FROM bookmarks ORDER BY sort_order, id',
);

export function listBookmarks() {
  return selectBookmarks.all();
}

export const insertBookmark = db.prepare(
  'INSERT INTO bookmarks (parent_id, kind, title, url, icon, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
);

export const updateBookmarkStmt = db.prepare(
  'UPDATE bookmarks SET title = ?, url = ?, icon = ? WHERE id = ?',
);

export const deleteBookmarkStmt = db.prepare('DELETE FROM bookmarks WHERE id = ?');

export function nextBookmarkOrder(parentId) {
  const row = db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM bookmarks WHERE parent_id IS ?')
    .get(parentId ?? null);
  return Number(row.m) + 1;
}

export const reorderBookmarks = transaction((ids, parentId) => {
  const stmt = db.prepare('UPDATE bookmarks SET sort_order = ?, parent_id = ? WHERE id = ?');
  ids.forEach((id, index) => stmt.run(index, parentId ?? null, Number(id)));
});

export const clearAll = transaction(() => {
  db.exec('DELETE FROM bookmarks; DELETE FROM shortcuts;');
});

/* ------------------------------------------------------------------ */
/* 首次运行:放一点示例数据,打开就能看到效果                             */
/* ------------------------------------------------------------------ */

const SAMPLE_SHORTCUTS = [
  ['GitHub', 'https://github.com', 'slate'],
  ['哔哩哔哩', 'https://www.bilibili.com', 'pink'],
  ['知乎', 'https://www.zhihu.com', 'blue'],
  ['YouTube', 'https://www.youtube.com', 'red'],
  ['Notion', 'https://www.notion.so', 'mono'],
  ['ChatGPT', 'https://chatgpt.com', 'teal'],
  ['微博', 'https://weibo.com', 'orange'],
  ['Gmail', 'https://mail.google.com', 'amber'],
];

const SAMPLE_BOOKMARKS = [
  {
    kind: 'folder',
    title: '常用',
    children: [
      { title: 'GitHub', url: 'https://github.com' },
      { title: 'Gmail', url: 'https://mail.google.com' },
      { title: 'Notion', url: 'https://www.notion.so' },
    ],
  },
  {
    kind: 'folder',
    title: '工具',
    children: [
      { title: 'DeepL 翻译', url: 'https://www.deepl.com/translator' },
      { title: 'Excalidraw', url: 'https://excalidraw.com' },
      { title: 'Regex101', url: 'https://regex101.com' },
    ],
  },
  {
    kind: 'folder',
    title: '摸鱼',
    children: [
      { title: '哔哩哔哩', url: 'https://www.bilibili.com' },
      { title: 'YouTube', url: 'https://www.youtube.com' },
    ],
  },
  { kind: 'link', title: 'MDN', url: 'https://developer.mozilla.org' },
];

function seedSampleData() {
  const seeded = db.prepare("SELECT value FROM settings WHERE key = 'seeded'").get();

  if (listShortcuts().length === 0) {
    SAMPLE_SHORTCUTS.forEach(([title, url, color], index) => {
      insertShortcut.run(title, url, '', color, index);
    });
  }

  if (listBookmarks().length === 0) {
    let order = 0;
    for (const node of SAMPLE_BOOKMARKS) {
      const result = insertBookmark.run(null, node.kind, node.title, node.url ?? '', '', order);
      order += 1;
      if (node.children) {
        node.children.forEach((child, index) => {
          insertBookmark.run(result.lastInsertRowid, 'link', child.title, child.url, '', index);
        });
      }
    }
  }

  if (!seeded) upsertSetting.run('seeded', JSON.stringify(true));
}

seedSampleData();