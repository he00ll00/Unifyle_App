import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { Card, PressableScale } from '@/components/ui';
import { paths, useResource } from '@/lib/resource';
import type { Agency, ChatGroup } from '@/lib/types';
import { useStore } from '@/store/AppStore';
import { colors, makeBrand } from '@/theme';

/** One organization: its newest message and how many are unread, across its group chats. */
function OrgRow({ agency }: { agency: Agency }) {
  const brand = makeBrand(agency.brand);
  const { data } = useResource<{ groups: ChatGroup[] }>(paths.messaging(agency.id));
  const groups = data?.groups ?? [];
  const unread = groups.reduce((n, g) => n + (g.muted ? 0 : g.unread), 0);
  const last = groups.find((g) => g.last);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Open ${agency.short} messages${unread ? `, ${unread} unread` : ''}`}
      onPress={() => router.push({ pathname: '/messages/[agencyId]', params: { agencyId: agency.id } })}
      style={s.row}
    >
      <View style={[s.badge, { backgroundColor: brand.soft }]}>
        <Text style={[s.badgeText, { color: brand.dark }]} numberOfLines={1}>
          {agency.short}
        </Text>
      </View>
      <View style={s.copy}>
        <Text style={[s.title, { color: brand.dark }]}>{agency.name}</Text>
        <Text style={[s.meta, unread > 0 && { color: colors.text, fontWeight: '600' }]} numberOfLines={1}>
          {last?.last ? `${last.name}: ${last.last.text}` : data ? 'No messages yet' : 'Loading…'}
        </Text>
      </View>
      {unread > 0 ? (
        <View style={[s.count, { backgroundColor: brand.primary }]}>
          <Text style={s.countText}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={17} color={colors.icon} />
      )}
    </PressableScale>
  );
}

export default function Messages() {
  const { agencies, hydrated } = useStore();
  const insets = useSafeAreaInsets();

  if (!hydrated) return null;

  return (
    <ScrollView contentContainerStyle={[s.content, { paddingBottom: 20 + insets.bottom }]}>
      {agencies.length === 0 ? (
        <Text style={s.meta}>Join an organization to see its group chats here.</Text>
      ) : (
        <>
          <Text accessibilityRole="header" style={s.heading}>
            Organizations
          </Text>
          <Card style={s.group}>
            {agencies.map((a) => (
              <OrgRow key={a.id} agency={a} />
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  heading: { fontSize: 16, fontWeight: '700', color: colors.text },
  group: { paddingVertical: 4 },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  badge: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  copy: { flex: 1, gap: 4 },
  title: { fontSize: 15, fontWeight: '600' },
  meta: { fontSize: 13, color: colors.muted },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
