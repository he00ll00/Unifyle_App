import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBrand } from '@/components/Brand';
import { AttendanceChip, BottomSheet, StatusPill } from '@/components/bits';
import type { FormOpener } from '@/components/forms';
import { Text, TextInput } from '@/components/Text';
import { Button, Card, Chip, PressableScale } from '@/components/ui';
import { errorText } from '@/lib/api';
import { PeriodAttendance, periodsOf } from '@/lib/attendance';
import { openFile, removeOffline, saveOffline, useOffline } from '@/lib/files';
import type { ActivityDetail, FileRef, Material } from '@/lib/types';
import { useStore } from '@/store/AppStore';
import { colors, radius, shadow } from '@/theme';

export type TabName = 'Overview' | 'Sessions' | 'Materials' | 'Attendance' | 'Submissions' | 'Updates';
/** The session a participant is looking at: its details, or the schedule with that session highlighted. */
export type SessionFocus = { id: string; view: 'detail' | 'schedule' };
/** Switch to another tab, optionally landing on a session or on one session's materials. */
export type GoTo = (tab: TabName, opts?: { session?: SessionFocus; materials?: string }) => void;
type Notify = (message: string) => void;

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const Section = ({ title, icon, right, note, children }: { title: string; icon?: IconName; right?: React.ReactNode; note?: string; children: React.ReactNode }) => {
  const brand = useBrand();
  return (
    <Card style={{ gap: 12 }}>
      <View style={s.sectionHead}>
        {icon ? (
          <View style={[s.sectionIcon, { backgroundColor: brand.soft }]}>
            <Ionicons name={icon} size={18} color={brand.primary} />
          </View>
        ) : null}
        <Text style={[s.h, { flex: 1, color: brand.dark }]} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </View>
      {note ? <Text style={s.meta}>{note}</Text> : null}
      {children}
    </Card>
  );
};

const Bullets = ({ items }: { items: string[] }) => {
  const brand = useBrand();
  return (
    <View style={{ gap: 6 }}>
      {items.map((t, i) => (
        <View key={`${i}-${t}`} style={s.bulletRow}>
          <View style={[s.dot, { backgroundColor: brand.primary }]} />
          <Text style={[s.body, { flex: 1 }]}>{t}</Text>
        </View>
      ))}
    </View>
  );
};

/** Opens a material: links in the browser, files in the phone's viewer. */
async function openMaterial(m: Material, notify: Notify) {
  try {
    if (m.link) await Linking.openURL(m.link);
    else if (m.url) await openFile(m as FileRef);
    else notify('This material has no file yet.');
  } catch (e) {
    notify(errorText(e));
  }
}

/* ------------------------------ Overview ------------------------------ */

export function OverviewTab({ detail, goTo, notify }: { detail: ActivityDetail; goTo: GoTo; notify: Notify }) {
  const brand = useBrand();
  const { overview, next, info, activity } = detail;
  const p = overview.progress;
  const [more, setMore] = useState(false);
  const filled = (list: [string, string][]) => list.filter(([, v]) => !!v);
  const summary = filled([['Activity lead', overview.lead], ['Topics', overview.topics]]);
  const facts = filled([
    ['Activity type', activity.category],
    ['Funding source', overview.funding],
    ['Target participants', `${activity.capacity ? `${activity.capacity.max} ` : ''}${overview.audience}`.trim()],
    ['Documentation', overview.documentation],
  ]);
  const about = overview.about || 'The organization has not added a description yet.';
  const flowFile = overview.programFlow?.file;
  const flow = flowFile ? detail.materials.flatMap((g) => g.items).find((m) => m.fileName === flowFile || m.title === flowFile.replace(/\.[a-z0-9]+$/i, '')) : undefined;

  return (
    <View style={{ gap: 12 }}>
      {/* Opens the session's details, where its materials and schedule are. */}
      {next && (
        <PressableScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`Next session: ${next.title}`} onPress={() => goTo('Sessions', { session: { id: next.id, view: 'detail' } })}>
          {/* A solid brand-colour card with white text, so it stands apart from the white cards below. */}
          <Card style={{ gap: 4, backgroundColor: brand.primary }}>
            <View style={s.between}>
              <Text style={[s.kicker, { color: 'rgba(255,255,255,0.85)' }]}>{next.status === 'In progress' ? 'Happening now' : 'Up next'}</Text>
              <Ionicons name="chevron-forward" size={16} color="#fff" />
            </View>
            <Text style={[s.h, { color: '#fff' }]}>{next.title}</Text>
            <Text style={[s.meta, { color: '#fff' }]}>
              {next.date} · {next.range}
            </Text>
            {next.venue ? <Text style={[s.meta, { color: '#fff' }]}>{next.venue}</Text> : null}
            {next.speaker ? <Text style={[s.meta, { color: '#fff', fontWeight: '700' }]}>{next.speaker}</Text> : null}
          </Card>
        </PressableScale>
      )}

      {/* One card: the progress bar and what has been completed so far. */}
      <Card style={{ gap: 8 }}>
        <View style={s.between}>
          <Text style={[s.h, { color: brand.dark }]}>Activity progress</Text>
          <Text style={[s.h, { color: brand.primary }]}>
            {p.day} · {p.pct}%
          </Text>
        </View>
        <View style={[s.track, { backgroundColor: brand.soft }]}>
          <View style={[s.fill, { width: `${p.pct}%`, backgroundColor: brand.primary }]} />
        </View>
        <Text style={s.meta}>{p.note}</Text>
      </Card>

      {/* About: a short summary. Objectives, outcomes, partners and the rest are one tap away. */}
      <Section title="About this activity" icon="information-circle-outline">
        <Text style={s.body} numberOfLines={3}>
          {about}
        </Text>
        {summary.length > 0 && (
          <View style={s.grid2}>
            {summary.map(([k, v]) => (
              <Field key={k} label={k} value={v} />
            ))}
          </View>
        )}
        <View style={s.divider} />
        {flowFile ? (
          <LinkRow
            icon="document-text-outline"
            title="Program flow"
            note={overview.programFlow?.size ? `${flowFile} · ${overview.programFlow.size}` : flowFile}
            onPress={() => (flow ? openMaterial(flow, notify) : notify('The program flow file is not under Materials yet.'))}
          />
        ) : null}
        <LinkRow icon="list-outline" title="Objectives, outcomes and partners" note="Full activity details" onPress={() => setMore(true)} />
      </Section>

      <Section title="Venue" icon="location-outline">
        <LinkRow
          icon="map-outline"
          title={activity.venue}
          note={overview.schedule.rooms ? `${overview.schedule.rooms} · Open in Maps` : 'Open in Maps'}
          onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(info.directions.address)}`).catch(() => notify('Could not open Maps'))}
        />
      </Section>

      {(overview.people.length > 0 || !!info.contact.email) && (
        <Section title="People" icon="people-outline">
          {overview.people.map((p2) => (
            <View key={p2.name} style={s.person}>
              <View style={[s.avatar, { backgroundColor: brand.soft }]}>
                <Text style={[s.avatarText, { color: brand.dark }]}>{p2.initials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{p2.name}</Text>
                <Text style={s.meta}>{p2.role}</Text>
              </View>
            </View>
          ))}
          {info.contact.email ? (
            <>
              <View style={s.divider} />
              <LinkRow
                icon="mail-outline"
                title="Questions? Email the coordinator"
                note={info.contact.role}
                onPress={() => Linking.openURL(`mailto:${info.contact.email}`).catch(() => notify('Could not open your email app'))}
              />
            </>
          ) : null}
        </Section>
      )}

      <FullScreen visible={more} onClose={() => setMore(false)} title="Activity details">
        <Section title="Details" icon="information-circle-outline">
          <Text style={s.body}>{about}</Text>
          <View style={s.grid2}>
            {facts.map(([k, v]) => (
              <Field key={k} label={k} value={v} />
            ))}
          </View>
        </Section>
        {overview.objectives.length > 0 && (
          <Section title="Objectives" icon="flag-outline">
            <Bullets items={overview.objectives} />
          </Section>
        )}
        {overview.outcomes.length > 0 && (
          <Section title="Expected outcomes" icon="trophy-outline">
            <Bullets items={overview.outcomes} />
          </Section>
        )}
        {overview.hosts.length > 0 && (
          <Section title="Participating agencies" icon="business-outline">
            {overview.hosts.map((h) => (
              <View key={h.name} style={s.between}>
                <Text style={[s.name, { flex: 1 }]}>{h.name}</Text>
                <StatusPill label={h.role} tone="muted" />
              </View>
            ))}
          </Section>
        )}
      </FullScreen>
    </View>
  );
}

/** A tappable row inside a card: icon, title, short note and a chevron. */
function LinkRow({ icon, title, note, onPress }: { icon: IconName; title: string; note: string; onPress: () => void }) {
  const brand = useBrand();
  return (
    <PressableScale scaleTo={0.98} accessibilityRole="button" onPress={onPress} style={s.linkRow}>
      <Ionicons name={icon} size={20} color={brand.primary} />
      <View style={{ flex: 1 }}>
        <Text style={s.name}>{title}</Text>
        <Text style={s.meta}>{note}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </PressableScale>
  );
}

/** Full-screen page over the workspace, for details that would make a tab too long. */
function FullScreen({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={[s.modalBar, { paddingTop: insets.top + 8 }]}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={s.modalBtn}>
            <Ionicons name="close" size={24} color={colors.text} />
          </PressableScale>
          <Text style={s.h}>{title}</Text>
          <View style={s.modalBtn} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

/* ------------------------------ Updates ------------------------------ */

/** Announcements from the staff in this activity's group chat. */
export function UpdatesTab({ detail }: { detail: ActivityDetail }) {
  const brand = useBrand();
  if (detail.updates.length === 0)
    return (
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 28 }}>
        <Ionicons name="megaphone-outline" size={28} color={brand.primary} />
        <Text style={[s.h, { color: brand.dark }]}>No updates yet</Text>
        {!detail.registered && <Text style={s.meta}>Register to see announcements for this activity.</Text>}
      </Card>
    );
  return (
    <View style={{ gap: 12 }}>
      {detail.updates.map((u) => (
        <Card key={u.id} style={{ gap: 8 }}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: brand.soft }]}>
              <Ionicons name="megaphone-outline" size={18} color={brand.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.h, { color: brand.dark }]}>{u.title}</Text>
              <Text style={s.meta}>
                {u.from} · {u.when}
              </Text>
            </View>
          </View>
          <Text style={s.body}>{u.body}</Text>
        </Card>
      ))}
    </View>
  );
}

/* ------------------------------ Sessions ------------------------------ */

// Only the session happening now gets color; everything else is quiet grey.
const statusTone = { Completed: 'muted', 'In progress': 'ok', 'Up next': 'muted', Scheduled: 'muted' } as const;

export function SessionsTab({ detail, focus, onFocus, goTo, notify }: {
  detail: ActivityDetail;
  focus: SessionFocus | null;
  onFocus: (focus: SessionFocus | null) => void;
  goTo: GoTo;
  notify: Notify;
}) {
  const brand = useBrand();
  const all = detail.days.flatMap((d) => d.sessions);
  const session = focus ? all.find((x) => x.id === focus.id) : undefined;

  if (session && focus?.view === 'detail') {
    return (
      <View style={{ gap: 12 }}>
        <PressableScale scaleTo={0.96} onPress={() => onFocus(null)} style={s.backRow}>
          <Ionicons name="chevron-back" size={16} color={brand.primary} />
          <Text style={[s.meta, { color: brand.primary, fontWeight: '700' }]}>All sessions</Text>
        </PressableScale>
        <Card style={{ gap: 10 }}>
          <View style={s.between}>
            <Text style={[s.kicker, { color: brand.primary }]}>
              {session.kind} · Day {session.day}
            </Text>
            <StatusPill label={session.status} tone={statusTone[session.status]} />
          </View>
          <Text style={[s.title, { color: brand.dark }]}>{session.title}</Text>
          {session.about ? <Text style={s.body}>{session.about}</Text> : null}
          <View style={s.grid2}>
            <Field label="Date" value={session.date} />
            <Field label="Time" value={session.range} />
            {session.speaker ? <Field label="Resource person" value={session.speaker} /> : null}
            {session.venue ? <Field label="Venue / room" value={session.venue} /> : null}
            {detail.registered ? <Field label="Check-in window" value={`${session.opens} – ${session.closes}`} /> : null}
            {detail.registered ? <Field label="Session code" value={session.shortCode} /> : null}
          </View>
          {detail.registered && session.checkInOpen ? <StatusPill label="Check-in open now" tone="ok" /> : null}
        </Card>

        <Card style={{ paddingVertical: 4 }}>
          <LinkRow
            icon="folder-open-outline"
            title="Materials"
            note={session.files > 0 ? `${session.files} file${session.files === 1 ? '' : 's'}` : 'None uploaded yet'}
            onPress={() => (session.files > 0 ? goTo('Materials', { materials: session.title }) : notify('No materials uploaded for this session yet'))}
          />
          <View style={s.divider} />
          <LinkRow icon="calendar-outline" title="Show in schedule" note={session.date} onPress={() => onFocus({ id: session.id, view: 'schedule' })} />
        </Card>
      </View>
    );
  }

  if (all.length === 0) return <Text style={s.empty}>The schedule has not been posted yet.</Text>;

  return (
    <View style={{ gap: 16 }}>
      {session && (
        <PressableScale scaleTo={0.96} onPress={() => onFocus({ id: session.id, view: 'detail' })} style={s.backRow}>
          <Ionicons name="chevron-back" size={16} color={brand.primary} />
          <Text style={[s.meta, { color: brand.primary, fontWeight: '700' }]}>Back to session details</Text>
        </PressableScale>
      )}
      {detail.days
        .filter((d) => d.sessions.length > 0)
        .map((day) => (
          <View key={day.n} style={{ gap: 8 }}>
            <View style={s.dayHead}>
              <Text style={s.dayLabel}>{day.label}</Text>
              {day.today && <StatusPill label="Today" tone="ok" />}
            </View>
            {day.sessions.map((sess) => {
              const picked = sess.id === session?.id;
              return (
                <PressableScale key={sess.id} scaleTo={0.98} onPress={() => onFocus({ id: sess.id, view: 'detail' })} style={s.sessionRow}>
                  <View style={s.timeCol}>
                    <Text style={[s.time, picked && { color: brand.primary }]}>{sess.time}</Text>
                    <Text style={s.timeAp}>{sess.period}</Text>
                  </View>
                  <Card style={[{ flex: 1, gap: 4 }, picked && { backgroundColor: brand.soft, borderWidth: 2, borderColor: brand.primary }]}>
                    <View style={s.between}>
                      <Text style={[s.kicker, { color: brand.primary }]}>{sess.kind}</Text>
                      {picked && <StatusPill label="Selected" tone="ok" />}
                    </View>
                    <View style={s.between}>
                      <Text style={[s.name, { flex: 1 }]}>{sess.title}</Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                    </View>
                    {sess.speaker ? <Text style={s.meta}>{sess.speaker}</Text> : null}
                    <View style={[s.statusRow, { marginTop: 4 }]}>
                      <StatusPill label={sess.status} tone={statusTone[sess.status]} />
                    </View>
                  </Card>
                </PressableScale>
              );
            })}
          </View>
        ))}
    </View>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: '48%', gap: 2 }}>
      <Text style={s.kicker}>{label}</Text>
      <Text style={s.name}>{value}</Text>
    </View>
  );
}

/* ------------------------------ Materials ------------------------------ */

export function MaterialsTab({ detail, notify, session: initialSession = '' }: { detail: ActivityDetail; notify: Notify; session?: string }) {
  const brand = useBrand();
  const [query, setQuery] = useState('');
  const [filtering, setFiltering] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  // Filters live in the sheet behind the filter button: a session name (empty = all sessions) and a file type.
  const [session, setSession] = useState(initialSession);
  const [type, setType] = useState('All types');
  const offline = useOffline();
  const all = detail.materials.flatMap((g) => g.items);
  const types = ['All types', ...new Set(all.map((m) => m.type))];
  const savedUrls = all.map((m) => m.url).filter((u): u is string => !!u && !!offline[u]);
  const savedMb = savedUrls.reduce((sum, u) => sum + (offline[u]?.size ?? 0), 0) / 1048576;
  const active = (session.trim() ? 1 : 0) + (type !== 'All types' ? 1 : 0);

  const groups = useMemo(
    () =>
      detail.materials
        .filter((g) => g.title.toLowerCase().includes(session.trim().toLowerCase()))
        .map((g) => ({
          ...g,
          items: g.items.filter((m) => (type === 'All types' || m.type === type) && m.title.toLowerCase().includes(query.trim().toLowerCase())),
        }))
        .filter((g) => g.items.length > 0),
    [detail.materials, query, session, type],
  );

  const toggleOffline = async (m: Material) => {
    if (!m.url) return;
    if (offline[m.url]) {
      removeOffline([m.url]);
      return notify('Offline copy removed');
    }
    setWorking(m.id);
    try {
      await saveOffline(m as FileRef);
      notify('Saved for offline use');
    } catch (e) {
      notify(errorText(e));
    } finally {
      setWorking(null);
    }
  };

  const open = async (m: Material) => {
    setWorking(m.id);
    await openMaterial(m, notify);
    setWorking(null);
  };

  if (all.length === 0) return <Text style={s.empty}>No materials have been uploaded yet.</Text>;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.search}>
        <Ionicons name="search" size={16} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search materials" placeholderTextColor={colors.muted} style={s.searchInput} />
        <PressableScale scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Filter materials" onPress={() => setFiltering(true)} style={s.filterBtn}>
          <Ionicons name="options-outline" size={20} color={active ? brand.primary : colors.muted} />
          {active > 0 && <View style={[s.filterDot, { backgroundColor: brand.primary }]} />}
        </PressableScale>
      </View>

      <View style={[s.offlineBar, { backgroundColor: brand.soft }]}>
        <Ionicons name="cloud-done-outline" size={18} color={brand.primary} />
        <Text style={[s.meta, { flex: 1, color: brand.dark }]}>
          {savedUrls.length === 0 ? 'No files saved for offline use yet.' : `${savedUrls.length} file${savedUrls.length === 1 ? '' : 's'} saved offline · ${savedMb.toFixed(1)} MB`}
        </Text>
        {savedUrls.length > 0 && (
          <PressableScale
            accessibilityRole="button"
            scaleTo={0.94}
            hitSlop={8}
            onPress={() => {
              removeOffline(savedUrls);
              notify('Offline copies removed');
            }}
          >
            <Text style={[s.meta, { color: brand.primary, fontWeight: '700' }]}>Remove all</Text>
          </PressableScale>
        )}
      </View>

      {groups.length === 0 && <Text style={s.empty}>No materials match your search.</Text>}

      {groups.map((g) => (
        <View key={g.title} style={{ gap: 10 }}>
          <Text style={[s.name, { color: brand.dark }]}>{g.title}</Text>
          {g.items.map((m) => {
            const saved = !!(m.url && offline[m.url]);
            const busy = working === m.id;
            return (
              <Card key={m.id} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={[s.fileBadge, { backgroundColor: brand.soft }]}>
                    <Text style={[s.fileBadgeText, { color: brand.dark }]}>{m.badge}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 4, justifyContent: 'center' }}>
                    <Text style={s.name}>{m.title}</Text>
                    <View style={s.statusRow}>
                      <Text style={s.meta}>{m.meta}</Text>
                      {saved && <StatusPill label="Offline" tone="ok" />}
                    </View>
                    <Text style={s.meta}>{m.by}</Text>
                    <Text style={s.meta}>{m.uploaded}</Text>
                  </View>
                </View>
                <View style={s.fileActions}>
                  <PressableScale style={[s.fileBtn, { backgroundColor: brand.soft }]} disabled={busy} onPress={() => open(m)}>
                    {busy ? <ActivityIndicator color={brand.primary} /> : <Text style={[s.fileBtnText, { color: brand.dark }]}>{m.primary}</Text>}
                  </PressableScale>
                  {m.url && (
                    <PressableScale style={[s.fileBtn, { backgroundColor: colors.bg }]} disabled={busy} onPress={() => toggleOffline(m)}>
                      <Text style={[s.fileBtnText, { color: colors.text }]}>{saved ? 'Remove offline copy' : 'Download for offline'}</Text>
                    </PressableScale>
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      ))}

      <BottomSheet visible={filtering} onClose={() => setFiltering(false)} title="Filter materials">
        <Text style={s.kicker}>Session</Text>
        <View style={s.sessionInput}>
          <Ionicons name="search" size={16} color={colors.muted} />
          <TextInput value={session} onChangeText={setSession} placeholder="Type a session name" placeholderTextColor={colors.muted} style={s.searchInput} />
        </View>
        <View style={s.chips}>
          <Chip label="All sessions" active={!session.trim()} onPress={() => setSession('')} />
        </View>

        <Text style={[s.kicker, { marginTop: 4 }]}>File type</Text>
        <View style={s.chips}>
          {types.map((t) => (
            <Chip key={t} label={t} active={type === t} onPress={() => setType(t)} />
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <Button
            label="Reset"
            variant="soft"
            style={{ flex: 1 }}
            onPress={() => {
              setSession('');
              setType('All types');
            }}
          />
          <Button label="Show results" style={{ flex: 1 }} onPress={() => setFiltering(false)} />
        </View>
      </BottomSheet>
    </View>
  );
}

/* ------------------------------ Attendance ------------------------------ */

/** Check-in and check-out of one morning or afternoon, shown when its row is tapped. */
function AttendanceDetail({ record }: { record: PeriodAttendance }) {
  const line = (label: string, value: string) => (
    <View style={s.between}>
      <Text style={s.meta}>{label}</Text>
      <Text style={[s.meta, { color: colors.text, fontWeight: '600' }]}>{value}</Text>
    </View>
  );
  return (
    <View style={s.attDetail}>
      {record.sessions.map((x) => (
        <Text key={x.id} style={s.meta}>
          {x.title} · {x.range}
        </Text>
      ))}
      {line('Check-in', record.checkIn ?? '—')}
      {line('Check-out', record.checkOut ?? (record.status === 'In session' ? 'Scan the check-out QR when it ends' : '—'))}
      {(record.checkIn || record.checkOut) && line('Sync', record.synced ? 'Synced' : 'Saved')}
    </View>
  );
}

export function AttendanceTab({ detail }: { detail: ActivityDetail }) {
  const brand = useBrand();
  const { pendingCheckIns } = useStore();
  const [openRow, setOpenRow] = useState<string | null>(null);
  const att = detail.attendance;
  if (!att) return <Text style={s.empty}>Register for this activity to check in and track your attendance.</Text>;
  if (att.total === 0) return <Text style={s.empty}>The schedule has not been posted yet.</Text>;

  const rule = detail.certificate?.requirements.find((r) => r.key === 'attendance');
  const needed = /(\d+)%/.exec(rule?.label ?? '')?.[1];
  const pct = detail.certificate?.pct ?? 0;
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={s.meta}>Check points</Text>
            <Text style={[s.h, { color: brand.dark }]}>{detail.activity.title}</Text>
          </View>
          <Text style={[s.big, { color: brand.primary }]}>
            {att.done}/{att.total}
          </Text>
        </View>
        <View style={[s.track, { backgroundColor: brand.soft }]}>
          <View style={[s.fill, { width: `${pct}%`, backgroundColor: brand.primary }]} />
        </View>
        <Text style={s.meta}>
          {pct}% of held sessions attended{needed ? ` · ${needed}% needed for the certificate` : ''}
        </Text>
        {pendingCheckIns > 0 && (
          <Text style={[s.meta, { color: colors.warn }]}>
            {pendingCheckIns} check-in{pendingCheckIns === 1 ? '' : 's'} saved on this phone, waiting to sync
          </Text>
        )}
      </Card>

      {att.days.map((d) => (
        <View key={d.n} style={{ gap: 8 }}>
          <View style={s.dayHead}>
            <Text style={s.dayLabel}>{d.label}</Text>
            {d.today && <StatusPill label="Today" tone="ok" />}
          </View>
          <Card style={{ paddingVertical: 4 }}>
            {periodsOf(detail, d.n).map((r, i) => {
              const key = `${d.n}-${r.period}`;
              const expanded = openRow === key;
              return (
                <View key={key} style={i > 0 && s.attBorder}>
                  <PressableScale
                    scaleTo={0.99}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    accessibilityLabel={`${r.label}, ${r.status}`}
                    onPress={() => setOpenRow(expanded ? null : key)}
                    style={s.attRow}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.name}>{r.label}</Text>
                      <Text style={s.meta} numberOfLines={1}>
                        {r.sessions.map((x) => x.title).join(', ')}
                      </Text>
                    </View>
                    {!r.synced && <Ionicons name="cloud-offline-outline" size={16} color={colors.warn} />}
                    <AttendanceChip status={r.status} />
                  </PressableScale>
                  {expanded && <AttendanceDetail record={r} />}
                </View>
              );
            })}
          </Card>
        </View>
      ))}

      {att.history.length > 0 && (
        <>
          <Text style={s.dayLabel}>History</Text>
          <Card style={{ paddingVertical: 4 }}>
            {att.history.map((h, i) => (
              <View key={h.id} style={[s.attRow, i > 0 && s.attBorder]}>
                <Ionicons name={h.method === 'qr' ? 'qr-code-outline' : 'keypad-outline'} size={18} color={colors.muted} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.name}>{h.title}</Text>
                  <Text style={s.meta}>{h.when}</Text>
                </View>
                <StatusPill label={h.synced ? 'Synced' : 'Saved'} tone={h.synced ? 'ok' : 'warn'} />
              </View>
            ))}
          </Card>
        </>
      )}
    </View>
  );
}

/* ------------------------------ Submissions ------------------------------ */

const stateTone = { 'Not eligible': 'muted', Eligible: 'info', Released: 'ok' } as const;

/** A row of the submissions lists: a title, a note and a status on the right. */
function SubmissionRow({ title, note, right, onPress, first }: { title: string; note: string; right: React.ReactNode; onPress?: () => void; first?: boolean }) {
  return (
    <PressableScale scaleTo={0.99} accessibilityRole="button" disabled={!onPress} onPress={onPress} style={[s.attRow, !first && s.attBorder]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.name}>{title}</Text>
        <Text style={s.meta}>{note}</Text>
      </View>
      {right}
    </PressableScale>
  );
}

const Locked = () => <Ionicons name="lock-closed-outline" size={18} color={colors.icon} />;

export function SubmissionsTab({ detail, open, onCertificate }: { detail: ActivityDetail; open: FormOpener; onCertificate: () => void }) {
  const brand = useBrand();
  const cert = detail.certificate;
  if (!detail.registered) return <Text style={s.empty}>Register for this activity to send feedback, a reentry plan and outputs.</Text>;

  const id = detail.activity.id;
  const notStarted = detail.activity.status === 'Upcoming';
  const sessions = detail.feedback?.sessions ?? [];
  const rated = sessions.filter((x) => x.state === 'submitted').length;
  const ratable = rated + sessions.filter((x) => x.state === 'open').length;
  const outputs = detail.outputs;
  const plan = detail.reentry;
  const sent = plan?.status === 'submitted';
  const needsPlan = !!cert?.requirements.some((r) => r.key === 'reentry');
  const count = (label: string) => <Text style={[s.countBadge, { color: brand.dark, backgroundColor: brand.soft }]}>{label}</Text>;

  return (
    <View style={{ gap: 12 }}>
      {/* 1. Feedback: one short form per attended session, like the web's responses grouped by session. */}
      <Section
        title="Session feedback"
        icon="chatbubble-ellipses-outline"
        right={ratable > 0 ? count(`${rated}/${ratable}`) : null}
        note="Opens for each session once it ends, if you checked in and out."
      >
        {sessions.length === 0 ? (
          <Text style={s.meta}>No feedback forms yet.</Text>
        ) : (
          <View>
            {sessions.map((x, i) => (
              <SubmissionRow
                key={x.id}
                first={i === 0}
                title={x.title}
                note={x.state === 'open' ? `Day ${x.day} · ${x.date}` : x.note}
                onPress={x.state === 'open' ? () => open.feedback(id, x.id) : undefined}
                right={x.state === 'submitted' ? <StatusPill label="Answered" tone="ok" /> : x.state === 'open' ? <StatusPill label="Answer" tone="info" /> : <Locked />}
              />
            ))}
          </View>
        )}
      </Section>

      {/* 2. Outputs */}
      <Section title="Outputs" icon="images-outline" right={outputs.length > 0 ? count(`${outputs.length} sent`) : null}>
        {outputs.length > 0 && (
          <View>
            {outputs.map((o, i) => (
              <SubmissionRow key={o.id} first={i === 0} title={o.title} note={`${o.kind} · ${o.session || 'Whole activity'}`} onPress={() => open.outputs(id)} right={<StatusPill label="Sent" tone="ok" />} />
            ))}
          </View>
        )}
        {notStarted ? (
          <SubmissionRow first title="Not open yet" note="Opens when the activity starts" right={<Locked />} />
        ) : cert?.state === 'Released' ? (
          <Text style={s.meta}>Your certificate is released, so your outputs are final.</Text>
        ) : (
          <Button label={outputs.length ? 'Submit another output' : 'Submit an output'} variant="soft" onPress={() => open.outputs(id)} />
        )}
      </Section>

      {/* 3. Reentry plan: one plan for the whole activity. */}
      <Section title="Reentry plan" icon="flag-outline" note={needsPlan ? 'Needed for your certificate.' : undefined}>
        <SubmissionRow
          first
          title={plan?.values.summary || 'My reentry plan'}
          note={notStarted ? 'Opens when the activity starts' : sent ? `Submitted ${plan?.submitted ?? ''}`.trim() : 'Not submitted'}
          onPress={notStarted ? undefined : () => open.reentry(id)}
          right={notStarted ? <Locked /> : <StatusPill label={sent ? 'Submitted' : 'Start'} tone={sent ? 'ok' : 'info'} />}
        />
      </Section>

      {cert && (
        <Card style={{ gap: 12 }}>
          <View style={s.between}>
            <Text style={[s.h, { color: brand.dark }]}>Certificate</Text>
            <StatusPill label={cert.state} tone={stateTone[cert.state]} />
          </View>
          {cert.requirements.map((r) => (
            <View key={r.key} style={s.statusRow}>
              <Ionicons name={r.ok ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={r.ok ? brand.primary : colors.icon} />
              <Text style={[s.name, { flex: 1 }]}>{r.label}</Text>
              {r.note ? <Text style={s.meta}>{r.note}</Text> : null}
            </View>
          ))}
          {!cert.over && cert.state !== 'Released' && <Text style={s.meta}>The certificate can be released after the last session.</Text>}
          {cert.state === 'Eligible' && cert.release === 'Manual' && <Text style={s.meta}>You meet every requirement. The organization will release your certificate.</Text>}
          {cert.state === 'Released' && <Button label="View certificate" onPress={onCertificate} />}
        </Card>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  // One type scale for every activity tab: 15 card heading, 14 item name, 13 body, 12 detail.
  h: { fontSize: 15, fontWeight: '600', color: colors.text },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  name: { fontSize: 14, fontWeight: '600', color: colors.text },
  body: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  meta: { fontSize: 12, color: colors.muted },
  kicker: { fontSize: 12, fontWeight: '600', color: colors.muted },
  big: { fontSize: 20, fontWeight: '600' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  bulletRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginTop: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12, fontWeight: '600' },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayLabel: { fontSize: 13, fontWeight: '600', color: colors.text },
  sessionRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  timeCol: { width: 40, alignItems: 'center', paddingTop: 16 },
  time: { fontSize: 13, fontWeight: '600', color: colors.text },
  timeAp: { fontSize: 11, color: colors.muted },
  backRow: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: radius.pill,
    paddingLeft: 14, paddingRight: 6, backgroundColor: '#fff', ...shadow,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },
  filterBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  filterDot: { position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: '#fff' },
  sessionInput: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  fileBadge: { width: 40, height: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  fileBadgeText: { fontSize: 11, fontWeight: '600' },
  fileActions: { flexDirection: 'row', gap: 8 },
  fileBtn: { flex: 1, minHeight: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  fileBtnText: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  attRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  attBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  modalBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 8, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  modalBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  attDetail: { gap: 6, padding: 10, marginBottom: 10, borderRadius: radius.sm, backgroundColor: colors.bg },
  countBadge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  offlineBar: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.sm, paddingHorizontal: 12, minHeight: 40 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 24, lineHeight: 20, paddingHorizontal: 16 },
});
