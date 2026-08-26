import type { Session } from '@supabase/supabase-js';
import { supabase } from './client';
import { AppError } from '@/lib/errors';

export type { Session };

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

/**
 * The only module that talks to Supabase Auth. Errors are mapped to user-safe
 * messages here — a raw GoTrue message must never reach the UI.
 * See docs/09-engineering-conventions.md §3.
 */
export async function signIn({ email, password }: Credentials): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw mapAuthError(error.message, error.status);
}

export async function signUp({ email, password }: Credentials): Promise<{ needsConfirmation: boolean }> {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw mapAuthError(error.message, error.status);
  return { needsConfirmation: data.session === null };
}

export async function sendMagicLink(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw mapAuthError(error.message, error.status);
}

/** Reading the persisted session. Exposed here so UI never holds the client. */
export async function getSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/** Subscribes to sign-in/sign-out/refresh. Returns an unsubscribe function. */
export function onSessionChange(handler: (session: Session | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => handler(session));
  return () => data.subscription.unsubscribe();
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw mapAuthError(error.message, error.status);
}

function mapAuthError(message: string, status?: number): AppError {
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    // Deliberately identical whether the account exists or not: Supabase's
    // defaults allow email enumeration, so the UI layer closes that gap.
    return new AppError('validation', 'That email and password do not match.', message);
  }
  if (lower.includes('already registered')) {
    return new AppError('conflict', 'Check your email to finish signing in.', message);
  }
  if (lower.includes('email not confirmed')) {
    return new AppError('validation', 'Confirm your email address first, then sign in.', message);
  }
  if (lower.includes('password') && lower.includes('least')) {
    return new AppError('validation', 'Choose a password of at least 8 characters.', message);
  }
  if (status === 429 || lower.includes('rate limit')) {
    return new AppError('rate_limited', 'Too many attempts. Wait a minute and try again.', message);
  }
  if (lower.includes('fetch') || lower.includes('network')) {
    return new AppError('offline', 'Cannot reach the server. Check your connection.', message);
  }
  return new AppError('unexpected', 'Something went wrong signing you in.', message);
}
