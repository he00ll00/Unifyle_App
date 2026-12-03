import type { AttendanceChipStatus } from '@/components/bits';
import type { ActivityDetail } from '@/lib/types';

/** One morning or afternoon of a day: its sessions and its two scans, as the server records them. */
export type PeriodAttendance = {
  period: 'AM' | 'PM';
  label: string;
  sessions: { id: string; title: string; range: string }[];
  status: AttendanceChipStatus;
  checkIn?: string;
  checkOut?: string;
  synced: boolean;
};

const LABEL = { AM: 'Morning (AM)', PM: 'Afternoon (PM)' } as const;

export function periodsOf(detail: ActivityDetail, day: number): PeriodAttendance[] {
  const points = detail.attendance?.days.find((d) => d.n === day)?.rows ?? [];
  const sessions = detail.days.find((d) => d.n === day)?.sessions ?? [];
  return (['AM', 'PM'] as const).flatMap((period) => {
    const prefix = period === 'AM' ? 'am' : 'pm';
    const scanIn = points.find((r) => r.key === `${prefix}In`);
    const scanOut = points.find((r) => r.key === `${prefix}Out`);
    if (!scanIn || !scanOut) return [];
    const wentIn = scanIn.status === 'Checked in';
    const wentOut = scanOut.status === 'Checked out';
    // 'Window closed' is the note the server puts on a scan that can no longer be made
    const status: AttendanceChipStatus =
      wentIn && wentOut ? 'Present'
      : wentIn ? (scanOut.note === 'Window closed' ? 'Incomplete' : 'In session')
      : scanIn.status === 'Not yet open' ? 'Upcoming'
      : scanIn.note === 'Window closed' ? 'Absent'
      : 'Open';
    // a recorded scan's note reads "8:02 AM · Synced"
    const time = (note: string) => note.split(' · ')[0];
    return [{
      period,
      label: LABEL[period],
      sessions: sessions.filter((x) => x.period === period).map((x) => ({ id: x.id, title: x.title, range: x.range })),
      status,
      checkIn: wentIn ? time(scanIn.note) : undefined,
      checkOut: wentOut ? time(scanOut.note) : undefined,
      synced: ![wentIn ? scanIn.note : '', wentOut ? scanOut.note : ''].some((n) => n.endsWith('Saved')),
    }];
  });
}
