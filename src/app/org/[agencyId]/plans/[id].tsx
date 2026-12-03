import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { StatusPill } from '@/components/bits';
import { useBrand } from '@/components/Brand';
import { CertificateTarget, CertificateView } from '@/components/CertificateView';
import { useSubmissionForms } from '@/components/forms';
import { useToast } from '@/components/sheets';
import { Text } from '@/components/Text';
import { Button, Card, PressableScale } from '@/components/ui';
import { paths, useResource } from '@/lib/resource';
import type { ActivityDetail } from '@/lib/types';
import { colors, radius } from '@/theme';

const stateTone = { 'Not eligible': 'muted', Eligible: 'info', Released: 'ok' } as const;
const ICON: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  attendance: 'qr-code-outline',
  feedback: 'chatbubble-ellipses-outline',
  reentry: 'flag-outline',
  output: 'images-outline',
};
const FORM: Record<string, 'feedback' | 'reentry' | 'outputs' | undefined> = { feedback: 'feedback', reentry: 'reentry', output: 'outputs' };

/** One activity's requirements and certificate. Each requirement opens its form, or the attendance tab. */
export default function ActivityTodo() {
  const { agencyId, id } = useLocalSearchParams<{ agencyId: string; id: string }>();
  const res = useResource<ActivityDetail>(paths.activity(id));
  const detail = res.data;
  const brand = useBrand();
  const { notify, toast } = useToast();
  const [viewing, setViewing] = useState<CertificateTarget | null>(null);
  const forms = useSubmissionForms(notify);
  const cert = detail?.certificate;

  if (!detail || !cert) {
    if (res.loading) return <ActivityIndicator color={brand.primary} style={{ marginTop: 64 }} />;
    return (
      <View style={{ padding: 24, gap: 12 }}>
        <Text style={styles.empty}>{res.error ?? 'Register for this activity to see its requirements.'}</Text>
        <Button label="Try again" variant="soft" onPress={res.refresh} />
      </View>
    );
  }

  const { activity } = detail;
  const done = cert.requirements.filter((r) => r.ok).length;
  const total = cert.requirements.length;
  const started = activity.status !== 'Upcoming';
  const openActivity = (tab?: string) =>
    router.navigate({ pathname: '/org/[agencyId]/activity/[id]', params: { agencyId, id: activity.id, ...(tab ? { tab } : {}) } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refresh} tintColor={brand.primary} />}
      >
        {/* The activity, and how far along you are */}
        <Card style={{ gap: 10 }}>
          <Text style={[styles.kicker, { color: brand.primary }]}>
            {activity.category} · {activity.dates}
          </Text>
          <Text style={styles.title}>{activity.title}</Text>
          <View style={[styles.track, { backgroundColor: brand.soft }]}>
            <View style={[styles.fill, { width: `${(done / Math.max(total, 1)) * 100}%`, backgroundColor: brand.primary }]} />
          </View>
          <View style={styles.between}>
            <Text style={styles.meta}>
              {done} of {total} requirements done
            </Text>
            <PressableScale accessibilityRole="button" hitSlop={8} onPress={() => openActivity()}>
              <Text style={[styles.link, { color: brand.primary }]}>Open activity</Text>
            </PressableScale>
          </View>
        </Card>

        {/* Requirements: tap to do them */}
        <Card style={{ paddingVertical: 4 }}>
          {cert.requirements.map((r, i) => {
            const form = FORM[r.key];
            const go = !form ? () => openActivity('Attendance') : started && cert.state !== 'Released' ? () => forms.open[form](activity.id) : undefined;
            return (
              <PressableScale key={r.key} scaleTo={0.98} accessibilityRole="button" disabled={!go} onPress={go} style={[styles.row, i > 0 && styles.border]}>
                <View style={[styles.icon, { backgroundColor: r.ok ? brand.primary : brand.soft }]}>
                  <Ionicons name={r.ok ? 'checkmark' : (ICON[r.key] ?? 'ellipse-outline')} size={18} color={r.ok ? '#fff' : brand.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.name}>{r.label}</Text>
                  <Text style={styles.meta}>{r.note ?? (r.ok ? 'Done' : 'Not done yet')}</Text>
                </View>
                {go ? <Ionicons name="chevron-forward" size={16} color={colors.muted} /> : <Ionicons name="lock-closed-outline" size={16} color={colors.icon} />}
              </PressableScale>
            );
          })}
        </Card>

        {/* Certificate */}
        <Card style={{ gap: 10 }}>
          <View style={styles.between}>
            <Text style={styles.name}>Certificate</Text>
            <StatusPill label={cert.state} tone={stateTone[cert.state]} />
          </View>
          <Text style={styles.meta}>
            {cert.state === 'Released'
              ? cert.info
                ? `Certificate no. ${cert.info.number} · Released ${cert.info.releasedOn}`
                : 'Your certificate is ready.'
              : cert.state === 'Eligible' && cert.release === 'Manual'
                ? 'You meet every requirement. The organization will release your certificate.'
                : !cert.over
                  ? 'Certificates are released after the last session.'
                  : cert.release === 'Automatic'
                    ? 'Released automatically once every requirement is done.'
                    : 'The organization releases it after every requirement is done.'}
          </Text>
          {cert.state === 'Released' && cert.info && <Button label="View certificate" onPress={() => cert.info && setViewing({ activity, info: cert.info })} />}
        </Card>
      </ScrollView>

      <CertificateView target={viewing} onClose={() => setViewing(null)} notify={notify} />
      {forms.node}
      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { textAlign: 'center', color: colors.muted, marginTop: 32, lineHeight: 20 },
  kicker: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, lineHeight: 24 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  link: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, fontWeight: '600', color: colors.text },
});
