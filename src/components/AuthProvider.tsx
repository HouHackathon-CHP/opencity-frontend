/* Copyright 2026 HouHackathon-CHP

 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at

     http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License. */

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from 'oidc-client-ts';
import { authority, userManager } from '../lib/auth';

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  login: () => Promise<void>;
  register: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    userManager
      .getUser()
      .then((loaded) => {
        if (mounted) setUser(loaded && !loaded.expired ? loaded : null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    const onLoaded = (loaded: User) => {
      setAuthError(null);
      setUser(loaded);
    };
    const onUnloaded = () => setUser(null);
    userManager.events.addUserLoaded(onLoaded);
    userManager.events.addUserUnloaded(onUnloaded);
    return () => {
      mounted = false;
      userManager.events.removeUserLoaded(onLoaded);
      userManager.events.removeUserUnloaded(onUnloaded);
    };
  }, []);

  const runRedirect = async (promptCreate = false) => {
    setAuthError(null);
    try {
      await userManager.signinRedirect({
        ...(promptCreate ? { prompt: 'create' } : {}),
        state: { returnTo: window.location.pathname },
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setAuthError(
        `Không thể kết nối máy chủ đăng nhập OIDC (${authority}). Vui lòng khởi chạy DX-OS Core / Keycloak trên cổng 8081 rồi thử lại. (${detail})`,
      );
    }
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      authError,
      clearAuthError: () => setAuthError(null),
      login: () => runRedirect(false),
      register: () => runRedirect(true),
      logout: async () => {
        setAuthError(null);
        try {
          await userManager.signoutRedirect();
        } catch {
          await userManager.removeUser();
          setUser(null);
        }
      },
      refresh: async () => {
        const loaded = await userManager.getUser();
        setUser(loaded && !loaded.expired ? loaded : null);
      },
    }),
    [user, loading, authError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is missing');
  return context;
}
