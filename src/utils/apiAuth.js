import axios from 'axios';

const readSession = () => {
  try {
    return JSON.parse(sessionStorage.getItem('authSession') || 'null');
  } catch {
    return null;
  }
};

const isAuthCall = (url = '') => url.includes('/api/auth/');

// Fired when the server refuses a change because this is the read-only demo.
export const READ_ONLY_EVENT = 'examgrid:read-only';

// Send the login token with every API request.
axios.interceptors.request.use((config) => {
  const token = readSession()?.token;
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// If the server says the session is missing or expired, log out.
// Login and change-password answer 401 for a wrong password, so skip those.
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 403 && error.response?.data?.readOnly) {
      window.dispatchEvent(new Event(READ_ONLY_EVENT));
    }
    if (status === 401 && !isAuthCall(error.config?.url)) {
      sessionStorage.removeItem('authSession');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
