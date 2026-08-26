import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { Screen } from '@/components/layout/Screen';
import { Panel } from '@/components/ui/Panel';
import { Text } from '@/components/ui/Text';
import { Field } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { ProvenanceBadge } from '@/components/ui/Badge';
import { askAnalyst, type AnalystAnswer } from '@/services/api/analyst';
import { userMessageOf } from '@/lib/errors';

const SUGGESTIONS: readonly string[] = [
  'How has my deep work changed over the last three months?',
  'Where am I falling behind my goals?',
  'What patterns are there between my sleep and my work?',
  'Which areas have improved the most this year?',
  'What should I focus on this month?',
];

export default function AskScreen() {
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const [showEvidence, setShowEvidence] = useState(false);

  const analyst = useMutation<AnalystAnswer, unknown, string>({
    mutationFn: askAnalyst,
  });

  const submit = (text: string): void => {
    const trimmed = text.trim();
    if (trimmed.length === 0) return;
    setAsked(trimmed);
    setShowEvidence(false);
    analyst.mutate(trimmed);
  };

  return (
    <Screen
      title="Ask"
      subtitle="Questions about your own data, answered from your own data"
    >
      <View className="mb-3">
        <Panel
          title="Ask a question"
          footnote="The analyst can only read precomputed statistics from your ledger. It cannot browse, cannot see anyone else's data, and any figure it states is checked against the numbers it was given."
        >
          <Field
            label="Question"
            value={question}
            onChangeText={setQuestion}
            placeholder="How has my sleep changed since March?"
            multiline
            onSubmitEditing={() => submit(question)}
          />
          <Button
            label="Ask"
            onPress={() => submit(question)}
            loading={analyst.isPending}
            disabled={question.trim().length === 0}
          />

          <View className="mt-4">
            <Text variant="micro" className="mb-2 text-text-tertiary">Try</Text>
            <View className="gap-1.5">
              {SUGGESTIONS.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => { setQuestion(s); submit(s); }}
                  accessibilityRole="button"
                  className="min-h-[44px] justify-center rounded-md border border-border-subtle bg-bg-raised px-3 py-2"
                >
                  <Text variant="bodySm" className="text-text-secondary">{s}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Panel>
      </View>

      {analyst.isPending && (
        <Panel title="Working">
          <Text variant="bodySm" className="text-text-tertiary">
            Reading your statistics…
          </Text>
        </Panel>
      )}

      {analyst.isError && (
        <Panel title="Could not answer">
          <Text variant="bodySm" className="text-semantic-negative">
            {userMessageOf(analyst.error)}
          </Text>
          <Text variant="caption" className="mt-2 text-text-tertiary">
            Nothing is shown rather than something unverified — an answer we cannot check against
            your data is worse than no answer.
          </Text>
        </Panel>
      )}

      {analyst.isSuccess && analyst.data && (
        <Panel
          title={asked ?? 'Answer'}
          action={<ProvenanceBadge provenance="ai_interpretation" />}
          footnote="Written by a model from the statistics below. The statistics are computed; the wording is not."
        >
          <View className="rounded-md border border-domain-learning/30 bg-domain-learning/10 p-3">
            <Text variant="body" className="text-text-primary">
              {analyst.data.answer}
            </Text>
          </View>

          <Pressable
            onPress={() => setShowEvidence((v) => !v)}
            accessibilityRole="button"
            className="mt-3 min-h-[44px] justify-center"
          >
            <Text variant="caption" className="text-brand-primary">
              {showEvidence ? 'Hide' : 'Show'} the {analyst.data.evidence.length} tool results this
              answer was built from
            </Text>
          </Pressable>

          {showEvidence && (
            <ScrollView
              horizontal
              className="mt-2 rounded-md border border-border-subtle bg-bg-raised p-3"
            >
              <Text variant="micro" className="font-mono text-text-secondary">
                {JSON.stringify(analyst.data.evidence, null, 2)}
              </Text>
            </ScrollView>
          )}
        </Panel>
      )}
    </Screen>
  );
}
