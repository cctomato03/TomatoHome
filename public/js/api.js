const TOKEN_KEY = 'tomato-home:token';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 隐私模式下忽略 */
  }
}

export function authHeaders() {
  const token = getToken();
  return token ? { 'x-auth-token': token } : {};
}

export async function request(path, { method = 'GET', body, form } = {}) {
  const headers = { ...authHeaders() };
  let payload;

  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: payload });
  } catch {
    throw new ApiError('网络连接失败,请稍后再试', 0);
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('json')
    ? await response.json().catch(() => null)
    : await response.text();

  if (!response.ok) {
    if (response.status === 401) setToken('');
    const message = (data && data.error) || `请求失败(${response.status})`;
    throw new ApiError(message, response.status);
  }
  return data;
}
