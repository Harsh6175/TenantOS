import React, { createContext, useCallback, useContext, useState } from 'react';
import { apiRequest, isLiveBackendEnabled } from '@/lib/apiClient';
import { saasService } from '@/services/saasService';
import {
  AcceptInviteInput,
  AccountProfileUpdate,
  AuthSession,
  WorkspaceSignupInput,
} from '@/types/saas';

interface AuthContextValue {
  session: AuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, workspaceSlug?: string) => Promise<void>;
  registerWorkspace: (input: WorkspaceSignupInput) => Promise<void>;
  acceptInvitation: (input: AcceptInviteInput) => Promise<void>;
  updateProfile: (updates: AccountProfileUpdate) => Promise<void>;
  rotateSessions: () => Promise<void>;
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

  const registerWorkspace = useCallback(
    async (input: WorkspaceSignupInput) => {
      setIsLoading(true);
      try {
        const nextSession = await saasService.registerWorkspace(input);
        persistSession(nextSession);
      } finally {
        setIsLoading(false);
      }
    },
    [persistSession]
  );

  const acceptInvitation = useCallback(
    async (input: AcceptInviteInput) => {
      setIsLoading(true);
      try {
        const nextSession = await saasService.acceptInvitationToken(input);
        persistSession(nextSession);
      } finally {
        setIsLoading(false);
      }
    },
    [persistSession]
  );

  const updateProfile = useCallback(
    async (updates: AccountProfileUpdate) => {
      if (!session) throw new Error('Not authenticated');
      setIsLoading(true);
      try {
        const nextSession = await saasService.updateAccountProfile(session, updates);
        persistSession(nextSession);
      } finally {
        setIsLoading(false);
      }
    },
    [session, persistSession]
  );

  const rotateSessions = useCallback(async () => {
    if (!session) throw new Error('Not authenticated');
    setIsLoading(true);
    try {
      const nextSession = await saasService.rotateMySessions(session);
      persistSession(nextSession);
    } finally {
      setIsLoading(false);
    }
  }, [session, persistSession]);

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
    if (isLiveBackendEnabled()) {
      void apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    }
    persistSession(null);
  }, [persistSession]);

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: Boolean(session),
        isLoading,
        login,
        registerWorkspace,
        acceptInvitation,
        updateProfile,
        rotateSessions,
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
