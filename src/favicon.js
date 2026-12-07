import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { DIRS } from './db.js';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const MAX_BYTES = 1.5 * 1024 * 1024;
const CACHE_EXTS = ['.png', '.ico', '.svg', '.jpg', '.webp', '.gif'];
const MIME_EXT = {
  'image/png': '.png',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'image/ico': '.ico',
  'image/svg+xml': '.svg',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function normalizeUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) throw new Error('缺少网址');
  return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
}

function decodeEntities(text) {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#3[49];/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/** 猜测图片真实类型,避免把 HTML 错误页存成图标 */
function sniffExtension(buffer, contentType) {
  const fromMime = MIME_EXT[String(contentType || '').split(';')[0].trim().toLowerCase()];
  if (fromMime) return fromMime;
  if (buffer.length > 4) {
    if (buffer[0] === 0x89 && buffer[1] === 0x50) return '.png';
    if (buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) return '.ico';
    if (buffer[0] === 0xff && buffer[1] === 0xd8) return '.jpg';
    if (buffer.slice(0, 4).toString() === 'GIF8') return '.gif';
    if (buffer.slice(0, 4).toString() === 'RIFF') return '.webp';
    const head = buffer.slice(0, 300).toString('utf8').trim().toLowerCase();
    if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return '.svg';
  }
  return null;
}

async function readCache(key) {
  for (const ext of CACHE_EXTS) {
    const file = path.join(DIRS.icons, key + ext);
    if (fs.existsSync(file)) return `/media/icons/${key}${ext}`;
  }
  return null;
}

async function writeCache(key, buffer, ext) {
  const file = path.join(DIRS.icons, key + ext);
  await fsp.writeFile(file, buffer);
  return `/media/icons/${key}${ext}`;
}

async function download(url, referer) {
  const response = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'image/*,*/*;q=0.8', ...(referer ? { referer } : {}) },
    redirect: 'follow',
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_BYTES) throw new Error('图标体积不合适');
  return { buffer, contentType: response.headers.get('content-type') };
}

/** 从网页里找 <link rel="...icon...">,按尺寸/是否为 apple-touch-icon 排序 */
async function iconCandidates(target) {
  const candidates = [];
  try {
    const response = await fetch(target.href, {
      headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });
    if (response.ok) {
      const html = await response.text();
      for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
        const tag = match[0];
        const rel = (tag.match(/rel\s*=\s*["']?([^"'>]+)/i) || [])[1] || '';
        if (!/icon/i.test(rel)) continue;
        const href = (tag.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1];
        if (!href) continue;
        const size = Number((tag.match(/sizes\s*=\s*["'](\d+)/i) || [])[1] || 0);
        candidates.push({ href: decodeEntities(href), size, apple: /apple-touch/i.test(rel) });
      }
    }
  } catch {
    /* 网页打不开就退回到 /favicon.ico */
  }
  candidates.sort((a, b) => Number(b.apple) - Number(a.apple) || b.size - a.size);
  candidates.push({ href: '/favicon.ico', size: 0, apple: false });
  candidates.push({ href: '/apple-touch-icon.png', size: 0, apple: false });

  return candidates
    .map((item) => {
      try {
        return { ...item, url: new URL(item.href, target.href).href };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/**
 * 抓取网站图标并缓存到 DATA_DIR/icons。
 * @returns {Promise<string>} 形如 /media/icons/xxx.png 的本地地址
 */
export async function fetchSiteIcon(rawUrl) {
  const target = normalizeUrl(rawUrl);
  const key = crypto.createHash('sha1').update(target.origin).digest('hex').slice(0, 20);

  const cached = await readCache(key);
  if (cached) return cached;

  const errors = [];
  for (const candidate of await iconCandidates(target)) {
    try {
      if (candidate.url.startsWith('data:')) {
        const [meta, base64] = candidate.url.split(',');
        if (!/;base64/i.test(meta)) continue;
        const buffer = Buffer.from(base64, 'base64');
        if (!buffer.length || buffer.length > MAX_BYTES) continue;
        const ext = sniffExtension(buffer, meta.slice(5));
        if (ext) return await writeCache(key, buffer, ext);
        continue;
      }
      const { buffer, contentType } = await download(candidate.url, target.href);
      const ext = sniffExtension(buffer, contentType);
      if (!ext) {
        errors.push(`${candidate.url}: 不是图片`);
        continue;
      }
      return await writeCache(key, buffer, ext);
    } catch (error) {
      errors.push(`${candidate.url}: ${error.message}`);
    }
  }

  throw new Error(`没能自动拿到图标(${errors.slice(0, 2).join(';') || '站点无响应'})`);
}