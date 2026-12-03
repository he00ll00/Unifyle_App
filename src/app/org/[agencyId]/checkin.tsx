import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useBrand } from '@/components/Brand';
import { AttendanceChip, BottomSheet, DateBlock } from '@/components/bits';
import { Button, Card, PressableScale } from '@/components/ui';
import { activitiesOf, agencies as sampleAgencies, dateParts, isRegistered } from '@/data/mock';
import { attendanceOf, useDemo } from '@/store/demo';
import { useStore } from '@/store/AppStore';
import { colors, radius } from '@/theme';

/** QR check-in: front end only, with example info from the design. */
export default function CheckIn() {
  const { agencyId } = useLocalSearchParams<{ agencyId: string }>();
  const { agencies } = useStore();
  const agency = agencies.find((a) => a.id === agencyId) ?? sampleAgencies[0];
  const brand = useBrand();
  const demo = useDemo();
  const list = activitiesOf(agency.id).filter((a) => a.status !== 'Completed');
  const [chosen, setChosen] = useState(list.find((a) => a.status === 'Ongoing')?.id ?? list[0]?.id);
  const [picking, setPicking] = useState(false);
  const activity = list.find((a) => a.id === chosen);
  const today = activity ? attendanceOf(demo, activity).find((d) => d.today) : undefined;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} style={{ backgroundColor: colors.bg }}>
      <Card style={{ gap: 4 }}>
        <View style={styles.between}>
          <Text style={[styles.kicker, { color: brand.primary }]}>{agency.short} · REGISTERED ACTIVITY</Text>
          <PressableScale accessibilityRole="button" scaleTo={0.94} onPress={() => setPicking(true)} hitSlop={8}>
            <Text style={[styles.change, { color: brand.primary }]}>Change</Text>
          </PressableScale>
        </View>
        <Text style={styles.title}>{activity?.title ?? 'Choose an activity'}</Text>
        <Text style={styles.meta}>June 18, 2025 · Day 2 · {activity && isRegistered(activity, demo.joined) ? 'Registered' : 'Not registered'}</Text>
      </Card>

      <View style={[styles.scanBox, { backgroundColor: brand.soft }]}>
        <View style={styles.frame}>
          <Ionicons name="scan-outline" size={84} color={brand.primary} />
          <Ionicons name="camera-outline" size={30} color={brand.primary} style={styles.camera} />
        </View>
        <Text style={styles.scanText}>Scan the session’s check-in or check-out QR code</Text>
        <Button label="Open scanner" onPress={() => router.push('/scanner')} style={{ alignSelf: 'stretch' }} />
      </View>

      <Card style={{ gap: 2 }}>
        <Text style={styles.h}>Before check in</Text>
        <Text style={styles.meta}>Offline scans use saved details; validation syncs later.</Text>
      </Card>

      <Text style={[styles.h, { marginTop: 4 }]}>Today’s sessions</Text>
      {(today?.rows ?? []).length === 0 && (
        <Card>
          <Text style={styles.meta}>No sessions today.</Text>
        </Card>
      )}
      {/* Morning and afternoon apart, and every session shows both scans, even the one still to come. */}
      {(['AM', 'PM'] as const).map((period) => {
        const rows = (today?.rows ?? []).filter((r) => r.session.period === period);
        if (rows.length === 0) return null;
        return (
          <View key={period} style={{ gap: 8 }}>
            <Text style={styles.periodLabel}>{period === 'AM' ? 'Morning (AM)' : 'Afternoon (PM)'}</Text>
            <Card>
              {rows.map((r, i) => (
                <View key={r.session.id} style={[styles.session, i > 0 && styles.rowBorder]}>
                  <View style={styles.row}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.name}>{r.session.title}</Text>
                      <Text style={styles.meta}>{r.session.range}</Text>
                    </View>
                    <AttendanceChip status={r.record.status} />
                  </View>
                  <View style={styles.row}>
                    <Scan label="CHECK-IN" time={r.record.checkIn} />
                    <Scan label="CHECK-OUT" time={r.record.checkOut} />
                  </View>
                  {!r.record.synced && <Text style={[styles.meta, { color: colors.warn }]}>Saved on this device, not synced yet</Text>}
                </View>
              ))}
            </Card>
          </View>
        );
      })}

      <BottomSheet
        visible={picking}
        onClose={() => setPicking(false)}
        title="Choose activity"
        subtitle={`Active and upcoming ${agency.short} activities only.`}
      >
        {list.map((a) => {
          const date = dateParts(a);
          const registered = isRegistered(a, demo.joined);
          return (
            <PressableScale
              key={a.id}
              scaleTo={0.98}
              style={[styles.choice, chosen === a.id && { borderColor: brand.primary, backgroundColor: brand.soft }]}
              onPress={() => {
                setChosen(a.id);
                setPicking(false);
              }}
            >
              <DateBlock month={date.month} day={date.day} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.choiceTitle}>{a.title}</Text>
                <Text style={styles.meta}>
                  {registered ? (a.status === 'Ongoing' ? 'Day 2 of 3 · Registered' : 'Registered') : 'Upcoming · Not registered'}
                </Text>
              </View>
              {chosen === a.id && <Ionicons name="checkmark-circle" size={20} color={brand.primary} />}
            </PressableScale>
          );
        })}
        <Text style={[styles.meta, { textAlign: 'center' }]}>Only registered activities are available for check-in. Register from the agency page.</Text>
      </BottomSheet>
    </ScrollView>
  );
}

/** One of a session's two scans: its time, or that it has not been made. */
function Scan({ label, time }: { label: string; time?: string }) {
  return (
    <View style={styles.scan}>
      <Text style={styles.scanLabel}>{label}</Text>
      <Text style={[styles.scanTime, !time && { color: colors.muted, fontWeight: '400' }]}>{time ?? 'Not yet'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontSize: 10, fontWeight: '700' },
  change: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12, color: colors.muted, flexShrink: 1 },
  h: { fontSize: 14, fontWeight: '600', color: colors.text },
  scanBox: { borderRadius: radius.md, padding: 20, alignItems: 'center', gap: 14 },
  frame: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  camera: { position: 'absolute' },
  scanText: { fontSize: 14, fontWeight: '600', color: colors.text },
  session: { gap: 8, paddingVertical: 10 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  periodLabel: { fontSize: 12, fontWeight: '700', color: colors.muted },
  name: { fontSize: 13, fontWeight: '700', color: colors.text },
  scan: { flex: 1, gap: 2, padding: 8, borderRadius: radius.sm, backgroundColor: colors.bg },
  scanLabel: { fontSize: 10, fontWeight: '700', color: colors.muted, letterSpacing: 0.4 },
  scanTime: { fontSize: 13, fontWeight: '700', color: colors.text },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  choiceTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
});
