const DEVICE_KEY = 'denyak-device-id';

function makeDeviceId() {
  const bytes = new Uint8Array(16);
  try {
    if (window.crypto?.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  } catch {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function deviceId() {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved && /^[a-z0-9_-]{8,80}$/i.test(saved)) return saved;
    const id = makeDeviceId();
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return makeDeviceId();
  }
}

async function request(method, url, body, options = {}) {
  const requestOptions = { method, headers: { 'X-Denyak-Device': deviceId() } };
  if (options.signal) requestOptions.signal = options.signal;
  if (body !== undefined) {
    requestOptions.headers['Content-Type'] = 'application/json';
    requestOptions.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(url, requestOptions);
  } catch (error) {
    if (error && error.name === 'AbortError') throw error;
    throw new Error('Нет связи с локальным сервером. Проверьте, что окно приложения открыто.');
  }
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const message = data && typeof data === 'object' && data.error
      ? data.error
      : `Ошибка ${response.status}`;
    throw new Error(message);
  }
  return data;
}

async function upload(url, file) {
  const form = new FormData();
  form.append('file', file);
  let response;
  try {
    response = await fetch(url, { method: 'POST', headers: { 'X-Denyak-Device': deviceId() }, body: form });
  } catch {
    throw new Error('Нет связи с локальным сервером.');
  }
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(data?.error || `Ошибка ${response.status}`);
  return data;
}

export const api = {
  get: (url, options) => request('GET', url, undefined, options),
  post: (url, body, options) => request('POST', url, body, options),
  put: (url, body, options) => request('PUT', url, body, options),
  del: (url, options) => request('DELETE', url, undefined, options),
  upload
};
