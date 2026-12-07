import { state } from './store.js';

/* ------------------------------------------------------------------ */
/* 配色                                                                */
/* ------------------------------------------------------------------ */

export const PALETTE = {
  slate: ['#7c8da6', '#3b4553'],
  blue: ['#63a6ff', '#2563eb'],
  indigo: ['#8b8bfa', '#4f46e5'],
  violet: ['#c084fc', '#7c3aed'],
  pink: ['#f9a8d4', '#db2777'],
  red: ['#fb7185', '#dc2626'],
  orange: ['#fdb474', '#ea580c'],
  amber: ['#fcd34d', '#d97706'],
  green: ['#6ee7b7', '#059669'],
  teal: ['#5eead4', '#0d9488'],
  cyan: ['#67e8f9', '#0891b2'],
  mono: ['#e9eaee', '#a9adb8'],
};

export const COLOR_KEYS = Object.keys(PALETTE);

function hash(text) {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) {
    value = (value * 31 + text.charCodeAt(i)) % 100000;
  }
  return value;
}

/** 返回 CSS 背景值;glass 返回 null(使用默认玻璃底) */
export function colorFor(item) {
  const raw = String(item.color || '').trim();
  if (raw === 'glass') return null;
  if (PALETTE[raw]) return `linear-gradient(150deg, ${PALETTE[raw][0]}, ${PALETTE[raw][1]})`;
  if (/^(#|rgb|hsl|linear-gradient|radial-gradient|conic-gradient)/i.test(raw)) return raw;
  const key = COLOR_KEYS[hash(String(item.title || item.url || 'tomato')) % COLOR_KEYS.length];
  return `linear-gradient(150deg, ${PALETTE[key][0]}, ${PALETTE[key][1]})`;
}

export function letterOf(title) {
  const text = String(title || '').trim();
  if (!text) return '?';
  const first = [...text][0];
  return /[a-z]/i.test(first) ? first.toUpperCase() : first;
}

/* ------------------------------------------------------------------ */
/* DOM 工具                                                            */
/* ------------------------------------------------------------------ */

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of [].concat(children)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function icon(name, className = 'ico') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function toolButton(iconName, label, onClick) {
  const button = el('button', { class: 'tool-btn', type: 'button', 'aria-label': label, title: label }, [
    icon(iconName),
  ]);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick();
  });
  return button;
}

/* ------------------------------------------------------------------ */
/* 应用设置到页面                                                       */
/* ------------------------------------------------------------------ */

export function applySettings(settings) {
  const root = document.documentElement;
  root.style.setProperty('--bg-blur', `${Number(settings.bgBlur ?? 32)}px`);
  root.style.setProperty('--bg-dim', String(Number(settings.bgDim ?? 0.3)));
  root.style.setProperty('--bg-sat', String(Number(settings.bgSaturation ?? 1.2)));

  document.body.dataset.theme = settings.theme === 'light' ? 'light' : 'dark';
  document.body.dataset.size = settings.iconSize || 'md';

  const title = settings.siteTitle || 'Tomato Home';
  document.title = title;
  const brand = document.getElementById('brand-text');
  if (brand) brand.textContent = title;

  const image = document.getElementById('backdrop-image');
  if (image) {
    if (settings.bgImage) {
      image.style.backgroundImage = `url("${String(settings.bgImage).replace(/"/g, '%22')}")`;
      image.classList.remove('is-empty');
    } else {
      image.style.backgroundImage = 'none';
      image.classList.add('is-empty');
    }
  }

  const hero = document.getElementById('hero');
  if (hero) hero.classList.toggle('is-hidden', !settings.showClock);
}

/* ------------------------------------------------------------------ */
/* 时钟                                                                */
/* ------------------------------------------------------------------ */

let clockTimer = null;

/** 时间精确到秒:对齐到整秒触发,长时间运行也不会漂移 */
export function startClock() {
  const hmEl = document.getElementById('clock-hm');
  const secEl = document.getElementById('clock-sec');
  const dateEl = document.getElementById('clock-date');
  if (!hmEl || !dateEl) return;

  const render = () => {
    const now = new Date();
    hmEl.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (secEl) secEl.textContent = String(now.getSeconds()).padStart(2, '0');
    dateEl.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${'日一二三四五六'[now.getDay()]}`;
  };

  const tick = () => {
    render();
    clockTimer = setTimeout(tick, 1000 - (Date.now() % 1000));
  };

  render();
  if (clockTimer) clearTimeout(clockTimer);
  clockTimer = setTimeout(tick, 1000 - (Date.now() % 1000));
}

/* ------------------------------------------------------------------ */
/* 快捷入口网格                                                         */
/* ------------------------------------------------------------------ */

function letterNode(item, className = 'tile__letter') {
  return el('span', { class: className }, [letterOf(item.title)]);
}

function paintTileIcon(box, item) {
  const gradient = colorFor(item);
  if (gradient) {
    box.style.setProperty('--tile-bg', gradient);
    box.classList.add('tile__icon--tinted');
  } else {
    box.style.removeProperty('--tile-bg');
    box.classList.remove('tile__icon--tinted');
  }

  if (item.icon) {
    const img = el('img', { class: 'tile__logo', src: item.icon, alt: '', loading: 'lazy' });
    img.addEventListener(
      'error',
      () => {
        img.remove();
        box.append(letterNode(item));
      },
      { once: true },
    );
    box.append(img);
  } else {
    box.append(letterNode(item));
  }
}

let dragId = null;
let dragEndedAt = 0;

function attachDrag(tile, item, options) {
  tile.addEventListener('dragstart', (event) => {
    dragId = item.id;
    tile.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
    try {
      event.dataTransfer.setData('text/plain', String(item.id));
    } catch {
      /* 某些浏览器限制 */
    }
  });

  tile.addEventListener('dragend', () => {
    dragId = null;
    dragEndedAt = Date.now();
    tile.classList.remove('is-dragging');
    document.querySelectorAll('.is-drop-target').forEach((node) => node.classList.remove('is-drop-target'));
  });

  tile.addEventListener('dragover', (event) => {
    if (dragId == null || dragId === item.id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    tile.classList.add('is-drop-target');
  });

  tile.addEventListener('dragleave', () => tile.classList.remove('is-drop-target'));

  tile.addEventListener('drop', (event) => {
    event.preventDefault();
    tile.classList.remove('is-drop-target');
    if (dragId == null || dragId === item.id) return;
    const ids = state.shortcuts.map((row) => row.id);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(item.id);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    options.onReorder(ids);
  });
}

function createTile(item, index, options) {
  const tile = el('a', {
    class: 'tile',
    href: item.url,
    title: item.title,
    style: `animation-delay:${Math.min(index * 24, 300)}ms`,
  });
  if (options.openInNewTab) {
    tile.target = '_blank';
    tile.rel = 'noreferrer noopener';
  }

  const box = el('div', { class: 'tile__icon' });
  paintTileIcon(box, item);
  tile.append(box, el('span', { class: 'tile__name' }, [item.title]));

  if (options.editing) {
    tile.draggable = true;
    tile.addEventListener('click', (event) => {
      event.preventDefault();
      if (Date.now() - dragEndedAt < 280) return; // 刚拖完,别当成点击
      options.onEdit(item);
    });
    tile.append(
      el('div', { class: 'tile__tools' }, [
        toolButton('pencil', '编辑', () => options.onEdit(item)),
        toolButton('trash', '删除', () => options.onDelete(item)),
      ]),
    );
    attachDrag(tile, item, options);
  }

  return tile;
}

function createAddTile(options) {
  const tile = el('button', { class: 'tile tile--add', type: 'button', 'aria-label': '添加快捷入口' }, [
    el('div', { class: 'tile__icon' }, [icon('plus')]),
    el('span', { class: 'tile__name' }, ['添加']),
  ]);
  tile.addEventListener('click', () => options.onAdd());
  return tile;
}

export function renderGrid(options = {}) {
  const grid = document.getElementById('grid');
  const hint = document.getElementById('grid-hint');
  if (!grid) return;
  grid.replaceChildren();

  state.shortcuts.forEach((item, index) => grid.append(createTile(item, index, options)));
  if (options.editing) grid.append(createAddTile(options));
  if (hint) hint.hidden = state.shortcuts.length > 0;
}

/* ------------------------------------------------------------------ */
/* 书签栏                                                              */
/* ------------------------------------------------------------------ */

function letterChip(item, className = 'bm__icon bm__icon--letter') {
  const chip = el('span', { class: className }, [letterOf(item.title)]);
  chip.style.background = colorFor(item) || 'linear-gradient(150deg, #94a3b8, #475569)';
  return chip;
}

/** iOS 风格的文件夹图标(蓝色渐变 + 小页签),比线条图标更像系统原生 */
function svgFolder(className = 'bm__icon bm__icon--folder') {
  return icon('folder-ios', className);
}

function bookmarkIcon(item) {
  if (item.kind === 'folder') return svgFolder();
  if (item.icon) {
    const img = el('img', { class: 'bm__icon', src: item.icon, alt: '' });
    img.addEventListener(
      'error',
      () => {
        img.replaceWith(letterChip(item));
      },
      { once: true },
    );
    return img;
  }
  return letterChip(item);
}

/* 书签文件夹面板:渲染到独立的固定层里。
   放在书签栏内部会被 .bookmarks__items 的滚动容器裁掉,所以用 portal + 手动定位。 */

const openMenus = []; // [{ pop, anchor }]

function popLayer() {
  let layer = document.getElementById('pop-layer');
  if (!layer) {
    layer = el('div', { class: 'pop-layer', id: 'pop-layer' });
    document.body.append(layer);
  }
  return layer;
}

function markExpanded(anchor, expanded) {
  const row = anchor.closest('.bm-pop__row');
  if (row) row.classList.toggle('is-expanded', expanded);
}

function closeFrom(anchor) {
  const index = openMenus.findIndex((entry) => entry.anchor === anchor);
  if (index < 0) return;
  for (const entry of openMenus.slice(index)) {
    entry.anchor.setAttribute('aria-expanded', 'false');
    markExpanded(entry.anchor, false);
    entry.pop.remove();
  }
  openMenus.length = index;
}

export function closeMenus() {
  for (const entry of openMenus) {
    entry.anchor.setAttribute('aria-expanded', 'false');
    markExpanded(entry.anchor, false);
    entry.pop.remove();
  }
  openMenus.length = 0;
}

function placeMenu(pop, anchor, mode) {
  const rect = anchor.getBoundingClientRect();
  const width = pop.offsetWidth;
  const height = pop.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = mode === 'right' ? rect.right + 4 : rect.left;
  let top = mode === 'right' ? rect.top - 6 : rect.bottom + 6;

  if (left + width > vw - 8) {
    left = mode === 'right' ? rect.left - width - 4 : vw - width - 8;
  }
  left = Math.max(8, left);
  if (top + height > vh - 8) top = Math.max(8, vh - height - 8);
  if (top < 8) top = 8;

  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function showMenu(anchor, item, options, mode) {
  const pop = el('div', { class: 'bm-pop' }, buildMenu(item, options));
  pop.style.visibility = 'hidden';
  pop.style.left = '0px';
  pop.style.top = '0px';
  popLayer().append(pop);
  placeMenu(pop, anchor, mode);
  pop.style.visibility = '';
  openMenus.push({ pop, anchor });
  anchor.setAttribute('aria-expanded', 'true');
  markExpanded(anchor, true);
  return pop;
}

function openMenu(anchor, item, options, mode = 'below') {
  const alreadyOpen = anchor.getAttribute('aria-expanded') === 'true';
  closeMenus();
  if (!alreadyOpen) showMenu(anchor, item, options, mode);
}

/** 子文件夹:只收起它自己的下级,保持上级面板打开 */
function toggleSubmenu(anchor, item, options) {
  const alreadyOpen = anchor.getAttribute('aria-expanded') === 'true';
  closeFrom(anchor);
  if (!alreadyOpen) showMenu(anchor, item, options, 'right');
}

function rowTools(item, options, className = 'bm-pop__row-tools') {
  return el('div', { class: className }, [
    toolButton('pencil', '编辑', () => {
      closeMenus();
      options.onEdit(item);
    }),
    toolButton('trash', '删除', () => {
      closeMenus();
      options.onDelete(item);
    }),
  ]);
}

function menuRow(control, item, options) {
  const row = el('div', { class: 'bm-pop__row' });
  row.append(control);
  if (options.editing) row.append(rowTools(item, options));
  return row;
}

/** 面板内容(书签行 / 子文件夹行 / 编辑时的新增按钮)
 *  宽屏时子文件夹从侧边展开;窄屏时直接缩进铺开,避免面板跑出屏幕 */
function buildMenu(item, options, depth = 0) {
  const parentId = item.id ?? null;
  const narrow = window.innerWidth < 700;
  const children = state.bookmarks.filter((row) => (row.parent_id ?? null) === parentId);
  const nodes = [];

  // 编辑模式下,文件夹自己的重命名/删除入口放在面板顶部
  if (options.editing && depth === 0 && item.kind === 'folder') {
    const editSelf = el('button', { class: 'bm-pop__item bm-pop__item--muted', type: 'button' }, [
      icon('pencil'),
      el('span', { class: 'bm-pop__label' }, [`编辑「${item.title}」`]),
    ]);
    editSelf.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeMenus();
      options.onEdit(item);
    });
    nodes.push(menuRow(editSelf, item, { ...options, editing: false }), el('div', { class: 'bm-pop__sep' }));
  }

  for (const child of children) {
    if (child.kind === 'folder') {
      if (narrow) {
        nodes.push(
          el('div', { class: `bm-pop__group${depth > 0 ? ' bm-pop__group--nested' : ''}` }, [
            el('div', { class: 'bm-pop__group-title' }, [
              svgFolder('bm-pop__group-icon'),
              el('span', {}, [child.title]),
            ]),
            ...buildMenu(child, options, depth + 1),
          ]),
        );
        continue;
      }

      const trigger = el(
        'button',
        { class: 'bm-pop__item', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' },
        [svgFolder(), el('span', { class: 'bm-pop__label' }, [child.title]), icon('chevron-right', 'bm__chev')],
      );
      trigger.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleSubmenu(trigger, child, options);
      });
      nodes.push(menuRow(trigger, child, options));
      continue;
    }

    const link = el('a', { class: 'bm-pop__item', href: child.url, title: child.url || child.title }, [
      bookmarkIcon(child),
      el('span', { class: 'bm-pop__label' }, [child.title]),
    ]);
    if (options.openInNewTab) {
      link.target = '_blank';
      link.rel = 'noreferrer noopener';
    }
    if (options.editing) {
      link.addEventListener('click', (event) => event.preventDefault());
    } else {
      link.addEventListener('click', () => closeMenus());
    }
    nodes.push(menuRow(link, child, options));
  }

  if (!children.length && !options.editing) {
    nodes.push(el('div', { class: 'bm-pop__empty' }, ['这个文件夹还是空的']));
  }

  if (options.editing) {
    const actions = el('div', { class: 'bm-pop__actions' }, [
      el('button', { class: 'chip', type: 'button' }, [icon('link'), el('span', {}, ['书签'])]),
      el('button', { class: 'chip', type: 'button' }, [svgFolder('ico'), el('span', {}, ['文件夹'])]),
    ]);
    actions.children[0].addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeMenus();
      options.onAdd('link', parentId);
    });
    actions.children[1].addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeMenus();
      options.onAdd('folder', parentId);
    });
    nodes.push(el('div', { class: 'bm-pop__sep' }), actions);
  }

  return nodes;
}

let dragBookmarkId = null;

/** 编辑模式下:书签栏同一层级内拖拽排序 */
function attachBookmarkDrag(wrap, item, options) {
  wrap.setAttribute('draggable', 'true');

  wrap.addEventListener('dragstart', (event) => {
    event.stopPropagation();
    dragBookmarkId = item.id;
    wrap.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
    try {
      event.dataTransfer.setData('text/plain', String(item.id));
    } catch {
      /* 某些浏览器限制 */
    }
  });

  wrap.addEventListener('dragend', () => {
    dragBookmarkId = null;
    wrap.classList.remove('is-dragging');
    document.querySelectorAll('.bm-wrap.is-drop').forEach((node) => node.classList.remove('is-drop'));
  });

  wrap.addEventListener('dragover', (event) => {
    if (dragBookmarkId == null || dragBookmarkId === item.id) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    wrap.classList.add('is-drop');
  });

  wrap.addEventListener('dragleave', () => wrap.classList.remove('is-drop'));

  wrap.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    wrap.classList.remove('is-drop');
    if (dragBookmarkId == null || dragBookmarkId === item.id) return;

    const parentId = item.parent_id ?? null;
    const ids = state.bookmarks.filter((row) => (row.parent_id ?? null) === parentId).map((row) => row.id);
    const from = ids.indexOf(dragBookmarkId);
    const to = ids.indexOf(item.id);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    options.onReorder(parentId, ids);
  });
}

function createBarItem(item, options) {
  const wrap = el('div', { class: 'bm-wrap' });

  if (item.kind === 'folder') {
    const trigger = el(
      'button',
      { class: 'bm', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: item.title },
      [svgFolder(), el('span', { class: 'bm__label' }, [item.title])],
    );
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMenu(trigger, item, options, 'below');
    });
    wrap.append(trigger);
  } else {
    const link = el('a', { class: 'bm', href: item.url, title: item.url || item.title }, [
      bookmarkIcon(item),
      el('span', { class: 'bm__label' }, [item.title]),
    ]);
    if (options.openInNewTab) {
      link.target = '_blank';
      link.rel = 'noreferrer noopener';
    }
    if (options.editing) {
      // 编辑模式下点书签直接改它,不再盖一层悬浮按钮挡住点击区域
      link.addEventListener('click', (event) => {
        event.preventDefault();
        options.onEdit(item);
      });
    }
    wrap.append(link);
  }

  if (options.editing) attachBookmarkDrag(wrap, item, options);
  return wrap;
}

export function renderBookmarks(options = {}) {
  const nav = document.getElementById('bookmark-items');
  const tools = document.getElementById('bookmark-tools');
  if (!nav) return;

  nav.replaceChildren();
  const roots = state.bookmarks.filter((row) => row.parent_id == null);
  roots.forEach((item) => nav.append(createBarItem(item, options)));

  if (!roots.length) {
    nav.append(
      el('span', { class: 'bm', style: 'opacity:.55;cursor:default' }, [
        el('span', { class: 'bm__label' }, ['书签栏是空的']),
      ]),
    );
  }

  if (tools) tools.hidden = !options.editing;
  closeMenus();
}

/* ------------------------------------------------------------------ */
/* toast                                                               */
/* ------------------------------------------------------------------ */

export function toast(message, type = 'ok') {
  const wrap = document.getElementById('toasts');
  if (!wrap) return;
  const node = el('div', { class: `toast toast--${type}` }, [
    icon(type === 'error' ? 'x' : 'check'),
    el('span', {}, [message]),
  ]);
  wrap.append(node);
  setTimeout(
    () => {
      node.classList.add('is-out');
      setTimeout(() => node.remove(), 240);
    },
    type === 'error' ? 4200 : 2300,
  );
}
