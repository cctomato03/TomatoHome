export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** 会话由服务端的 HttpOnly Cookie 维护,前端不需要维护任何 token */
export async function request(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  let payload;

  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError('网络连接失败,请稍后再试', 0);
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('json')
    ? await response.json().catch(() => null)
    : await response.text();

  if (!response.ok) {
    const message = (data && data.error) || `请求失败(${response.status})`;
    throw new ApiError(message, response.status);
  }
  return data;
}
