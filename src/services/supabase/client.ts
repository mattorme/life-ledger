import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { env } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * The ONLY place a Supabase client is constructed. ESLint forbids importing
 * this outside src/services. See docs/09-engineering-conventions.md §1.
 *
 * Storage differs by platform on purpose: expo-secure-store silently falls back
 * to localStorage on web, so the web build uses Supabase's own adapter rather
 * than pretending to have secure storage. See docs/08 §2.3.
 */
export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    ...(Platform.OS === 'web' ? {} : { storage: AsyncStorage }),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    flowType: 'pkce',
  },
});
