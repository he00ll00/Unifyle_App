import { Stack } from 'expo-router';
import { colors } from '@/theme';

/** To-do stack: the list of activities, then one activity's requirements and certificate. */
export default function PlansStack() {
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTitleAlign: 'center',
        headerBackButtonDisplayMode: 'minimal',
        headerStyle: { backgroundColor: '#fff' },
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text, fontSize: 16, fontFamily: 'Inter_600SemiBold' },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'To-do & certificates' }} />
      <Stack.Screen name="[id]" options={{ title: 'Requirements' }} />
    </Stack>
  );
}
