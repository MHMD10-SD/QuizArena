import { useCallback, useEffect, useMemo, useState } from 'react';
import { setAuthToken, setUnauthorizedHandler } from '../api/client';
import { authApi } from '../api/endpoints';
import { AuthContext } from './auth-context';

const STORAGE_KEY = 'quizarena.session';

function readStoredSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session?.token || !session?.user || !session?.expiresAt) return null;
    if (Date.now() >= session.expiresAt) return null;
    return session;
  } catch {
    return null;
  }
}

function writeStoredSession(session) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable (private mode...): the session simply won't survive a reload
  }
}

// Restore the token synchronously so the very first API calls are authenticated.
const initialSession = readStoredSession();
setAuthToken(initialSession?.token ?? null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(initialSession);
  const [sessionMessage, setSessionMessage] = useState(null);

  const applySession = useCallback((next) => {
    setAuthToken(next?.token ?? null);
    writeStoredSession(next);
    setSession(next);
  }, []);

  const handleTokenResponse = useCallback(
    (data) => {
      applySession({
        token: data.access_token,
        user: data.user,
        expiresAt: Date.now() + data.expires_in * 1000,
      });
      setSessionMessage(null);
      return data.user;
    },
    [applySession],
  );

  const login = useCallback(
    async (email, password) => handleTokenResponse(await authApi.login(email, password)),
    [handleTokenResponse],
  );

  const register = useCallback(
    async (data) => handleTokenResponse(await authApi.register(data)),
    [handleTokenResponse],
  );

  // Profile changes keep the current token; a password change returns a new one.
  const updateProfile = useCallback(async (data) => {
    const freshUser = await authApi.updateProfile(data);
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, user: freshUser };
      writeStoredSession(next);
      return next;
    });
    return freshUser;
  }, []);

  const changePassword = useCallback(
    async (currentPassword, newPassword) =>
      handleTokenResponse(await authApi.changePassword(currentPassword, newPassword)),
    [handleTokenResponse],
  );

  const logout = useCallback(
    (message = null) => {
      applySession(null);
      setSessionMessage(message);
    },
    [applySession],
  );

  // Any 401 on an authenticated call (expired/invalid token) logs the user out.
  useEffect(() => {
    // sessionMessage holds an i18n key, translated by the login page.
    setUnauthorizedHandler(() => logout('auth.sessionExpired'));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Log out exactly when the token expires.
  useEffect(() => {
    if (!session) return undefined;
    const delay = session.expiresAt - Date.now();
    const timer = setTimeout(() => logout('auth.sessionExpired'), Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [session, logout]);

  // Refresh the stored profile once at start-up: an administrator may have changed this
  // user's role (student -> teacher) since the last login.
  useEffect(() => {
    if (!initialSession) return;
    authApi
      .me()
      .then((freshUser) =>
        setSession((current) => {
          if (!current) return current;
          const next = { ...current, user: freshUser };
          writeStoredSession(next);
          return next;
        }),
      )
      .catch(() => {}); // a 401 already logs the user out through the unauthorized handler
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      sessionMessage,
      login,
      register,
      logout,
      updateProfile,
      changePassword,
    }),
    [session, sessionMessage, login, register, logout, updateProfile, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
