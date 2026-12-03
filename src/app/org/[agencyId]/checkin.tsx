import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useBrand } from '@/components/Brand';
import { AttendanceChip, BottomSheet, DateBlock } from '@/components/bits';
import { Text } from '@/components/Text';
import { Button, Card, PressableScale } from '@/components/ui';
import { periodsOf } from '@/lib/attendance';
import { paths, useResource } from '@/lib/resource';
import { ActivityDetail, AgencyPage, dateParts } from '@/lib/types';
import { useStore } from '@/store/AppStore';
import { colors, radius } from '@/theme';

/** QR check-in: pick the activity, scan the session's QR, and see today's check points. */
export default function CheckIn() {
  const { agencyId } = useLocalSearchParams<{ agencyId: string }>();
  const { agencies, pendingCheckIns, syncNotice, clearSyncNotice } = useStore();
  const agency = agencies.find((a) => a.id === agencyId);
  const brand = useBrand();
  const page = useResource<AgencyPage>(paths.agency(agencyId));
  const mine = (page.data?.activities ?? []).filter((a) => a.registered && a.status !== 'Completed').sort((a, b) => (a.status === b.status ? a.start.localeCompare(b.start) : a.status === 'Ongoing' ? -1 : 1));
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = mine.find((a) => a.id === picked) ?? mine[0];
  const detail = useResource<ActivityDetail>(chosen ? paths.activity(chosen.id) : null);
  const today = detail.data?.attendance?.days.find((d) => d.today);
  const periods = detail.data && today ? periodsOf(detail.data, today.n) : [];
  const openSessions = (detail.data?.days ?? []).flatMap((d) => d.sessions).filter((x) => x.checkInOpen);

  const [picking, setPicking] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
        style={{ backgroundColor: colors.bg }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={page.refreshing || detail.refreshing}
            onRefresh={() => {
              page.refresh();
              detail.refresh();
            }}
            tintColor={brand.primary}
          />
        }
      >
        {syncNotice && (
          <Card style={styles.notice}>
            <Ionicons name="alert-circle-outline" size={20} color={colors.danger} />
            <Text style={[styles.meta, { flex: 1, color: colors.text }]}>{syncNotice}</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Dismiss" onPress={clearSyncNotice} hitSlop={8}>
              <Ionicons name="close" size={18} color={colors.muted} />
            </PressableScale>
          </Card>
        )}
        {pendingCheckIns > 0 && (
          <Card style={styles.notice}>
            <Ionicons name="cloud-upload-outline" size={20} color={colors.warn} />
            <Text style={[styles.meta, { flex: 1, color: colors.text }]}>
              {pendingCheckIns} check-in{pendingCheckIns === 1 ? '' : 's'} saved on this phone. {pendingCheckIns === 1 ? 'It' : 'They'} will be sent when you are back online.
            </Text>
          </Card>
        )}

        <Card style={{ gap: 4 }}>
          <View style={styles.between}>
            <Text style={[styles.kicker, { color: brand.primary }]}>{agency ? `${agency.short} · ` : ''}Registered activity</Text>
            {mine.length > 0 && (
              <PressableScale accessibilityRole="button" scaleTo={0.94} onPress={() => setPicking(true)} hitSlop={8}>
                <Text style={[styles.change, { color: brand.primary }]}>Change</Text>
              </PressableScale>
            )}
          </View>
          {page.loading ? (
            <ActivityIndicator color={brand.primary} />
          ) : (
            <>
              <Text style={[styles.title, { color: brand.dark }]}>{chosen?.title ?? 'No current activity'}</Text>
              <Text style={styles.meta}>{chosen ? chosen.progress : 'Register for an activity from the organization page to check in to its sessions.'}</Text>
            </>
          )}
        </Card>

        <View style={[styles.scanBox, { backgroundColor: brand.soft }]}>
          <View style={styles.frame}>
            <Ionicons name="scan-outline" size={84} color={brand.primary} />
            <Ionicons name="camera-outline" size={30} color={brand.primary} style={styles.camera} />
          </View>
          {openSessions.length > 0 && (
            <Text style={[styles.meta, { textAlign: 'center', color: brand.dark }]}>
              Check-in is open for {openSessions.map((x) => x.title).join(', ')}
            </Text>
          )}
          <Button label="Open scanner" onPress={() => router.push({ pathname: '/scanner', params: chosen ? { activityId: chosen.id } : {} })} style={{ alignSelf: 'stretch' }} />
        </View>

        <Text style={[styles.meta, { textAlign: 'center' }]}>QR not working? Ask the organizer to record your attendance.</Text>

        {chosen && (
          <>
            <Text style={[styles.h, { marginTop: 4, color: brand.dark }]}>Today’s sessions</Text>
            {periods.length === 0 && (
              <Card>
                {detail.loading ? (
                  <ActivityIndicator color={brand.primary} />
                ) : (
                  <Text style={styles.meta}>{chosen.status === 'Upcoming' ? `This activity starts ${chosen.dates.split(/[–,]/)[0].trim()}.` : 'No sessions today.'}</Text>
                )}
              </Card>
            )}
            {/* Morning and afternoon apart, and each shows both scans, even the one still to come. */}
            {periods.map((p) => (
              <View key={p.period} style={{ gap: 8 }}>
                <Text style={styles.periodLabel}>{p.label}</Text>
                <Card style={{ gap: 8 }}>
                  <View style={styles.row}>
                    <View style={{ flex: 1, gap: 6 }}>
                      {p.sessions.map((x) => (
                        <View key={x.id}>
                          <Text style={styles.name}>{x.title}</Text>
                          <Text style={styles.meta}>{x.range}</Text>
                        </View>
                      ))}
                    </View>
                    <AttendanceChip status={p.status} />
                  </View>
                  <View style={styles.row}>
                    <Scan label="CHECK-IN" time={p.checkIn} />
                    <Scan label="CHECK-OUT" time={p.checkOut} />
                  </View>
                </Card>
              </View>
            ))}
          </>
        )}

        <BottomSheet visible={picking} onClose={() => setPicking(false)} title="Choose activity">
          {mine.map((a) => {
            const date = dateParts(a);
            return (
              <PressableScale
                key={a.id}
                scaleTo={0.98}
                style={[styles.choice, chosen?.id === a.id && { borderColor: brand.primary, backgroundColor: brand.soft }]}
                onPress={() => {
                  setPicked(a.id);
                  setPicking(false);
                }}
              >
                <DateBlock month={date.month} day={date.day} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.choiceTitle}>{a.title}</Text>
                  <Text style={styles.meta}>{a.progress}</Text>
                </View>
                {chosen?.id === a.id && <Ionicons name="checkmark-circle" size={20} color={brand.primary} />}
              </PressableScale>
            );
          })}
          <Text style={[styles.meta, { textAlign: 'center' }]}>Only registered activities are listed. Register from the organization page.</Text>
        </BottomSheet>
      </ScrollView>
    </View>
  );
}

/** One of the two scans: its time, or that it has not been made. */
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
  meta: { fontSize: 12, color: colors.muted, flexShrink: 1, lineHeight: 17 },
  h: { fontSize: 14, fontWeight: '600', color: colors.text },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  scanBox: { borderRadius: radius.md, padding: 20, alignItems: 'center', gap: 14 },
  frame: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  camera: { position: 'absolute' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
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
