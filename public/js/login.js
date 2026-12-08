// 登录页:提交密码 → 服务端下发 30 天有效期的 HttpOnly 会话 Cookie → 跳到原页面
const form = document.getElementById('login-form');
const passwordInput = document.getElementById('password');
const submitButton = document.getElementById('submit');
const errorNode = document.getElementById('login-error');

/** 只允许回到站内的真实页面,避免被 ?next= 带到外站或不存在的地址 */
function safeNext() {
  const raw = new URLSearchParams(location.search).get('next') || '/';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';
  const allowed = ['/', '/index.html'];
  return allowed.includes(raw.split('?')[0]) ? raw : '/';
}

function showError(message) {
  errorNode.textContent = message;
  errorNode.hidden = false;
}

function clearError() {
  errorNode.hidden = true;
}

async function submit(event) {
  event?.preventDefault();
  const password = passwordInput.value;

  if (!password) {
    showError('请输入密码');
    passwordInput.focus();
    return;
  }

  clearError();
  submitButton.disabled = true;
  submitButton.textContent = '验证中…';

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showError(data.error || `登录失败(${response.status})`);
      passwordInput.select();
      return;
    }

    location.replace(safeNext());
    return;
  } catch {
    showError('网络异常,请稍后再试');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = '进入';
  }
}

form.addEventListener('submit', submit);
passwordInput.addEventListener('input', clearError);
