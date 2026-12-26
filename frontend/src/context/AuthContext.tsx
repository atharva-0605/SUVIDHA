import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  AuthUser,
  AuthFactory,
  AuthMembership,
  AuthSessionResponse,
  FactoryRole,
  RegisterFactoryPayload,
  loginUser,
  registerFactory as apiRegisterFactory,
  acceptInvitation as apiAcceptInvitation,
  logoutUser,
  refreshSession,
  getMe,
  setOnAuthLost,
  setAuthTokens,
} from '../utils/api';
import { clearOfflineCache } from '../utils/offlineStore';

interface AuthContextValue {
  user: AuthUser | null;
  factory: AuthFactory | null;
  membership: AuthMembership | null;
  role: FactoryRole | null;
  legacyRole: 'senior' | 'operator';
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthSessionResponse>;
  registerFactory: (payload: RegisterFactoryPayload) => Promise<AuthSessionResponse>;
  acceptInvitation: (payload: { token: string; fullName: string; password: string }) => Promise<AuthSessionResponse>;
  logout: () => Promise<void>;
  reloadProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [factory, setFactory] = useState<AuthFactory | null>(null);
  const [membership, setMembership] = useState<AuthMembership | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const lastFactoryIdRef = useRef<string | null>(null);

  const applySession = useCallback(async (session: AuthSessionResponse | null) => {
    if (!session) {
      setUser(null);
      setFactory(null);
      setMembership(null);
      setAuthTokens(null, null);
      if (lastFactoryIdRef.current) {
        lastFactoryIdRef.current = null;
        await clearOfflineCache();
      }
      return;
    }

    if (lastFactoryIdRef.current && lastFactoryIdRef.current !== session.factory.id) {
      await clearOfflineCache();
    }
    lastFactoryIdRef.current = session.factory.id;
    setUser(session.user);
    setFactory(session.factory);
    setMembership(session.membership);
  }, []);

  useEffect(() => {
    setOnAuthLost(() => {
      void applySession(null);
    });
    return () => setOnAuthLost(null);
  }, [applySession]);

  // Restore session on app load using HttpOnly refresh cookie + CSRF double-submit cookie
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const restored = await refreshSession();
        if (active) {
          await applySession(restored);
        }
      } catch {
        if (active) {
          await applySession(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(async (email: string, password: string) => {
    const session = await loginUser({ email, password });
    await applySession(session);
    return session;
  }, [applySession]);

  const registerFactory = useCallback(async (payload: RegisterFactoryPayload) => {
    const session = await apiRegisterFactory(payload);
    await applySession(session);
    return session;
  }, [applySession]);

  const acceptInvitation = useCallback(async (payload: { token: string; fullName: string; password: string }) => {
    const session = await apiAcceptInvitation(payload);
    await applySession(session);
    return session;
  }, [applySession]);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      await applySession(null);
      await clearOfflineCache();
    }
  }, [applySession]);

  const reloadProfile = useCallback(async () => {
    const data = await getMe();
    setUser(data.user);
    setFactory(data.factory);
    setMembership(data.membership);
  }, []);

  const role = membership?.role ?? null;
  const legacyRole: 'senior' | 'operator' = role === 'SENIOR' ? 'senior' : 'operator';

  return (
    <AuthContext.Provider
      value={{
        user,
        factory,
        membership,
        role,
        legacyRole,
        isAuthenticated: Boolean(user && factory && membership),
        isLoading,
        login,
        registerFactory,
        acceptInvitation,
        logout,
        reloadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
