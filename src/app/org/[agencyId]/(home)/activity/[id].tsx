import { Ionicons } from '@expo/vector-icons';
import { CalendarDays, Clock, Ellipsis, MapPin, Users } from 'lucide-react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { AttendanceTab, GoTo, MaterialsTab, OverviewTab, SessionFocus, SessionsTab, SubmissionsTab, TabName, UpdatesTab } from '@/components/ActivityTabs';
import { AuthField } from '@/components/auth';
import { useBrand } from '@/components/Brand';
import { BottomSheet } from '@/components/bits';
import { HeroArt } from '@/components/HeroArt';
import { CertificateTarget, CertificateView } from '@/components/CertificateView';
import { useSubmissionForms } from '@/components/forms';
import { useToast } from '@/components/sheets';
import { Button, PressableScale } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { afterActivityChange, paths, reload, useResource } from '@/lib/resource';
import type { ActivityDetail, ChatGroup } from '@/lib/types';
import { colors, shadowTop } from '@/theme';

const TABS: TabName[] = ['Overview', 'Sessions', 'Materials', 'Attendance', 'Submissions', 'Updates'];

/** Activity workspace: everything about one activity, and the participant's own records in it. */
export default function ActivityWorkspace() {
  const { id, agencyId, tab: startTab } = useLocalSearchParams<{ id: string; agencyId: string; tab?: string }>();
  const res = useResource<ActivityDetail>(paths.activity(id));
  const detail = res.data;
  const activity = detail?.activity;
  const chats = useResource<{ groups: ChatGroup[] }>(detail?.registered ? paths.messaging(agencyId) : null);
  const unread = (chats.data?.groups ?? []).filter((g) => String(g.activityId) === id).reduce((n, g) => n + g.unread, 0);
  const brand = useBrand();
  // `tab` lets another screen land here on one tab (the scanner opens Submissions after a check-out).
  const [tab, setTab] = useState<TabName>(TABS.find((t) => t === startTab) ?? 'Overview');
  const [seenTab, setSeenTab] = useState(startTab);
  if (startTab !== seenTab) {
    // this screen was already open when another one sent us here
    setSeenTab(startTab);
    setTab(TABS.find((t) => t === startTab) ?? tab);
  }
  const [focus, setFocus] = useState<SessionFocus | null>(null);
  const [materialsFor, setMaterialsFor] = useState('');
  const [options, setOptions] = useState(false);
  const [certificate, setCertificate] = useState<CertificateTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const { notify, toast } = useToast();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const forms = useSubmissionForms(notify);
  const goTo: GoTo = (next, opts) => {
    setTab(next);
    setFocus(opts?.session ?? null);
    setMaterialsFor(opts?.materials ?? '');
  };

  if (!detail || !activity) {
    if (res.loading) return <ActivityIndicator color={brand.primary} style={{ marginTop: 64 }} />;
    return (
      <View style={{ padding: 24, gap: 12 }}>
        <Text style={styles.empty}>{res.error ?? 'Activity not found.'}</Text>
        <Button label="Try again" variant="soft" onPress={res.refresh} />
      </View>
    );
  }

  const registered = detail.registered;
  const cert = detail.certificate;
  const time = detail.overview.schedule.time;
  const showCertificate = () => cert?.info && setCertificate({ activity, info: cert.info });
  const closeRegister = () => {
    setRegisterOpen(false);
    setCode('');
    setCodeError(undefined);
  };
  const register = async () => {
    if (busy) return;
    if (!code.trim()) return setCodeError('Enter the activity code from the organization.');
    setBusy(true);
    try {
      await api.post('/api/mobile/activities/register', { code: code.trim().toUpperCase(), activityId: activity.id });
      notify(`You are registered for ${activity.title}`);
      closeRegister();
      await reload(paths.activity(activity.id));
      afterActivityChange(agencyId);
    } catch (e) {
      setCodeError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const showScan = tab === 'Attendance' && registered && activity.status !== 'Completed';

  const openChat = () => router.push({ pathname: '/messages/[agencyId]', params: { agencyId: detail.agency.id, activity: activity.id } });

  // The one thing to do next, chosen from where the participant stands with this activity
  const primary: { label: string; run: () => void } | null = !registered
    ? activity.status === 'Completed'
      ? null
      : activity.full
        ? null
        : { label: 'Register with activity code', run: () => setRegisterOpen(true) }
    : activity.status === 'Ongoing'
      ? { label: 'Scan QR to check in', run: () => router.push({ pathname: '/scanner', params: { activityId: activity.id } }) }
      : activity.status === 'Completed'
        ? cert?.state === 'Released'
          ? { label: 'View my certificate', run: showCertificate }
          : { label: 'See what you still need', run: () => goTo('Submissions') }
        : { label: 'View the schedule', run: () => goTo('Sessions') };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          headerRight: registered
            ? () => (
                <PressableScale accessibilityRole="button" accessibilityLabel={unread ? `Activity chat, ${unread} unread` : 'Activity chat'} onPress={openChat} style={styles.chatBtn}>
                  <Ionicons name="chatbubbles-outline" size={23} color={brand.dark} />
                  {unread > 0 && (
                    <View style={[styles.chatCount, { backgroundColor: colors.danger }]}>
                      <Text style={styles.chatCountText}>{unread > 9 ? '9+' : unread}</Text>
                    </View>
                  )}
                </PressableScale>
              )
            : undefined,
        }}
      />
      <ScrollView
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: showScan ? 100 : 28 }}
        refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refresh} tintColor={brand.primary} />}
      >
        {/* 1. Where you stand with this activity, and the one thing to do next */}
        <View>
          <HeroArt height={176} variant="activity">
            <View style={styles.heroBar}>
              <View style={styles.badges}>
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{activity.status}</Text>
                </View>
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{registered ? 'Registered' : 'Not registered'}</Text>
                </View>
              </View>
              <View style={styles.heroRight}>
                <PressableScale accessibilityRole="button" accessibilityLabel="Activity options" onPress={() => setOptions(true)} style={styles.heroBtn}>
                  <Ellipsis size={20} color="#fff" />
                </PressableScale>
              </View>
            </View>
          </HeroArt>

          {/* White, edge to edge, with only its top corners rounded: it rises over the band instead of floating as a card */}
          <View style={styles.sheet}>
            <View style={{ gap: 4 }}>
              <Text style={styles.sub}>{activity.category}</Text>
              <Text style={[styles.title, { color: brand.dark }]} accessibilityRole="header">
                {activity.title}
              </Text>
            </View>

            <View style={styles.facts}>
              {[
                [CalendarDays, activity.dates],
                [Clock, time],
                [MapPin, activity.venue],
                [Users, activity.capacity ? `${activity.capacity.taken} of ${activity.capacity.max} slots taken${activity.full ? ' · Full' : ''}` : 'Open to registered participants'],
              ].map(([Icon, text], i) => {
                const I = Icon as typeof CalendarDays;
                return (
                  <View key={i} style={styles.factRow}>
                    <I size={16} color={brand.primary} />
                    <Text style={styles.factText}>{text as string}</Text>
                  </View>
                );
              })}
            </View>

            {primary ? (
              <Button label={primary.label} size="lg" onPress={primary.run} />
            ) : (
              <Text style={styles.stickyText}>{activity.status === 'Completed' ? 'This activity has ended.' : 'Registration is full. Ask the organization about the next run.'}</Text>
            )}
          </View>
        </View>

        {/* 2. Tabs (they stay at the top while you scroll) */}
        <View style={styles.tabsBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
            {TABS.map((t) => (
              <PressableScale key={t} scaleTo={0.96} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => goTo(t)} style={styles.tab}>
                <Text style={[styles.tabText, tab === t && { color: brand.primary, fontWeight: '700' }]}>{t}</Text>
                <View style={[styles.tabLine, tab === t && { backgroundColor: brand.primary }]} />
              </PressableScale>
            ))}
          </ScrollView>
        </View>

        {/* 3. The chosen tab */}
        <View style={styles.content}>
          {tab === 'Overview' && <OverviewTab detail={detail} goTo={goTo} notify={notify} />}
          {tab === 'Sessions' && <SessionsTab detail={detail} focus={focus} onFocus={setFocus} goTo={goTo} notify={notify} />}
          {tab === 'Materials' && <MaterialsTab key={materialsFor} detail={detail} notify={notify} session={materialsFor} />}
          {tab === 'Attendance' && <AttendanceTab detail={detail} />}
          {tab === 'Submissions' && <SubmissionsTab detail={detail} open={forms.open} onCertificate={showCertificate} />}
          {tab === 'Updates' && <UpdatesTab detail={detail} />}
        </View>
      </ScrollView>

      <BottomSheet visible={registerOpen} onClose={closeRegister} title="Register" subtitle={activity.title}>
        <View style={{ gap: 16 }}>
          <AuthField label="Activity code" value={code} onChangeText={(v) => { setCode(v); setCodeError(undefined); }} error={codeError} placeholder="e.g. PRRI-BW01" autoCapitalize="characters" autoCorrect={false} returnKeyType="done" onSubmitEditing={register} />
          <Button label={busy ? 'Registering…' : 'Register'} size="lg" disabled={busy} onPress={register} />
        </View>
      </BottomSheet>

      {showScan && (
        <View style={styles.sticky}>
          <Button label="Scan QR Code" onPress={() => router.navigate({ pathname: '/org/[agencyId]/checkin', params: { agencyId } })} />
        </View>
      )}

      <BottomSheet visible={options} onClose={() => setOptions(false)} title="Activity options">
        <PressableScale
          scaleTo={0.98}
          style={styles.opt}
          onPress={async () => {
            setOptions(false);
            try {
              await Share.share({ message: `${activity.title}\n${activity.dates} · ${activity.venue}\n${detail.agency.name} on UniFyle` });
            } catch {
              notify('Could not open sharing');
            }
          }}
        >
          <View style={[styles.optIcon, { backgroundColor: brand.soft }]}>
            <Ionicons name="share-outline" size={20} color={brand.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.optTitle}>Share this activity</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </PressableScale>
        <PressableScale
          scaleTo={0.98}
          style={styles.opt}
          onPress={() => {
            setOptions(false);
            openChat();
          }}
        >
          <View style={[styles.optIcon, { backgroundColor: brand.soft }]}>
            <Ionicons name="chatbubbles-outline" size={20} color={brand.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.optTitle}>Open the activity chat</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </PressableScale>
      </BottomSheet>

      <CertificateView target={certificate} onClose={() => setCertificate(null)} notify={notify} />
      {forms.node}
      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  chatBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chatCount: { position: 'absolute', top: 4, right: 2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  chatCountText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  heroRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 26, fontWeight: '700', lineHeight: 32, color: colors.text, letterSpacing: -0.3 },
  meta: { fontSize: 12, color: colors.muted },
  venue: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroBar: { position: 'absolute', top: 14, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  tag: { minHeight: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  tagText: { fontSize: 13, fontWeight: '600', color: '#fff' },
  sheet: { backgroundColor: '#fff', marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 20, gap: 18 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 },
  sub: { fontSize: 13, fontWeight: '500', color: colors.muted },
  facts: { gap: 10 },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  factText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.text },
  tabsBar: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border },
  tabs: { paddingHorizontal: 12, gap: 6 },
  tab: { paddingHorizontal: 10, paddingTop: 14, minHeight: 50, alignItems: 'center' },
  tabText: { fontSize: 16, fontWeight: '500', color: colors.muted, paddingBottom: 10 },
  tabLine: { height: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 14 },
  sheetText: { fontSize: 15, lineHeight: 22, color: colors.muted },
  sticky: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 14, gap: 6, backgroundColor: '#fff', ...shadowTop },
  stickyText: { fontSize: 12, color: colors.muted, textAlign: 'center' },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  optIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  optTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  detailValue: { fontSize: 14, fontWeight: '600', color: colors.text, flexShrink: 1, textAlign: 'right' },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 32 },
});
