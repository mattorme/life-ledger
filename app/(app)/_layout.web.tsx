import { Redirect, Slot, usePathname, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import {
  Activity, BarChart3, LayoutDashboard, Moon, Sun, Settings, Sparkles, Target, TrendingUp, Wallet,
} from 'lucide-react-native';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/design/theme';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useAuth } from '@/features/auth/AuthProvider';
import { MetricDataProvider } from '@/features/metrics/MetricDataProvider';
import { NAV_ITEMS } from '@/components/layout/nav';
import { BottomNav } from '@/components/layout/BottomNav';
import { CommandPalette } from '@/features/command/CommandPalette';

const ICONS = {
  dashboard: LayoutDashboard,
  stats: BarChart3,
  track: Activity,
  goals: Target,
  insights: TrendingUp,
  finance: Wallet,
  ask: Sparkles,
} as const;

/**
 * Web gets a persistent sidebar; native gets a tab bar. Both render the same
 * child routes, so URLs and deep links are identical across platforms.
 */
export default function WebAppLayout() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, preference, setPreference } = useTheme();
  const { isWide } = useBreakpoint();
  const { session, isLoading } = useAuth();

  if (isLoading) return <View className="flex-1 bg-bg-canvas" />;
  if (!session) return <Redirect href="/sign-in" />;

  if (!isWide) {
    return (
      <MetricDataProvider>
        <View className="flex-1 bg-bg-canvas">
          <View className="flex-1">
            <Slot />
          </View>
          <BottomNav />
        </View>
      </MetricDataProvider>
    );
  }

  return (
    <MetricDataProvider>
    <View className="flex-1 flex-row bg-bg-sunken">
      <View className="w-[240px] border-r border-border-subtle bg-bg-surface px-3 py-4">
        <View className="mb-6 flex-row items-center gap-2 px-2">
          <View className="h-6 w-6 items-center justify-center rounded-md bg-brand-primary">
            <Text variant="micro" className="text-white">LL</Text>
          </View>
          <Text variant="headingSm" className="text-text-primary">Life Ledger</Text>
        </View>

        {NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
          return (
            <Pressable
              key={item.href}
              onPress={() => router.push(item.href as never)}
              className={`mb-0.5 flex-row items-center gap-3 rounded-md px-3 py-2 ${
                active ? 'bg-brand-muted' : ''
              }`}
            >
              <Icon size={16} color={active ? '#3B82F6' : '#64748B'} strokeWidth={2} />
              <Text
                variant="label"
                className={active ? 'text-brand-primary' : 'text-text-secondary'}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => router.push('/settings' as never)}
          accessibilityRole="link"
          className={`mb-0.5 flex-row items-center gap-3 rounded-md px-3 py-2 ${
            pathname.startsWith('/settings') ? 'bg-brand-muted' : ''
          }`}
        >
          <Settings
            size={16}
            color={pathname.startsWith('/settings') ? '#3B82F6' : '#64748B'}
            strokeWidth={2}
          />
          <Text
            variant="label"
            className={pathname.startsWith('/settings') ? 'text-brand-primary' : 'text-text-secondary'}
          >
            Settings
          </Text>
        </Pressable>

        <View className="mt-auto gap-1 border-t border-border-subtle pt-3">
          <Text variant="micro" className="px-3 pb-1 text-text-tertiary">Theme</Text>
          <View className="flex-row gap-1 px-2">
            {(['system', 'light', 'dark'] as const).map((p) => (
              <Pressable
                key={p}
                onPress={() => setPreference(p)}
                className={`flex-1 items-center rounded-md border px-2 py-1.5 ${
                  preference === p
                    ? 'border-brand-primary bg-brand-muted'
                    : 'border-border-default'
                }`}
              >
                {p === 'light' ? (
                  <Sun size={13} color={preference === p ? '#3B82F6' : '#64748B'} />
                ) : p === 'dark' ? (
                  <Moon size={13} color={preference === p ? '#3B82F6' : '#64748B'} />
                ) : (
                  <Text
                    variant="micro"
                    className={preference === p ? 'text-brand-primary' : 'text-text-tertiary'}
                  >
                    AUTO
                  </Text>
                )}
              </Pressable>
            ))}
          </View>
          <Text variant="micro" className="px-3 pt-2 text-text-tertiary">
            {theme} · AUD · Melbourne
          </Text>
          <Text variant="micro" className="px-3 pt-1 text-text-tertiary">
            ⌘K to jump
          </Text>
        </View>
      </View>

      <View className="flex-1">
        <Slot />
      </View>
      <CommandPalette />
    </View>
    </MetricDataProvider>
  );
}
