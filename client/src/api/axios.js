import axios from 'axios';

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

// Automatically attach Bearer token if session exists
API.interceptors.request.use((config) => {
  const userInfo = localStorage.getItem('userInfo');
  if (userInfo) {
    try {
      const { token } = JSON.parse(userInfo);
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Ignored if invalid JSON
    }
  }
  return config;
});

// Global session guard: auto-logout on expired/invalidated JWT (401) or suspended account (403)
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const code = error?.response?.data?.code;
    const reqUrl = String(error?.config?.url || '');
    const isAuthEndpoint = reqUrl.includes('/auth/');

    if (!isAuthEndpoint && (status === 401 || code === 'ACCOUNT_SUSPENDED')) {
      const hadSession = Boolean(localStorage.getItem('userInfo'));
      localStorage.removeItem('userInfo');
      if (hadSession && !window.location.pathname.startsWith('/auth')) {
        window.location.href = '/auth?mode=login';
      }
    }
    return Promise.reject(error);
  }
);

export default API;
