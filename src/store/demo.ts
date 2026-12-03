import { useSyncExternalStore } from 'react';
import { activities, Activity, findAgency, user } from '@/data/mock';
import {
  attended,
  certificateRules,
  days,
  feedbackGate,
  LATE_GRACE_MIN,
  materialGroups,
  NotificationItem,
  notificationItems,
  notifications as membershipNotices,
  OutputKind,
  SampleSession,
  sampleRecords,
  SessionRecord,
  submissionRules,
} from '@/data/sample';

/**
 * Front-end-only demo state, so buttons show believable results while you click around
 * (a submitted form stays submitted on every screen). Nothing is saved to a server or the device.
 * The shapes mirror the admin system's tables: feedback, reentry_plan, output_submission, registration.
 */
export type FeedbackAnswers = Record<string, number | string>;
export type FeedbackEntry = { answers: FeedbackAnswers; anonymous: boolean };
export type Reentry = { values: Record<string, string>; document?: string; status: 'draft' | 'submitted' };
export type Output = { title: string; kind: OutputKind; session?: string };

type DemoState = {
  /** One feedback form per attended session: activity id → session id → answers. */
  feedback: Record<string, Record<string, FeedbackEntry>>;
  /** Check-ins and check-outs made in this demo (sample scans), keyed by session id. */
  scans: Record<string, SessionRecord>;
  /** Keyed by activity id. */
  reentry: Record<string, Reentry>;
  /** Output submissions, keyed by activity id. */
  outputs: Record<string, Output[]>;
  /** Activities the participant registered for, keyed by activity id. */
  joined: Record<string, true>;
  /** Notifications the participant has opened, keyed by notification id. */
  read: Record<string, true>;
  /** Materials kept for offline use: "saving" while the sample download runs. */
  offline: Record<string, 'saved' | 'saving'>;
  invitation: 'pending' | 'accepted' | 'declined';
};

const seedOffline: DemoState['offline'] = Object.fromEntries(materialGroups.flatMap((g) => g.items).filter((m) => m.offline).map((m) => [m.id, 'saved' as const]));

let state: DemoState = { feedback: {}, scans: {}, reentry: {}, outputs: {}, joined: {}, read: {}, offline: seedOffline, invitation: 'pending' };
const listeners = new Set<() => void>();

function update(next: DemoState) {
  state = next;
  listeners.forEach((l) => l());
}

export const demoActions = {
  submitFeedback(activityId: string, sessionId: string, answers: FeedbackAnswers, anonymous: boolean) {
    update({ ...state, feedback: { ...state.feedback, [activityId]: { ...state.feedback[activityId], [sessionId]: { answers, anonymous } } } });
  },
  /**
   * A sample QR scan for the ongoing activity: checks out of the session you are in, or else checks in
   * to today's next session. Returns what happened, or null when there is nothing left to scan today.
   */
  sampleScan(): { kind: 'in' | 'out'; session: SampleSession; record: SessionRecord } | null {
    const today = days.find((d) => d.today)?.sessions ?? [];
    const current = (s: SampleSession) => state.scans[s.id] ?? sampleRecords[s.id] ?? { status: 'Upcoming' as const, synced: true };
    const inside = today.find((s) => current(s).status === 'In session');
    if (inside) {
      const before = current(inside);
      const late = toMinutes(before.checkIn ?? '') > toMinutes(startOf(inside)) + LATE_GRACE_MIN;
      const record: SessionRecord = { ...before, status: late ? 'Late' : 'Present', checkOut: endOf(inside), synced: false };
      update({ ...state, scans: { ...state.scans, [inside.id]: record } });
      return { kind: 'out', session: inside, record };
    }
    const next = today.find((s) => current(s).status === 'Upcoming');
    if (!next) return null;
    const record: SessionRecord = { status: 'In session', checkIn: startOf(next), synced: false };
    update({ ...state, scans: { ...state.scans, [next.id]: record } });
    return { kind: 'in', session: next, record };
  },
  saveReentry(activityId: string, values: Record<string, string>, document: string | undefined, submit: boolean) {
    update({ ...state, reentry: { ...state.reentry, [activityId]: { values, document, status: submit ? 'submitted' : 'draft' } } });
  },
  addOutput(activityId: string, output: Output) {
    update({ ...state, outputs: { ...state.outputs, [activityId]: [...(state.outputs[activityId] ?? []), output] } });
  },
  removeOutput(activityId: string, index: number) {
    update({ ...state, outputs: { ...state.outputs, [activityId]: (state.outputs[activityId] ?? []).filter((_, i) => i !== index) } });
  },
  joinActivity(activityId: string) {
    update({ ...state, joined: { ...state.joined, [activityId]: true } });
  },
  markRead(ids: string[]) {
    update({ ...state, read: { ...state.read, ...Object.fromEntries(ids.map((id) => [id, true as const])) } });
  },
  /** Saves a material for offline use. The sample download takes a moment, then it shows as saved. */
  saveOffline(id: string) {
    update({ ...state, offline: { ...state.offline, [id]: 'saving' } });
    setTimeout(() => {
      if (state.offline[id] === 'saving') update({ ...state, offline: { ...state.offline, [id]: 'saved' } });
    }, 900);
  },
  removeOffline(id: string) {
    const { [id]: _removed, ...rest } = state.offline;
    update({ ...state, offline: rest });
  },
  answerInvitation(answer: 'accepted' | 'declined') {
    update({ ...state, invitation: answer });
  },
};

/* ------------------------------ Attendance and submissions ------------------------------ */

/** "1:06 PM" → minutes after midnight. */
function toMinutes(t: string) {
  const m = /(\d+):(\d+)\s*(AM|PM)/i.exec(t);
  if (!m) return 0;
  return ((Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(m[2]);
}
const startOf = (s: SampleSession) => s.range.split('–')[0].trim();
const endOf = (s: SampleSession) => s.range.split('–')[1]?.trim() ?? '';

export type AttendanceRow = { session: SampleSession; record: SessionRecord };
export type AttendanceDay = { label: string; today?: boolean; rows: AttendanceRow[] };

/** The participant's attendance in an activity, one row per session. Completed activities count as fully attended in this sample. */
export function attendanceOf(demo: DemoState, activity: Activity): AttendanceDay[] {
  const recordOf = (s: SampleSession): SessionRecord => {
    if (activity.status === 'Completed') return { status: 'Present', checkIn: startOf(s), checkOut: endOf(s), synced: true };
    if (activity.status !== 'Ongoing') return { status: 'Upcoming', synced: true };
    return demo.scans[s.id] ?? sampleRecords[s.id] ?? { status: 'Upcoming', synced: true };
  };
  return days.map((d) => ({ label: d.label, today: activity.status === 'Ongoing' && d.today, rows: d.sessions.map((s) => ({ session: s, record: recordOf(s) })) }));
}

/** Attendance so far: sessions attended (or being attended) out of all sessions. */
export function attendancePct(demo: DemoState, activity: Activity) {
  const rows = attendanceOf(demo, activity).flatMap((d) => d.rows);
  const done = rows.filter((r) => attended(r.record) || r.record.status === 'In session').length;
  return { done, total: rows.length, pct: Math.round((done / Math.max(rows.length, 1)) * 100) };
}

export type FeedbackRow = AttendanceRow & { gate: { open: boolean; reason: string }; entry?: FeedbackEntry };

/** Every session with whether its feedback is open, and the answers if already given. */
export function feedbackOf(demo: DemoState, activity: Activity) {
  const rows: FeedbackRow[] = attendanceOf(demo, activity)
    .flatMap((d) => d.rows)
    .map((r) => ({ ...r, gate: feedbackGate(r.record), entry: demo.feedback[activity.id]?.[r.session.id] }));
  const open = rows.filter((r) => r.gate.open);
  return { rows, open: open.length, answered: open.filter((r) => r.entry).length };
}

/** Whether the output and reentry plan can be submitted yet, from the organization's rules. */
export function submissionGates(demo: DemoState, activity: Activity) {
  const completed = activity.status === 'Completed';
  const anyAttended = attendanceOf(demo, activity).some((d) => d.rows.some((r) => attended(r.record)));
  const gate = (opens: 'session' | 'activity') =>
    opens === 'activity'
      ? { open: completed, reason: 'Opens after the closing session' }
      : { open: anyAttended, reason: 'Opens after you attend a session' };
  return { output: gate(submissionRules.output.opens), reentry: gate(submissionRules.reentry.opens) };
}

export type Requirement = { key: string; label: string; ok: boolean; note?: string; available: boolean };
export type CertificateState = 'Not eligible' | 'Eligible' | 'Released';

/** Certificate progress for an activity, using the organization's rules (certificate_rule). */
export function certificateStatus(demo: DemoState, activity: Activity) {
  const completed = activity.status === 'Completed';
  const { pct } = attendancePct(demo, activity);
  const output = demo.outputs[activity.id]?.length ?? 0;
  const plan = demo.reentry[activity.id];
  const fb = feedbackOf(demo, activity);
  const gates = submissionGates(demo, activity);

  const requirements: Requirement[] = [
    { key: 'attendance', label: `Attendance of at least ${certificateRules.minAttendance}%`, ok: pct >= certificateRules.minAttendance, note: `${pct}% so far`, available: true },
  ];
  if (certificateRules.requireFeedback) {
    requirements.push({
      key: 'feedback',
      label: 'Feedback for every attended session',
      ok: fb.open > 0 && fb.answered === fb.open,
      note: fb.open ? `${fb.answered} of ${fb.open} answered` : 'Opens after you attend a session',
      available: fb.open > 0,
    });
  }
  if (certificateRules.requireReentry) {
    requirements.push({
      key: 'reentry',
      label: 'Reentry plan',
      ok: plan?.status === 'submitted',
      note: !gates.reentry.open ? gates.reentry.reason : plan ? (plan.status === 'submitted' ? 'Submitted' : 'Draft saved') : `Due ${submissionRules.reentry.due}`,
      available: gates.reentry.open,
    });
  }
  if (certificateRules.requireOutput) {
    requirements.push({
      key: 'output',
      label: 'Output submission',
      ok: output > 0,
      note: !gates.output.open ? gates.output.reason : output > 0 ? `${output} submitted` : submissionRules.output.due,
      available: gates.output.open,
    });
  }

  const eligible = completed && requirements.every((r) => r.ok);
  const result: CertificateState = !eligible ? 'Not eligible' : certificateRules.release === 'Automatic' ? 'Released' : 'Eligible';
  return { requirements, state: result, pct };
}


/** Details printed on a released certificate (certificate table). */
export function certificateInfo(a: Activity) {
  const agency = findAgency(a.agencyId);
  let h = 0;
  for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) % 9000;
  const released = new Date(`${a.start}T00:00:00`);
  released.setDate(released.getDate() + 3);
  return {
    number: `${agency?.short ?? 'TMIS'}-2025-${1000 + h}`,
    participant: user.name,
    agencyName: agency?.name ?? 'Host agency',
    agencyShort: agency?.short ?? 'TMIS',
    releasedOn: released.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
  };
}

export type NotificationRow = NotificationItem & { unread: boolean; certificate?: Activity };

/** The updates list: sample updates plus a "certificate released" entry for every released certificate. */
export function notificationsFor(demo: DemoState, agencyIds: string[]): NotificationRow[] {
  const released: NotificationRow[] = activities
    .filter((a) => agencyIds.includes(a.agencyId) && certificateStatus(demo, a).state === 'Released')
    .map((a) => ({
      id: `cert-${a.id}`,
      agencyShort: findAgency(a.agencyId)?.short ?? '',
      title: 'Certificate released',
      body: `Your certificate for ${a.title} is ready to view.`,
      when: 'Just now',
      icon: 'ribbon-outline' as const,
      link: { agencyId: a.agencyId, activityId: a.id },
      certificate: a,
      unread: !demo.read[`cert-${a.id}`],
    }));
  const items = notificationItems
    .filter((n) => agencyIds.includes(n.link?.agencyId ?? ''))
    .map((n) => ({ ...n, unread: !demo.read[n.id] }));
  // Invitations and lost access are answered on the Workspaces page; these rows only point there.
  const membership: NotificationRow[] = [];
  if (demo.invitation === 'pending') {
    membership.push({
      id: 'invite-dabar',
      agencyShort: membershipNotices.pending.short,
      title: `Invitation from ${membershipNotices.pending.short}`,
      body: `${membershipNotices.pending.by}. Open Workspaces to accept or decline.`,
      when: 'Today',
      icon: 'mail-unread-outline',
      to: '/workspaces',
      unread: !demo.read['invite-dabar'],
    });
  }
  membership.push({
    id: 'revoked-lhcb',
    agencyShort: membershipNotices.revoked.short,
    title: 'Access removed',
    body: `${membershipNotices.revoked.name} removed your access. ${membershipNotices.revoked.when}.`,
    when: 'May 28',
    icon: 'lock-closed-outline',
    to: '/workspaces',
    unread: !demo.read['revoked-lhcb'],
  });
  return [...membership.filter((m) => m.id.startsWith('invite')), ...released, ...items, ...membership.filter((m) => !m.id.startsWith('invite'))];
}

/** Unread updates (a pending invitation is one of them), for the bell badge. */
export const unreadCount = (demo: DemoState, agencyIds: string[]) => notificationsFor(demo, agencyIds).filter((n) => n.unread).length;
export function useDemo() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => state,
    () => state,
  );
}
