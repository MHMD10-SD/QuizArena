import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setAuthToken, setUnauthorizedHandler } from '../api/client';
import { authApi } from '../api/endpoints';
import { sessionFrom, shouldRenew } from '../utils/session';
import { AuthContext } from './auth-context';

const STORAGE_KEY = 'quizarena.session';
const RENEWAL_CHECK_MS = 30000;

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
  // The session that has just ended: { userId, voluntary }. Lets the login page bring the same
  // person back where they were (utils/routes.js).
  const [endedSession, setEndedSession] = useState(null);
  const userId = useRef(null);
  useEffect(() => {
    if (session) userId.current = session.user.id;
  }, [session]);

  const applySession = useCallback((next) => {
    setAuthToken(next?.token ?? null);
    writeStoredSession(next);
    setSession(next);
  }, []);

  const handleTokenResponse = useCallback(
    (data) => {
      applySession(sessionFrom(data));
      setSessionMessage(null);
      return data.user;
    },
    [applySession],
  );

  const login = useCallback(
    async (email, password) => handleTokenResponse(await authApi.login(email, password)),
    [handleTokenResponse],
  );

  const loginWithGoogle = useCallback(
    async (credential, nonce, password) =>
      handleTokenResponse(await authApi.google(credential, nonce, password)),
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
      setEndedSession({ userId: userId.current, voluntary: !message });
    },
    [applySession],
  );

  // Any 401 on an authenticated call (expired/invalid token) logs the user out.
  useEffect(() => {
    // sessionMessage holds an i18n key, translated by the login page.
    setUnauthorizedHandler(() => logout('auth.sessionExpired'));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Last sign of life of the user, for the renewal below.
  const lastActivity = useRef(0);
  useEffect(() => {
    const mark = () => {
      lastActivity.current = Date.now();
    };
    mark();
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((name) => window.addEventListener(name, mark, { passive: true }));
    return () => events.forEach((name) => window.removeEventListener(name, mark));
  }, []);

  // Pages that must not be interrupted (a running quiz) hold the session while they are open.
  const holds = useRef(0);
  const checkRenewal = useRef(null);
  const holdSession = useCallback(() => {
    holds.current += 1;
    checkRenewal.current?.();
    return () => {
      holds.current -= 1;
    };
  }, []);

  // Renew the token shortly before it expires (rules in utils/session.js).
  useEffect(() => {
    if (!session) return undefined;
    let busy = false;
    let outdated = false; // the session changed (or ended) while the request was running

    async function check() {
      const state = {
        now: Date.now(),
        held: holds.current > 0,
        lastActivity: lastActivity.current,
      };
      if (busy || !shouldRenew(session, state)) return;
      busy = true;
      try {
        const data = await authApi.refresh();
        if (!outdated) handleTokenResponse(data);
      } catch {
        // Tried again at the next check. A 401 has already logged the user out.
      } finally {
        busy = false;
      }
    }

    checkRenewal.current = check;
    check();
    const timer = setInterval(check, RENEWAL_CHECK_MS);
    document.addEventListener('visibilitychange', check); // timers are slowed in hidden tabs
    return () => {
      outdated = true;
      checkRenewal.current = null;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [session, handleTokenResponse]);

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
      endedSession,
      login,
      loginWithGoogle,
      register,
      logout,
      updateProfile,
      changePassword,
      holdSession,
    }),
    [
      session,
      sessionMessage,
      endedSession,
      login,
      loginWithGoogle,
      register,
      logout,
      updateProfile,
      changePassword,
      holdSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
