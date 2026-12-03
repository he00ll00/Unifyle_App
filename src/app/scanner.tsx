import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { demoActions } from '@/store/demo';
import { colors } from '@/theme';

/** The ongoing sample activity the sample scans belong to. */
const SAMPLE = { agencyId: 'prri', id: 'rubber-tapping' };

type Result = ReturnType<typeof demoActions.sampleScan> | 'none';

/**
 * Scanner screen, front end only: no camera. Tap the frame to try a sample scan: it checks out of the
 * session you are in (then offers that session's feedback) or checks in to today's next session.
 */
export default function Scanner() {
  const [torch, setTorch] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const scanned = !!result;
  const checkedOut = result && result !== 'none' && result.kind === 'out' ? result : null;

  // After a check-in, show the result for a moment and return. A check-out waits, so feedback can be offered.
  useEffect(() => {
    if (!result || checkedOut) return;
    const t = setTimeout(() => router.back(), 1600);
    return () => clearTimeout(t);
  }, [result, checkedOut]);

  const message =
    result === 'none'
      ? 'Nothing left to scan today (sample).'
      : result
        ? `${result.kind === 'in' ? 'Checked in' : 'Checked out'} · ${result.session.title}${result.record.status === 'Late' ? ' (late)' : ''}. Saved on this device.`
        : 'Point the camera at the facilitator’s QR code';

  return (
    <View style={styles.screen}>
      <View style={styles.viewfinder}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try a sample scan"
          disabled={scanned}
          onPress={() => setResult(demoActions.sampleScan() ?? 'none')}
          style={styles.frame}
        >
          <View style={[styles.corner, styles.tl, scanned && styles.ok]} />
          <View style={[styles.corner, styles.tr, scanned && styles.ok]} />
          <View style={[styles.corner, styles.bl, scanned && styles.ok]} />
          <View style={[styles.corner, styles.br, scanned && styles.ok]} />
          {scanned && (
            <View style={styles.result}>
              <Ionicons name="checkmark-circle" size={72} color="#4ADE80" />
            </View>
          )}
        </Pressable>
        <Text style={styles.hint}>{message}</Text>
        {!scanned && <Text style={styles.tip}>No camera yet: tap the frame to try a sample scan</Text>}
        {checkedOut && (
          <View style={styles.feedback}>
            <Text style={styles.tip}>Feedback for this session is open now, while it is fresh. It takes about a minute.</Text>
            <Button
              label="Give feedback for this session"
              style={{ alignSelf: 'stretch' }}
              onPress={() =>
                router.replace({ pathname: '/org/[agencyId]/activity/[id]', params: { ...SAMPLE, tab: 'Submissions' } })
              }
            />
          </View>
        )}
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
        <Button label={checkedOut ? 'Later' : 'Close'} variant="soft" onPress={() => router.back()} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const C = 28;
const W = 4;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111827', padding: 20, paddingBottom: 32 },
  viewfinder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 },
  frame: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: C, height: C, borderColor: '#fff' },
  ok: { borderColor: '#4ADE80' },
  tl: { top: 0, left: 0, borderTopWidth: W, borderLeftWidth: W, borderTopLeftRadius: 12 },
  tr: { top: 0, right: 0, borderTopWidth: W, borderRightWidth: W, borderTopRightRadius: 12 },
  bl: { bottom: 0, left: 0, borderBottomWidth: W, borderLeftWidth: W, borderBottomLeftRadius: 12 },
  br: { bottom: 0, right: 0, borderBottomWidth: W, borderRightWidth: W, borderBottomRightRadius: 12 },
  result: { alignItems: 'center', justifyContent: 'center' },
  hint: { color: '#fff', fontSize: 14, textAlign: 'center', maxWidth: 280 },
  tip: { color: colors.icon, fontSize: 12, textAlign: 'center', maxWidth: 260 },
  feedback: { alignSelf: 'stretch', alignItems: 'center', gap: 12 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
});
