import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { absolute, ApiError, authHeaders, findServer, mimeOf } from '@/lib/api';
import type { FileRef } from '@/lib/types';

/**
 * Files from the server (materials, outputs, certificates): opened in the phone's viewer, shared, or kept
 * on the phone for offline use. Server files need the sign-in token, so they are downloaded first.
 */

const OFFLINE_KEY = 'unifyle.offline.v1';
type Saved = { uri: string; name: string; size: number };
let offline: Record<string, Saved> = {};
let loaded = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((fn) => fn());

const safeName = (name: string) => name.replace(/[^\w.\- ]+/g, '_').slice(-120) || 'file';

async function loadOffline() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_KEY);
    offline = raw ? JSON.parse(raw) : {};
    // drop entries whose file was cleaned up by the system
    for (const [key, s] of Object.entries(offline)) if (!new File(s.uri).exists) delete offline[key];
  } catch {
    offline = {};
  }
  emit();
}
const persist = () => AsyncStorage.setItem(OFFLINE_KEY, JSON.stringify(offline)).catch(() => {});

/** Offline copies, keyed by the server path of the file. */
export function useOffline() {
  if (!loaded) loadOffline();
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    () => offline,
  );
}

async function download(ref: FileRef, into: Directory): Promise<File> {
  if (!(await findServer())) throw new ApiError('Can’t reach the UniFyle server. Check your connection and try again.', 0);
  const url = absolute(ref.url)!;
  if (!into.exists) into.create({ intermediates: true, idempotent: true });
  const target = new File(into, safeName(ref.fileName));
  try {
    return await File.downloadFileAsync(url, target, { headers: authHeaders(), idempotent: true });
  } catch (e) {
    const text = String((e as Error)?.message ?? '');
    if (/404/.test(text)) throw new ApiError('This file is no longer available.', 404);
    if (/401|403/.test(text)) throw new ApiError('You can’t open this file. Sign in again and try once more.', 401);
    throw new ApiError('The file could not be downloaded. Check your connection and try again.', 0);
  }
}

/** Opens a server file: the offline copy if there is one, otherwise a fresh download, in the phone's viewer. */
export async function openFile(ref: FileRef) {
  if (Platform.OS === 'web') {
    const url = absolute(ref.url);
    if (url) await Linking.openURL(url);
    return;
  }
  await loadOffline();
  const saved = offline[ref.url];
  const file = saved && new File(saved.uri).exists ? new File(saved.uri) : await download(ref, new Directory(Paths.cache, 'open'));
  try {
    if (await file.canPreview()) return await file.preview();
  } catch {}
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: ref.mime ?? mimeOf(ref.fileName), dialogTitle: ref.fileName });
    return;
  }
  throw new ApiError('No app on this phone can open this file.', 0);
}

/** Downloads a file and hands it to the share sheet (save to Files, send, print). */
export async function shareFile(ref: FileRef) {
  if (Platform.OS === 'web') return openFile(ref);
  await loadOffline();
  const saved = offline[ref.url];
  const file = saved && new File(saved.uri).exists ? new File(saved.uri) : await download(ref, new Directory(Paths.cache, 'open'));
  if (!(await Sharing.isAvailableAsync())) throw new ApiError('Sharing is not available on this phone.', 0);
  await Sharing.shareAsync(file.uri, { mimeType: ref.mime ?? mimeOf(ref.fileName), dialogTitle: ref.fileName });
}

/** Keeps a copy on the phone so it opens without a connection. */
export async function saveOffline(ref: FileRef) {
  await loadOffline();
  const dir = new Directory(Paths.document, 'offline', ref.url.replace(/[^\w]+/g, '_'));
  const file = await download(ref, dir);
  offline = { ...offline, [ref.url]: { uri: file.uri, name: ref.fileName, size: file.size ?? 0 } };
  persist();
  emit();
}

export function removeOffline(urls: string[]) {
  const next = { ...offline };
  for (const url of urls) {
    const saved = next[url];
    if (!saved) continue;
    try {
      const f = new File(saved.uri);
      if (f.exists) f.delete();
    } catch {}
    delete next[url];
  }
  offline = next;
  persist();
  emit();
}
