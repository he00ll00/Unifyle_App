import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useBrand } from '@/components/Brand';
import { BottomSheet, DateBlock, StatusPill } from '@/components/bits';
import { useToast } from '@/components/sheets';
import { Text, TextInput } from '@/components/Text';
import { Button, Card, PressableScale } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { afterActivityChange, paths, reload, useResource } from '@/lib/resource';
import { ActivityDetail, AgencyPage, dateParts } from '@/lib/types';
import { useStore } from '@/store/AppStore';
import { colors, radius } from '@/theme';

const attTone = { 'Checked in': 'ok', 'Checked out': 'ok', 'Pending sync': 'warn', 'Not checked in': 'muted', 'Not yet open': 'muted' } as const;

/** QR check-in: pick the activity, scan the session's QR (or type its code), and see today's check points. */
export default function CheckIn() {
  const { agencyId } = useLocalSearchParams<{ agencyId: string }>();
  const { agencies, checkIn, pendingCheckIns, syncNotice, clearSyncNotice } = useStore();
  const agency = agencies.find((a) => a.id === agencyId);
  const brand = useBrand();
  const { notify, toast } = useToast();
  const page = useResource<AgencyPage>(paths.agency(agencyId));
  const mine = (page.data?.activities ?? []).filter((a) => a.registered && a.status !== 'Completed').sort((a, b) => (a.status === b.status ? a.start.localeCompare(b.start) : a.status === 'Ongoing' ? -1 : 1));
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = mine.find((a) => a.id === picked) ?? mine[0];
  const detail = useResource<ActivityDetail>(chosen ? paths.activity(chosen.id) : null);
  const today = detail.data?.attendance?.days.find((d) => d.today);
  const openSessions = (detail.data?.days ?? []).flatMap((d) => d.sessions).filter((x) => x.checkInOpen);

  const [picking, setPicking] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Registers for an upcoming activity with its own code (activity.join_code).
  const joinActivity = async () => {
    if (joining || !joinCode.trim()) return;
    setJoining(true);
    try {
      const res = await api.post<{ activity: { id: string; title: string } }>('/api/mobile/activities/register', { code: joinCode.trim().toUpperCase() });
      if (res.activity) setPicked(res.activity.id);
      notify(`You are registered for ${res.activity?.title ?? 'the activity'}`);
      setJoinCode('');
      setJoinError(null);
      setPicking(false);
      reload(paths.agency(agencyId));
      afterActivityChange(agencyId);
    } catch (e) {
      setJoinError(errorText(e));
    } finally {
      setJoining(false);
    }
  };

  // Checks in with the session's short code, for when the QR can't be scanned.
  const sendCode = async () => {
    if (sending || !code.trim()) return;
    setSending(true);
    setCodeError(null);
    try {
      const res = await checkIn({ code: code.trim().toUpperCase() });
      notify(res.message, 4000);
      setCode('');
      if (chosen) reload(paths.activity(chosen.id));
    } catch (e) {
      setCodeError(errorText(e));
    } finally {
      setSending(false);
    }
  };

  return (
    // The toast sits outside the ScrollView so it shows at the bottom of the screen, not below the content.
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
            <PressableScale accessibilityRole="button" scaleTo={0.94} onPress={() => setPicking(true)} hitSlop={8}>
              <Text style={[styles.change, { color: brand.primary }]}>{mine.length ? 'Change' : 'Join one'}</Text>
            </PressableScale>
          </View>
          {page.loading ? (
            <ActivityIndicator color={brand.primary} />
          ) : (
            <>
              <Text style={[styles.title, { color: brand.dark }]}>{chosen?.title ?? 'No current activity'}</Text>
              <Text style={styles.meta}>{chosen ? chosen.progress : 'Register for an activity to check in to its sessions.'}</Text>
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

        <Card style={{ gap: 10 }}>
          <Text style={[styles.h, { color: brand.dark }]}>Can’t scan? Type the session code</Text>
          <TextInput
            value={code}
            onChangeText={(v) => {
              setCode(v);
              setCodeError(null);
            }}
            placeholder="e.g. RUB-1021"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={sendCode}
            style={[styles.codeInput, codeError ? { borderColor: colors.danger } : null]}
          />
          {codeError && <Text style={[styles.meta, { color: colors.danger }]}>{codeError}</Text>}
          <Button label={sending ? 'Sending…' : 'Check in with code'} variant="soft" disabled={!code.trim() || sending} onPress={sendCode} />
        </Card>

        {chosen && (
          <>
            <Text style={[styles.h, { marginTop: 4, color: brand.dark }]}>Today’s attendance</Text>
            <Card>
              {detail.loading ? (
                <ActivityIndicator color={brand.primary} />
              ) : today ? (
                today.rows.map((r, i) => (
                  <View key={r.key} style={[styles.row, i > 0 && styles.rowBorder]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.period}>{r.name}</Text>
                      <Text style={styles.meta}>{r.note}</Text>
                    </View>
                    <StatusPill label={r.status} tone={attTone[r.status]} />
                  </View>
                ))
              ) : (
                <Text style={styles.meta}>{chosen.status === 'Upcoming' ? `This activity starts ${chosen.dates.split(/[–,]/)[0].trim()}.` : 'No sessions today.'}</Text>
              )}
            </Card>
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
          <Text style={[styles.h, { color: brand.dark }]}>Join with an activity code</Text>
          <TextInput
            value={joinCode}
            onChangeText={(v) => {
              setJoinCode(v);
              setJoinError(null);
            }}
            placeholder="e.g. PRRI-BW01"
            placeholderTextColor={colors.muted}
            autoCapitalize="characters"
            autoCorrect={false}
            onSubmitEditing={joinActivity}
            style={[styles.codeInput, joinError ? { borderColor: colors.danger } : null]}
          />
          {joinError && <Text style={[styles.meta, { color: colors.danger }]}>{joinError}</Text>}
          <Button label={joining ? 'Joining…' : 'Join activity'} variant="soft" disabled={!joinCode.trim() || joining} onPress={joinActivity} />
        </BottomSheet>
      </ScrollView>
      {toast}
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
  row: { flexDirection: 'row', gap: 16, paddingVertical: 10, alignItems: 'center' },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  period: { fontSize: 12, fontWeight: '700', color: colors.text },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  codeInput: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 14, fontSize: 16, letterSpacing: 1, color: colors.text },
  choiceTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
});
