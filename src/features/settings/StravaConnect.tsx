import { useEffect, useState } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { queryKeys } from '@/services/queryKeys';
import {
  exchangeStravaCode, stravaStatus, syncStrava, type StravaSyncResult,
} from '@/services/api/integrations';
import { userMessageOf } from '@/lib/errors';

WebBrowser.maybeCompleteAuthSession();

const DISCOVERY = {
  authorizationEndpoint: 'https://www.strava.com/oauth/mobile/authorize',
  tokenEndpoint: 'https://www.strava.com/oauth/token',
};

export function StravaConnect() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  const status = useQuery({
    queryKey: [...queryKeys.entries, 'strava-status'],
    queryFn: stravaStatus,
    staleTime: 5 * 60_000,
  });

  const redirectUri = AuthSession.makeRedirectUri({ scheme: 'lifeledger', path: 'strava' });

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: status.data?.clientId ?? '',
      scopes: ['activity:read'],
      redirectUri,
      responseType: 'code',
      extraParams: { approval_prompt: 'auto' },
    },
    DISCOVERY,
  );

  const exchange = useMutation({
    mutationFn: exchangeStravaCode,
    onSuccess: () => setConnected(true),
  });

  const sync = useMutation<StravaSyncResult>({
    mutationFn: syncStrava,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.metrics }),
  });

  useEffect(() => {
    if (response?.type === 'success' && response.params.code) {
      exchange.mutate(response.params.code);
    }
    // The mutation identity is stable; re-running on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  // Reported by the server rather than guessed, so the reason is accurate.
  if (status.data && !status.data.configured) {
    return (
      <Panel
        title="Strava"
        footnote="Runs, rides and swims. Needs a registered Strava application; the client secret stays on the server and never reaches your device."
      >
        <Text variant="bodySm" className="text-text-secondary">
          Not configured. Create an application at strava.com/settings/api, then set the
          credentials as Edge Function secrets:
        </Text>
        <Text variant="micro" className="mt-2 font-mono text-text-tertiary">
          supabase secrets set STRAVA_CLIENT_ID=… STRAVA_CLIENT_SECRET=…
        </Text>
        <Text variant="micro" className="mt-2 text-text-tertiary">
          Set the callback domain to your app scheme: {redirectUri}
        </Text>
      </Panel>
    );
  }

  return (
    <Panel
      title="Strava"
      footnote="The client secret and your tokens stay on the server, in Supabase Vault. Nothing sensitive reaches this device."
    >
      {!connected ? (
        <>
          <Text variant="bodySm" className="mb-3 text-text-secondary">
            Connect to import runs, rides and swims as cardio distance.
          </Text>
          {exchange.isError && (
            <Text variant="caption" className="mb-2 text-semantic-negative">
              {userMessageOf(exchange.error)}
            </Text>
          )}
          <Button
            label="Connect Strava"
            onPress={() => void promptAsync()}
            disabled={!request}
            loading={exchange.isPending}
          />
        </>
      ) : (
        <>
          <Text variant="bodySm" className="mb-3 text-semantic-positive">Connected.</Text>
          {sync.isError && (
            <Text variant="caption" className="mb-2 text-semantic-negative">
              {userMessageOf(sync.error)}
            </Text>
          )}
          {sync.isSuccess && sync.data && (
            <Text variant="caption" className="mb-2 text-semantic-positive">
              Stored {sync.data.stored} of {sync.data.activitiesRead} activities.
            </Text>
          )}
          <Button label="Sync activities" onPress={() => sync.mutate()} loading={sync.isPending} />
        </>
      )}
    </Panel>
  );
}
