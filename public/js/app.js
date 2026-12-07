import { ApiError } from './api.js';
import * as store from './store.js';
import { state } from './store.js';
import * as ui from './ui.js';

const { el, icon, toast } = ui;

const $ = (selector) => document.querySelector(selector);
const PRESETS = ['aurora', 'sunset', 'forest', 'midnight', 'peach'];

/* ------------------------------------------------------------------ */
/* 浮层                                                                */
/* ------------------------------------------------------------------ */

function openOverlay(selector) {
  const node = $(selector);
  if (!node) return;
  node.hidden = false;
  document.body.classList.add('no-scroll');
  const focusable = node.querySelector('input:not([type="file"]):not([type="checkbox"]):not([type="range"]), textarea');
  if (focusable) setTimeout(() => focusable.focus(), 70);
}

function closeOverlay(selector) {
  const node = $(selector);
  if (!node) return;
  node.hidden = true;
  if (![...document.querySelectorAll('.overlay')].some((item) => !item.hidden)) {
    document.body.classList.remove('no-scroll');
  }
}

function topOverlay() {
  const open = [...document.querySelectorAll('.overlay')].filter((item) => !item.hidden);
  return open[open.length - 1] || null;
}

function showError(node, message) {
  node.textContent = message;
  node.hidden = false;
}

function errorText(error) {
  if (error instanceof ApiError) return error.message;
  return error?.message || '操作失败';
}

async function guarded(fn) {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      state.editing = false;
      refresh();
      openOverlay('#overlay-login');
      toast('请先解锁编辑', 'error');
      return null;
    }
    toast(errorText(error), 'error');
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* 渲染                                                                */
/* ------------------------------------------------------------------ */

function refresh() {
  ui.applySettings(state.settings);
  ui.renderGrid({
    editing: state.editing,
    openInNewTab: Boolean(state.settings.openInNewTab),
    onEdit: (item) => openShortcutDialog(item),
    onDelete: (item) => deleteShortcut(item),
    onAdd: () => openShortcutDialog(null),
    onReorder: (ids) =>
      guarded(async () => {
        await store.orderShortcuts(ids);
        refresh();
      }),
  });
  ui.renderBookmarks({
    editing: state.editing,
    openInNewTab: Boolean(state.settings.openInNewTab),
    onEdit: (item) => openBookmarkDialog(item),
    onDelete: (item) => deleteBookmark(item),
    onAdd: (kind, parentId) => openBookmarkDialog(null, kind, parentId),
    onReorder: (parentId, ids) =>
      guarded(async () => {
        await store.orderBookmarks(parentId, ids);
        refresh();
      }),
  });
  $('#btn-edit').classList.toggle('is-active', state.editing);
  $('#btn-edit').title = state.editing ? '完成编辑' : '编辑模式';
  document.body.classList.toggle('editing', state.editing);
}

/* ------------------------------------------------------------------ */
/* 编辑模式 & 登录                                                      */
/* ------------------------------------------------------------------ */

function toggleEditing() {
  if (state.editing) {
    state.editing = false;
    refresh();
    toast('已退出编辑模式');
    return;
  }
  if (!store.isAuthed()) {
    $('#login-password').value = '';
    $('#login-error').hidden = true;
    openOverlay('#overlay-login');
    return;
  }
  state.editing = true;
  refresh();
  toast('编辑模式已开启');
}

async function submitLogin() {
  const input = $('#login-password');
  const errorNode = $('#login-error');
  const button = $('#login-submit');
  const password = input.value;

  if (!password) {
    showError(errorNode, '请输入密码');
    return;
  }

  button.disabled = true;
  try {
    await store.login(password);
    input.value = '';
    errorNode.hidden = true;
    closeOverlay('#overlay-login');
    state.editing = true;
    refresh();
    toast('已解锁');
  } catch (error) {
    showError(errorNode, errorText(error));
  } finally {
    button.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* 快捷入口对话框                                                       */
/* ------------------------------------------------------------------ */

const shortcutDraft = { id: null, icon: '', color: '' };

function paintPreview(box, data) {
  const gradient = ui.colorFor(data);
  box.replaceChildren();
  box.style.setProperty('--tile-bg', gradient || 'rgba(255,255,255,.12)');
  box.style.color = gradient ? '#fff' : '';
  if (data.icon) {
    const img = el('img', { src: data.icon, alt: '' });
    img.addEventListener(
      'error',
      () => {
        img.remove();
        box.append(el('span', {}, [ui.letterOf(data.title)]));
      },
      { once: true },
    );
    box.append(img);
  } else {
    box.append(el('span', {}, [ui.letterOf(data.title)]));
  }
}

function renderSwatches() {
  const wrap = $('#shortcut-colors');
  wrap.replaceChildren();

  const options = [
    { value: '', label: '自动配色', className: 'swatch swatch--auto' },
    { value: 'glass', label: '玻璃', className: 'swatch swatch--glass' },
    ...ui.COLOR_KEYS.map((key) => ({
      value: key,
      label: key,
      className: 'swatch',
      style: `--swatch: linear-gradient(150deg, ${ui.PALETTE[key][0]}, ${ui.PALETTE[key][1]})`,
    })),
  ];

  for (const option of options) {
    const button = el('button', {
      class: option.className,
      type: 'button',
      title: option.label,
      'aria-label': option.label,
      style: option.style || null,
    });
    button.classList.toggle('is-active', shortcutDraft.color === option.value);
    button.addEventListener('click', () => {
      shortcutDraft.color = option.value;
      renderSwatches();
      updateShortcutPreview();
    });
    wrap.append(button);
  }
}

function updateShortcutPreview() {
  paintPreview($('#shortcut-preview'), {
    title: $('#shortcut-name').value || $('#shortcut-url').value || 'A',
    icon: shortcutDraft.icon,
    color: shortcutDraft.color,
  });
}

function openShortcutDialog(item = null) {
  shortcutDraft.id = item ? item.id : null;
  shortcutDraft.icon = item?.icon || '';
  shortcutDraft.color = item?.color || '';

  $('#shortcut-heading').textContent = item ? '编辑快捷入口' : '添加快捷入口';
  $('#shortcut-name').value = item?.title || '';
  $('#shortcut-url').value = item?.url || '';
  $('#shortcut-icon').value = shortcutDraft.icon;
  $('#shortcut-error').hidden = true;
  renderSwatches();
  updateShortcutPreview();
  openOverlay('#overlay-shortcut');
}

async function deleteShortcut(item) {
  if (!window.confirm(`删除「${item.title}」?`)) return;
  const done = await guarded(async () => {
    await store.removeShortcut(item.id);
    return true;
  });
  if (!done) return;
  refresh();
  toast('已删除');
}

/* ------------------------------------------------------------------ */
/* 书签对话框                                                           */
/* ------------------------------------------------------------------ */

const bookmarkDraft = { id: null, kind: 'link', parentId: null, icon: '' };

function syncBookmarkKind() {
  const isFolder = bookmarkDraft.kind === 'folder';
  $('#bookmark-url-field').hidden = isFolder;
  $('#bookmark-icon-field').hidden = isFolder;
  $('#bookmark-name-label').textContent = isFolder ? '文件夹名称' : '名称';
  [...$('#bookmark-kind').children].forEach((button) => {
    button.classList.toggle('is-active', button.dataset.kind === bookmarkDraft.kind);
  });
}

function openBookmarkDialog(item = null, kind = 'link', parentId = null) {
  const editing = Boolean(item);
  bookmarkDraft.id = item ? item.id : null;
  bookmarkDraft.kind = item ? item.kind : kind;
  bookmarkDraft.parentId = item ? (item.parent_id ?? null) : parentId;
  bookmarkDraft.icon = item?.icon || '';

  $('#bookmark-heading').textContent = editing
    ? bookmarkDraft.kind === 'folder'
      ? '编辑文件夹'
      : '编辑书签'
    : bookmarkDraft.kind === 'folder'
      ? '新建文件夹'
      : '添加书签';

  [...$('#bookmark-kind').children].forEach((button) => {
    button.disabled = editing;
  });

  $('#bookmark-name').value = item?.title || '';
  $('#bookmark-url').value = item?.url || '';
  $('#bookmark-icon').value = bookmarkDraft.icon;
  $('#bookmark-error').hidden = true;
  $('#bookmark-delete').hidden = !editing;

  const parent = state.bookmarks.find((row) => row.id === bookmarkDraft.parentId);
  const hint = $('#bookmark-parent-hint');
  hint.hidden = !parent;
  hint.textContent = parent ? `会放进「${parent.title}」文件夹` : '';

  syncBookmarkKind();
  paintPreview($('#bookmark-preview'), {
    title: item?.title || '书签',
    icon: bookmarkDraft.icon,
    color: '',
  });
  openOverlay('#overlay-bookmark');
}

async function deleteBookmark(item) {
  const isFolder = item.kind === 'folder';
  const message = isFolder ? `删除文件夹「${item.title}」以及里面的全部书签?` : `删除书签「${item.title}」?`;
  if (!window.confirm(message)) return;
  const done = await guarded(async () => {
    await store.removeBookmark(item.id);
    return true;
  });
  if (!done) return;
  refresh();
  toast('已删除');
}

/* ------------------------------------------------------------------ */
/* 设置抽屉                                                            */
/* ------------------------------------------------------------------ */

function setSegmented(selector, value) {
  [...$(selector).children].forEach((button) => {
    button.classList.toggle('is-active', button.dataset.value === value);
  });
}

function renderPresets() {
  const wrap = $('#bg-presets');
  wrap.replaceChildren();
  for (const name of PRESETS) {
    const path = `/assets/bg/${name}.jpg`;
    const button = el('button', {
      class: 'preset',
      type: 'button',
      title: name,
      style: `background-image:url(${path})`,
    });
    button.classList.toggle('is-active', state.settings.bgImage === path);
    button.addEventListener('click', () => changeBackground(path));
    wrap.append(button);
  }
  const solid = el('button', { class: 'preset preset--none', type: 'button', title: '纯色背景' }, ['纯色']);
  solid.classList.toggle('is-active', !state.settings.bgImage);
  solid.addEventListener('click', () => changeBackground(''));
  wrap.append(solid);
}

async function changeBackground(url) {
  const settings = await guarded(() => store.saveSettings({ bgImage: url }));
  if (!settings) return;
  ui.applySettings(state.settings);
  renderPresets();
  toast('背景已更新');
}

function syncSettingsControls() {
  const s = state.settings;
  $('#bg-url').value = s.bgImage || '';
  $('#bg-blur').value = s.bgBlur;
  $('#bg-blur-value').textContent = s.bgBlur;
  $('#bg-dim').value = Math.round(Number(s.bgDim) * 100);
  $('#bg-dim-value').textContent = Math.round(Number(s.bgDim) * 100);
  $('#bg-sat').value = Math.round(Number(s.bgSaturation) * 100);
  $('#bg-sat-value').textContent = Math.round(Number(s.bgSaturation) * 100);
  $('#toggle-clock').checked = Boolean(s.showClock);
  $('#toggle-newtab').checked = Boolean(s.openInNewTab);
  $('#site-title').value = s.siteTitle || '';
  $('#import-replace').checked = false;
  setSegmented('#theme-switch', s.theme === 'light' ? 'light' : 'dark');
  setSegmented('#size-switch', s.iconSize || 'md');
  renderPresets();
}

function openSettings() {
  syncSettingsControls();
  openOverlay('#overlay-settings');
}

/* ------------------------------------------------------------------ */
/* 事件绑定                                                            */
/* ------------------------------------------------------------------ */

function wireEvents() {
  /* 顶栏编辑按钮 */
  $('#btn-edit').addEventListener('click', toggleEditing);
  $('#btn-settings').addEventListener('click', openSettings);

  /* [data-close] 关闭所在浮层 */
  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => {
      const overlay = button.closest('.overlay');
      if (overlay) closeOverlay(`#${overlay.id}`);
    });
  });

  /* 点击遮罩关闭(表单类除外) */
  document.querySelectorAll('.overlay').forEach((overlay) => {
    overlay.addEventListener('mousedown', (event) => {
      if (event.target !== overlay) return;
      if (overlay.id === 'overlay-shortcut' || overlay.id === 'overlay-bookmark') return;
      closeOverlay(`#${overlay.id}`);
    });
  });

  /* 登录 */
  $('#login-submit').addEventListener('click', submitLogin);
  $('#login-password').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitLogin();
    }
  });

  /* 快捷入口表单 */
  const shortcutForm = $('#overlay-shortcut');
  shortcutForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = {
      title: $('#shortcut-name').value.trim(),
      url: $('#shortcut-url').value.trim(),
      icon: shortcutDraft.icon,
      color: shortcutDraft.color,
    };
    if (!payload.url) {
      showError($('#shortcut-error'), '请填写链接');
      return;
    }
    const editing = Boolean(shortcutDraft.id);
    const saved = await guarded(() =>
      editing ? store.editShortcut(shortcutDraft.id, payload) : store.addShortcut(payload),
    );
    if (!saved) return;
    closeOverlay('#overlay-shortcut');
    refresh();
    toast(editing ? '已保存' : '已添加');
  });

  $('#shortcut-name').addEventListener('input', updateShortcutPreview);
  $('#shortcut-url').addEventListener('input', updateShortcutPreview);
  $('#shortcut-icon').addEventListener('input', () => {
    shortcutDraft.icon = $('#shortcut-icon').value.trim();
    updateShortcutPreview();
  });

  $('#shortcut-upload').addEventListener('click', () => $('#shortcut-file').click());
  $('#shortcut-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const uploadButton = $('#shortcut-upload');
    uploadButton.disabled = true;
    const url = await guarded(async () => store.uploadImage(file, 'icon'));
    uploadButton.disabled = false;
    if (!url) return;
    shortcutDraft.icon = url;
    $('#shortcut-icon').value = url;
    updateShortcutPreview();
    toast('图片已上传');
  });

  $('#shortcut-auto').addEventListener('click', async () => {
    const target = $('#shortcut-url').value.trim();
    if (!target) {
      showError($('#shortcut-error'), '先填写链接,再自动获取图标');
      return;
    }
    const button = $('#shortcut-auto');
    const original = button.innerHTML;
    button.disabled = true;
    button.textContent = '获取中…';
    const url = await guarded(async () => store.grabIcon(target));
    button.disabled = false;
    button.innerHTML = original;
    if (!url) return;
    shortcutDraft.icon = url;
    $('#shortcut-icon').value = url;
    updateShortcutPreview();
    toast('图标已就绪');
  });

  $('#shortcut-clear-icon').addEventListener('click', () => {
    shortcutDraft.icon = '';
    $('#shortcut-icon').value = '';
    updateShortcutPreview();
  });

  /* 书签表单 */
  $('#bookmark-kind').addEventListener('click', (event) => {
    const button = event.target.closest('[data-kind]');
    if (!button || button.disabled) return;
    bookmarkDraft.kind = button.dataset.kind;
    syncBookmarkKind();
  });

  $('#overlay-bookmark').addEventListener('submit', async (event) => {
    event.preventDefault();
    const isFolder = bookmarkDraft.kind === 'folder';
    const payload = {
      kind: bookmarkDraft.kind,
      parent_id: bookmarkDraft.parentId,
      title: $('#bookmark-name').value.trim(),
      url: isFolder ? '' : $('#bookmark-url').value.trim(),
      icon: isFolder ? '' : bookmarkDraft.icon,
    };
    if (!payload.title) {
      showError($('#bookmark-error'), '请填写名称');
      return;
    }
    if (!isFolder && !payload.url) {
      showError($('#bookmark-error'), '请填写链接');
      return;
    }
    const editing = Boolean(bookmarkDraft.id);
    const saved = await guarded(() =>
      editing ? store.editBookmark(bookmarkDraft.id, payload) : store.addBookmark(payload),
    );
    if (!saved) return;
    closeOverlay('#overlay-bookmark');
    refresh();
    toast(editing ? '已保存' : '已添加');
  });

  $('#bookmark-name').addEventListener('input', () => {
    paintPreview($('#bookmark-preview'), {
      title: $('#bookmark-name').value || '书签',
      icon: bookmarkDraft.icon,
      color: '',
    });
  });
  $('#bookmark-icon').addEventListener('input', () => {
    bookmarkDraft.icon = $('#bookmark-icon').value.trim();
    paintPreview($('#bookmark-preview'), { title: $('#bookmark-name').value || '书签', icon: bookmarkDraft.icon, color: '' });
  });
  $('#bookmark-clear-icon').addEventListener('click', () => {
    bookmarkDraft.icon = '';
    $('#bookmark-icon').value = '';
    paintPreview($('#bookmark-preview'), { title: $('#bookmark-name').value || '书签', icon: '', color: '' });
  });

  /* 对话框里直接删除(编辑已有书签/文件夹时) */
  $('#bookmark-delete').addEventListener('click', async () => {
    if (bookmarkDraft.id == null) return;
    const target = state.bookmarks.find((row) => row.id === bookmarkDraft.id);
    if (!target) return;
    const isFolder = target.kind === 'folder';
    const message = isFolder
      ? `删除文件夹「${target.title}」以及里面的全部书签?`
      : `删除书签「${target.title}」?`;
    if (!window.confirm(message)) return;
    const done = await guarded(async () => {
      await store.removeBookmark(target.id);
      return true;
    });
    if (!done) return;
    closeOverlay('#overlay-bookmark');
    refresh();
    toast('已删除');
  });
  $('#bookmark-auto').addEventListener('click', async () => {
    const target = $('#bookmark-url').value.trim();
    if (!target) {
      showError($('#bookmark-error'), '先填写链接,再自动获取图标');
      return;
    }
    const button = $('#bookmark-auto');
    button.disabled = true;
    const url = await guarded(async () => store.grabIcon(target));
    button.disabled = false;
    if (!url) return;
    bookmarkDraft.icon = url;
    $('#bookmark-icon').value = url;
    paintPreview($('#bookmark-preview'), { title: $('#bookmark-name').value || '书签', icon: url, color: '' });
    toast('图标已就绪');
  });

  /* 书签栏的新增按钮 */
  $('#bookmark-tools').addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    openBookmarkDialog(null, button.dataset.action === 'add-folder' ? 'folder' : 'link', null);
  });

  /* 背景 */
  $('#bg-upload').addEventListener('click', () => $('#bg-file').click());
  $('#bg-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const button = $('#bg-upload');
    button.disabled = true;
    const url = await guarded(async () => store.uploadImage(file, 'background'));
    button.disabled = false;
    if (!url) return;
    await changeBackground(url);
    $('#bg-url').value = url;
  });

  $('#bg-url').addEventListener('change', () => {
    changeBackground($('#bg-url').value.trim());
  });
  $('#bg-clear').addEventListener('click', () => {
    $('#bg-url').value = '';
    changeBackground('');
  });

  /* 滑块:拖动即时预览,松手保存 */
  const sliders = [
    { input: '#bg-blur', label: '#bg-blur-value', key: 'bgBlur', cssVar: '--bg-blur', format: (v) => `${v}px` },
    { input: '#bg-dim', label: '#bg-dim-value', key: 'bgDim', cssVar: '--bg-dim', format: (v) => String(v / 100) },
    { input: '#bg-sat', label: '#bg-sat-value', key: 'bgSaturation', cssVar: '--bg-sat', format: (v) => String(v / 100) },
  ];

  for (const slider of sliders) {
    const input = $(slider.input);
    input.addEventListener('input', () => {
      const value = Number(input.value);
      $(slider.label).textContent = value;
      document.documentElement.style.setProperty(slider.cssVar, slider.format(value));
      state.settings[slider.key] = slider.key === 'bgBlur' ? value : value / 100;
    });
    input.addEventListener('change', async () => {
      const value = Number(input.value);
      await guarded(() => store.saveSettings({ [slider.key]: slider.key === 'bgBlur' ? value : value / 100 }));
    });
  }

  /* 主题 / 尺寸 / 开关 / 标题 */
  $('#theme-switch').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-value]');
    if (!button) return;
    const settings = await guarded(() => store.saveSettings({ theme: button.dataset.value }));
    if (!settings) return;
    setSegmented('#theme-switch', settings.theme);
    ui.applySettings(settings);
  });

  $('#size-switch').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-value]');
    if (!button) return;
    const settings = await guarded(() => store.saveSettings({ iconSize: button.dataset.value }));
    if (!settings) return;
    setSegmented('#size-switch', settings.iconSize);
    ui.applySettings(settings);
    ui.renderGrid({
      editing: state.editing,
      openInNewTab: Boolean(settings.openInNewTab),
      onEdit: (item) => openShortcutDialog(item),
      onDelete: (item) => deleteShortcut(item),
      onAdd: () => openShortcutDialog(null),
      onReorder: (ids) =>
        guarded(async () => {
          await store.orderShortcuts(ids);
          refresh();
        }),
    });
  });

  $('#toggle-clock').addEventListener('change', async (event) => {
    const settings = await guarded(() => store.saveSettings({ showClock: event.target.checked }));
    if (settings) ui.applySettings(settings);
  });

  $('#toggle-newtab').addEventListener('change', async (event) => {
    const settings = await guarded(() => store.saveSettings({ openInNewTab: event.target.checked }));
    if (settings) refresh();
  });

  $('#site-title').addEventListener('change', async (event) => {
    const settings = await guarded(() => store.saveSettings({ siteTitle: event.target.value.trim() }));
    if (!settings) return;
    ui.applySettings(settings);
    toast('标题已更新');
  });

  /* 导入导出 */
  $('#import-chrome').addEventListener('click', () => $('#import-chrome-file').click());
  $('#import-chrome-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const replace = $('#import-replace').checked;
    if (replace && !window.confirm('将清空现有书签后导入,确定吗?')) return;
    const result = await guarded(() => store.importChromeFile(file, replace));
    if (!result) return;
    refresh();
    toast(`导入了 ${result.count} 条书签`);
  });

  $('#export-json').addEventListener('click', async () => {
    await guarded(() => store.downloadBackup());
    toast('备份已开始下载');
  });

  $('#import-json').addEventListener('click', () => $('#import-json-file').click());
  $('#import-json-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!window.confirm('导入备份会覆盖当前的快捷入口和书签,确定吗?')) return;
    const result = await guarded(() => store.importBackupFile(file));
    if (!result) return;
    refresh();
    syncSettingsControls();
    toast('备份已恢复');
  });

  /* 退出编辑 */
  $('#logout').addEventListener('click', () => {
    store.logout();
    state.editing = false;
    refresh();
    closeOverlay('#overlay-settings');
    toast('已退出编辑模式');
  });

  /* 键盘 */
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const overlay = topOverlay();
    if (overlay && overlay.id !== 'overlay-shortcut' && overlay.id !== 'overlay-bookmark') {
      closeOverlay(`#${overlay.id}`);
      return;
    }
    if (overlay) {
      closeOverlay(`#${overlay.id}`);
      return;
    }
    ui.closeMenus();
  });

  /* 点击空白处收起书签面板(面板在独立浮层里,触发按钮在书签栏里) */
  document.addEventListener('mousedown', (event) => {
    if (event.target.closest('.pop-layer') || event.target.closest('.bm[aria-haspopup]')) return;
    ui.closeMenus();
  });

  /* 滚动或改变窗口大小时关闭,避免面板和触发按钮错位 */
  window.addEventListener('scroll', () => ui.closeMenus(), { passive: true });
  window.addEventListener('resize', () => ui.closeMenus());
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

async function boot() {
  try {
    await store.loadSite();
  } catch (error) {
    toast(`加载数据失败:${errorText(error)}`, 'error');
  }

  refresh();
  ui.startClock();
  wireEvents();

  if (new URLSearchParams(location.search).get('edit') === '1' && store.isAuthed()) {
    state.editing = true;
    refresh();
  }
}

boot();
