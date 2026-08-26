import { z } from 'zod';

/**
 * Parsed once at startup so a missing value fails loudly here rather than
 * surfacing as `undefined` at the first network call.
 *
 * Only EXPO_PUBLIC_ variables exist at runtime on device — Expo inlines them
 * at build time, which is exactly why nothing secret may use that prefix.
 */
const schema = z.object({
  supabaseUrl: z.string().url('EXPO_PUBLIC_SUPABASE_URL must be a valid URL'),
  supabaseAnonKey: z.string().min(20, 'EXPO_PUBLIC_SUPABASE_ANON_KEY is missing'),
});

const parsed = schema.safeParse({
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});

if (!parsed.success) {
  const detail = parsed.error.issues.map((i) => i.message).join('; ');
  throw new Error(`Invalid environment configuration: ${detail}. Copy .env.example to .env.`);
}

export const env = parsed.data;
