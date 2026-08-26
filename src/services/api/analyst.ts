import { supabase } from '@/services/supabase/client';
import { AppError } from '@/lib/errors';

export interface AnalystAnswer {
  readonly answer: string;
  /** The exact tool results the answer was built from. */
  readonly evidence: readonly unknown[];
}

interface FunctionResponse {
  readonly ok: boolean;
  readonly data?: AnalystAnswer;
  readonly error?: { readonly code: string; readonly message: string };
}

/**
 * Asks the analyst. The Edge Function runs with this user's JWT, so it can
 * only ever reach their own data. See docs/08 §2.4.
 */
export async function askAnalyst(question: string): Promise<AnalystAnswer> {
  const { data, error } = await supabase.functions.invoke<FunctionResponse>('ai-analyst', {
    body: { question },
  });

  if (error) {
    throw new AppError('unexpected', 'The analyst is unavailable right now.', error);
  }
  if (!data?.ok || !data.data) {
    throw new AppError(
      data?.error?.code === 'validation' ? 'validation' : 'unexpected',
      data?.error?.message ?? 'The analyst could not answer that.',
      data?.error,
    );
  }
  return data.data;
}
