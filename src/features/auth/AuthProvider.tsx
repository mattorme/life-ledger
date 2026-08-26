import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSession, onSessionChange, type Session } from '@/services/supabase/auth';

interface AuthContextValue {
  readonly session: Session | null;
  readonly userId: string | null;
  /** True until the persisted session has been read — routing must wait. */
  readonly isLoading: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    void getSession().then((current) => {
      if (!active) return;
      setSession(current);
      setIsLoading(false);
    });

    const unsubscribe = onSessionChange((next) => {
      setSession(next);
      setIsLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ session, userId: session?.user.id ?? null, isLoading }),
    [session, isLoading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
