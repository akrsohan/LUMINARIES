import { createClient } from '@supabase/supabase-js';
import { navigatorLock } from '@supabase/auth-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabaseConfigured = Boolean(url && key);
export const supabase = supabaseConfigured ? createClient(url!, key!, {
  // Serialize auth operations across same-origin tabs. This prevents
  // concurrent refresh-token rotations from racing and invalidating a session.
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    lock: navigatorLock,
    lockAcquireTimeout: 10000,
  },
}) : null;

export function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your local environment.');
  return supabase;
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return 'The request could not be completed. Please try again.';
}
