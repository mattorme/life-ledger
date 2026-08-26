import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { Activity, BarChart3, LayoutDashboard, Target, TrendingUp } from 'lucide-react-native';
import { useThemeTokens } from '@/design/theme';

const ICONS = {
  index: LayoutDashboard,
  stats: BarChart3,
  track: Activity,
  goals: Target,
  insights: TrendingUp,
} as const;

/** Native shell: thumb-reachable bottom tabs over the same routes as web. */
export default function NativeAppLayout() {
  const tokens = useThemeTokens();

  const icon =
    (name: keyof typeof ICONS) =>
    ({ color, size }: { color: ColorValue; size: number }) => {
      const Icon = ICONS[name];
      return <Icon color={String(color)} size={size} strokeWidth={2} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: tokens['brand-primary'] as string,
        tabBarInactiveTintColor: tokens['text-tertiary'] as string,
        tabBarStyle: {
          backgroundColor: tokens['bg-surface'] as string,
          borderTopColor: tokens['border-subtle'] as string,
          height: 60,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
        sceneStyle: { backgroundColor: tokens['bg-canvas'] as string },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: icon('index') }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats', tabBarIcon: icon('stats') }} />
      <Tabs.Screen name="track" options={{ title: 'Track', tabBarIcon: icon('track') }} />
      <Tabs.Screen name="goals" options={{ title: 'Goals', tabBarIcon: icon('goals') }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights', tabBarIcon: icon('insights') }} />
    </Tabs>
  );
}
