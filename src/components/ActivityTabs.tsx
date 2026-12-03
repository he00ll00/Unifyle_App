import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { useBrand } from '@/components/Brand';
import { BottomSheet, StatusPill } from '@/components/bits';
import { ChecklistRows, FormOpener } from '@/components/forms';
import { Text, TextInput } from '@/components/Text';
import { Button, Card, Chip, PressableScale } from '@/components/ui';
import { errorText } from '@/lib/api';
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

const Section = ({ title, icon, children }: { title: string; icon?: IconName; children: React.ReactNode }) => {
  const brand = useBrand();
  return (
    <Card style={{ gap: 12 }}>
      <View style={s.sectionHead}>
        {icon ? (
          <View style={[s.sectionIcon, { backgroundColor: brand.soft }]}>
            <Ionicons name={icon} size={18} color={brand.primary} />
          </View>
        ) : null}
        <Text style={[s.h, { color: brand.dark }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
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
  const facts = [
    ['Funding source', overview.funding],
    ['Activity lead', overview.lead],
    ['Target participants', `${activity.capacity ? `${activity.capacity.max} ` : ''}${overview.audience}`.trim()],
    ['Topics', overview.topics],
    ['Documentation', overview.documentation],
  ].filter(([, v]) => !!v);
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

      <Section title="About this activity" icon="information-circle-outline">
        <Text style={s.body}>{overview.about || 'The organization has not added a description yet.'}</Text>
        {facts.length > 0 && (
          <View>
            {facts.map(([k, v]) => (
              <Field key={k} small label={k} value={v} />
            ))}
          </View>
        )}
        {flowFile ? (
          <>
            <View style={s.divider} />
            <View style={s.between}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>Program flow</Text>
                <Text style={s.meta}>
                  {flowFile}
                  {overview.programFlow?.size ? ` · ${overview.programFlow.size}` : ''}
                </Text>
              </View>
              {flow ? <Pill label="View" onPress={() => openMaterial(flow, notify)} /> : null}
            </View>
          </>
        ) : null}
      </Section>

      {/* The date, time and venue are in the header above, so this card only adds the rooms and the way there. */}
      <Section title="Rooms and directions" icon="navigate-outline">
        {overview.schedule.rooms ? <Text style={s.body}>Rooms: {overview.schedule.rooms}</Text> : null}
        {info.directions.tip ? <Text style={s.body}>{info.directions.tip}</Text> : null}
        <Pill label="Open in Maps" onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(info.directions.address)}`).catch(() => notify('Could not open Maps'))} />
      </Section>

      {info.bring.length > 0 && (
        <Section title="What to bring" icon="bag-handle-outline">
          <Bullets items={info.bring} />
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

      {overview.people.length > 0 && (
        <Section title="Resource persons and facilitators" icon="people-outline">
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
        </Section>
      )}

      {info.contact.email ? (
        <Section title="Questions? Contact the coordinator" icon="chatbubble-ellipses-outline">
          {info.contact.note ? <Text style={s.body}>{info.contact.note}</Text> : null}
          <Pill label={`Email the ${info.contact.role.toLowerCase()}`} primary onPress={() => Linking.openURL(`mailto:${info.contact.email}`).catch(() => notify('Could not open your email app'))} />
        </Section>
      ) : null}
    </View>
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
          <View style={s.grid2}>
            <Field label="Date" value={session.date} />
            <Field label="Time" value={session.range} />
            {session.speaker ? <Field label="Resource person" value={session.speaker} /> : null}
            {session.venue ? <Field label="Venue / room" value={session.venue} /> : null}
          </View>
          {session.about ? <Text style={s.body}>{session.about}</Text> : null}
        </Card>

        {detail.registered && (
          <Card style={{ gap: 8 }}>
            <View style={s.between}>
              <Text style={[s.h, { color: brand.dark }]}>Check-in</Text>
              {session.checkInOpen && <StatusPill label="Open now" tone="ok" />}
            </View>
            <View style={s.grid2}>
              <Field label="Check-in window" value={`${session.opens} – ${session.closes}`} />
              <Field label="Session code" value={session.shortCode} />
            </View>
            <Text style={s.meta}>Scan the QR code at the venue, or type the session code on the Check-in tab.</Text>
          </Card>
        )}

        <Card style={{ gap: 8 }}>
          <Text style={[s.h, { color: brand.dark }]}>Session materials</Text>
          <Pill
            label={session.files > 0 ? `View session materials (${session.files})` : 'View session materials'}
            onPress={() => (session.files > 0 ? goTo('Materials', { materials: session.title }) : notify('No materials uploaded for this session yet'))}
          />
        </Card>

        <Card style={{ gap: 8 }}>
          <Text style={[s.h, { color: brand.dark }]}>Session schedule</Text>
          <Pill label="View session schedule" onPress={() => onFocus({ id: session.id, view: 'schedule' })} />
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

function Field({ label, value, small }: { label: string; value: string; small?: boolean }) {
  // Small facts are one full-width row: the label on the left, the value filling the rest and aligned right.
  if (small)
    return (
      <View style={s.factRow}>
        <Text style={s.smallLabel}>{label}</Text>
        <Text style={s.smallValue}>{value}</Text>
      </View>
    );
  return (
    <View style={{ width: '48%', gap: 2 }}>
      <Text style={s.kicker}>{label}</Text>
      <Text style={s.name}>{value}</Text>
    </View>
  );
}

function Pill({ label, primary, onPress }: { label: string; primary?: boolean; onPress?: () => void }) {
  const brand = useBrand();
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={[s.pillBtn, { backgroundColor: primary ? brand.primary : brand.soft }]}>
      <Text style={[s.pillBtnText, { color: primary ? '#fff' : brand.dark }]}>{label}</Text>
    </PressableScale>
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

const attTone = { 'Checked in': 'ok', 'Checked out': 'ok', 'Pending sync': 'warn', 'Not checked in': 'muted', 'Not yet open': 'muted' } as const;

export function AttendanceTab({ detail }: { detail: ActivityDetail }) {
  const brand = useBrand();
  const { pendingCheckIns } = useStore();
  const att = detail.attendance;
  if (!att) return <Text style={s.empty}>Register for this activity to check in and track your attendance.</Text>;
  if (att.total === 0) return <Text style={s.empty}>The schedule has not been posted yet.</Text>;

  const rule = detail.certificate?.requirements.find((r) => r.key === 'attendance');
  const needed = /(\d+)%/.exec(rule?.label ?? '')?.[1];
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 8 }}>
        <View style={s.between}>
          <Text style={[s.h, { color: brand.dark }]}>Check points</Text>
          <Text style={[s.big, { color: brand.primary }]}>
            {att.done}/{att.total}
          </Text>
        </View>
        <Text style={s.meta}>
          {detail.certificate?.pct ?? 0}% of held sessions attended{needed ? ` · ${needed}% needed for the certificate` : ''}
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
            {d.rows.map((r, i) => (
              <View key={r.key} style={[s.attRow, i > 0 && s.attBorder]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.name}>{r.name}</Text>
                  <Text style={s.meta}>{r.note}</Text>
                </View>
                <StatusPill label={r.status} tone={attTone[r.status]} />
              </View>
            ))}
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

export function SubmissionsTab({ detail, open, onCertificate }: { detail: ActivityDetail; open: FormOpener; onCertificate: () => void }) {
  const brand = useBrand();
  const cert = detail.certificate;
  if (!detail.registered) return <Text style={s.empty}>Register for this activity to send feedback, a reentry plan and outputs.</Text>;

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 8 }}>
        <View style={s.between}>
          <Text style={[s.h, { color: brand.dark }]}>Submissions</Text>
          <StatusPill label={detail.activity.status === 'Upcoming' ? 'Opens when it starts' : 'Open'} tone={detail.activity.status === 'Upcoming' ? 'muted' : 'ok'} />
        </View>
        <ChecklistRows detail={detail} open={open} />
      </Card>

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
  // The small facts under "About this activity": quiet detail, not headings.
  factRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  smallLabel: { width: 124, fontSize: 12, lineHeight: 18, color: colors.muted },
  smallValue: { flex: 1, fontSize: 12, lineHeight: 18, fontWeight: '500', color: colors.text },
  pillBtn: { minHeight: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  pillBtnText: { fontSize: 13, fontWeight: '600' },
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
  offlineBar: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.sm, paddingHorizontal: 12, minHeight: 40 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 24, lineHeight: 20, paddingHorizontal: 16 },
});
