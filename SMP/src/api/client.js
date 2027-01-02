export const API_BASE_URL = 'http://192.168.100.8:3000/api';

async function request(path, { method = 'GET', body, headers } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    let data = null;
    try {
      data = await res.json();
    } catch {
      // Some endpoints return empty body
    }

    if (!res.ok) {
      const message = (data && data.message) || `Request failed (${res.status})`;
      const error = new Error(message);
      error.status = res.status;
      error.code = data?.code || null;
      error.data = data;
      throw error;
    }

    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Check that the backend server is running.');
    }
    if (err.message === 'Network request failed') {
      throw new Error('Cannot reach the server. Check API_BASE_URL and network connection.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export const get = (path) => request(path, { method: 'GET' });
export const post = (path, body) => request(path, { method: 'POST', body });
export const put = (path, body) => request(path, { method: 'PUT', body });
export const patch = (path, body) => request(path, { method: 'PATCH', body });
export const del = (path, body) => request(path, { method: 'DELETE', body });