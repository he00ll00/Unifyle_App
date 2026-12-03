import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { StatusPill } from '@/components/bits';
import { CertificateTarget, CertificateView } from '@/components/CertificateView';
import { useToast } from '@/components/sheets';
import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { paths, useResource } from '@/lib/resource';
import type { SubmissionItem } from '@/lib/types';
import { colors } from '@/theme';

/** Certificate progress for every activity the participant took part in, across organizations. */
export default function Certificates() {
  const { notify, toast } = useToast();
  const [viewing, setViewing] = useState<CertificateTarget | null>(null);
  const res = useResource<{ items: SubmissionItem[] }>(paths.submissions());
  // released first, then the rest; upcoming activities have nothing to show yet
  const list = (res.data?.items ?? [])
    .filter((i) => i.activity.status !== 'Upcoming')
    .sort((a, b) => Number(b.certificate.state === 'Released') - Number(a.certificate.state === 'Released'));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refresh} />}>
        {res.loading && <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />}
        {!res.loading && res.error && !res.data && <Text style={styles.empty}>{res.error}</Text>}
        {res.data && list.length === 0 && <Text style={styles.empty}>No certificates yet</Text>}
        {list.map(({ activity, agency, certificate: cert }) => {
          const released = cert.state === 'Released';
          return (
            <Card key={activity.id} style={{ gap: 10 }}>
              <View style={styles.head}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.agency}>{agency.short}</Text>
                  <Text style={styles.title}>{activity.title}</Text>
                </View>
                <StatusPill label={cert.state} tone={released ? 'ok' : cert.state === 'Eligible' ? 'info' : 'muted'} />
              </View>
              {released && cert.info ? (
                <>
                  <Text style={styles.meta}>Certificate no. {cert.info.number}</Text>
                  <Text style={styles.meta}>Released on {cert.info.releasedOn}</Text>
                  <Button label="View certificate" onPress={() => cert.info && setViewing({ activity, info: cert.info })} />
                </>
              ) : (
                cert.requirements.map((r) => (
                  <Text key={r.key} style={[styles.meta, r.ok && { color: colors.success }]}>
                    {r.ok ? '✓ ' : '• '}
                    {r.label}
                    {r.note ? ` · ${r.note}` : ''}
                  </Text>
                ))
              )}
            </Card>
          );
        })}
      </ScrollView>

      <CertificateView target={viewing} onClose={() => setViewing(null)} notify={notify} />
      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  agency: { fontSize: 12, fontWeight: '700', color: colors.primary },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  meta: { fontSize: 14, color: colors.muted },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 32 },
});
