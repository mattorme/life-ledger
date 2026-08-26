export type AppErrorCode =
  | 'validation' | 'not_found' | 'forbidden' | 'conflict'
  | 'offline' | 'rate_limited' | 'unexpected';

/**
 * Services throw this; TanStack Query catches it. `userMessage` is the only
 * field that may be rendered — `cause` carries the internal detail for logs.
 * See docs/09-engineering-conventions.md §3.
 */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    readonly userMessage: string,
    override readonly cause?: unknown,
  ) {
    super(userMessage);
    this.name = 'AppError';
  }
}

const POSTGRES_MESSAGES: Readonly<Record<string, string>> = {
  '23505': "You've already logged that.",
  '23503': 'That references something that no longer exists.',
  '23514': "That value isn't allowed here.",
  '42501': "You don't have access to that.",
  'PGRST116': 'Not found.',
};

/**
 * Postgres error codes, constraint names, SQL fragments and stack traces never
 * reach the UI. The original is preserved on `cause` for logging.
 */
export function fromPostgrest(error: { code?: string; message: string }): AppError {
  const mapped = error.code ? POSTGRES_MESSAGES[error.code] : undefined;
  if (mapped) {
    const code: AppErrorCode =
      error.code === '23505' ? 'conflict'
      : error.code === '42501' ? 'forbidden'
      : error.code === 'PGRST116' ? 'not_found'
      : 'validation';
    return new AppError(code, mapped, error);
  }
  if (/fetch|network|timeout/i.test(error.message)) {
    return new AppError('offline', 'Cannot reach the server. Your changes are saved locally.', error);
  }
  return new AppError('unexpected', 'Something went wrong. Please try again.', error);
}

export const userMessageOf = (error: unknown): string =>
  error instanceof AppError ? error.userMessage : 'Something went wrong. Please try again.';
