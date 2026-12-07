import { authHeaders, getToken, request, setToken } from './api.js';

export const state = {
  settings: {},
  shortcuts: [],
  bookmarks: [],
  editing: false,
};

const byOrder = (a, b) => a.sort_order - b.sort_order || a.id - b.id;

export function isAuthed() {
  return Boolean(getToken());
}

export async function login(password) {
  const data = await request('/login', { method: 'POST', body: { password } });
  setToken(data.token);
  return data.token;
}

export function logout() {
  setToken('');
  state.editing = false;
}

export async function loadSite() {
  const data = await request('/site');
  applySite(data);
  return data;
}

export function applySite(data) {
  if (data.settings) state.settings = data.settings;
  if (data.shortcuts) state.shortcuts = data.shortcuts.slice().sort(byOrder);
  if (data.bookmarks) state.bookmarks = data.bookmarks.slice().sort(byOrder);
}

/* ------------------------------ 设置 ------------------------------ */

export async function saveSettings(patch) {
  const data = await request('/settings', { method: 'PATCH', body: patch });
  state.settings = data.settings;
  return data.settings;
}

export async function uploadImage(file, kind) {
  const form = new FormData();
  form.append('file', file);
  const data = await request(`/upload?kind=${encodeURIComponent(kind)}`, { method: 'POST', form });
  return data.url;
}

export async function grabIcon(url) {
  const data = await request('/favicon', { method: 'POST', body: { url } });
  return data.url;
}

/* ---------------------------- 快捷入口 ---------------------------- */

export async function addShortcut(payload) {
  const item = await request('/shortcuts', { method: 'POST', body: payload });
  state.shortcuts.push(item);
  state.shortcuts.sort(byOrder);
  return item;
}

export async function editShortcut(id, payload) {
  const item = await request(`/shortcuts/${id}`, { method: 'PATCH', body: payload });
  state.shortcuts = state.shortcuts.map((row) => (row.id === item.id ? item : row)).sort(byOrder);
  return item;
}

export async function removeShortcut(id) {
  await request(`/shortcuts/${id}`, { method: 'DELETE' });
  state.shortcuts = state.shortcuts.filter((row) => row.id !== id);
}

export async function orderShortcuts(ids) {
  const data = await request('/shortcuts/order', { method: 'PUT', body: { ids } });
  state.shortcuts = data.shortcuts.slice().sort(byOrder);
  return state.shortcuts;
}

/* ------------------------------ 书签 ------------------------------ */

export async function addBookmark(payload) {
  const item = await request('/bookmarks', { method: 'POST', body: payload });
  state.bookmarks.push(item);
  state.bookmarks.sort(byOrder);
  return item;
}

export async function editBookmark(id, payload) {
  const item = await request(`/bookmarks/${id}`, { method: 'PATCH', body: payload });
  state.bookmarks = state.bookmarks.map((row) => (row.id === item.id ? item : row)).sort(byOrder);
  return item;
}

export async function removeBookmark(id) {
  await request(`/bookmarks/${id}`, { method: 'DELETE' });
  const gone = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const row of state.bookmarks) {
      if (row.parent_id != null && gone.has(row.parent_id) && !gone.has(row.id)) {
        gone.add(row.id);
        changed = true;
      }
    }
  }
  state.bookmarks = state.bookmarks.filter((row) => !gone.has(row.id));
}

export async function orderBookmarks(parentId, ids) {
  const data = await request('/bookmarks/order', { method: 'PUT', body: { parent_id: parentId, ids } });
  state.bookmarks = data.bookmarks.slice().sort(byOrder);
  return state.bookmarks;
}

/* ---------------------------- 导入导出 ---------------------------- */

export async function importChromeFile(file, replace) {
  const form = new FormData();
  form.append('file', file);
  form.append('replace', replace ? '1' : '0');
  const data = await request('/import/chrome', { method: 'POST', form });
  state.bookmarks = data.bookmarks.slice().sort(byOrder);
  return data;
}

export async function importBackupFile(file) {
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('备份文件不是有效的 JSON');
  }
  const data = await request('/import/json', { method: 'POST', body: { data: parsed } });
  applySite(data);
  return data;
}

export async function downloadBackup() {
  const response = await fetch('/api/export', { headers: authHeaders() });
  if (!response.ok) throw new Error('导出失败');
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `tomato-home-${stamp}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
