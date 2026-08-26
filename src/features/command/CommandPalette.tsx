import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Search } from 'lucide-react-native';
import { Text } from '@/components/ui/Text';
import { useThemeTokens } from '@/design/theme';
import { NAV_ITEMS } from '@/components/layout/nav';
import { METRICS, getMetric } from '@/analytics/registry';
import { fuzzyScore } from './fuzzy';

interface Command {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly run: () => void;
}

/**
 * Web only. A keyboard-first jump between screens and metrics — the kind of
 * affordance a desktop dashboard should have and a phone should not.
 * See docs/06-design-system.md §8.
 */
export function CommandPalette() {
  const router = useRouter();
  const tokens = useThemeTokens();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((v) => !v);
      }
      if (event.key === 'Escape') close();
    };

    globalThis.addEventListener?.('keydown', onKeyDown);
    return () => globalThis.removeEventListener?.('keydown', onKeyDown);
  }, [close]);

  const commands = useMemo<Command[]>(() => {
    const screens = NAV_ITEMS.map((item) => ({
      id: `nav:${item.href}`,
      label: item.label,
      hint: 'Go to',
      run: () => router.push(item.href as never),
    }));

    const metrics = Object.keys(METRICS).map((slug) => ({
      id: `metric:${slug}`,
      label: getMetric(slug).displayName,
      hint: 'Statistics',
      // The statistics screen owns metric selection; this is the jump to it.
      run: () => router.push('/stats' as never),
    }));

    return [...screens, ...metrics];
  }, [router]);

  const results = useMemo(() => {
    if (query.trim().length === 0) return commands.slice(0, 8);
    return commands
      .map((c) => ({ command: c, score: fuzzyScore(`${c.label} ${c.hint}`, query.trim()) }))
      .filter((r): r is { command: Command; score: number } => r.score !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((r) => r.command);
  }, [commands, query]);

  if (Platform.OS !== 'web') return null;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <Pressable
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close command palette"
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', paddingTop: 120 }}
      >
        <View
          className="w-full max-w-[560px] self-center overflow-hidden rounded-lg border border-border-default bg-bg-overlay"
          onStartShouldSetResponder={() => true}
        >
          <View className="flex-row items-center gap-2 border-b border-border-subtle px-4">
            <Search size={15} color={tokens['text-tertiary'] as string} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="Jump to a screen or metric"
              placeholderTextColor={tokens['text-disabled'] as string}
              onSubmitEditing={() => {
                const first = results[0];
                if (first) { first.run(); close(); }
              }}
              style={{
                flex: 1,
                paddingVertical: 14,
                fontSize: 15,
                color: tokens['text-primary'] as string,
                outlineStyle: 'none',
              } as never}
            />
            <Text variant="micro" className="text-text-tertiary">esc</Text>
          </View>

          <ScrollView style={{ maxHeight: 320 }}>
            {results.length === 0 ? (
              <View className="p-4">
                <Text variant="bodySm" className="text-text-tertiary">Nothing matches that.</Text>
              </View>
            ) : (
              results.map((command, index) => (
                <Pressable
                  key={command.id}
                  onPress={() => { command.run(); close(); }}
                  accessibilityRole="button"
                  className={`min-h-[44px] flex-row items-center justify-between px-4 py-2.5 ${
                    index === 0 ? 'bg-brand-muted' : ''
                  }`}
                >
                  <Text variant="bodySm" className="text-text-primary">{command.label}</Text>
                  <Text variant="micro" className="text-text-tertiary">{command.hint}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}
