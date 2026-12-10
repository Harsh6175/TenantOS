import React, { createContext, useCallback, useContext, useState } from 'react';
import { saasService } from '@/services/saasService';
import { AuthSession } from '@/types/saas';

interface AuthContextValue {
  session: AuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, workspaceSlug?: string) => Promise<void>;
  switchTenant: (tenantId: string) => Promise<void>;
  logout: () => void;
}

const SESSION_KEY = 'tenantos_active_session_v1';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => readStoredSession());
  const [isLoading, setIsLoading] = useState(false);

  const persistSession = useCallback((next: AuthSession | null) => {
    setSession(next);
    try {
      if (next) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage failures
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string, workspaceSlug?: string) => {
      setIsLoading(true);
      try {
        const nextSession = await saasService.login(email, password, workspaceSlug);
        persistSession(nextSession);
      } finally {
        setIsLoading(false);
      }
    },
    [persistSession]
  );

  const switchTenant = useCallback(
    async (tenantId: string) => {
      if (!session) return;
      setIsLoading(true);
      try {
        const nextSession = await saasService.switchTenant(session, tenantId);
        persistSession(nextSession);
      } finally {
        setIsLoading(false);
      }
    },
    [session, persistSession]
  );

  const logout = useCallback(() => {
    persistSession(null);
  }, [persistSession]);

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: Boolean(session),
        isLoading,
        login,
        switchTenant,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
