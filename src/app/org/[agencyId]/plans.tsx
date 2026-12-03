import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useBrand } from '@/components/Brand';
import { StatusPill } from '@/components/bits';
import { CertificateTarget, CertificateView } from '@/components/CertificateView';
import { FormOpener, SummaryRows, useSubmissionForms } from '@/components/forms';
import { useToast } from '@/components/sheets';
import { Text } from '@/components/Text';
import { Button, Card, PressableScale, Segmented } from '@/components/ui';
import { paths, useResource } from '@/lib/resource';
import type { SubmissionItem } from '@/lib/types';
import { colors, radius } from '@/theme';

const TABS = ['To-do', 'Certificates'] as const;

/** What the participant still has to send for each activity, and their certificates, in this organization. */
export default function Plans() {
  const { agencyId } = useLocalSearchParams<{ agencyId: string }>();
  const { notify, toast } = useToast();
  const brand = useBrand();
  const [tab, setTab] = useState<(typeof TABS)[number]>('To-do');
  const [viewing, setViewing] = useState<CertificateTarget | null>(null);
  const res = useResource<{ items: SubmissionItem[] }>(paths.submissions(agencyId));
  const items = res.data?.items ?? [];
  const forms = useSubmissionForms(notify);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refresh} tintColor={brand.primary} />}
      >
        <Segmented options={TABS} value={tab} onChange={setTab} />

        {res.loading && <ActivityIndicator color={brand.primary} style={{ marginTop: 24 }} />}
        {!res.loading && res.error && !res.data && (
          <View style={{ gap: 10 }}>
            <Text style={styles.empty}>{res.error}</Text>
            <Button label="Try again" variant="soft" onPress={res.refresh} />
          </View>
        )}
        {res.data && items.length === 0 && <Text style={styles.empty}>Register for an activity and your to-do list appears here.</Text>}

        {items.map((item) => {
          const a = item.activity;
          return (
            <View key={a.id} style={{ gap: 8 }}>
              <View>
                <Text style={[styles.kicker, { color: brand.primary }]}>
                  {a.category} · {a.dates}
                </Text>
                <Text style={[styles.title, { color: brand.dark }]}>{a.title}</Text>
              </View>

              {tab === 'To-do' ? (
                <Card style={{ paddingVertical: 4 }}>
                  <SummaryRows item={item} open={forms.open} />
                </Card>
              ) : (
                <CertCard
                  item={item}
                  open={forms.open}
                  onCertificate={() => item.certificate.info && setViewing({ activity: a, info: item.certificate.info })}
                  onView={() => router.navigate({ pathname: '/org/[agencyId]/activity/[id]', params: { agencyId, id: a.id } })}
                />
              )}
            </View>
          );
        })}
      </ScrollView>

      <CertificateView target={viewing} onClose={() => setViewing(null)} notify={notify} />
      {forms.node}
      {toast}
    </View>
  );
}

function Step({ label, ok, note, onPress }: { label: string; ok?: boolean; note?: string; onPress?: () => void }) {
  const brand = useBrand();
  return (
    <PressableScale scaleTo={0.98} disabled={!onPress} onPress={onPress} style={styles.step}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={ok ? brand.primary : colors.muted} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name}>{label}</Text>
        {note ? <Text style={styles.meta}>{note}</Text> : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.muted} /> : null}
    </PressableScale>
  );
}

const stateTone = { 'Not eligible': 'muted', Eligible: 'info', Released: 'ok' } as const;
const FORM_FOR: Record<string, 'feedback' | 'reentry' | 'outputs' | undefined> = { feedback: 'feedback', reentry: 'reentry', output: 'outputs' };

function CertCard({ item, open, onView, onCertificate }: { item: SubmissionItem; open: FormOpener; onView: () => void; onCertificate: () => void }) {
  const brand = useBrand();
  const cert = item.certificate;
  const started = item.activity.status !== 'Upcoming';

  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.certHead}>
        <Text style={[styles.name, { color: brand.dark }]}>Certificate</Text>
        <StatusPill label={cert.state} tone={stateTone[cert.state]} />
      </View>
      {cert.requirements.map((r) => {
        const form = FORM_FOR[r.key];
        return <Step key={r.key} label={r.label} ok={r.ok} note={r.note} onPress={started && form && cert.state !== 'Released' ? () => open[form](item.activity.id) : undefined} />;
      })}
      {cert.state === 'Released' && cert.info && <Text style={styles.meta}>Certificate no. {cert.info.number} · Released {cert.info.releasedOn}</Text>}
      {cert.state === 'Eligible' && cert.release === 'Manual' && <Text style={styles.meta}>You meet every requirement. The organization will release your certificate.</Text>}
      {!cert.over && cert.state !== 'Released' && <Text style={styles.meta}>Certificates are released after the last session.</Text>}
      {cert.state === 'Released' && <Button label="View certificate" onPress={onCertificate} />}
      <PressableScale accessibilityRole="button" onPress={onView} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
        <Text style={[styles.link, { color: brand.primary }]}>View activity</Text>
      </PressableScale>
    </Card>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 12, fontWeight: '600' },
  title: { fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 21 },
  name: { fontSize: 14, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  certHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  note: { borderRadius: radius.sm, padding: 10 },
  link: { fontSize: 14, fontWeight: '700' },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 32, lineHeight: 20 },
});
