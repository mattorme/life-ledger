import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LogOut, Moon, Sun, Monitor } from 'lucide-react-native';
import { Screen } from '@/components/layout/Screen';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { CsvImport } from '@/features/settings/CsvImport';
import { RemindersPanel } from '@/features/reminders/RemindersPanel';
import { GitHubConnect } from '@/features/settings/GitHubConnect';
import { StravaConnect } from '@/features/settings/StravaConnect';
import { AppleHealthConnect } from '@/features/settings/AppleHealthConnect';
import { useTheme } from '@/design/theme';
import { useAuth } from '@/features/auth/AuthProvider';
import { signOut } from '@/services/supabase/auth';
import {
  AVAILABLE_PROVIDERS, CONDITIONAL_PROVIDERS, PLANNED_PROVIDERS,
} from '@/services/integrations/registry';
import { palette } from '@/design/tokens';
import type { ThemePreference } from '@/design/theme';

const THEMES: readonly { key: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { key: 'system', label: 'System', Icon: Monitor },
  { key: 'light', label: 'Light', Icon: Sun },
  { key: 'dark', label: 'Dark', Icon: Moon },
];

export default function SettingsScreen() {
  const { theme, preference, setPreference } = useTheme();
  const { session } = useAuth();
  const router = useRouter();

  return (
    <Screen title="Settings" subtitle={session?.user.email ?? undefined}>
      <View className="mb-3">
        <Panel title="Appearance" footnote="Light and dark are both first-class; neither is derived from the other.">
          <View className="flex-row gap-2">
            {THEMES.map(({ key, label, Icon }) => {
              const active = key === preference;
              return (
                <Pressable
                  key={key}
                  onPress={() => setPreference(key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  className={`min-h-[44px] flex-1 flex-row items-center justify-center gap-2 rounded-md border px-3 py-2.5 ${
                    active ? 'border-brand-primary bg-brand-muted' : 'border-border-default'
                  }`}
                >
                  <Icon
                    size={15}
                    color={active ? palette.brand.primary[theme] : palette.text.tertiary[theme]}
                  />
                  <Text variant="label" className={active ? 'text-brand-primary' : 'text-text-secondary'}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Panel>
      </View>

      <View className="mb-3">
        <RemindersPanel />
      </View>

      <View className="mb-3">
        <GitHubConnect />
      </View>

      <View className="mb-3">
        <AppleHealthConnect />
      </View>

      <View className="mb-3">
        <StravaConnect />
      </View>

      <View className="mb-3">
        <CsvImport />
      </View>

      <View className="mb-3">
        <Panel
          title="Integrations"
          footnote="Listed honestly. A provider appears here only once it works end to end."
        >
          {AVAILABLE_PROVIDERS.map((p) => (
            <View
              key={p.id}
              className="flex-row items-center justify-between border-b border-border-subtle py-2.5"
            >
              <View className="flex-1 pr-3">
                <Text variant="bodySm" className="text-text-primary">{p.displayName}</Text>
                <Text variant="micro" className="text-text-tertiary">{p.description}</Text>
              </View>
              <Text variant="micro" className="text-semantic-positive">Available</Text>
            </View>
          ))}

          {CONDITIONAL_PROVIDERS.map((p) => (
            <View
              key={p.id}
              className="flex-row items-center justify-between border-b border-border-subtle py-2.5"
            >
              <View className="flex-1 pr-3">
                <Text variant="bodySm" className="text-text-primary">{p.displayName}</Text>
                <Text variant="micro" className="text-text-tertiary">{p.description}</Text>
              </View>
              <Text variant="micro" className="text-semantic-warning">Needs setup</Text>
            </View>
          ))}

          {PLANNED_PROVIDERS.map((p) => (
            <View
              key={p.id}
              className="flex-row items-center justify-between border-b border-border-subtle py-2.5 last:border-b-0"
            >
              <View className="flex-1 pr-3">
                <Text variant="bodySm" className="text-text-secondary">{p.displayName}</Text>
                <Text variant="micro" className="text-text-tertiary">{p.description}</Text>
              </View>
              <Text variant="micro" className="text-text-tertiary">Not yet built</Text>
            </View>
          ))}
        </Panel>
      </View>

      <View className="mb-3">
        <Panel title="Developer">
          <Pressable
            onPress={() => router.push('/gallery' as never)}
            accessibilityRole="link"
            className="min-h-[44px] justify-center"
          >
            <Text variant="bodySm" className="text-brand-primary">Component gallery</Text>
            <Text variant="micro" className="text-text-tertiary">
              Every primitive and chart, in the active theme
            </Text>
          </Pressable>
        </Panel>
      </View>

      <Panel title="Account">
        <Button
          label="Sign out"
          variant="secondary"
          onPress={() => {
            void signOut();
          }}
        />
        <View className="mt-2 flex-row items-center gap-2">
          <LogOut size={12} color={palette.text.tertiary[theme]} />
          <Text variant="micro" className="text-text-tertiary">
            Your data stays in your account. Nothing is shared.
          </Text>
        </View>
      </Panel>
    </Screen>
  );
}
