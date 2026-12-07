/**
 * 解析 Chrome / Edge 导出的「书签 HTML」(Netscape Bookmark File Format)。
 * 返回一棵树:[{ kind:'folder', title, children:[] } | { kind:'link', title, url, icon }]
 */

const MAX_ITEMS = 3000;
const MAX_DEPTH = 8;

const TOKEN =
  /<dl\b[^>]*>|<\/dl\b[^>]*>|<dt\b[^>]*>\s*<h3\b[^>]*>([\s\S]*?)<\/h3\s*>|<dt\b[^>]*>\s*<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;

function decodeEntities(text) {
  return String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function cleanText(html) {
  return decodeEntities(String(html).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function attr(attributes, name) {
  const match = String(attributes).match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return match ? decodeEntities(match[2] ?? match[3] ?? '') : '';
}

const BAR_NAMES =
  /^(书签栏|书签工具栏|收藏夹栏|收藏夹|bookmarks?\s*(bar|toolbar)|favorites?\s*(bar|toolbar))$/i;
const OTHER_NAMES = /^(其他书签|其它书签|other\s*bookmarks|移动设备书签|mobile\s*bookmarks)$/i;

export function parseChromeBookmarks(html) {
  const root = { kind: 'folder', title: '', children: [] };
  const stack = [root];
  const current = () => stack[stack.length - 1];
  let pendingFolder = null;
  let count = 0;

  const push = (node) => {
    if (count >= MAX_ITEMS) return false;
    current().children.push(node);
    count += 1;
    return true;
  };

  for (const match of String(html).matchAll(TOKEN)) {
    const [token, h3, linkAttrs, linkText] = match;

    if (/^<dl\b/i.test(token)) {
      if (pendingFolder && stack.length < MAX_DEPTH) {
        stack.push(pendingFolder);
      } else {
        stack.push(current()); // 结构异常的嵌套 DL:忽略层级
      }
      pendingFolder = null;
      continue;
    }

    if (/^<\/dl/i.test(token)) {
      if (stack.length > 1) stack.pop();
      continue;
    }

    if (h3 !== undefined) {
      const folder = { kind: 'folder', title: cleanText(h3) || '未命名文件夹', children: [] };
      pendingFolder = push(folder) ? folder : null;
      continue;
    }

    const url = attr(linkAttrs, 'href');
    if (!url || /^(javascript|place|chrome|about|edge):/i.test(url.trim())) continue;
    push({
      kind: 'link',
      title: cleanText(linkText) || url,
      url: url.trim(),
      icon: attr(linkAttrs, 'icon'),
    });
    pendingFolder = null;
  }

  // Chrome 导出时最外层是「书签栏 / 其他书签」外壳:
  // 书签栏的内容直接摊到书签栏根部(和浏览器里看到的一致)
  let nodes = root.children;
  const bar = nodes.find((node) => node.kind === 'folder' && BAR_NAMES.test(node.title.trim()));
  if (bar) {
    nodes = [...bar.children, ...nodes.filter((node) => node !== bar)];
  }
  while (nodes.length === 1 && nodes[0].kind === 'folder' && OTHER_NAMES.test(nodes[0].title.trim())) {
    nodes = nodes[0].children;
  }
  return nodes;
}

export function countNodes(nodes) {
  let total = 0;
  for (const node of nodes) {
    total += 1;
    if (node.children) total += countNodes(node.children);
  }
  return total;
}