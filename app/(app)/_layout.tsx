import { Redirect, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { View } from 'react-native';
import { useAuth } from '@/features/auth/AuthProvider';
import { MetricDataProvider } from '@/features/metrics/MetricDataProvider';
import {
  Activity, BarChart3, LayoutDashboard, Sparkles, Target, TrendingUp, Wallet,
} from 'lucide-react-native';
import { useThemeTokens } from '@/design/theme';

const ICONS = {
  index: LayoutDashboard,
  stats: BarChart3,
  track: Activity,
  goals: Target,
  insights: TrendingUp,
  finance: Wallet,
  ask: Sparkles,
} as const;

const TAB_ICONS = Object.fromEntries(
  Object.entries(ICONS).map(([name, Icon]) => [
    name,
    function TabIcon({ color, size }: { color: ColorValue; size: number }) {
      return <Icon color={String(color)} size={size} strokeWidth={2} />;
    },
  ]),
) as Record<keyof typeof ICONS, (p: { color: ColorValue; size: number }) => React.ReactElement>;

/** Native shell: thumb-reachable bottom tabs over the same routes as web. */
export default function NativeAppLayout() {
  const tokens = useThemeTokens();
  const { session, isLoading } = useAuth();

  if (isLoading) return <View className="flex-1 bg-bg-canvas" />;
  if (!session) return <Redirect href="/sign-in" />;

  return (
    <MetricDataProvider>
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
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: TAB_ICONS.index }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats', tabBarIcon: TAB_ICONS.stats }} />
      <Tabs.Screen name="track" options={{ title: 'Track', tabBarIcon: TAB_ICONS.track }} />
      <Tabs.Screen name="finance" options={{ title: 'Finance', tabBarIcon: TAB_ICONS.finance }} />
      <Tabs.Screen name="goals" options={{ title: 'Goals', tabBarIcon: TAB_ICONS.goals }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights', tabBarIcon: TAB_ICONS.insights }} />
      <Tabs.Screen name="ask" options={{ title: 'Ask', tabBarIcon: TAB_ICONS.ask }} />
      {/* Reachable by route, but not worth a tab slot on a phone. */}
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="gallery" options={{ href: null }} />
    </Tabs>
    </MetricDataProvider>
  );
}
