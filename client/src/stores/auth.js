import { reactive } from 'vue';
import { apiRequest, getToken, setToken } from '../lib/api.js';

export const authState = reactive({
  user: null,
  loaded: false,
  loading: false
});

export async function initAuth() {
  if (!getToken()) {
    authState.user = null;
    authState.loaded = true;
    return;
  }
  authState.loading = true;
  try {
    const res = await apiRequest('/api/auth/me');
    authState.user = res.user;
  } catch {
    setToken('');
    authState.user = null;
  } finally {
    authState.loading = false;
    authState.loaded = true;
  }
}

export async function loginAccount(email, password) {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password }
  });
  setToken(res.token);
  authState.user = res.user;
  authState.loaded = true;
  return res.user;
}

export async function registerAccount(payload) {
  const res = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: payload
  });
  setToken(res.token);
  authState.user = res.user;
  authState.loaded = true;
  return res;
}

export function logoutAccount() {
  setToken('');
  authState.user = null;
}

export function dashboardPathForRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'mitra') return '/dasbor-mitra';
  return '/dasbor-pemilik';
}
