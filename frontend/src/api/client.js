import useAuthStore from '../store/authStore';

// In development, VITE_API_URL is empty and Vite's proxy handles routing.
// In production, it's the full Render backend URL (e.g. https://pageturner-api.onrender.com).
const BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const token = useAuthStore.getState().token;

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  // Token expired or invalid — clear local auth and send user to login
  if (res.status === 401) {
    useAuthStore.getState().clearAuth();
    window.location.href = '/login';
    return;
  }

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

export const api = {
  get:  (path)        => request(path),
  post: (path, body)  => request(path, { method: 'POST',   body: JSON.stringify(body) }),
  put:  (path, body)  => request(path, { method: 'PUT',    body: JSON.stringify(body) }),
  del:  (path)        => request(path, { method: 'DELETE' }),
};
