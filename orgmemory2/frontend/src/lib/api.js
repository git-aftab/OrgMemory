import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001',
  timeout: 60000, // 60s — embedding + LLM can take a while
});

api.interceptors.response.use(
  r => r,
  err => {
    console.error('[API]', err.response?.data?.error || err.message);
    return Promise.reject(err);
  }
);

export default api;
