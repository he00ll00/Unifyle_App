import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '@/components/bits';
import { KeyboardStickyView } from '@/components/keyboard';
import { Text, TextInput } from '@/components/Text';
import { Button, PressableScale } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { paths, reload, useResource } from '@/lib/resource';
import type { ChatGroup, ChatThread } from '@/lib/types';
import { MESSAGE_LIMIT, useStore } from '@/store/AppStore';
import { colors, makeBrand } from '@/theme';

const ICON = { 'Agency-wide group': 'people-outline', 'Activity group': 'calendar-outline', 'Direct message': 'person-outline' } as const;
const POLL_MS = 5000;

/**
 * An organization's chats: the agency-wide group, one group per activity the participant registered for,
 * and direct conversations with the organization. Same data as the console's Messaging page.
 */
export default function GroupChat() {
  const { agencyId, group, activity } = useLocalSearchParams<{ agencyId: string; group?: string; activity?: string }>();
  const { agencies, hydrated, online } = useStore();
  const agency = agencies.find((a) => a.id === agencyId);
  const listPath = paths.messaging(agencyId);
  const list = useResource<{ groups: ChatGroup[] }>(agency ? listPath : null);
  const [picked, setPicked] = useState<number | null>(group ? Number(group) : null);
  const [choosing, setChoosing] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  if (!hydrated) return null;
  if (!agency) return <Text style={s.unavailable}>This chat is unavailable.</Text>;

  const brand = makeBrand(agency.brand);
  const groups = list.data?.groups ?? [];
  // Opened from an activity: only that activity's group, so another chat is never mistaken for it.
  const current =
    groups.find((g) => g.id === picked) ??
    (activity ? groups.find((g) => String(g.activityId) === activity) : (groups.find((g) => g.type === 'Agency-wide group') ?? groups[0]));

  const contact = async () => {
    setContactError(null);
    try {
      const res = await api.post<{ created: number; groups: ChatGroup[] }>(`${listPath}/contact`);
      setPicked(res.created);
      setChoosing(false);
      reload(listPath);
    } catch (e) {
      setContactError(errorText(e));
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: `${agency.short} messages`,
          headerTitleStyle: { color: brand.dark, fontSize: 16, fontFamily: 'Inter_600SemiBold' },
        }}
      />
      <View style={s.screen}>
        <View style={s.identity}>
          <View style={[s.icon, { backgroundColor: brand.soft }]}>
            <Ionicons name={current ? ICON[current.type] : 'chatbubbles-outline'} size={22} color={brand.dark} />
          </View>
          <View style={s.identityCopy}>
            <Text accessibilityRole="header" style={[s.title, { color: brand.dark }]} numberOfLines={2}>
              {current?.name ?? agency.name}
            </Text>
            <Text style={s.meta}>{current ? `${current.type} · ${current.members} member${current.members === 1 ? '' : 's'}` : activity ? 'Activity chat' : 'Messages'}</Text>
          </View>
          <PressableScale accessibilityRole="button" accessibilityLabel="All chats" onPress={() => setChoosing(true)} style={s.switchButton}>
            <Ionicons name="albums-outline" size={18} color={brand.dark} />
            <Text style={[s.switchLabel, { color: brand.dark }]}>Chats{groups.some((g) => g.unread && g.id !== current?.id) ? ' •' : ''}</Text>
          </PressableScale>
        </View>

        {list.loading ? (
          <ActivityIndicator color={brand.primary} style={{ marginTop: 32 }} />
        ) : !current ? (
          <View style={s.emptyBox}>
            <Text style={s.empty}>
              {list.error ?? (activity ? `This activity has no group chat yet. It appears here once ${agency.short} creates it.` : `${agency.short} has no group chats for you yet.`)}
            </Text>
            {activity ? <Button label="Check again" onPress={() => reload(listPath)} /> : null}
            {activity && groups.length > 0 ? <Button label="See other chats" variant="soft" onPress={() => setChoosing(true)} /> : null}
            <Button label="Message the organization" variant={activity ? 'soft' : undefined} onPress={contact} />
            {contactError && <Text style={s.error}>{contactError}</Text>}
          </View>
        ) : (
          <Conversation key={current.id} agencyId={agencyId} group={current} brandDark={brand.dark} brandSoft={brand.soft} online={online} onSent={() => reload(listPath)} />
        )}

        <BottomSheet visible={choosing} title={`${agency.short} chats`} onClose={() => setChoosing(false)}>
          <ScrollView style={s.groupList}>
            {groups.map((g) => (
              <PressableScale
                key={g.id}
                accessibilityRole="button"
                onPress={() => {
                  setPicked(g.id);
                  setChoosing(false);
                }}
                style={[s.groupRow, g.id === current?.id && { backgroundColor: brand.soft }]}
              >
                <Ionicons name={ICON[g.type]} size={18} color={brand.dark} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.groupTitle, { color: brand.dark }]} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text style={s.meta} numberOfLines={1}>
                    {g.last ? `${g.last.text} · ${g.last.time}` : g.type}
                  </Text>
                </View>
                {g.unread > 0 && (
                  <View style={[s.count, { backgroundColor: brand.dark }]}>
                    <Text style={s.countText}>{g.unread}</Text>
                  </View>
                )}
              </PressableScale>
            ))}
          </ScrollView>
          <Button label="Message the organization" variant="soft" onPress={contact} />
          {contactError && <Text style={s.error}>{contactError}</Text>}
        </BottomSheet>
      </View>
    </>
  );
}

function Conversation({ agencyId, group, brandDark, brandSoft, online, onSent }: {
  agencyId: string;
  group: ChatGroup;
  brandDark: string;
  brandSoft: string;
  online: boolean;
  onSent: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const path = paths.thread(agencyId, group.id);
  const thread = useResource<ChatThread>(path);
  const listRef = useRef<FlatList<ChatThread['messages'][number]>>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const messages = thread.data?.messages ?? [];
  const canPost = thread.data?.canPost !== false;
  const canSend = online && canPost && draft.trim().length > 0 && !sending;

  // new messages from others show up while the chat is open
  useFocusEffect(
    useCallback(() => {
      const t = setInterval(() => reload(path), POLL_MS);
      return () => clearInterval(t);
    }, [path]),
  );

  async function send() {
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      await api.post(`${path}/messages`, { text: draft.trim() });
      setDraft('');
      await reload(path);
      onSent();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <Text style={s.notice} accessibilityLiveRegion="polite">
        {!online ? 'You’re offline. Reconnect to send a message.' : !canPost ? (group.adminsOnly ? 'Only group admins can post here.' : 'Posting is turned off for you in this group.') : 'Messages are seen by everyone in this chat.'}
      </Text>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => String(m.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.history}
        onContentSizeChange={() => {
          if (messages.length > 0) listRef.current?.scrollToEnd({ animated: false });
        }}
        ListEmptyComponent={thread.loading ? <ActivityIndicator color={brandDark} style={{ marginTop: 24 }} /> : <Text style={s.empty}>{thread.error ?? 'No messages yet. Say hello.'}</Text>}
        renderItem={({ item, index }) => {
          const newDay = index === 0 || messages[index - 1].day !== item.day;
          return (
            <View style={{ gap: 6 }}>
              {newDay && <Text style={s.day}>{item.day}</Text>}
              <View style={[s.bubble, item.mine ? [s.mine, { backgroundColor: brandSoft }] : s.theirs]}>
                {!item.mine && <Text style={[s.who, { color: brandDark }]}>{item.who}</Text>}
                <Text style={s.body}>{item.text}</Text>
                <Text style={s.timestamp}>{item.time}</Text>
              </View>
            </View>
          );
        }}
      />

      <KeyboardStickyView style={s.footer}>
        {error && (
          <Text accessibilityLiveRegion="polite" style={s.error}>
            {error}
          </Text>
        )}
        <View style={[s.composer, { paddingBottom: Math.max(10, bottom) }]}>
          <TextInput
            accessibilityLabel="Message"
            placeholder={canPost ? 'Type a message' : 'You can’t post here'}
            placeholderTextColor={colors.muted}
            editable={canPost}
            multiline
            maxLength={MESSAGE_LIMIT}
            value={draft}
            onChangeText={setDraft}
            style={s.input}
          />
          <PressableScale accessibilityRole="button" accessibilityLabel="Send message" disabled={!canSend} onPress={send} style={[s.send, { backgroundColor: canSend ? brandDark : colors.border }]}>
            {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={18} color={canSend ? '#fff' : colors.muted} />}
          </PressableScale>
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const s = StyleSheet.create({
  unavailable: { padding: 20, textAlign: 'center', color: colors.muted },
  screen: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', backgroundColor: colors.bg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: '#fff' },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  identityCopy: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13, color: colors.muted },
  switchButton: { minHeight: 44, minWidth: 52, alignItems: 'center', justifyContent: 'center', gap: 3 },
  switchLabel: { fontSize: 12, fontWeight: '600' },
  groupList: { maxHeight: 340 },
  groupRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 12 },
  groupTitle: { fontSize: 14, fontWeight: '600' },
  count: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  notice: { paddingHorizontal: 16, paddingVertical: 8, fontSize: 13, color: colors.muted, textAlign: 'center' },
  history: { flexGrow: 1, padding: 16, gap: 10 },
  emptyBox: { padding: 24, gap: 14 },
  empty: { paddingVertical: 28, fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  day: { alignSelf: 'center', fontSize: 12, color: colors.muted, marginVertical: 4 },
  bubble: { maxWidth: '85%', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  mine: { alignSelf: 'flex-end' },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#fff' },
  who: { fontSize: 12, fontWeight: '700' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  timestamp: { color: colors.muted, fontSize: 11, textAlign: 'right' },
  footer: { backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, padding: 12 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: colors.text, backgroundColor: colors.bg, borderRadius: 14 },
  send: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  error: { color: colors.danger, fontSize: 13, paddingTop: 8, paddingHorizontal: 12 },
});
