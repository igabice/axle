import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { clearSession, getToken, getUser, onUnauthorized, request, storeUser } from './api';
import type { User } from './types';

interface AuthValue {
  user: User | null;
  setUser: (user: User | null) => void;
  signOut: () => void;
  /** True when the API would accept this permission for the signed-in account. */
  can: (...permissions: string[]) => boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => getUser());

  useEffect(() => {
    onUnauthorized(() => setUserState(null));
  }, []);

  // Roles and the permissions behind them can change while a session is open,
  // so the stored copy is refreshed once per load rather than trusted forever.
  useEffect(() => {
    if (!getToken()) return;
    let live = true;
    request<{ user: User }>('/api/auth/me')
      .then((result) => {
        if (!live) return;
        setUserState(result.user);
        storeUser(result.user);
      })
      .catch(() => {
        // A 401 is handled by onUnauthorized; anything else keeps the stored
        // session rather than signing the person out over a network blip.
      });
    return () => {
      live = false;
    };
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      setUser: (next) => setUserState(next),
      signOut: () => {
        clearSession();
        setUserState(null);
      },
      can: (...permissions) => (user?.permissions ?? []).some((permission) => permissions.includes(permission)),
    }),
    [user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
