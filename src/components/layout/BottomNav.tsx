import { Pressable, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Activity, BarChart3, LayoutDashboard, Sparkles, Target, TrendingUp, Wallet,
} from 'lucide-react-native';
import { Text } from '@/components/ui/Text';
import { useThemeTokens } from '@/design/theme';
import { NAV_ITEMS } from './nav';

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
 * Native gets expo-router's Tabs; web below the sidebar breakpoint needs its
 * own equivalent, otherwise mobile web has no way to navigate at all.
 */
export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const tokens = useThemeTokens();
  const insets = useSafeAreaInsets();

  return (
    <View
      className="flex-row border-t border-border-subtle bg-bg-surface"
      style={{ paddingBottom: Math.max(insets.bottom, 8), paddingTop: 8 }}
    >
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon];
        const active =
          pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
        const color = (active ? tokens['brand-primary'] : tokens['text-tertiary']) as string;

        return (
          <Pressable
            key={item.href}
            onPress={() => router.push(item.href as never)}
            className="min-h-[44px] flex-1 items-center justify-center gap-1"
            accessibilityRole="link"
            accessibilityLabel={item.label}
          >
            <Icon size={19} color={color} strokeWidth={2} />
            <Text variant="micro" style={{ color }}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
