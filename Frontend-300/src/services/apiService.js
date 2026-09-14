const trimTrailingSlashes = (value) => String(value || '').replace(/\/+$/, '');

export const API_BASE_ROOT = trimTrailingSlashes(
  import.meta.env.VITE_API_URL || 'http://192.168.1.56:1301'
);

export const API_BASE_URL = `${API_BASE_ROOT}/api`;

export const getAuthHeaders = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const apiFetch = (url, options = {}) => {
  const includeAuth = options.auth !== false;
  const { auth, ...fetchOptions } = options;

  return fetch(url, {
    ...fetchOptions,
    headers: {
      ...(includeAuth ? getAuthHeaders() : {}),
      ...(fetchOptions.headers || {})
    }
  });
};
