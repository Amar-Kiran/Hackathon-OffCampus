import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.toString().trim() || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000, // Accommodate multi-query transactions over remote PostgreSQL
  withCredentials: true, // Send HTTP-only session cookie automatically
  headers: {
    'Content-Type': 'application/json',
  },
});

// Register a handler for 401 responses so expired sessions cleanly redirect to /login
let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

api.interceptors.response.use(
  (res) => {
    // Detect accidental SPA HTML fallbacks hitting /api/* so dashboards show a clear error instead of crashing
    const contentType = String(res.headers?.['content-type'] || '').toLowerCase();
    const isBlob = res.config?.responseType === 'blob';
    if (!isBlob && contentType.includes('text/html')) {
      return Promise.reject(
        new Error('The API returned HTML instead of JSON. Check your deployment /api routing configuration.')
      );
    }
    return res;
  },
  (err) => {
    const url = String(err?.config?.url || '');
    if (
      axios.isAxiosError(err) &&
      err.response?.status === 401 &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/me')
    ) {
      unauthorizedHandler?.();
    }
    return Promise.reject(err);
  }
);

export function setDemoApiHeaders(role?: string | null, userId?: string | null) {
  if (role) {
    api.defaults.headers.common['x-demo-role'] = role;
  } else {
    delete api.defaults.headers.common['x-demo-role'];
  }
  if (userId) {
    api.defaults.headers.common['x-demo-user-id'] = userId;
  } else {
    delete api.defaults.headers.common['x-demo-user-id'];
  }
}

function coerceErrorText(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (value && typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if (typeof rec.message === 'string' && rec.message.trim()) {
      return rec.message.trim();
    }
    if (typeof rec.error === 'string' && rec.error.trim()) {
      return rec.error.trim();
    }
    if (rec.error && typeof rec.error === 'object') {
      const nested = coerceErrorText(rec.error);
      if (nested) return nested;
    }
    if (typeof rec.code === 'string' && rec.code.trim()) {
      return rec.code.trim();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return null;
}

export function extractErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: unknown; message?: unknown; details?: Array<{ message?: unknown }> }
      | string
      | undefined;
    if (typeof data === 'string' && data.trim()) {
      // Avoid dumping raw HTML error pages into the UI
      if (data.trim().startsWith('<!') || data.toLowerCase().includes('<html')) {
        const status = err.response?.status;
        return status
          ? `Server returned an unexpected HTML response (HTTP ${status}).`
          : 'Server returned an unexpected HTML response.';
      }
      return data.trim();
    }
    if (data && typeof data === 'object') {
      if (Array.isArray(data.details) && data.details.length > 0) {
        const joined = data.details
          .map((d) => coerceErrorText(d?.message ?? d))
          .filter((s): s is string => Boolean(s))
          .join(' ');
        if (joined) return joined;
      }
      // Handles both Campus360 `{ error: "..." }` and Vercel `{ error: { code, message } }`
      const errText = coerceErrorText(data.error);
      if (errText) return errText;
      const msgText = coerceErrorText(data.message);
      if (msgText) return msgText;
    }
    if (typeof err.message === 'string' && err.message.trim()) return err.message;
  }
  if (err instanceof Error && typeof err.message === 'string' && err.message.trim()) {
    return err.message;
  }
  return coerceErrorText(err) || fallback;
}

export async function uploadCampusFile(file: File, folder = 'general') {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);
  const res = await api.post('/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data as {
    fileName: string;
    fileUrl: string;
    mimeType: string;
    sizeBytes: number;
    storage: string;
  };
}
