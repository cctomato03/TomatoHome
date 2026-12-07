import crypto from 'node:crypto';

/** 编辑密码:PASSWORD 环境变量;不设置时用默认值并在启动时警告 */
export const PASSWORD = process.env.PASSWORD || 'tomato';
export const USING_DEFAULT_PASSWORD = !process.env.PASSWORD;

/** token 由密码派生:改密码后旧 token 自动失效 */
const SECRET = process.env.SESSION_SECRET || 'tomato-home';
const TOKEN = crypto.createHmac('sha256', SECRET).update(`auth:${PASSWORD}`).digest('hex');

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function issueToken() {
  return TOKEN;
}

export function checkToken(token) {
  return typeof token === 'string' && safeEqual(token, TOKEN);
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

/** 受保护接口的中间件 */
export function requireAuth(req, res, next) {
  const token = req.get('x-auth-token') || (req.body && req.body.token);
  if (checkToken(token)) return next();
  res.status(401).json({ error: '需要登录', code: 'unauthorized' });
}