import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useStore } from '@/store/AppStore';
import { colors } from '@/theme';

type Result = {
  kind: 'ok' | 'queued' | 'error';
  message: string;
  /** Set after a check-out that reached the server, to offer that activity's feedback. */
  checkedOut?: { agencyId: string; id: string };
} | null;

/**
 * Scans the session QR code shown at the venue (the console's QR check-in: "<token>-in" or "-out") and
 * records the check-in. Without a connection it is saved on the phone and sent later.
 */
export default function Scanner() {
  const { checkIn } = useStore();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [cameraFailed, setCameraFailed] = useState(false);
  const lock = useRef(false);

  // After a successful scan, show the result for a moment and go back. A check-out waits, so feedback can be offered.
  useEffect(() => {
    if (!result || result.kind === 'error' || result.checkedOut) return;
    const t = setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/workspaces')), 2200);
    return () => clearTimeout(t);
  }, [result]);

  const onScan = async (data: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const res = await checkIn({ qr: data });
      const checkedOut = res.direction === 'out' && res.agencyId && res.activityId ? { agencyId: res.agencyId, id: res.activityId } : undefined;
      setResult({ kind: res.queued ? 'queued' : 'ok', message: res.message, checkedOut });
    } catch (e) {
      setResult({ kind: 'error', message: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const again = () => {
    setResult(null);
    lock.current = false;
  };

  // A browser only gives the camera to https pages and to localhost, not to http://<computer's address>.
  const insecure = Platform.OS === 'web' && typeof window !== 'undefined' && window.isSecureContext === false;

  if (!permission && !insecure) return <View style={styles.screen} />;

  if (insecure || cameraFailed || !permission?.granted) {
    // On the web a refusal can't be asked again from the page; the browser has to be told.
    const blocked = Platform.OS === 'web' && permission?.status === 'denied';
    const problem: { message: string; action?: { label: string; run: () => void } } = insecure
      ? { message: 'This web address can’t use the camera. Open the app in Expo Go on your phone, or open it at localhost on this computer.' }
      : cameraFailed
        ? { message: 'The camera could not start. Close other apps that are using it, then try again.', action: { label: 'Try again', run: () => setCameraFailed(false) } }
        : blocked
          ? { message: 'The camera is blocked for this page. Allow it from the icon beside the address, then try again. Some built-in preview browsers never allow it: use Chrome or Edge.', action: { label: 'Try again', run: requestPermission } }
          : permission?.canAskAgain
            ? { message: 'UniFyle needs the camera to scan the session QR code.', action: { label: 'Allow camera', run: requestPermission } }
            : { message: 'Turn on the camera for this app in your phone’s settings.', action: { label: 'Open settings', run: () => void Linking.openSettings() } };
    return (
      <View style={[styles.screen, styles.center]}>
        <Ionicons name="camera-outline" size={56} color="#fff" />
        <Text style={styles.hint} accessibilityLiveRegion="polite">{problem.message}</Text>
        {problem.action && <Button label={problem.action.label} onPress={problem.action.run} style={{ alignSelf: 'stretch' }} />}
        <Text style={styles.tip}>If the camera won’t work, ask the organizer to record your attendance.</Text>
      </View>
    );
  }

  const ok = result && result.kind !== 'error';

  return (
    <View style={styles.screen}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        onMountError={() => setCameraFailed(true)}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={result || busy ? undefined : (r) => onScan(r.data)}
      />
      <View style={styles.viewfinder} pointerEvents="box-none">
        <View style={styles.frame}>
          <View style={[styles.corner, styles.tl, ok && styles.ok]} />
          <View style={[styles.corner, styles.tr, ok && styles.ok]} />
          <View style={[styles.corner, styles.bl, ok && styles.ok]} />
          <View style={[styles.corner, styles.br, ok && styles.ok]} />
          {busy && <ActivityIndicator size="large" color="#fff" />}
          {result && (
            <View style={styles.result}>
              <Ionicons
                name={result.kind === 'error' ? 'close-circle' : result.kind === 'queued' ? 'cloud-offline' : 'checkmark-circle'}
                size={72}
                color={result.kind === 'error' ? '#F87171' : result.kind === 'queued' ? '#FDE68A' : '#4ADE80'}
              />
            </View>
          )}
        </View>
        <View style={styles.panel}>
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {result ? result.message : busy ? 'Checking in…' : 'Point the camera at the session QR code'}
          </Text>
          {result?.kind === 'error' && <Button label="Scan again" onPress={again} style={{ alignSelf: 'stretch' }} />}
          {result?.checkedOut && (
            <>
              <Text style={styles.tip}>Feedback for a session opens once the session ends.</Text>
              <Button
                label="Give feedback for this session"
                style={{ alignSelf: 'stretch' }}
                onPress={() => router.replace({ pathname: '/org/[agencyId]/activity/[id]', params: { ...result.checkedOut!, tab: 'Submissions' } })}
              />
            </>
          )}
        </View>
      </View>

      <View style={styles.bottom}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={torch ? 'Turn flashlight off' : 'Turn flashlight on'}
          onPress={() => setTorch((v) => !v)}
          style={[styles.round, torch && { backgroundColor: '#FDE68A' }]}
        >
          <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={22} color={torch ? '#92400E' : '#fff'} />
        </Pressable>
        <Button label={result?.checkedOut ? 'Later' : 'Close'} variant="soft" onPress={() => (router.canGoBack() ? router.back() : router.replace('/workspaces'))} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const C = 28;
const W = 4;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111827', padding: 20, paddingBottom: 32 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  viewfinder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 },
  frame: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: C, height: C, borderColor: '#fff' },
  ok: { borderColor: '#4ADE80' },
  tl: { top: 0, left: 0, borderTopWidth: W, borderLeftWidth: W, borderTopLeftRadius: 12 },
  tr: { top: 0, right: 0, borderTopWidth: W, borderRightWidth: W, borderTopRightRadius: 12 },
  bl: { bottom: 0, left: 0, borderBottomWidth: W, borderLeftWidth: W, borderBottomLeftRadius: 12 },
  br: { bottom: 0, right: 0, borderBottomWidth: W, borderRightWidth: W, borderBottomRightRadius: 12 },
  result: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(17,24,39,0.6)', borderRadius: 48 },
  panel: { alignItems: 'center', gap: 12, backgroundColor: 'rgba(17,24,39,0.7)', borderRadius: 16, padding: 14, maxWidth: 320, alignSelf: 'center' },
  hint: { color: '#fff', fontSize: 15, textAlign: 'center', lineHeight: 21, maxWidth: 290 },
  tip: { color: colors.icon, fontSize: 13, textAlign: 'center', maxWidth: 260 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
});
