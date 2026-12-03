import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, ScrollView, StatusBar, StyleSheet, Switch, View } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBrand } from '@/components/Brand';
import { StatusPill } from '@/components/bits';
import { KeyboardAvoiding } from '@/components/keyboard';
import { Text, TextInput } from '@/components/Text';
import { Button, Card, Chip, PressableScale } from '@/components/ui';
import { api, errorText, MB, toUpload } from '@/lib/api';
import { confirmAction } from '@/lib/confirm';
import { openFile } from '@/lib/files';
import { afterActivityChange, paths, setResource, useResource } from '@/lib/resource';
import type { ActivityDetail, Question, ReentryValues, SubmissionItem } from '@/lib/types';
import { colors, radius } from '@/theme';

type Notify = (message: string) => void;
type Answer = number | string | { up: boolean; tags: string[] };

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/* ------------------------------ Building blocks ------------------------------ */

/** Full-screen form page. It fades in, so the dark screen never slides up. */
function FormModal(props: { visible: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <Modal visible={props.visible} animationType="fade" statusBarTranslucent onRequestClose={props.onClose}>
      <FormPage {...props} />
    </Modal>
  );
}

function FormPage({ onClose, title, children, footer }: { onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  // Inside a screen with a header the top inset reads 0, but this modal also covers the status bar.
  const top = Math.max(insets.top, initialWindowMetrics?.insets.top ?? 0, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0);
  return (
    <KeyboardAvoiding style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.bar, { paddingTop: top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.barBtn}>
          <Ionicons name="close" size={24} color={colors.text} />
        </PressableScale>
        <Text style={styles.barTitle}>{title}</Text>
        <View style={styles.barBtn} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}>
        {children}
      </ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>{footer}</View> : null}
    </KeyboardAvoiding>
  );
}

/** A question card, like one block of a Google Form. */
function QuestionCard({ label, required, error, children }: { label: string; required?: boolean; error?: boolean; children: ReactNode }) {
  return (
    <Card style={[{ gap: 12 }, error && { borderWidth: 1, borderColor: colors.danger }]}>
      <Text style={styles.q}>
        {label}
        {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
      </Text>
      {children}
      {error ? <Text style={styles.error}>This is a required question</Text> : null}
    </Card>
  );
}

/** Header card of a form: coloured top edge, title and a short note. */
function FormHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  const brand = useBrand();
  return (
    <Card style={{ gap: 6, paddingTop: 0 }}>
      <View style={[styles.headerEdge, { backgroundColor: brand.primary }]} />
      <Text style={styles.formTitle}>{title}</Text>
      {subtitle ? <Text style={styles.hint}>{subtitle}</Text> : null}
      {children}
    </Card>
  );
}

type Option = { value: string; label: string; note?: string };

/** Dropdown that opens its options right below the field. */
function Dropdown({ label, value, options, onChange, required }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; required?: boolean }) {
  const brand = useBrand();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <QuestionCard label={label} required={required}>
      <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={() => setOpen((o) => !o)} style={styles.select}>
        <Text style={styles.selectText} numberOfLines={1}>
          {current?.label ?? 'Choose'}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </PressableScale>
      {open && (
        <View style={styles.options}>
          {options.map((o) => (
            <PressableScale
              key={o.value}
              scaleTo={0.99}
              onPress={() => {
                onChange(o.value);
                setOpen(false);
              }}
              style={[styles.option, o.value === value && { backgroundColor: brand.soft }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.optionText}>{o.label}</Text>
                {o.note ? <Text style={styles.hint}>{o.note}</Text> : null}
              </View>
              {o.value === value && <Ionicons name="checkmark" size={18} color={brand.primary} />}
            </PressableScale>
          ))}
        </View>
      )}
    </QuestionCard>
  );
}

/** Underlined answer box, like a long answer in a Google Form. */
function AnswerInput({ value, onChangeText, placeholder, lines, editable = true, maxLength }: { value: string; onChangeText: (t: string) => void; placeholder: string; lines: number; editable?: boolean; maxLength?: number }) {
  const brand = useBrand();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      editable={editable}
      placeholder={placeholder}
      placeholderTextColor={colors.icon}
      multiline={lines > 1}
      maxLength={maxLength}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.answer, { minHeight: 28 * lines }, focused && { borderBottomColor: brand.primary, borderBottomWidth: 2 }]}
    />
  );
}

function Loading({ error, onRetry }: { error?: string; onRetry: () => void }) {
  const brand = useBrand();
  if (!error) return <ActivityIndicator color={brand.primary} style={{ marginTop: 32 }} />;
  return (
    <Card style={{ gap: 10 }}>
      <Text style={styles.optionText}>{error}</Text>
      <Button label="Try again" variant="soft" onPress={onRetry} />
    </Card>
  );
}

/** Saves the fresh activity the server answered with, and marks the lists that count it as stale. */
function applyDetail(detail: ActivityDetail) {
  setResource(paths.activity(detail.activity.id), detail);
  afterActivityChange(detail.agency.id);
}

/* ------------------------------ One feedback question ------------------------------ */

const AGREE = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];
const EMOJI = ['😞', '🙁', '😐', '🙂', '😄'];

function AnswerField({ q, value, onChange }: { q: Question; value: Answer | undefined; onChange: (v: Answer | undefined) => void }) {
  const brand = useBrand();
  const n = typeof value === 'number' ? value : 0;

  if (q.type === 'rating' || q.type === 'stars' || q.type === 'emoji' || q.type === 'agree') {
    return (
      <View style={{ gap: 8 }}>
        <View style={styles.circles}>
          {[1, 2, 3, 4, 5].map((k) => {
            const on = q.type === 'stars' || q.type === 'rating' ? k <= n : k === n;
            const label = q.type === 'agree' ? AGREE[k - 1] : `${k} of 5`;
            return (
              <PressableScale key={k} scaleTo={0.9} accessibilityRole="radio" accessibilityState={{ selected: k === n }} accessibilityLabel={label} onPress={() => onChange(k)} style={styles.circleCell}>
                {q.type === 'stars' ? (
                  <Ionicons name={on ? 'star' : 'star-outline'} size={30} color={on ? '#F59E0B' : colors.icon} />
                ) : q.type === 'emoji' ? (
                  <Text style={[styles.emoji, !on && { opacity: 0.45 }]}>{EMOJI[k - 1]}</Text>
                ) : (
                  <View style={[styles.circle, { borderColor: on ? brand.primary : colors.icon }, on && { backgroundColor: brand.primary }]} />
                )}
                {q.type === 'rating' || q.type === 'agree' ? <Text style={styles.circleNum}>{k}</Text> : null}
              </PressableScale>
            );
          })}
        </View>
        {q.type === 'agree' ? (
          <Text style={[styles.hint, { textAlign: 'center' }]}>{n ? AGREE[n - 1] : 'Strongly disagree … Strongly agree'}</Text>
        ) : q.type === 'rating' ? (
          <View style={styles.between}>
            <Text style={styles.hint}>Poor</Text>
            <Text style={styles.hint}>Excellent</Text>
          </View>
        ) : null}
      </View>
    );
  }

  if (q.type === 'scale10') {
    return (
      <View style={{ gap: 8 }}>
        <View style={styles.scale}>
          {Array.from({ length: 11 }, (_, k) => {
            const on = value === k;
            return (
              <PressableScale key={k} scaleTo={0.9} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${k} of 10`} onPress={() => onChange(k)} style={[styles.scaleCell, { borderColor: on ? brand.primary : colors.border }, on && { backgroundColor: brand.primary }]}>
                <Text style={[styles.scaleNum, on && { color: '#fff' }]}>{k}</Text>
              </PressableScale>
            );
          })}
        </View>
        <View style={styles.between}>
          <Text style={styles.hint}>Not likely</Text>
          <Text style={styles.hint}>Very likely</Text>
        </View>
      </View>
    );
  }

  if (q.type === 'thumbs') {
    const v = typeof value === 'object' ? value : undefined;
    return (
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[true, false].map((up) => {
            const on = v?.up === up;
            return (
              <PressableScale key={String(up)} scaleTo={0.95} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={up ? 'Thumbs up' : 'Thumbs down'} onPress={() => onChange({ up, tags: v?.tags ?? [] })} style={[styles.thumb, { borderColor: on ? brand.primary : colors.border }, on && { backgroundColor: brand.soft }]}>
                <Ionicons name={up ? (on ? 'thumbs-up' : 'thumbs-up-outline') : on ? 'thumbs-down' : 'thumbs-down-outline'} size={24} color={on ? brand.primary : colors.muted} />
              </PressableScale>
            );
          })}
        </View>
        {v && q.options.length > 0 && (
          <View style={styles.kinds}>
            {q.options.map((t) => (
              <Chip key={t} label={t} active={v.tags.includes(t)} onPress={() => onChange({ ...v, tags: v.tags.includes(t) ? v.tags.filter((x) => x !== t) : [...v.tags, t] })} />
            ))}
          </View>
        )}
      </View>
    );
  }

  if (q.type === 'choice') {
    return (
      <View style={{ gap: 2 }}>
        {q.options.map((o) => {
          const on = value === o;
          return (
            <PressableScale key={o} scaleTo={0.99} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o)} style={styles.choice}>
              <View style={[styles.radio, { borderColor: on ? brand.primary : colors.icon }]}>{on && <View style={[styles.radioDot, { backgroundColor: brand.primary }]} />}</View>
              <Text style={[styles.optionText, { flex: 1 }]}>{o}</Text>
            </PressableScale>
          );
        })}
      </View>
    );
  }

  return <AnswerInput value={typeof value === 'string' ? value : ''} onChangeText={(t) => onChange(t)} placeholder="Your answer" lines={2} maxLength={2000} />;
}

/* ------------------------------ Session feedback ------------------------------ */

const FEEDBACK_TONE = { open: 'info', submitted: 'ok', locked: 'muted', 'not-attended': 'warn' } as const;

/** Rates one session with the form the organization set for that day. */
function FeedbackForm({ visible, onClose, activityId, sessionId, notify }: { visible: boolean; onClose: () => void; activityId: string; sessionId?: string; notify: Notify }) {
  const brand = useBrand();
  const res = useResource<ActivityDetail>(visible && activityId ? paths.activity(activityId) : null);
  const detail = res.data;
  const sessions = detail?.feedback?.sessions ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [anonymous, setAnonymous] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const chosen = sessions.find((x) => x.id === (picked ?? sessionId)) ?? sessions.find((x) => x.state === 'open') ?? sessions[0];
  const form = chosen ? detail?.feedback?.forms.find((f) => f.day === chosen.day) : undefined;
  const questions = form?.questions ?? [];
  const empty = (v: Answer | undefined) => v === undefined || v === '' || (typeof v === 'string' && !v.trim());
  const missing = (q: Question) => tried && q.required && empty(answers[q.id]);

  const reset = () => {
    setAnswers({});
    setAnonymous(false);
    setTried(false);
  };
  const close = () => {
    onClose();
    setPicked(null);
    reset();
  };

  const submit = async () => {
    if (!chosen || busy) return;
    setTried(true);
    if (questions.some((q) => q.required && empty(answers[q.id]))) return;
    setBusy(true);
    try {
      const next = await api.post<ActivityDetail>('/api/mobile/feedback', { sessionId: chosen.id, answers, anonymous, clientId: newId() });
      applyDetail(next);
      notify('Thank you. Your feedback was sent.');
      reset();
      const another = next.feedback?.sessions.find((x) => x.state === 'open');
      if (another) setPicked(another.id);
      else close();
    } catch (e) {
      notify(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const canSend = chosen?.state === 'open';

  return (
    <FormModal
      visible={visible}
      onClose={close}
      title="Session feedback"
      footer={
        canSend ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Clear form" variant="soft" style={{ flex: 1 }} onPress={reset} />
            <Button label={busy ? 'Sending…' : 'Submit'} disabled={busy} style={{ flex: 1 }} onPress={submit} />
          </View>
        ) : (
          <Button label="Close" variant="soft" onPress={close} />
        )
      }
    >
      {!detail ? (
        <Loading error={res.error} onRetry={res.refresh} />
      ) : !detail.feedback || sessions.length === 0 ? (
        <Card>
          <Text style={styles.optionText}>{detail.registered ? 'This activity has no feedback forms yet.' : 'Register for this activity to give feedback.'}</Text>
        </Card>
      ) : (
        <>
          <FormHeader title={detail.activity.title} subtitle="Your answers help the organization improve its sessions.">
            <View style={styles.row}>{canSend ? <Text style={[styles.hint, { color: colors.danger }]}>* Required</Text> : null}</View>
          </FormHeader>

          <Dropdown
            label="Session"
            required
            value={chosen?.id ?? ''}
            onChange={(v) => {
              setPicked(v);
              reset();
            }}
            options={sessions.map((x) => ({ value: x.id, label: `Day ${x.day} · ${x.title}`, note: x.note }))}
          />

          {chosen && !canSend ? (
            <Card style={styles.stateCard}>
              <StatusPill label={chosen.state === 'submitted' ? 'Submitted' : chosen.state === 'locked' ? 'Not open yet' : 'Check-in needed'} tone={FEEDBACK_TONE[chosen.state]} />
              <Text style={[styles.optionText, { flex: 1 }]}>{chosen.note}</Text>
            </Card>
          ) : (
            <>
              {questions.map((q) => (
                <QuestionCard key={q.id} label={q.text} required={q.required} error={missing(q)}>
                  <AnswerField q={q} value={answers[q.id]} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v as Answer }))} />
                </QuestionCard>
              ))}
              <Card style={styles.anon}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.q}>Send anonymously</Text>
                  <Text style={styles.hint}>Staff see your answers without your name.</Text>
                </View>
                <Switch value={anonymous} onValueChange={setAnonymous} trackColor={{ true: brand.primary, false: colors.border }} />
              </Card>
            </>
          )}
        </>
      )}
    </FormModal>
  );
}

/* ------------------------------ Reentry plan ------------------------------ */

const REENTRY_FIELDS: { id: keyof ReentryValues; label: string; hint: string; required?: boolean; lines: number; max: number }[] = [
  { id: 'summary', label: 'What will you do?', hint: 'One sentence, e.g. Set up a tapping schedule on our farm', required: true, lines: 1, max: 255 },
  { id: 'timeline', label: 'When will you do it?', hint: 'e.g. July to September', lines: 1, max: 255 },
  { id: 'details', label: 'How will you do it?', hint: 'The steps you will take', required: true, lines: 5, max: 10000 },
  { id: 'expected', label: 'What result do you expect?', hint: 'What will be different', lines: 3, max: 5000 },
  { id: 'support', label: 'What help do you need?', hint: 'From the organization or others', lines: 3, max: 5000 },
];

type PickedFile = { uri: string; name: string; mime?: string | null; size?: number | null; base64?: string | null };
type Draft = { values: ReentryValues; doc: PickedFile | null };
const draftKey = (activityId: string) => `unifyle.reentry.draft.${activityId}`;

const DOC_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png'];

async function pickDocument(types: string[] | string, maxMb: number, notify: Notify): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  if (a.size && a.size > maxMb * MB) {
    notify(`That file is too big. Choose one under ${maxMb} MB.`);
    return null;
  }
  return { uri: a.uri, name: a.name, mime: a.mimeType, size: a.size };
}

function ReentryForm({ visible, onClose, activityId, notify }: { visible: boolean; onClose: () => void; activityId: string; notify: Notify }) {
  const brand = useBrand();
  const res = useResource<ActivityDetail>(visible && activityId ? paths.activity(activityId) : null);
  const detail = res.data;
  const plan = detail?.reentry;
  const submitted = plan?.status === 'submitted';
  const [draft, setDraft] = useState<Draft>({ values: {}, doc: null });
  const [hasDraft, setHasDraft] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  // a draft lives on this phone until it is submitted
  useEffect(() => {
    if (!visible || !activityId) return;
    let live = true;
    AsyncStorage.getItem(draftKey(activityId))
      .then((raw) => {
        if (!live) return;
        const saved = raw ? (JSON.parse(raw) as Draft) : null;
        setDraft(saved ?? { values: {}, doc: null });
        setHasDraft(!!saved);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visible, activityId]);

  const values = submitted ? plan!.values : draft.values;
  const missing = (f: (typeof REENTRY_FIELDS)[number]) => tried && !submitted && !!f.required && !values[f.id]?.trim();

  const close = () => {
    onClose();
    setTried(false);
  };

  const saveDraft = async () => {
    await AsyncStorage.setItem(draftKey(activityId), JSON.stringify(draft)).catch(() => {});
    setHasDraft(true);
    notify('Draft saved on this phone');
    close();
  };

  const submit = async () => {
    if (busy || !detail) return;
    setTried(true);
    if (REENTRY_FIELDS.some((f) => f.required && !draft.values[f.id]?.trim())) return;
    setBusy(true);
    try {
      const document = draft.doc ? await toUpload(draft.doc.uri, draft.doc.name, draft.doc.mime) : null;
      const next = await api.put<ActivityDetail>(`/api/mobile/reentry/${activityId}`, { values: draft.values, document, clientId: newId() }, { timeoutMs: 120000 });
      applyDetail(next);
      AsyncStorage.removeItem(draftKey(activityId)).catch(() => {});
      setHasDraft(false);
      notify('Reentry plan submitted');
      close();
    } catch (e) {
      notify(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const attach = async () => {
    try {
      const doc = await pickDocument(DOC_TYPES, 10, notify);
      if (doc) setDraft((d) => ({ ...d, doc }));
    } catch {
      notify('Could not open your files');
    }
  };

  const docName = submitted ? plan?.document?.name : draft.doc?.name;

  return (
    <FormModal
      visible={visible}
      onClose={close}
      title="Reentry plan"
      footer={
        !detail || submitted || !detail.registered ? (
          <Button label="Close" variant="soft" onPress={close} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Save draft" variant="soft" style={{ flex: 1 }} disabled={busy} onPress={saveDraft} />
            <Button label={busy ? 'Submitting…' : 'Submit plan'} style={{ flex: 1 }} disabled={busy} onPress={submit} />
          </View>
        )
      }
    >
      {!detail ? (
        <Loading error={res.error} onRetry={res.refresh} />
      ) : !detail.registered ? (
        <Card>
          <Text style={styles.optionText}>Register for this activity to send a reentry plan.</Text>
        </Card>
      ) : (
        <>
          <FormHeader title={detail.activity.title} subtitle="How you will use what you learned, once you are back home or at work.">
            <View style={styles.row}>
              {submitted ? (
                <StatusPill label={`Submitted ${plan?.submitted ?? ''}`.trim()} tone="ok" />
              ) : hasDraft ? (
                <StatusPill label="Draft on this phone" tone="info" />
              ) : (
                <Text style={[styles.hint, { color: colors.danger }]}>* Required</Text>
              )}
            </View>
          </FormHeader>

          {REENTRY_FIELDS.map((f) => (
            <QuestionCard key={f.id} label={f.label} required={f.required} error={missing(f)}>
              <AnswerInput
                value={values[f.id] ?? ''}
                editable={!submitted}
                maxLength={f.max}
                onChangeText={(t) => setDraft((d) => ({ ...d, values: { ...d.values, [f.id]: t } }))}
                placeholder={f.hint}
                lines={f.lines}
              />
            </QuestionCard>
          ))}

          <QuestionCard label="Attached document (optional)">
            {docName ? (
              <PressableScale
                scaleTo={0.99}
                accessibilityRole="button"
                disabled={!submitted || !plan?.document}
                onPress={() => plan?.document && openFile(plan.document).catch((e) => notify(errorText(e)))}
                style={styles.file}
              >
                <Ionicons name="document-text-outline" size={22} color={brand.primary} />
                <Text style={[styles.optionText, { flex: 1 }]} numberOfLines={1}>
                  {docName}
                </Text>
                {!submitted && (
                  <PressableScale accessibilityRole="button" accessibilityLabel="Remove document" scaleTo={0.9} onPress={() => setDraft((d) => ({ ...d, doc: null }))}>
                    <Ionicons name="close-circle" size={20} color={colors.muted} />
                  </PressableScale>
                )}
              </PressableScale>
            ) : submitted ? (
              <Text style={styles.hint}>No document attached.</Text>
            ) : (
              <PressableScale scaleTo={0.98} accessibilityRole="button" onPress={attach} style={[styles.drop, { borderColor: brand.primary, backgroundColor: brand.soft }]}>
                <Ionicons name="attach" size={26} color={brand.primary} />
                <Text style={[styles.dropText, { color: brand.dark }]}>Attach a document</Text>
                <Text style={styles.hint}>PDF, Word or a photo, up to 10 MB</Text>
              </PressableScale>
            )}
          </QuestionCard>
        </>
      )}
    </FormModal>
  );
}

/* ------------------------------ Output submissions ------------------------------ */

const OUTPUT_KINDS = ['Photo', 'File', 'Video'] as const;
type OutputKind = (typeof OUTPUT_KINDS)[number];
const KIND_ICON: Record<OutputKind, React.ComponentProps<typeof Ionicons>['name']> = {
  Photo: 'image-outline',
  File: 'document-text-outline',
  Video: 'videocam-outline',
};
const WHOLE = 'whole';

function OutputForm({ visible, onClose, activityId, notify }: { visible: boolean; onClose: () => void; activityId: string; notify: Notify }) {
  const brand = useBrand();
  const res = useResource<ActivityDetail>(visible && activityId ? paths.activity(activityId) : null);
  const detail = res.data;
  const outputs = detail?.outputs ?? [];
  const sessions = (detail?.days ?? []).flatMap((d) => d.sessions);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<OutputKind>('Photo');
  const [session, setSession] = useState(WHOLE);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = detail?.certificate?.state === 'Released';

  const reset = () => {
    setTitle('');
    setKind('Photo');
    setSession(WHOLE);
    setFile(null);
    setTried(false);
  };
  const close = () => {
    onClose();
    reset();
  };

  const pickMedia = async (from: 'library' | 'camera') => {
    const video = kind === 'Video';
    if (from === 'camera') {
      const ok = await ImagePicker.requestCameraPermissionsAsync();
      if (!ok.granted) return notify('Allow camera access to take a photo or video');
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: [video ? 'videos' : 'images'], quality: 0.8, videoMaxDuration: 120 };
    const r = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const limit = video ? 20 : 10;
    if (a.fileSize && a.fileSize > limit * MB) return notify(`That ${video ? 'video' : 'photo'} is too big. Choose one under ${limit} MB.`);
    const ext = video ? 'mp4' : 'jpg';
    setFile({ uri: a.uri, name: a.fileName ?? `output-${Date.now()}.${ext}`, mime: a.mimeType, size: a.fileSize });
  };

  const choose = async (from: 'library' | 'camera' | 'files') => {
    try {
      if (from === 'files') {
        const doc = await pickDocument(kind === 'File' ? '*/*' : kind === 'Video' ? 'video/*' : 'image/*', kind === 'Video' ? 20 : 10, notify);
        if (doc) setFile(doc);
      } else await pickMedia(from);
    } catch {
      notify('Could not open your files');
    }
  };

  const submit = async () => {
    if (busy || !detail) return;
    setTried(true);
    if (!title.trim() || !file) return;
    setBusy(true);
    try {
      const upload = await toUpload(file.uri, file.name, file.mime);
      const next = await api.post<ActivityDetail>(
        '/api/mobile/outputs',
        { activityId, title: title.trim(), kind, sessionId: session === WHOLE ? null : session, file: upload, clientId: newId() },
        { timeoutMs: 180000 },
      );
      applyDetail(next);
      notify('Output submitted');
      reset();
    } catch (e) {
      notify(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string, name: string) => {
    if (!(await confirmAction('Remove this output?', name, 'Remove'))) return;
    try {
      applyDetail(await api.del<ActivityDetail>(`/api/mobile/outputs/${id}`));
      notify('Output removed');
    } catch (e) {
      notify(errorText(e));
    }
  };

  return (
    <FormModal visible={visible} onClose={close} title="Output submission" footer={<Button label="Done" variant="soft" onPress={close} />}>
      {!detail ? (
        <Loading error={res.error} onRetry={res.refresh} />
      ) : !detail.registered ? (
        <Card>
          <Text style={styles.optionText}>Register for this activity to submit outputs.</Text>
        </Card>
      ) : (
        <>
          <FormHeader title={detail.activity.title} subtitle="Photos, documents or videos of what you made or did in this activity." />

          {locked ? (
            <Card>
              <Text style={styles.optionText}>Your certificate is released, so your outputs are final.</Text>
            </Card>
          ) : (
            <>
              <QuestionCard label="Title" required error={tried && !title.trim()}>
                <AnswerInput value={title} onChangeText={setTitle} placeholder="e.g. Tapping practicum photo" lines={1} maxLength={255} />
              </QuestionCard>

              <QuestionCard label="Type" required>
                <View style={styles.kinds}>
                  {OUTPUT_KINDS.map((k) => (
                    <Chip
                      key={k}
                      label={k}
                      active={kind === k}
                      onPress={() => {
                        setKind(k);
                        setFile(null);
                      }}
                    />
                  ))}
                </View>
              </QuestionCard>

              <Dropdown
                label="Session"
                value={session}
                onChange={setSession}
                options={[{ value: WHOLE, label: 'Whole activity' }, ...sessions.map((x) => ({ value: x.id, label: x.title, note: `${x.kind} · ${x.date}` }))]}
              />

              <QuestionCard label="File" required error={tried && !file}>
                {file ? (
                  <View style={styles.file}>
                    <Ionicons name={KIND_ICON[kind]} size={22} color={brand.primary} />
                    <Text style={[styles.optionText, { flex: 1 }]} numberOfLines={1}>
                      {file.name}
                    </Text>
                    <PressableScale accessibilityRole="button" accessibilityLabel="Remove file" scaleTo={0.9} onPress={() => setFile(null)}>
                      <Ionicons name="close-circle" size={20} color={colors.muted} />
                    </PressableScale>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    {kind !== 'File' && (
                      <PressableScale scaleTo={0.98} accessibilityRole="button" onPress={() => choose('library')} style={[styles.drop, { borderColor: brand.primary, backgroundColor: brand.soft }]}>
                        <Ionicons name="cloud-upload-outline" size={30} color={brand.primary} />
                        <Text style={[styles.dropText, { color: brand.dark }]}>Choose a {kind.toLowerCase()}</Text>
                        <Text style={styles.hint}>Up to {kind === 'Video' ? 20 : 10} MB</Text>
                      </PressableScale>
                    )}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {kind !== 'File' && Platform.OS !== 'web' && (
                        <Button label={kind === 'Video' ? 'Record video' : 'Take photo'} variant="soft" style={{ flex: 1 }} onPress={() => choose('camera')} />
                      )}
                      <Button label={kind === 'File' ? 'Choose a file (up to 10 MB)' : 'From files'} variant="soft" style={{ flex: 1 }} onPress={() => choose('files')} />
                    </View>
                  </View>
                )}
              </QuestionCard>

              <Button label={busy ? 'Uploading…' : 'Submit output'} disabled={busy} onPress={submit} />
            </>
          )}

          {outputs.length > 0 && (
            <>
              <Text style={styles.q}>Submitted ({outputs.length})</Text>
              <Card style={{ paddingVertical: 4 }}>
                {outputs.map((o, i) => (
                  <PressableScale key={o.id} scaleTo={0.99} accessibilityRole="button" onPress={() => openFile(o).catch((e) => notify(errorText(e)))} style={[styles.checkRow, i > 0 && styles.checkBorder]}>
                    <View style={[styles.kindIcon, { backgroundColor: brand.soft }]}>
                      <Ionicons name={KIND_ICON[o.kind]} size={20} color={brand.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{o.title}</Text>
                      <Text style={styles.hint}>
                        {o.kind} · {o.session || 'Whole activity'} · {o.size}
                      </Text>
                    </View>
                    {!locked && (
                      <PressableScale accessibilityRole="button" accessibilityLabel={`Remove ${o.title}`} scaleTo={0.9} hitSlop={8} onPress={() => remove(o.id, o.title)}>
                        <Ionicons name="trash-outline" size={18} color={colors.muted} />
                      </PressableScale>
                    )}
                  </PressableScale>
                ))}
              </Card>
            </>
          )}
        </>
      )}
    </FormModal>
  );
}

/* ------------------------------ Hook that hosts the forms ------------------------------ */

type Open = { kind: 'feedback' | 'reentry' | 'outputs'; activityId: string; sessionId?: string } | null;

/** Opens the three forms from any screen, for any activity the participant is registered for. */
export function useSubmissionForms(notify: Notify) {
  const [open, setOpen] = useState<Open>(null);
  const [last, setLast] = useState<NonNullable<Open>>({ kind: 'feedback', activityId: '' });
  const show = (next: NonNullable<Open>) => {
    setLast(next);
    setOpen(next);
  };
  const close = () => setOpen(null);

  const opener = {
    feedback: (activityId: string, sessionId?: string) => show({ kind: 'feedback', activityId, sessionId }),
    reentry: (activityId: string) => show({ kind: 'reentry', activityId }),
    outputs: (activityId: string) => show({ kind: 'outputs', activityId }),
  };

  const node = (
    <>
      <FeedbackForm visible={open?.kind === 'feedback'} onClose={close} activityId={last.activityId} sessionId={last.sessionId} notify={notify} />
      <ReentryForm visible={open?.kind === 'reentry'} onClose={close} activityId={last.activityId} notify={notify} />
      <OutputForm visible={open?.kind === 'outputs'} onClose={close} activityId={last.activityId} notify={notify} />
    </>
  );
  return { open: opener, node };
}

export type FormOpener = ReturnType<typeof useSubmissionForms>['open'];

/* ------------------------------ Checklist ------------------------------ */

type Row = { key: string; label: string; done: boolean; note?: string; onPress: () => void; locked: boolean };

function Rows({ rows }: { rows: Row[] }) {
  const brand = useBrand();
  return (
    <View>
      {rows.map((r, i) => (
        <PressableScale key={r.key} scaleTo={0.98} accessibilityRole="button" disabled={r.locked} onPress={r.onPress} style={[styles.checkRow, i > 0 && styles.checkBorder]}>
          <Ionicons name={r.locked ? 'lock-closed-outline' : r.done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={r.done && !r.locked ? brand.primary : colors.icon} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{r.label}</Text>
            {r.note ? <Text style={styles.hint}>{r.note}</Text> : null}
          </View>
          {!r.locked && <Ionicons name="chevron-forward" size={16} color={colors.muted} />}
        </PressableScale>
      ))}
    </View>
  );
}

/**
 * Feedback, reentry plan and output submission for one activity, each with a check mark once done.
 * Feedback opens session by session; the plan and outputs open once the activity has started.
 */
export function ChecklistRows({ detail, open }: { detail: ActivityDetail; open: FormOpener }) {
  const id = detail.activity.id;
  const notStarted = detail.activity.status === 'Upcoming';
  const sessions = detail.feedback?.sessions ?? [];
  const rated = sessions.filter((x) => x.state === 'submitted').length;
  const ready = sessions.filter((x) => x.state === 'open').length;
  const plan = detail.reentry?.status ?? 'none';
  const outputs = detail.outputs.length;
  const feedbackOk = detail.certificate?.requirements.find((r) => r.key === 'feedback')?.ok ?? rated > 0;

  return (
    <Rows
      rows={[
        {
          key: 'feedback',
          label: 'Session feedback',
          done: feedbackOk && ready === 0 && rated > 0,
          note: sessions.length === 0 ? 'No feedback forms yet' : `${rated} of ${sessions.length} sessions rated${ready ? ` · ${ready} ready to rate` : ''}`,
          onPress: () => open.feedback(id),
          locked: !detail.registered || sessions.length === 0,
        },
        {
          key: 'reentry',
          label: 'Reentry plan',
          done: plan === 'submitted',
          note: notStarted ? undefined : plan === 'submitted' ? `Submitted ${detail.reentry?.submitted ?? ''}`.trim() : 'Not submitted',
          onPress: () => open.reentry(id),
          locked: !detail.registered || notStarted,
        },
        {
          key: 'outputs',
          label: 'Output submission',
          done: outputs > 0,
          note: notStarted ? undefined : outputs > 0 ? `${outputs} submitted` : 'Not submitted',
          onPress: () => open.outputs(id),
          locked: !detail.registered || notStarted,
        },
      ]}
    />
  );
}

/** The same three rows from the summary on the To-do page (counts only, no sessions). */
export function SummaryRows({ item, open }: { item: SubmissionItem; open: FormOpener }) {
  const id = item.activity.id;
  const notStarted = item.activity.status === 'Upcoming';
  const feedback = item.certificate.requirements.find((r) => r.key === 'feedback');
  return (
    <Rows
      rows={[
        {
          key: 'feedback',
          label: 'Session feedback',
          done: !!feedback?.ok,
          note: notStarted ? undefined : feedback?.note ?? (item.feedback ? `${item.feedback} sent` : 'Not sent'),
          onPress: () => open.feedback(id),
          locked: notStarted,
        },
        {
          key: 'reentry',
          label: 'Reentry plan',
          done: item.reentry.status === 'submitted',
          note: notStarted ? undefined : item.reentry.status === 'submitted' ? `Submitted ${item.reentry.submitted ?? ''}`.trim() : 'Not submitted',
          onPress: () => open.reentry(id),
          locked: notStarted,
        },
        {
          key: 'outputs',
          label: 'Output submission',
          done: item.outputs > 0,
          note: notStarted ? undefined : item.outputs > 0 ? `${item.outputs} submitted` : 'Not submitted',
          onPress: () => open.outputs(id),
          locked: notStarted,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 8, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  barBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  barTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  headerEdge: { height: 8, marginHorizontal: -14, marginBottom: 12, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  formTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  q: { fontSize: 14, fontWeight: '600', color: colors.text, lineHeight: 20 },
  error: { fontSize: 12, color: colors.danger },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12 },
  selectText: { flex: 1, fontSize: 14, color: colors.text },
  options: { borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, paddingVertical: 8 },
  optionText: { fontSize: 14, color: colors.text, lineHeight: 20 },
  answer: { fontSize: 14, color: colors.text, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 6, textAlignVertical: 'top' },
  circles: { flexDirection: 'row', justifyContent: 'space-between' },
  circleCell: { alignItems: 'center', gap: 4, minWidth: 48, minHeight: 44, justifyContent: 'center' },
  circle: { width: 32, height: 32, borderRadius: 16, borderWidth: 2 },
  circleNum: { fontSize: 12, color: colors.muted },
  emoji: { fontSize: 30 },
  scale: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  scaleCell: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  scaleNum: { fontSize: 14, fontWeight: '600', color: colors.text },
  thumb: { flex: 1, minHeight: 52, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  drop: { alignItems: 'center', gap: 4, paddingVertical: 24, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed' },
  dropText: { fontSize: 14, fontWeight: '600' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  anon: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stateCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kindIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  checkBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
});
