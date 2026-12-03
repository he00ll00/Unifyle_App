import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  absolute,
  api,
  ApiError,
  authHeaders,
  clearTokens,
  errorText,
  findServer,
  isOffline,
  loadTokens,
  onSignedOut,
  saveTokens,
  Upload,
} from '@/lib/api';
import { invalidate, setCacheOwner } from '@/lib/resource';
import type { Agency, AppState, Invitation, NotificationItem, Profile, Revoked, User } from '@/lib/types';

export const MESSAGE_LIMIT = 4000;

/** Joining with a code. `categories`: the code has no preset participant category, so ask for one of these. */
export type JoinResult = { ok: true; agency: Agency } | { ok: false; error: string; categories?: string[] };

export type CheckInInput = { qr?: string; code?: string; direction?: 'in' | 'out' };
export type CheckInResult = { queued: boolean; message: string; activityId?: string; agencyId?: string; direction?: 'in' | 'out' };

type QueuedCheckIn = CheckInInput & { clientId: string; deviceCreatedAt: string };

export type SignUpInput = {
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  password: string;
  contact?: string;
  sex?: string;
  birthDate?: string;
  province?: string;
  municipality?: string;
};

type Status = 'loading' | 'signedOut' | 'ready';

type Store = {
  status: Status;
  /** True once the app knows whether someone is signed in. */
  hydrated: boolean;
  online: boolean;
  user: User | null;
  profile: Profile | null;
  agencies: Agency[];
  pendingAgencies: Agency[];
  invitations: Invitation[];
  revoked: Revoked[];
  notifications: NotificationItem[];
  unread: number;
  /** Full URL of the profile photo, and the headers needed to load it. */
  avatarUri: string | null;
  avatarHeaders: Record<string, string>;
  /** Check-ins scanned without a connection, waiting to be sent. */
  pendingCheckIns: number;
  /** One message about queued check-ins the server refused when they were finally sent. */
  syncNotice: string | null;
  clearSyncNotice: () => void;

  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  apply: (state: AppState) => void;
  joinAgency: (code: string, category?: string) => Promise<JoinResult>;
  answerInvitation: (agencyId: string, accept: boolean) => Promise<void>;
  leaveAgency: (agencyId: string) => Promise<void>;
  moveAgency: (agencyId: string, direction: -1 | 1) => void;
  markRead: (ids?: string[]) => Promise<void>;
  setAvatar: (file: Upload | null) => Promise<void>;
  updateProfile: (fields: Partial<Pick<User, 'firstName' | 'middleName' | 'lastName' | 'contact'> & Omit<Profile, 'avatar'>>) => Promise<void>;
  checkIn: (input: CheckInInput) => Promise<CheckInResult>;
};

const LAST_USER = 'unifyle.user.v1';
const stateKey = (id: number) => `unifyle.state.v6.${id}`;
const orderKey = (id: number) => `unifyle.order.v1.${id}`;
const QUEUE_KEY = 'unifyle.checkins.v1';

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const Ctx = createContext<Store | null>(null);

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [state, setState] = useState<AppState | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [online, setOnline] = useState(true);
  const [queue, setQueue] = useState<QueuedCheckIn[]>([]);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const userId = useRef<number | null>(null);
  const queueRef = useRef<QueuedCheckIn[]>([]);
  const flushing = useRef(false);

  /* ---------- state from the server ---------- */

  const apply = useCallback((next: AppState) => {
    setState(next);
    if (userId.current !== next.user.id) {
      userId.current = next.user.id;
      setCacheOwner(next.user.id);
      AsyncStorage.getItem(orderKey(next.user.id))
        .then((raw) => setOrder(raw ? JSON.parse(raw) : []))
        .catch(() => setOrder([]));
    }
    AsyncStorage.setItem(LAST_USER, String(next.user.id)).catch(() => {});
    AsyncStorage.setItem(stateKey(next.user.id), JSON.stringify(next)).catch(() => {});
    setStatus('ready');
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await api.get<AppState>('/api/mobile/state'));
      setOnline(true);
    } catch (e) {
      if (isOffline(e)) setOnline(false);
      if (e instanceof ApiError && e.status === 401) return;
      throw e;
    }
  }, [apply]);

  const reset = useCallback(async () => {
    await clearTokens();
    userId.current = null;
    setCacheOwner(null);
    setState(null);
    setOrder([]);
    setStatus('signedOut');
  }, []);

  // Start: a saved sign-in shows the last saved state right away, then the server's.
  useEffect(() => {
    let live = true;
    (async () => {
      const signedIn = await loadTokens();
      if (!live) return;
      if (!signedIn) return setStatus('signedOut');
      try {
        const last = await AsyncStorage.getItem(LAST_USER);
        const raw = last ? await AsyncStorage.getItem(stateKey(Number(last))) : null;
        if (live && raw) apply(JSON.parse(raw));
      } catch {}
      try {
        const queued = await AsyncStorage.getItem(QUEUE_KEY);
        queueRef.current = queued ? JSON.parse(queued) : [];
        if (live) setQueue(queueRef.current);
      } catch {}
      try {
        await refresh();
      } catch {
        // offline with nothing saved yet: let the participant in; screens show what they can
        if (live) setStatus((s) => (s === 'loading' ? 'ready' : s));
      }
    })();
    return () => {
      live = false;
    };
  }, [apply, refresh]);

  // The server ended the session (refresh token expired or revoked).
  useEffect(() => onSignedOut(() => void reset()), [reset]);

  /* ---------- connectivity, and sending what waited ---------- */

  const saveQueue = useCallback((next: QueuedCheckIn[]) => {
    queueRef.current = next;
    setQueue(next);
    AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current || !queueRef.current.length) return;
    flushing.current = true;
    const refused: string[] = [];
    try {
      for (const item of [...queueRef.current]) {
        try {
          const res = await api.post<{ activityId?: string; agencyId?: string }>('/api/mobile/attendance', item);
          if (res?.activityId) invalidate((p) => p === `/api/mobile/activities/${res.activityId}`);
        } catch (e) {
          if (isOffline(e)) break;
          if (e instanceof ApiError && e.status === 401) break;
          refused.push(errorText(e));
        }
        saveQueue(queueRef.current.filter((q) => q.clientId !== item.clientId));
      }
    } finally {
      flushing.current = false;
    }
    if (refused.length) setSyncNotice(`A check-in saved offline was not accepted: ${refused[0]}`);
  }, [saveQueue]);

  useEffect(() => {
    if (status !== 'ready') return;
    let active = true;
    let wasOnline = true;
    const check = async () => {
      try {
        const s = await Network.getNetworkStateAsync();
        const up = !!s.isConnected && s.isInternetReachable !== false;
        if (!active) return;
        setOnline(up);
        if (up && (!wasOnline || queueRef.current.length)) {
          if (await findServer(!wasOnline)) {
            flush();
            if (!wasOnline) refresh().catch(() => {});
          }
        }
        wasOnline = up;
      } catch {}
    };
    check();
    const t = setInterval(check, 8000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [status, flush, refresh]);

  /* ---------- account ---------- */

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api.post('/api/users/login', { email: email.trim().toLowerCase(), password, client: 'mobile' }, { auth: false });
      await saveTokens({ token: res.token, refreshToken: res.refreshToken });
      await refresh();
    },
    [refresh],
  );

  const signUp = useCallback(
    async (input: SignUpInput) => {
      const res = await api.post('/api/mobile/register', input, { auth: false });
      await saveTokens({ token: res.token, refreshToken: res.refreshToken });
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    try {
      await api.post('/api/users/logout', {});
    } catch {}
    await reset();
  }, [reset]);

  /* ---------- organizations ---------- */

  const joinAgency = useCallback(
    async (code: string, category?: string): Promise<JoinResult> => {
      const clean = code.trim().toUpperCase();
      if (!clean) return { ok: false, error: 'Enter the invitation code from your organization.' };
      try {
        const res = await api.post<{ agency: Agency; state: AppState }>('/api/mobile/join', { code: clean, category });
        apply(res.state);
        return { ok: true, agency: res.agency };
      } catch (e) {
        const details = e instanceof ApiError ? e.details : undefined;
        if (details?.needsCategory) return { ok: false, error: errorText(e), categories: details.categories ?? [] };
        return { ok: false, error: errorText(e) };
      }
    },
    [apply],
  );

  const answerInvitation = useCallback(
    async (agencyId: string, accept: boolean) => {
      apply(await api.post<AppState>(`/api/mobile/invitations/${agencyId}/${accept ? 'accept' : 'decline'}`));
    },
    [apply],
  );

  const leaveAgency = useCallback(
    async (agencyId: string) => {
      apply(await api.del<AppState>(`/api/mobile/agencies/${agencyId}`));
    },
    [apply],
  );

  const agencies = useMemo(() => {
    const list = state?.agencies ?? [];
    const rank = (id: string) => {
      const i = order.indexOf(id);
      return i < 0 ? order.length + list.findIndex((a) => a.id === id) : i;
    };
    return [...list].sort((a, b) => rank(a.id) - rank(b.id));
  }, [state?.agencies, order]);

  const moveAgency = useCallback(
    (agencyId: string, direction: -1 | 1) => {
      const ids = agencies.map((a) => a.id);
      const from = ids.indexOf(agencyId);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= ids.length) return;
      [ids[from], ids[to]] = [ids[to], ids[from]];
      setOrder(ids);
      if (userId.current) AsyncStorage.setItem(orderKey(userId.current), JSON.stringify(ids)).catch(() => {});
    },
    [agencies],
  );

  const markRead = useCallback(
    async (ids?: string[]) => {
      // shows as read at once; the server confirms
      setState((s) => (s ? { ...s, notifications: s.notifications.map((n) => (!ids || ids.includes(n.id) ? { ...n, unread: false } : n)) } : s));
      try {
        apply(await api.put<AppState>('/api/mobile/notifications/read', ids ? { ids } : {}));
      } catch {}
    },
    [apply],
  );

  /* ---------- profile ---------- */

  const setAvatar = useCallback(
    async (file: Upload | null) => {
      apply(await api.put<AppState>('/api/mobile/avatar', file ? { file } : { remove: true }, { timeoutMs: 120000 }));
    },
    [apply],
  );

  const updateProfile: Store['updateProfile'] = useCallback(
    async (fields) => {
      apply(await api.put<AppState>('/api/mobile/profile', fields));
    },
    [apply],
  );

  /* ---------- attendance ---------- */

  const checkIn = useCallback(
    async (input: CheckInInput): Promise<CheckInResult> => {
      const item: QueuedCheckIn = { ...input, clientId: newId(), deviceCreatedAt: new Date().toISOString() };
      try {
        const res = await api.post<{ message: string; activityId: string; agencyId: string; direction: 'in' | 'out' }>('/api/mobile/attendance', item);
        invalidate((p) => p === `/api/mobile/activities/${res.activityId}` || p.startsWith('/api/mobile/submissions'));
        return { queued: false, message: res.message, activityId: res.activityId, agencyId: res.agencyId, direction: res.direction };
      } catch (e) {
        if (!isOffline(e)) throw e;
        // no connection: keep it with the time it was scanned; the server checks the window against that time
        saveQueue([...queueRef.current, item]);
        return { queued: true, message: 'Saved on this phone. It will be sent when you are back online.' };
      }
    },
    [saveQueue],
  );

  const value = useMemo<Store>(
    () => ({
      status,
      hydrated: status !== 'loading',
      online,
      user: state?.user ?? null,
      profile: state?.profile ?? null,
      agencies,
      pendingAgencies: state?.pendingAgencies ?? [],
      invitations: state?.invitations ?? [],
      revoked: state?.revoked ?? [],
      notifications: state?.notifications ?? [],
      unread: (state?.notifications ?? []).filter((n) => n.unread).length,
      avatarUri: absolute(state?.profile?.avatar),
      avatarHeaders: authHeaders(),
      pendingCheckIns: queue.length,
      syncNotice,
      clearSyncNotice: () => setSyncNotice(null),
      signIn,
      signUp,
      signOut,
      refresh,
      apply,
      joinAgency,
      answerInvitation,
      leaveAgency,
      moveAgency,
      markRead,
      setAvatar,
      updateProfile,
      checkIn,
    }),
    [status, online, state, agencies, queue.length, syncNotice, signIn, signUp, signOut, refresh, apply, joinAgency, answerInvitation, leaveAgency, moveAgency, markRead, setAvatar, updateProfile, checkIn],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside AppStoreProvider');
  return v;
}
