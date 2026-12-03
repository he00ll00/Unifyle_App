import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useBrand } from '@/components/Brand';
import { Text } from '@/components/Text';
import { Chip, PressableScale } from '@/components/ui';
import { Activity, activitiesOf, agencies as sampleAgencies, dateParts } from '@/data/mock';
import { useStore } from '@/store/AppStore';
import { certificateStatus, useDemo } from '@/store/demo';
import { colors, radius, shadow } from '@/theme';

const FILTERS = ['All', 'To do', 'Certificates'] as const;

/** To-do: one compact card per activity. Opening a card shows its requirements and certificate. */
export default function Plans() {
  const { agencyId } = useLocalSearchParams<{ agencyId: string }>();
  const { agencies } = useStore();
  const agency = agencies.find((a) => a.id === agencyId) ?? sampleAgencies[0];
  const demo = useDemo();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');

  const rows = activitiesOf(agency.id)
    .filter((a) => a.status !== 'Upcoming')
    .map((a) => ({ activity: a, cert: certificateStatus(demo, a) }));
  const shown = rows.filter(({ cert }) =>
    filter === 'All' ? true : filter === 'Certificates' ? cert.state !== 'Not eligible' : cert.state === 'Not eligible',
  );

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      <View style={styles.chips}>
        {FILTERS.map((f) => (
          <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />
        ))}
      </View>

      {shown.length === 0 && <Text style={styles.empty}>{filter === 'Certificates' ? 'No certificates yet.' : 'Nothing to do here.'}</Text>}

      {shown.map(({ activity, cert }) => (
        <TodoCard
          key={activity.id}
          activity={activity}
          done={cert.requirements.filter((r) => r.ok).length}
          total={cert.requirements.length}
          state={cert.state}
          onPress={() => router.push({ pathname: '/org/[agencyId]/plans/[id]', params: { agencyId: agency.id, id: activity.id } })}
        />
      ))}
    </ScrollView>
  );
}

function TodoCard({
  activity,
  done,
  total,
  state,
  onPress,
}: {
  activity: Activity;
  done: number;
  total: number;
  state: ReturnType<typeof certificateStatus>['state'];
  onPress: () => void;
}) {
  const brand = useBrand();
  const date = dateParts(activity);
  const ready = state !== 'Not eligible';
  return (
    <PressableScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${activity.title}, ${done} of ${total} done`} onPress={onPress} style={styles.card}>
      {/* Date tile, in place of a photo */}
      <View style={[styles.thumb, { backgroundColor: brand.primary }]}>
        <Text style={styles.thumbDay}>{date.day.padStart(2, '0')}</Text>
        <Text style={styles.thumbMonth}>{date.month}</Text>
      </View>

      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.between}>
          <View style={[styles.tag, { backgroundColor: brand.soft }]}>
            <Text style={[styles.tagText, { color: brand.dark }]}>{activity.category.toUpperCase()}</Text>
          </View>
          <View style={styles.score}>
            <Ionicons name={ready ? 'ribbon' : 'checkmark-done'} size={14} color={ready ? brand.primary : colors.text} />
            <Text style={styles.scoreText}>
              {ready ? (state === 'Released' ? 'Certificate' : 'Eligible') : `${done}/${total}`}
            </Text>
          </View>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {activity.title}
        </Text>
        <View style={styles.between}>
          <View style={styles.place}>
            <Ionicons name="location-outline" size={14} color={colors.muted} />
            <Text style={styles.meta} numberOfLines={1}>
              {activity.venue}
            </Text>
          </View>
          <View style={[styles.go, { backgroundColor: brand.soft }]}>
            <Ionicons name="chevron-forward" size={16} color={brand.dark} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 8 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 32 },
  card: { flexDirection: 'row', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: '#fff', alignItems: 'center', ...shadow },
  thumb: { width: 76, height: 84, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  thumbDay: { fontSize: 26, fontWeight: '700', color: '#fff', lineHeight: 30 },
  thumbMonth: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.85)', letterSpacing: 0.5 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  tagText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.4 },
  score: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  scoreText: { fontSize: 13, fontWeight: '700', color: colors.text },
  title: { fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 20 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  meta: { fontSize: 12, color: colors.muted, flexShrink: 1 },
  go: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
