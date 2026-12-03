import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { StatusPill } from '@/components/bits';
import { useBrand } from '@/components/Brand';
import { CertificateView } from '@/components/CertificateView';
import { useSubmissionForms } from '@/components/forms';
import { useToast } from '@/components/sheets';
import { Text } from '@/components/Text';
import { Button, Card, PressableScale } from '@/components/ui';
import { activities } from '@/data/mock';
import { certificateRules } from '@/data/sample';
import { certificateStatus, useDemo } from '@/store/demo';
import { colors, radius } from '@/theme';

const stateTone = { 'Not eligible': 'muted', Eligible: 'info', Released: 'ok' } as const;
const ICON = { attendance: 'qr-code-outline', feedback: 'chatbubble-ellipses-outline', reentry: 'flag-outline', output: 'images-outline' } as const;
const FORM = { feedback: 'feedback', reentry: 'reentry', output: 'outputs' } as const;

/** One activity's requirements and certificate. Each requirement opens its form, or the attendance tab. */
export default function ActivityTodo() {
  const { agencyId, id } = useLocalSearchParams<{ agencyId: string; id: string }>();
  const activity = activities.find((a) => a.id === id);
  const brand = useBrand();
  const demo = useDemo();
  const { notify, toast } = useToast();
  const [viewing, setViewing] = useState(false);
  const forms = useSubmissionForms(activity ? [activity] : [], notify);

  if (!activity) return <Text style={styles.empty}>Activity not found.</Text>;

  const cert = certificateStatus(demo, activity);
  const done = cert.requirements.filter((r) => r.ok).length;
  const total = cert.requirements.length;
  const openActivity = (tab?: string) =>
    router.navigate({ pathname: '/org/[agencyId]/activity/[id]', params: { agencyId, id: activity.id, ...(tab ? { tab } : {}) } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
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
            const form = FORM[r.key as keyof typeof FORM];
            const go = !r.available ? undefined : form ? () => forms.open[form](activity.id) : () => openActivity('Attendance');
            return (
              <PressableScale
                key={r.key}
                scaleTo={0.98}
                accessibilityRole="button"
                disabled={!go}
                onPress={go}
                style={[styles.row, i > 0 && styles.border]}
              >
                <View style={[styles.icon, { backgroundColor: r.ok ? brand.primary : brand.soft }]}>
                  <Ionicons name={r.ok ? 'checkmark' : ICON[r.key as keyof typeof ICON]} size={18} color={r.ok ? '#fff' : brand.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.name}>{r.label}</Text>
                  <Text style={styles.meta}>{r.note}</Text>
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
              ? 'All requirements are met. Your certificate is ready.'
              : cert.state === 'Eligible'
                ? 'All requirements are met. The agency will release your certificate.'
                : certificateRules.release === 'Automatic'
                  ? 'Released automatically once every requirement is done.'
                  : 'The agency releases it after every requirement is done.'}
          </Text>
          {cert.state === 'Released' && <Button label="View certificate" onPress={() => setViewing(true)} />}
        </Card>
      </ScrollView>

      <CertificateView
        activity={viewing ? activity : null}
        onClose={() => setViewing(false)}
        onDownload={() => {
          setViewing(false);
          notify('Certificate saved to your device (sample)');
        }}
      />
      {forms.node}
      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { textAlign: 'center', color: colors.muted, marginTop: 32 },
  kicker: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, lineHeight: 24 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { fontSize: 12, color: colors.muted },
  link: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, fontWeight: '600', color: colors.text },
});
