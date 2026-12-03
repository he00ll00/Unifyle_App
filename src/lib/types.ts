/** What the server's /api/mobile endpoints answer (see TMIS/server/components/controller/mobileController.js). */

export type Agency = {
  id: string;
  name: string;
  short: string;
  role: string;
  region: string;
  memberSince: string;
  /** Participant category of the membership (participant_category). */
  category?: string;
  affiliation?: string;
  /** Agency brand colour. Must keep white text readable. */
  brand: string;
  /** Background of the agency's logo badge, if it differs from the brand colour. */
  logoColor?: string;
  /** End colour of the gradient on the workspace folder card. */
  cardEnd?: string;
};

export type Invitation = Agency & { by: string; invited: string; expires: string };
export type Revoked = { id: string; name: string; short: string; when: string };

export type NotificationItem = {
  id: string;
  agencyId: string | null;
  agencyShort: string;
  title: string;
  body: string;
  when: string;
  icon: string;
  link?: { agencyId: string; activityId: string };
  to?: '/workspaces';
  unread: boolean;
};

export type User = {
  id: number;
  name: string;
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  contact: string;
  mustResetPassword: boolean;
};

export type Profile = { sex: string; birthDate: string; province: string; municipality: string; avatar: string | null };

export type AppState = {
  user: User;
  profile: Profile;
  agencies: Agency[];
  pendingAgencies: Agency[];
  invitations: Invitation[];
  revoked: Revoked[];
  notifications: NotificationItem[];
};

export type ActivityStatus = 'Ongoing' | 'Upcoming' | 'Completed';

export type Activity = {
  id: string;
  agencyId: string;
  category: string;
  title: string;
  dates: string;
  venue: string;
  status: ActivityStatus;
  progress: string;
  /** First and last day (ISO dates). */
  start: string;
  end: string;
  registered: boolean;
  capacity: { max: number; taken: number } | null;
  full: boolean;
};

export type AgencyPage = {
  agency: Agency & {
    type: string;
    handle: string;
    description: string;
    mission: string;
    vision: string;
    mandate: string;
    values: string[];
    facts: [string, string][];
    contact: { email: string; website: string; phone: string; address: string; hours: string };
    membershipStatus: string;
  };
  stats: { subscribers: number; participantsReached: number; activities: number };
  subscribed: boolean;
  activities: Activity[];
};

export type SessionStatus = 'Completed' | 'In progress' | 'Up next' | 'Scheduled';

export type Session = {
  id: string;
  day: number;
  isoDate: string;
  time: string;
  period: 'AM' | 'PM';
  kind: string;
  title: string;
  speaker: string;
  status: SessionStatus;
  files: number;
  date: string;
  range: string;
  venue: string;
  about: string;
  shortCode: string;
  opens: string;
  closes: string;
  checkInOpen: boolean;
  feedbackOpen: boolean;
};

export type Material = {
  id: string;
  badge: string;
  type: string;
  title: string;
  meta: string;
  by: string;
  uploaded: string;
  primary: string;
  url?: string;
  fileName?: string;
  mime?: string;
  link?: string;
};

export type AttendanceStatus = 'Checked in' | 'Checked out' | 'Pending sync' | 'Not checked in' | 'Not yet open';

export type Attendance = {
  days: { n: number; label: string; today: boolean; rows: { key: string; name: string; status: AttendanceStatus; note: string }[] }[];
  done: number;
  total: number;
  history: { id: string; title: string; when: string; synced: boolean; method: string }[];
};

export type QuestionType = 'rating' | 'stars' | 'emoji' | 'agree' | 'scale10' | 'thumbs' | 'choice' | 'text';
export type Question = { id: string; text: string; type: QuestionType; required: boolean; options: string[]; criterion: string | null };
export type FeedbackSession = {
  id: string;
  title: string;
  kind: string;
  day: number;
  period: string;
  date: string;
  state: 'open' | 'submitted' | 'locked' | 'not-attended';
  note: string;
};

export type ReentryValues = { summary?: string; timeline?: string; details?: string; expected?: string; support?: string };
export type FileRef = { url: string; fileName: string; mime?: string };

export type Reentry = {
  status: 'none' | 'draft' | 'submitted';
  values: ReentryValues;
  document: (FileRef & { name: string; size: string }) | null;
  submitted: string;
};

export type Output = FileRef & { id: string; title: string; kind: 'Photo' | 'File' | 'Video'; size: string; submitted: string; session: string };

export type CertificateState = 'Not eligible' | 'Eligible' | 'Released';
export type Certificate = {
  state: CertificateState;
  pct: number;
  over: boolean;
  release: 'Automatic' | 'Manual';
  requirements: { key: string; label: string; ok: boolean; note?: string }[];
  info: {
    number: string;
    participant: string;
    agencyName: string;
    agencyShort: string;
    releasedOn: string;
    file?: FileRef;
  } | null;
};

export type ActivityDetail = {
  activity: Activity;
  agency: { id: string; name: string; short: string };
  registered: boolean;
  overview: {
    about: string;
    funding: string;
    lead: string;
    audience: string;
    topics: string;
    documentation: string;
    programFlow: { file: string; size: string } | null;
    schedule: { dates: string; time: string; venue: string; rooms: string };
    hosts: { name: string; role: string; note: string }[];
    objectives: string[];
    outcomes: string[];
    people: { initials: string; name: string; role: string }[];
    progress: { day: string; pct: number; note: string };
  };
  days: { n: number; date: string; label: string; today: boolean; sessions: Session[] }[];
  next: Session | null;
  materials: { title: string; items: Material[] }[];
  info: {
    bring: string[];
    contact: { role: string; email: string; note: string };
    directions: { address: string; tip: string };
  };
  updates: { id: string; title: string; body: string; when: string; from: string }[];
  attendance: Attendance | null;
  feedback: { forms: { day: number; date: string; questions: Question[] }[]; sessions: FeedbackSession[] } | null;
  reentry: Reentry | null;
  outputs: Output[];
  certificate: Certificate | null;
};

export type SubmissionItem = {
  activity: Activity;
  agency: { id: string; name: string; short: string };
  reentry: { status: 'none' | 'draft' | 'submitted'; summary?: string; timeline?: string; submitted?: string };
  outputs: number;
  feedback: number;
  certificate: Certificate;
};

export type ChatGroup = {
  id: number;
  name: string;
  type: 'Activity group' | 'Agency-wide group' | 'Direct message';
  activityId: number | null;
  members: number;
  unread: number;
  muted: boolean;
  adminsOnly: boolean;
  last: { text: string; time: string } | null;
};

export type ChatThread = {
  id: number;
  canPost: boolean;
  adminsOnly: boolean;
  members: { userId: number; name: string; role: string; isAdmin: boolean; me: boolean }[];
  messages: { id: number; userId: number; who: string; mine: boolean; text: string; time: string; day: string }[];
};

/** The month and day shown in an activity's date block. */
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export function dateParts(a: Pick<Activity, 'start'>) {
  const [, month, day] = (a.start ?? '').split('-').map(Number);
  return { month: MONTHS[(month || 1) - 1] ?? '', day: String(day || '') };
}

/** App main colour; screens outside an organization use it. */
export const DEFAULT_BRAND = '#2f5fcc';
