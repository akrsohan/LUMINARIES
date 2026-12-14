import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { requireSupabase, supabase, supabaseConfigured } from '../lib/supabase';

export type Profile = { id: string; display_name: string; avatar_path: string | null; created_at: string; updated_at: string };
export type Preferences = { user_id: string; theme: 'light' | 'dark'; locale: string; created_at: string; updated_at: string };
type AuthValue = { session: Session | null; user: User | null; profile: Profile | null; preferences: Preferences | null; loading: boolean; configured: boolean; refreshAccount: () => Promise<void> };
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAccount = useCallback(async () => {
    if (!supabase || !session?.user) { setProfile(null); setPreferences(null); return; }
    const [profileResult, prefsResult] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle(),
      supabase.from('user_preferences').select('*').eq('user_id', session.user.id).maybeSingle(),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (prefsResult.error) throw prefsResult.error;
    setProfile(profileResult.data as Profile | null);
    setPreferences(prefsResult.data as Preferences | null);
  }, [session]);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    const client = supabase;
    // Let Supabase own session initialization and publish the restored session
    // through INITIAL_SESSION. A parallel getSession() can resolve after a
    // fresh sign-in and overwrite the newly authenticated state with null.
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
      if (!nextSession) { setProfile(null); setPreferences(null); }
    });
    return () => { subscription.unsubscribe(); };
  }, []);

  useEffect(() => { refreshAccount().catch((error: unknown) => console.error('Unable to load account data', error)); }, [refreshAccount]);
  const value = useMemo(() => ({ session, user: session?.user || null, profile, preferences, loading, configured: supabaseConfigured, refreshAccount }), [session, profile, preferences, loading, refreshAccount]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export async function savePreferences(patch: Partial<Pick<Preferences, 'theme' | 'locale'>>) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to save preferences.');
  const { error } = await client.from('user_preferences').upsert({ user_id: user.id, ...patch }, { onConflict: 'user_id' });
  if (error) throw error;
}
