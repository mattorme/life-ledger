import { useState } from 'react';
import { View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { queryKeys } from '@/services/queryKeys';
import { syncGitHub, type GitHubSyncResult } from '@/services/api/integrations';
import { userMessageOf } from '@/lib/errors';

export function GitHubConnect() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');

  const sync = useMutation<GitHubSyncResult, unknown, string>({
    mutationFn: syncGitHub,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.metrics }),
  });

  return (
    <Panel
      title="GitHub"
      footnote="Public activity only, roughly the last 90 days. GitHub's feed reports pushes rather than commit counts, so pushes is what is stored — inferring commits from it would invent precision."
    >
      <Field
        label="GitHub username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        placeholder="octocat"
        onSubmitEditing={() => username.trim() && sync.mutate(username.trim())}
      />

      {sync.isError && (
        <Text variant="caption" className="mb-2 text-semantic-negative">
          {userMessageOf(sync.error)}
        </Text>
      )}

      <Button
        label="Sync"
        onPress={() => username.trim() && sync.mutate(username.trim())}
        loading={sync.isPending}
        disabled={username.trim().length === 0}
      />

      {sync.isSuccess && sync.data && (
        <View className="mt-3">
          <Text variant="bodySm" className="text-semantic-positive">
            {sync.data.totalPushes} pushes across {sync.data.daysWithPushes} days.
          </Text>
          <Text variant="micro" className="text-text-tertiary">
            Read {sync.data.eventsRead} events. {sync.data.note}
          </Text>
        </View>
      )}
    </Panel>
  );
}
