import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { api, ApiError, errorText, isOffline } from '@/lib/api';

/**
 * Server data shared by every screen that shows it. Each path (like /api/mobile/activities/12) is fetched
 * once and kept in memory and on the phone, so screens open instantly, work offline with the last copy,
 * and update together when an action returns fresh data (`setResource`).
 */

type Entry = { data?: unknown; error?: string; offline?: boolean; loading?: boolean };

const entries = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
const inflight = new Map<string, Promise<unknown>>();
let owner = 'anon';

const diskKey = (path: string) => `unifyle.cache.${owner}.${path}`;

function emit(path: string) {
  listeners.get(path)?.forEach((fn) => fn());
}

function patch(path: string, next: Partial<Entry>) {
  entries.set(path, { ...entries.get(path), ...next });
  emit(path);
}

/** Cached copies belong to the signed-in person: switching account starts from empty. */
export function setCacheOwner(id: string | number | null) {
  owner = id === null ? 'anon' : String(id);
  entries.clear();
  listeners.forEach((_, path) => emit(path));
}

/** Puts fresh data in place (after an action that returned it) and saves it on the phone. */
export function setResource<T>(path: string, data: T) {
  patch(path, { data, error: undefined, offline: false, loading: false });
  AsyncStorage.setItem(diskKey(path), JSON.stringify(data)).catch(() => {});
}

/** Fetches a path again; screens that show it update. Errors are kept on the entry, not thrown. */
export async function reload(path: string) {
  const running = inflight.get(path);
  if (running) return running;
  const job = (async () => {
    patch(path, { loading: true });
    try {
      const data = await api.get(path);
      setResource(path, data);
      return data;
    } catch (e) {
      patch(path, { loading: false, error: errorText(e), offline: isOffline(e) });
      if (e instanceof ApiError && e.status === 404) {
        patch(path, { data: undefined });
        AsyncStorage.removeItem(diskKey(path)).catch(() => {});
      }
      return undefined;
    } finally {
      inflight.delete(path);
    }
  })();
  inflight.set(path, job);
  return job;
}

/** Marks paths as stale: the ones on screen fetch again right away, the others when next shown. */
export function invalidate(match: (path: string) => boolean) {
  for (const path of [...entries.keys()]) {
    if (!match(path)) continue;
    if (listeners.get(path)?.size) reload(path);
    else entries.delete(path);
  }
}

async function fromDisk(path: string) {
  if (entries.get(path)?.data !== undefined) return;
  try {
    const raw = await AsyncStorage.getItem(diskKey(path));
    if (raw && entries.get(path)?.data === undefined) patch(path, { data: JSON.parse(raw) });
  } catch {}
}

const EMPTY: Entry = {};

/**
 * `const { data, error, loading, refresh } = useResource<T>(path)`. Pass null to load nothing.
 * Shows the saved copy at once, then fetches; fetches again whenever the screen comes back into view.
 */
export function useResource<T>(path: string | null) {
  const subscribe = useCallback(
    (fn: () => void) => {
      if (!path) return () => {};
      if (!listeners.has(path)) listeners.set(path, new Set());
      listeners.get(path)!.add(fn);
      return () => {
        listeners.get(path)?.delete(fn);
      };
    },
    [path],
  );
  const entry = useSyncExternalStore(subscribe, () => (path ? (entries.get(path) ?? EMPTY) : EMPTY));
  const first = useRef(true);

  useEffect(() => {
    if (!path) return;
    first.current = true;
    fromDisk(path).finally(() => reload(path));
  }, [path]);

  // coming back to a screen (after an action elsewhere) shows the latest from the server
  useFocusEffect(
    useCallback(() => {
      if (!path) return;
      if (first.current) {
        first.current = false;
        return;
      }
      reload(path);
    }, [path]),
  );

  const refresh = useCallback(() => (path ? reload(path) : Promise.resolve(undefined)), [path]);
  return {
    data: entry.data as T | undefined,
    error: entry.error,
    offline: !!entry.offline,
    loading: !!entry.loading && entry.data === undefined,
    refreshing: !!entry.loading && entry.data !== undefined,
    refresh,
  };
}

export const paths = {
  agency: (id: string) => `/api/mobile/agencies/${id}`,
  activity: (id: string) => `/api/mobile/activities/${id}`,
  submissions: (agencyId?: string) => (agencyId ? `/api/mobile/submissions?agencyId=${agencyId}` : '/api/mobile/submissions'),
  messaging: (agencyId: string) => `/api/mobile/agencies/${agencyId}/messaging`,
  thread: (agencyId: string, gid: number | string) => `/api/mobile/agencies/${agencyId}/messaging/${gid}`,
};

/** After the participant's work in an activity changed (the activity itself was set from the answer): the lists. */
export function afterActivityChange(agencyId?: string) {
  invalidate((p) => p.startsWith('/api/mobile/submissions') || (!!agencyId && p === paths.agency(agencyId)));
}
