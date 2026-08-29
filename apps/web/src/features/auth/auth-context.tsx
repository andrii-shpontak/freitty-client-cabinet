import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthResponse, UserDto } from '@freitty/contracts';
import { apiFetch, refreshSession, setAccessToken } from '../../lib/api-client';

interface AuthContextValue {
  user: UserDto | null;
  /** True until the mount-time silent refresh (cookie -> access token) resolves. */
  isLoading: boolean;
  login: (response: AuthResponse) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function silentRefresh() {
      // refreshSession() is the single-flight entry point — see its doc comment for why
      // going straight to POST /auth/refresh here would log the user out on a reload.
      const session = await refreshSession();
      if (cancelled) return;
      setUser(session?.user ?? null);
      setIsLoading(false);
    }

    void silentRefresh();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = (response: AuthResponse) => {
    setAccessToken(response.accessToken);
    setUser(response.user);
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  const value = useMemo(() => ({ user, isLoading, login, logout }), [user, isLoading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
