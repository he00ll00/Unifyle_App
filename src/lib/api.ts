import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Talking to the UniFyle server (TMIS/server).
 *
 * Where the server is:
 *   1. EXPO_PUBLIC_API_URL, when set (e.g. https://api.example.com). Use this for real builds.
 *   2. Otherwise, during development, the app looks for it: on the computer that runs Metro (the host in
 *      Expo's hostUri), the Android emulator's alias for that computer (10.0.2.2) and localhost, on the
 *      usual ports. The first one whose /api/health answers wins and is remembered for the next start.
 */

const BASE_KEY = 'unifyle.api.base.v1';
const TOKEN_KEY = 'unifyle.token';
const REFRESH_KEY = 'unifyle.refresh';
const PORTS: string[] = String(process.env.EXPO_PUBLIC_API_PORT ?? '8000,5000,3000,8080,4000')
  .split(',')
  .map((p: string) => p.trim())
  .filter(Boolean);
const PROBE_MS = 2500;

export class ApiError extends Error {
  status: number;
  details?: any;
  constructor(message: string, status: number, details?: any) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** True for "the server could not be reached" (as opposed to the server saying no). */
export const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0;

export const errorText = (e: unknown, fallback = 'Something went wrong. Try again.') =>
  e instanceof ApiError || e instanceof Error ? e.message || fallback : fallback;

/* ------------------------------ finding the server ------------------------------ */

let base: string | null = null;
let finding: Promise<string | null> | null = null;

function candidates(): string[] {
  const fixed = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (fixed) return [fixed.replace(/\/+$/, '')];
  const hosts: string[] = [];
  const hostUri = Constants.expoConfig?.hostUri ?? '';
  const metroHost = hostUri.split(':')[0];
  if (metroHost) hosts.push(metroHost);
  if (Platform.OS === 'android') hosts.push('10.0.2.2');
  if (Platform.OS === 'web' && typeof window !== 'undefined') hosts.push(window.location.hostname);
  hosts.push('localhost', '127.0.0.1');
  const unique = [...new Set(hosts.filter(Boolean))];
  return unique.flatMap((h) => PORTS.map((p: string) => `http://${h}:${p}`));
}

async function probe(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_MS);
  try {
    const res = await fetch(`${url}/api/health`, { signal: controller.signal });
    if (!res.ok) return false;
    const body = await res.json().catch(() => null);
    return body?.status === 'OK';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Tries every candidate at once and resolves with the first that answers, or null. */
function firstAlive(urls: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    let left = urls.length;
    if (!left) return resolve(null);
    for (const url of urls) {
      probe(url).then((ok) => {
        left -= 1;
        if (ok) resolve(url);
        else if (left === 0) resolve(null);
      });
    }
  });
}

/** The server's address, found once and remembered. `fresh` looks again (after a network error). */
export async function findServer(fresh = false): Promise<string | null> {
  if (base && !fresh) return base;
  if (finding) return finding;
  finding = (async () => {
    const list = candidates();
    const saved = await AsyncStorage.getItem(BASE_KEY).catch(() => null);
    // the address that worked last time is tried first, on its own, so a normal start is quick
    if (saved && list.includes(saved) && (await probe(saved))) return saved;
    const found = await firstAlive(list);
    if (found) AsyncStorage.setItem(BASE_KEY, found).catch(() => {});
    return found;
  })();
  try {
    const found = await finding;
    if (found) base = found;
    return found;
  } finally {
    finding = null;
  }
}

/** The address found so far (for building file and image URLs). */
export const serverUrl = () => base;

/** A server path (like /api/mobile/files/material/3) as a full URL, or null while the server is unknown. */
export const absolute = (path: string | null | undefined) => (path && base ? `${base}${path}` : null);

/* ------------------------------ tokens ------------------------------ */

let token: string | null = null;
let refreshToken: string | null = null;
let tokensLoaded = false;
const authListeners = new Set<() => void>();

const store = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

export async function loadTokens() {
  if (tokensLoaded) return !!token;
  try {
    [token, refreshToken] = await Promise.all([store.get(TOKEN_KEY), store.get(REFRESH_KEY)]);
  } catch {
    token = refreshToken = null;
  }
  tokensLoaded = true;
  return !!token;
}

export async function saveTokens(next: { token: string; refreshToken: string }) {
  token = next.token;
  refreshToken = next.refreshToken;
  tokensLoaded = true;
  await Promise.all([store.set(TOKEN_KEY, next.token), store.set(REFRESH_KEY, next.refreshToken)]).catch(() => {});
}

export async function clearTokens() {
  token = refreshToken = null;
  tokensLoaded = true;
  await Promise.all([store.del(TOKEN_KEY), store.del(REFRESH_KEY)]).catch(() => {});
}

export const hasToken = () => !!token;

/** Called when the server says the sign-in is no longer valid (the store signs out). */
export function onSignedOut(fn: () => void) {
  authListeners.add(fn);
  return () => {
    authListeners.delete(fn);
  };
}

export const authHeaders = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  if (!refreshToken) return false;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const url = await findServer();
      if (!url) return false;
      const res = await fetch(`${url}/api/users/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      const body = await res.json();
      await saveTokens({ token: body.token, refreshToken: body.refreshToken });
      return true;
    } catch {
      return false;
    }
  })();
  try {
    return await refreshing;
  } finally {
    refreshing = null;
  }
}

/* ------------------------------ requests ------------------------------ */

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; auth?: boolean; timeoutMs?: number };

const UNREACHABLE = 'Can’t reach the UniFyle server. Check your connection and try again.';

async function send(path: string, { method = 'GET', body, auth = true, timeoutMs = 30000 }: Options, retried = false): Promise<any> {
  const url = await findServer();
  if (!url) throw new ApiError(UNREACHABLE, 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${url}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth ? authHeaders() : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch {
    // the address may have changed (another Wi-Fi, server restarted on another port): look again once
    if (!retried && !process.env.EXPO_PUBLIC_API_URL) {
      base = null;
      if (await findServer(true)) return send(path, { method, body, auth, timeoutMs }, true);
    }
    throw new ApiError(UNREACHABLE, 0);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 && auth && !retried) {
    if (await refresh()) return send(path, { method, body, auth, timeoutMs }, true);
    await clearTokens();
    authListeners.forEach((fn) => fn());
    throw new ApiError('Your session has ended. Sign in again.', 401);
  }

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new ApiError(data?.message || `The server answered ${res.status}.`, res.status, data?.details);
  }
  return data;
}

export const api = {
  get: <T = any>(path: string) => send(path, {}) as Promise<T>,
  post: <T = any>(path: string, body?: unknown, opts?: Partial<Options>) => send(path, { method: 'POST', body: body ?? {}, ...opts }) as Promise<T>,
  put: <T = any>(path: string, body?: unknown, opts?: Partial<Options>) => send(path, { method: 'PUT', body: body ?? {}, ...opts }) as Promise<T>,
  patch: <T = any>(path: string, body?: unknown) => send(path, { method: 'PATCH', body: body ?? {} }) as Promise<T>,
  del: <T = any>(path: string) => send(path, { method: 'DELETE' }) as Promise<T>,
};

/* ------------------------------ files ------------------------------ */

export type Upload = { name: string; data: string };

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
  mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', '3gp': 'video/3gpp',
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export const mimeOf = (name: string, fallback = 'application/octet-stream') => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? fallback;

/** A picked file (local uri) as the { name, data } the server takes: data is a base64 data URL. */
export async function toUpload(uri: string, name: string, mime?: string | null, base64?: string | null): Promise<Upload> {
  const type = mime || mimeOf(name);
  let data = base64 ?? null;
  if (!data) {
    if (Platform.OS === 'web') {
      const blob = await (await fetch(uri)).blob();
      data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } else {
      data = await new File(uri).base64();
    }
  }
  return { name, data: `data:${type};base64,${data}` };
}

/** Rough size check before encoding a file, so the participant hears about it before a long upload. */
export const MB = 1048576;
