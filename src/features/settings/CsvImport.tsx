import { useState } from 'react';
import { View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/services/queryKeys';
import { applyImport } from '@/services/api/imports';
import { csvProvider, CsvParseError } from '@/services/integrations/csv';
import { METRICS } from '@/analytics/registry';
import { deviceTimeZone } from '@/lib/timezone';
import { userMessageOf } from '@/lib/errors';
import type { NormalisedEntry } from '@/services/integrations/types';

const SAMPLE = `date,metric,value
2026-08-01,sleep.duration_s,27000
2026-08-02,fitness.workouts,1`;

export function CsvImport() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [skipped, setSkipped] = useState<readonly string[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: (entries: readonly NormalisedEntry[]) => {
      if (!userId) throw new Error('Not signed in');
      return applyImport(userId, entries);
    },
    onSuccess: () => {
      setText('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.metrics });
    },
  });

  const submit = (): void => {
    setParseError(null);
    setSkipped([]);

    const ctx = {
      userId: userId ?? '',
      timeZone: deviceTimeZone(),
      knownMetricSlugs: new Set(Object.keys(METRICS)),
    };

    let rows;
    try {
      rows = csvProvider.parse(text, ctx);
    } catch (error) {
      setParseError(error instanceof CsvParseError ? error.message : 'Could not read that file.');
      return;
    }

    const entries: NormalisedEntry[] = [];
    const problems: string[] = [];

    for (const row of rows) {
      const result = csvProvider.normalise(row, ctx);
      if ('skipped' in result) problems.push(result.skipped);
      else entries.push(result);
    }

    setSkipped(problems);
    if (entries.length > 0) run.mutate(entries);
  };

  return (
    <Panel
      title="Import from CSV"
      footnote="Rows carry a stable id, so importing the same file twice corrects your data rather than duplicating it. Imported rows stay distinguishable from what you logged by hand."
    >
      <Text variant="bodySm" className="mb-2 text-text-secondary">
        Paste rows with a header of <Text className="font-mono">date, metric, value</Text>. Dates are
        YYYY-MM-DD and values are in canonical units — seconds, grams, kilocalories.
      </Text>

      <Field
        label="CSV"
        value={text}
        onChangeText={setText}
        placeholder={SAMPLE}
        multiline
        numberOfLines={6}
        style={{ minHeight: 120, paddingTop: 10, fontFamily: 'monospace' }}
      />

      {parseError && (
        <Text variant="caption" className="mb-2 text-semantic-negative">{parseError}</Text>
      )}
      {run.isError && (
        <Text variant="caption" className="mb-2 text-semantic-negative">
          {userMessageOf(run.error)}
        </Text>
      )}

      <Button
        label="Import"
        onPress={submit}
        loading={run.isPending}
        disabled={text.trim().length === 0}
      />

      {run.isSuccess && run.data && (
        <Text variant="bodySm" className="mt-3 text-semantic-positive">
          Imported {run.data.applied} row{run.data.applied === 1 ? '' : 's'}.
        </Text>
      )}

      {skipped.length > 0 && (
        <View className="mt-3 rounded-md border border-border-subtle bg-bg-raised p-3">
          <Text variant="caption" className="mb-1 text-text-secondary">
            {skipped.length} row{skipped.length === 1 ? '' : 's'} skipped — nothing was guessed:
          </Text>
          {skipped.slice(0, 8).map((problem) => (
            <Text key={problem} variant="micro" className="text-text-tertiary">{problem}</Text>
          ))}
          {skipped.length > 8 && (
            <Text variant="micro" className="text-text-tertiary">
              …and {skipped.length - 8} more
            </Text>
          )}
        </View>
      )}
    </Panel>
  );
}
