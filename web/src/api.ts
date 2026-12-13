import type { User } from './types';

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const TOKEN_KEY = 'axleqa.token';
const USER_KEY = 'axleqa.user';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function onUnauthorized(handler: () => void) {
  unauthorizedHandler = handler;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function storeUser(user: User) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function storeSession(token: string, user: User) {
  localStorage.setItem(TOKEN_KEY, token);
  storeUser(user);
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

export async function request<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = getToken();
  const response = await fetch(`${BASE}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  const data = await readJson(response);

  if (!response.ok) {
    const message =
      (data as { error?: string } | null)?.error ?? `Request failed (${response.status})`;
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      clearSession();
      unauthorizedHandler?.();
    }
    throw new ApiError(message, response.status, data);
  }

  return data as T;
}

/** Fetches the PDF/A export with the session token and hands it to the browser. */
export async function downloadRecordPdf(sessionId: string) {
  const token = getToken();
  const response = await fetch(`${BASE}/api/sessions/${sessionId}/record.pdf`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    const data = await readJson(response);
    throw new ApiError(
      (data as { error?: string } | null)?.error ?? `Export failed (${response.status})`,
      response.status,
      data,
    );
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `QAF-7.1-A31_${sessionId}.pdf`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function login(email: string, password: string) {
  const result = await request<{ token: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  storeSession(result.token, result.user);
  return result.user;
}
