import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AuthApi } from '../lib/api';

const AuthContext = createContext(null);

const STAFF_ROLES = ['owner', 'manager', 'support', 'warehouse', 'seller'];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const profile = await AuthApi.me();
      setUser(profile);
      return profile;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email, password) => {
    const result = await AuthApi.login(email, password);
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (payload) => {
    const result = await AuthApi.register(payload);
    setUser(result.user);
    return result.user;
  }, []);

  const loginWithGoogle = useCallback(async (idToken) => {
    const result = await AuthApi.google(idToken);
    setUser(result.user);
    return result.user;
  }, []);

  const updateProfile = useCallback((partial) => {
    setUser((current) => (current ? { ...current, ...partial } : current));
  }, []);

  const logout = useCallback(async () => {
    try {
      await AuthApi.logout();
    } catch {
      /* ignore network errors on logout */
    }
    setUser(null);
  }, []);

  const roles = user?.roles ?? [];
  const isStaff = roles.some((role) => STAFF_ROLES.includes(role));
  const isAdmin = roles.some((role) => ['owner', 'manager'].includes(role));

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isStaff,
      isAdmin,
      roles,
      login,
      register,
      loginWithGoogle,
      logout,
      refreshUser,
      updateProfile,
    }),
    [user, loading, isStaff, isAdmin, roles, login, register, loginWithGoogle, logout, refreshUser, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
