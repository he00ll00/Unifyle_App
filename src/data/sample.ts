import { findAgency } from '@/data/mock';
import type { Activity } from '@/data/mock';

// Front-end-only example content for the activity workspace (from the design).
// Replace with API data later; every screen reads from here.

type SessionStatus = 'Completed' | 'In progress' | 'Up next' | 'Scheduled';

export type SampleSession = {
  id: string;
  time: string;
  period: 'AM' | 'PM';
  kind: string;
  title: string;
  speaker: string;
  status: SessionStatus;
  files: number;
  // Expanded detail
  date: string;
  range: string;
  venue: string;
  about: string;
  // QR check-in details (session.qr_token / short_code / opens_at / closes_at)
  shortCode: string;
  opens: string;
  closes: string;
};

type SampleDay = { label: string; today?: boolean; sessions: SampleSession[] };

export const days: SampleDay[] = [
  {
    label: 'Day 1 · June 17',
    sessions: [
      {
        id: 's1', shortCode: 'RUB-1021', opens: '8:00 AM', closes: '10:00 AM', time: '8:30', period: 'AM', kind: 'Session 1', title: 'Introduction to Rubber Production',
        speaker: 'Dr. Leonilo B. Castor', status: 'Completed', files: 2,
        date: 'June 17, 2025', range: '8:30 AM – 10:30 AM', venue: 'Training Hall A',
        about: 'Overview of rubber production, clone selection and site suitability.',
      },
      {
        id: 's1b', shortCode: 'RUB-1023', opens: '10:30 AM', closes: '11:00 AM', time: '10:45', period: 'AM', kind: 'Workshop', title: 'Clone Selection and Nursery Care',
        speaker: 'Dr. Leonilo B. Castor', status: 'Completed', files: 0,
        date: 'June 17, 2025', range: '10:45 AM – 12:00 PM', venue: 'Nursery Shed',
        about: 'Choosing clones for your site and caring for budded seedlings in the nursery.',
      },
      {
        id: 's2', shortCode: 'RUB-1022', opens: '1:00 PM', closes: '2:00 PM', time: '1:00', period: 'PM', kind: 'Workshop', title: 'Latex Handling and Quality Control',
        speaker: 'Ms. Joy Fabian', status: 'Completed', files: 2,
        date: 'June 17, 2025', range: '1:00 PM – 4:00 PM', venue: 'Training Hall A',
        about: 'Hands-on latex collection, handling and quality checks.',
      },
    ],
  },
  {
    label: 'Day 2 · June 18',
    today: true,
    sessions: [
      {
        id: 's3', shortCode: 'RUB-2031', opens: '8:00 AM', closes: '10:00 AM', time: '8:30', period: 'AM', kind: 'Session 2', title: 'Rubber Tapping Techniques',
        speaker: 'Engr. Ana Lucero', status: 'In progress', files: 3,
        date: 'June 18, 2025', range: '8:30 AM – 11:30 AM', venue: 'Training Hall B',
        about: 'Tapping systems, cut depth and panel management.',
      },
      {
        id: 's4', shortCode: 'RUB-2032', opens: '1:00 PM', closes: '2:00 PM', time: '1:00', period: 'PM', kind: 'Practicum', title: 'Demo Farm: Tapping Practicum',
        speaker: 'Engr. Ana Lucero', status: 'Up next', files: 0,
        date: 'June 18, 2025', range: '1:00 PM – 4:30 PM', venue: 'Demo Farm Block C',
        about: 'Hands-on tapping in three stations. Bring boots and a hat. Facilitators give feedback on each participant’s cuts.',
      },
    ],
  },
  {
    label: 'Day 3 · June 19',
    sessions: [
      {
        id: 's5', shortCode: 'RUB-3041', opens: '8:00 AM', closes: '10:00 AM', time: '8:30', period: 'AM', kind: 'Session 3', title: 'Plantation Management',
        speaker: 'Mr. Dennis Ramos', status: 'Scheduled', files: 1,
        date: 'June 19, 2025', range: '8:30 AM – 11:30 AM', venue: 'Training Hall B',
        about: 'Maintenance calendars, fertilizer schedules and plantation records.',
      },
      {
        id: 's6', shortCode: 'RUB-3042', opens: '1:00 PM', closes: '2:00 PM', time: '1:00', period: 'PM', kind: 'Closing', title: 'Reentry Planning and Closing',
        speaker: 'Ms. Joy Fabian', status: 'Scheduled', files: 1,
        date: 'June 19, 2025', range: '1:00 PM – 3:30 PM', venue: 'Training Hall A',
        about: 'Draft your reentry plan and close the activity.',
      },
    ],
  },
];

export const allSessions: SampleSession[] = days.flatMap((d) => d.sessions);
/** What the admin Overview calls "Happening now" (an ongoing session) or "Up next" (the first one still to come). */
export const nextSession = allSessions.find((x) => x.status === 'In progress') ?? allSessions.find((x) => x.status === 'Up next' || x.status === 'Scheduled') ?? allSessions[0];

/** The role an agency holds in an activity (activity_partner.role). */
export type PartnerRole = 'Implementing' | 'Funding' | 'Collaborating' | 'Participating';

/** Overview content, in the same fields the admin Overview and Plan tabs fill in. */
export const overview = {
  about:
    'A three-day capability-building program designed to strengthen participants’ practical knowledge in sustainable rubber production, proper tapping techniques, and post-harvest handling.',
  funding: 'PRRI GAA 2025',
  lead: 'Dr. Marissa L. Flores',
  audience: 'rubber farmers',
  topics: 'Rubber production, Tapping, Plantation management',
  documentation: 'Photo, attendance and report',
  programFlow: { file: 'Program_Flow_2025.pdf', size: '0.8 MB' },
  schedule: { dates: 'June 17–19, 2025', time: '8:30 AM – 4:30 PM · 3 days', venue: 'PRRI Training Center, Zamboanga Sibugay', rooms: 'Training Hall A, Training Hall B and Demo Farm Block C' },
  hosts: [
    { name: 'Philippine Rubber Research Institute', role: 'Implementing' as PartnerRole, note: 'Default role, plans and runs the activity' },
    { name: 'DA Region IX', role: 'Funding' as PartnerRole, note: 'GAA 2025 co-funding' },
    { name: 'Zamboanga Sibugay LGU', role: 'Collaborating' as PartnerRole, note: 'Venue and logistics support' },
    { name: 'Rubber Growers Association', role: 'Participating' as PartnerRole, note: 'Nominates 12 farmer-participants' },
  ],
  objectives: [
    'Perform correct tapping on a mature tree',
    'Identify rubber clones suited to their site',
    'Apply basic latex quality control',
  ],
  outcomes: [
    'Participants adopt S/2 d3 tapping on their farms',
    'Participants cascade the training to neighbouring farmers',
  ],
  people: [
    { initials: 'LC', name: 'Dr. Leonilo B. Castor', role: 'Resource person' },
    { initials: 'AL', name: 'Engr. Ana Lucero', role: 'Resource person' },
    { initials: 'DR', name: 'Mr. Dennis Ramos', role: 'Resource person' },
    { initials: 'JF', name: 'Ms. Joy Fabian', role: 'Facilitator' },
    { initials: 'RO', name: 'Mr. Ramil Ocampo', role: 'Facilitator' },
  ],
  progress: { day: 'Day 2 of 3', pct: 43, note: '3 of 7 sessions completed · Registration confirmed' },
};

type MaterialType = 'PowerPoint' | 'PDF' | 'Handout' | 'Image' | 'Word' | 'Link';
export type SampleMaterial = {
  id: string;
  badge: string;
  type: MaterialType;
  title: string;
  meta: string;
  by: string;
  uploaded: string;
  offline?: boolean;
  primary: string;
};
type MaterialGroup = { title: string; items: SampleMaterial[] };

export const materialTypes: ('All types' | MaterialType)[] = ['All types', 'PowerPoint', 'PDF', 'Handout', 'Image', 'Word', 'Link'];

export const materialGroups: MaterialGroup[] = [
  {
    title: 'Session 1 · Introduction to Rubber Production',
    items: [
      { id: 'm1', badge: 'PPT', type: 'PowerPoint', title: 'Rubber Production Introduction', meta: 'PowerPoint · 4.8 MB', by: 'Session 1 · Dr. Leonilo B. Castor', uploaded: 'Uploaded Jun 12, 2025', primary: 'View slides' },
      { id: 'm2', badge: 'PDF', type: 'PDF', title: 'Participant Handbook', meta: 'PDF · 1.9 MB', by: 'Session 1 · Ms. Joy Fabian', uploaded: 'Uploaded Jun 10, 2025', offline: true, primary: 'View' },
    ],
  },
  {
    title: 'Workshop · Latex Handling and Quality Control',
    items: [
      { id: 'm3', badge: 'DOC', type: 'Word', title: 'Latex Quality Checklist', meta: 'Word · 120 KB', by: 'Workshop · Ms. Joy Fabian', uploaded: 'Uploaded Jun 11, 2025', primary: 'View' },
      { id: 'm9', badge: 'PDF', type: 'PDF', title: 'Latex Grading Guide', meta: 'PDF · 1.1 MB', by: 'Workshop · Ms. Joy Fabian', uploaded: 'Uploaded Jun 11, 2025', primary: 'View' },
    ],
  },
  {
    title: 'Session 2 · Rubber Tapping Techniques',
    items: [
      { id: 'm4', badge: 'PDF', type: 'PDF', title: 'Tapping Techniques', meta: 'PDF · 2.6 MB', by: 'Session 2 · Engr. Ana Lucero', uploaded: 'Uploaded Jun 12, 2025', primary: 'View' },
      { id: 'm5', badge: 'PPT', type: 'PowerPoint', title: 'Demonstration Guide', meta: 'PowerPoint · 6.3 MB', by: 'Session 2 · Engr. Ana Lucero', uploaded: 'Uploaded Jun 13, 2025', primary: 'View slides' },
      { id: 'm6', badge: 'IMG', type: 'Image', title: 'Tapping Cut Reference Photo', meta: 'Image · 740 KB', by: 'Session 2 · Engr. Ana Lucero', uploaded: 'Uploaded Jun 13, 2025', primary: 'View' },
    ],
  },
  {
    title: 'Session 3 · Plantation Management',
    items: [
      { id: 'm7', badge: 'HND', type: 'Handout', title: 'Plantation Management Handout', meta: 'Handout · 980 KB', by: 'Session 3 · Mr. Dennis Ramos', uploaded: 'Uploaded Jun 14, 2025', primary: 'View' },
    ],
  },
  {
    title: 'Closing · Reentry Planning and Closing',
    items: [
      { id: 'm10', badge: 'DOC', type: 'Word', title: 'Reentry Plan Template', meta: 'Word · 85 KB', by: 'Closing · Ms. Joy Fabian', uploaded: 'Uploaded Jun 14, 2025', primary: 'View' },
    ],
  },
  {
    title: 'General references',
    items: [
      { id: 'm8', badge: 'LINK', type: 'Link', title: 'PRRI Rubber Production Guide (online)', meta: 'Link · External link', by: 'General reference · Philippine Rubber Research Institute', uploaded: 'Uploaded Jun 09, 2025', primary: 'Open' },
    ],
  },
];

/**
 * The participant's own attendance, one row per session (attendance table): each session has a
 * check-in and a check-out QR code. Late means the check-in came after the grace period.
 */
export type MyAttendance = 'Present' | 'Late' | 'Incomplete' | 'Absent' | 'In session' | 'Upcoming';
export type SessionRecord = { status: MyAttendance; checkIn?: string; checkOut?: string; synced: boolean };

/** Minutes after the start time that still count as on time (set by the organization). */
export const LATE_GRACE_MIN = 15;

/** Sample records for the ongoing activity, keyed by session id. */
export const sampleRecords: Record<string, SessionRecord> = {
  s1: { status: 'Present', checkIn: '8:21 AM', checkOut: '10:34 AM', synced: true },
  s1b: { status: 'Late', checkIn: '11:08 AM', checkOut: '12:02 PM', synced: true },
  s2: { status: 'Incomplete', checkIn: '1:06 PM', synced: true },
  s3: { status: 'In session', checkIn: '8:12 AM', synced: false },
};

/** Sessions that were attended (checked in and out), so the participant may rate them. */
export const attended = (r: SessionRecord) => r.status === 'Present' || r.status === 'Late';

/** Whether a session's feedback can be given, and why not. Late counts; no check-out or no check-in does not. */
export function feedbackGate(r: SessionRecord): { open: boolean; reason: string } {
  switch (r.status) {
    case 'Present':
    case 'Late':
      return { open: true, reason: '' };
    case 'In session':
      return { open: false, reason: 'Opens when you check out' };
    case 'Upcoming':
      return { open: false, reason: 'Opens after you attend this session' };
    case 'Incomplete':
      return { open: false, reason: 'No check-out recorded, so feedback is closed' };
    case 'Absent':
      return { open: false, reason: 'Only participants who attended can give feedback' };
  }
}

export const orgAbout = {
  handle: '@prri',
  type: 'Government agency',
  subscribers: '13.4K subscribers',
  description:
    'An institute under the Department of Agriculture that runs research, development and extension programs to improve the quality and productivity of rubber, especially for smallholder producers and processors.',
  facts: [
    ['Region', 'Zamboanga Sibugay'],
    ['Created by', 'Republic Act 10089'],
    ['Supervising agency', 'Department of Agriculture'],
  ],
};

export const notifications = {
  pending: {
    name: 'DA Bureau of Agricultural Research',
    short: 'DA BAR',
    /** The invitation code behind this invitation, used when it is accepted. */
    code: 'DABAR-0001',
    by: 'Invited by Dir. Marites Ocampo',
    expires: 'Expires Jun 30, 2025',
  },
  revoked: {
    name: 'Lanao Highlands Coconut Board',
    short: 'LHCB',
    when: 'Revoked May 28, 2025',
  },
};

// The three question types the admin console offers (feedback_question.qtype): rating, choice, open text.
type FeedbackQuestion =
  | { id: string; type: 'rating'; label: string; required?: boolean; low: string; high: string }
  | { id: string; type: 'choice'; label: string; required?: boolean; options: string[] }
  | { id: string; type: 'comment'; label: string; required?: boolean };

/** Feedback form. The organization sets these questions, so the app renders whatever list it receives. */
export const feedbackForm: { title: string; intro: string; anonymousAllowed: boolean; questions: FeedbackQuestion[] } = {
  title: 'Activity feedback',
  intro: 'Your answers help the organization improve its trainings.',
  anonymousAllowed: true,
  questions: [
    { id: 'q1', type: 'rating', label: 'The activity objectives were clear.', required: true, low: 'Strongly disagree', high: 'Strongly agree' },
    { id: 'q2', type: 'rating', label: 'The resource persons explained the topics well.', required: true, low: 'Poor', high: 'Excellent' },
    { id: 'q3', type: 'rating', label: 'The materials and activities were useful.', required: true, low: 'Not useful', high: 'Very useful' },
    { id: 'q4', type: 'rating', label: 'Overall, how satisfied are you with this activity?', required: true, low: 'Not satisfied', high: 'Very satisfied' },
    { id: 'q5', type: 'choice', label: 'Would you recommend this activity to others?', required: true, options: ['Yes', 'Maybe', 'No'] },
    { id: 'q6', type: 'comment', label: 'What did you like most about this activity?' },
    { id: 'q7', type: 'comment', label: 'What can we improve?' },
  ],
};

/** Reentry plan fields, as stored by the admin system (reentry_plan). */
export const reentryFields: { id: string; label: string; hint: string; required?: boolean; lines: number }[] = [
  { id: 'summary', label: 'Summary', hint: 'One line about your plan', required: true, lines: 1 },
  { id: 'timeline', label: 'Timeline', hint: 'e.g. August to December 2025', lines: 1 },
  { id: 'details', label: 'Details', hint: 'Describe what you will do back on your farm or in your community.', required: true, lines: 4 },
  { id: 'expected', label: 'Expected result', hint: 'What will change once the plan is done?', lines: 3 },
  { id: 'support', label: 'Support needed', hint: 'Optional. Tools, funding or follow-up from the organization.', lines: 2 },
];

/** Output kinds the admin system accepts (output_submission.kind). */
export const outputKinds = ['Photo', 'File', 'Video'] as const;
export type OutputKind = (typeof outputKinds)[number];

/** Certificate rules for an activity (certificate_rule). The organization sets these. */
export const certificateRules = {
  minAttendance: 80,
  requireFeedback: true,
  requireReentry: true,
  requireOutput: true,
  release: 'Automatic' as 'Automatic' | 'Manual',
};

/**
 * When outputs and the reentry plan open and are due. The organization sets these in the web console,
 * so the app only shows what it receives.
 */
export const submissionRules = {
  /** Outputs are usually asked for within the day of the session they come from. */
  output: { opens: 'session' as 'session' | 'activity', due: 'Within the day of the session' },
  /** The reentry plan is one submission for the whole activity and counts toward the certificate. */
  reentry: { opens: 'activity' as 'session' | 'activity', due: 'June 26, 2025' },
};

/** Categories an organization offers participants (participant_category). */
export const participantCategories = ['Farmer', 'Extension worker', 'Student', 'Cooperative member', 'Other'];

/** Participant profile fields kept by the admin system (participant_profile). */
export const profileExtras = { sex: 'Male', birthDate: 'March 14, 1990', province: 'Zamboanga Sibugay', municipality: 'Ipil' };
/** Overview content of an activity (activity_objective, activity_outcome, activity_partner, staffing). */
export function overviewOf(a: Activity): typeof overview {
  if (a.id === 'rubber-tapping') return overview;
  const agency = findAgency(a.agencyId);
  const host = agency?.short ?? 'Host agency';
  return {
    about: `${a.title} is a ${a.category.toLowerCase()} organized by ${agency?.name ?? 'the host agency'}. Participants learn practical skills they can apply on their own farms and in their communities.`,
    funding: 'Agency Fund',
    lead: `${host} training coordinator`,
    audience: 'participants',
    topics: a.category,
    documentation: 'Photo, attendance and report',
    programFlow: overview.programFlow,
    schedule: { dates: a.dates, time: '8:30 AM – 4:30 PM', venue: a.venue, rooms: 'Main hall and field sites' },
    hosts: [
      { name: agency?.name ?? 'Host agency', role: 'Implementing', note: 'Default role, plans and runs the activity' },
      { name: 'DA Region IX', role: 'Collaborating', note: 'Technical support' },
      { name: 'Local government unit', role: 'Collaborating', note: 'Venue and logistics support' },
    ],
    objectives: [
      `Explain the key practices covered in ${a.title}`,
      'Apply the recommended techniques in a hands-on practicum',
      'Prepare a simple plan to use what was learned back home',
    ],
    outcomes: [
      'Participants can apply the recommended practices',
      'Each participant leaves with a reentry plan',
      `A completion report is filed with ${host}`,
    ],
    people: [
      { initials: 'RP', name: 'Resource person to be announced', role: 'Resource person' },
      { initials: 'FA', name: `${host} facilitators`, role: 'Facilitator' },
    ],
    progress: overview.progress,
  };
}

/** Progress shown on the Overview tab, by activity status. */
export function progressOf(a: Activity) {
  if (a.status === 'Completed') return { day: 'Completed', pct: 100, note: 'All sessions completed' };
  if (a.status === 'Upcoming') return { day: 'Not started', pct: 0, note: a.progress };
  return overview.progress;
}

/** The participant's membership in an organization (agency_membership). */
export const membershipExtras = { affiliation: 'Ipil Rubber Growers Association', status: 'Active' };

/** Updates for the notifications list (notification table). `link` opens an activity. */
export type NotificationItem = {
  id: string;
  agencyShort: string;
  title: string;
  body: string;
  when: string;
  icon: 'time-outline' | 'document-text-outline' | 'megaphone-outline' | 'chatbubble-ellipses-outline' | 'ribbon-outline' | 'mail-unread-outline' | 'lock-closed-outline';
  link?: { agencyId: string; activityId: string };
  /** Opens a page of the app instead of an activity (for example the workspaces, where invitations are answered). */
  to?: '/workspaces';
};

export const notificationItems: NotificationItem[] = [
  { id: 'n1', agencyShort: 'PRRI', title: 'Session starts soon', body: 'Demo Farm: Tapping Practicum begins at 1:00 PM today. Bring boots and a hat.', when: '1 hour ago', icon: 'time-outline', link: { agencyId: 'prri', activityId: 'rubber-tapping' } },
  { id: 'n2', agencyShort: 'PRRI', title: 'New material uploaded', body: '“Demonstration Guide” was added to Session 2: Rubber Tapping Techniques.', when: 'Yesterday', icon: 'document-text-outline', link: { agencyId: 'prri', activityId: 'rubber-tapping' } },
  { id: 'n3', agencyShort: 'MAES', title: 'Registration is open', body: 'Cooperative Bookkeeping Basics is open. Ask MAES for the activity code to join.', when: '2 days ago', icon: 'megaphone-outline', link: { agencyId: 'maes', activityId: 'maes-coop' } },
  { id: 'n4', agencyShort: 'BFAR', title: 'Feedback requested', body: 'Please share your feedback for the Fisherfolk Registration and Safety Seminar.', when: '3 days ago', icon: 'chatbubble-ellipses-outline', link: { agencyId: 'bfar', activityId: 'bfar-fisherfolk' } },
];