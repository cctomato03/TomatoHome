import crypto from 'node:crypto';

/** 登录密码:PASSWORD 环境变量;不设置时用默认值并在启动时警告 */
export const PASSWORD = process.env.PASSWORD || 'tomato';
export const USING_DEFAULT_PASSWORD = !process.env.PASSWORD;

/** 会话 Cookie 名与有效期(30 天) */
export const SESSION_COOKIE = 'tomato_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_MAX_AGE_SECONDS = SESSION_TTL_MS / 1000;

/**
 * 会话签名密钥:由 SECRET 与当前密码共同派生。
 * 改密码后所有已签发的会话会自动失效。
 */
const SECRET = process.env.SESSION_SECRET || 'tomato-home';
const SIGNING_KEY = crypto.createHmac('sha256', SECRET).update(`session:${PASSWORD}`).digest();

function sign(payload) {
  return crypto.createHmac('sha256', SIGNING_KEY).update(payload).digest('base64url');
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * 签发会话:格式化 `签发时间戳.签名`。
 * 无状态,不需要在数据库里存会话表。
 */
export function issueSession(now = Date.now()) {
  const issuedAt = String(now);
  return `${issuedAt}.${sign(issuedAt)}`;
}

/** 校验会话:签名正确且未超过 30 天 */
export function verifySession(value, now = Date.now()) {
  if (typeof value !== 'string' || value.length > 200) return false;
  const dot = value.indexOf('.');
  if (dot <= 0) return false;

  const issuedAt = value.slice(0, dot);
  const signature = value.slice(dot + 1);
  if (!/^\d{1,16}$/.test(issuedAt)) return false;
  if (!safeEqual(signature, sign(issuedAt))) return false;

  const age = now - Number(issuedAt);
  return age >= 0 && age < SESSION_TTL_MS;
}

export function checkPassword(password) {
  // 先哈希再比较,避免长度泄漏
  const a = crypto.createHash('sha256').update(String(password)).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

/* ---------------- 简易登录限速(内存) ---------------- */

const attempts = new Map();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;

export function isRateLimited(ip) {
  const record = attempts.get(ip);
  if (!record) return false;
  if (Date.now() - record.first > WINDOW_MS) {
    attempts.delete(ip);
    return false;
  }
  return record.count >= MAX_ATTEMPTS;
}

export function noteFailedAttempt(ip) {
  const record = attempts.get(ip);
  if (!record || Date.now() - record.first > WINDOW_MS) {
    attempts.set(ip, { count: 1, first: Date.now() });
    return;
  }
  record.count += 1;
}

export function clearAttempts(ip) {
  attempts.delete(ip);
}

/* ---------------- Cookie 读写 ---------------- */

/** 极简 Cookie 解析(只依赖 Node 内置能力,不额外引包) */
export function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;

  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    let value = part.slice(index + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

/** 组装 Set-Cookie;HTTPS 下自动加 Secure(反向代理后面通过 trust proxy 判断) */
function cookieAttributes(req, maxAge) {
  const parts = ['Path=/', `Max-Age=${maxAge}`, 'HttpOnly', 'SameSite=Lax'];
  if (req.secure) parts.push('Secure');
  return parts.join('; ');
}

export function setSessionCookie(req, res, value) {
  res.append('Set-Cookie', `${SESSION_COOKIE}=${value}; ${cookieAttributes(req, SESSION_MAX_AGE_SECONDS)}`);
}

export function clearSessionCookie(req, res) {
  res.append('Set-Cookie', `${SESSION_COOKIE}=; ${cookieAttributes(req, 0)}`);
}

/** 读取当前请求的会话是否有效 */
export function isAuthenticated(req) {
  const cookies = req.cookies || parseCookies(req.headers.cookie);
  return verifySession(cookies[SESSION_COOKIE]);
}

/**
 * 整站鉴权中间件:
 * - API / 媒体等 XHR 请求 → 401 JSON,由前端跳转登录页
 * - 普通页面请求 → 302 到 /login?next=原路径
 */
export function requireSession(req, res, next) {
  if (isAuthenticated(req)) return next();

  const wantsJson =
    req.path.startsWith('/api/') ||
    req.path.startsWith('/media/') ||
    (req.get('accept') || '').includes('application/json') ||
    req.xhr;

  if (wantsJson) {
    return res.status(401).json({ error: '需要登录', code: 'unauthorized' });
  }

  const target = encodeURIComponent(req.originalUrl || '/');
  return res.redirect(302, `/login?next=${target}`);
}