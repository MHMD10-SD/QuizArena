import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useMatch,
  useNavigate,
  useNavigationType,
} from 'react-router';
import { authApi, messageApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { usePolling } from '../hooks/usePolling';
import { unreadMessages } from '../utils/messages';
import { ColdStartBanner } from './ColdStartBanner';
import { LanguageSwitcher } from './LanguageSwitcher';

const NAV = {
  admin: [{ to: '/admin', label: 'nav.users' }],
  teacher: [
    { to: '/teacher', label: 'nav.myQuizzes' },
    { to: '/messages', label: 'nav.messages', messages: true },
  ],
  student: [
    { to: '/student', label: 'nav.availableQuizzes' },
    { to: '/student/attempts', label: 'nav.myResults' },
    { to: '/messages', label: 'nav.messages', messages: true },
  ],
};

const UNREAD_POLL_MS = 30000;

const OUTLINE_BUTTON =
  'inline-flex min-h-10 items-center rounded-[10px] border border-white/25 px-3.5 text-sm font-semibold transition-colors hover:bg-white/10';

function navClass({ isActive }) {
  return `rounded-[10px] px-3.5 py-2.5 text-sm transition-colors md:py-2 ${
    isActive
      ? 'bg-white/12 font-semibold text-white'
      : 'font-medium text-ink-300 hover:bg-white/8 hover:text-white'
  }`;
}

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function LogoMark({ className = 'h-[30px] w-[30px]' }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#4A3FF7" />
      <circle cx="16" cy="16" r="8.5" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
      <path
        d="M16 10.5v5.8l3.4 2"
        fill="none"
        stroke="#FFB020"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Avatar({ name }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-gold-400 text-[13px] font-bold text-ink-900"
    >
      {initials(name)}
    </span>
  );
}

function UnreadBadge() {
  const { t } = useI18n();
  const count = useSyncExternalStore(unreadMessages.subscribe, unreadMessages.getSnapshot);
  if (count === 0) return null;
  return (
    <span className="ml-2 rounded-full bg-gold-400 px-1.5 py-0.5 text-xs font-bold text-ink-900">
      {count > 99 ? '99+' : count}
      <span className="sr-only"> {t('messages.unread')}</span>
    </span>
  );
}

function NavLinks({ user }) {
  const { t } = useI18n();
  if (user.must_change_password) return null; // only the profile is reachable
  return NAV[user.role].map(({ to, label, messages }) => (
    // `end`: the student home page stays inactive on its sub-pages, a conversation does not.
    <NavLink key={to} to={to} end={!messages} className={navClass}>
      {t(label)}
      {messages && <UnreadBadge />}
    </NavLink>
  ));
}

/** Refresh the unread badge: at login, then regularly, but never during a quiz. */
function useUnreadMessages(user, active) {
  const userId = user?.id;
  const refresh = useCallback(() => {
    messageApi
      .unread()
      .then(({ count }) => unreadMessages.set(count))
      .catch(() => {}); // tried again at the next tick
  }, []);
  useEffect(() => {
    if (active) refresh();
    return () => unreadMessages.set(0); // the next person on this computer starts from zero
  }, [userId, active, refresh]);
  usePolling(refresh, UNREAD_POLL_MS, active);
}

function ProfileLink({ user }) {
  const { t } = useI18n();
  return (
    <Link
      to="/profile"
      aria-label={t('nav.profile')}
      title={t('nav.profile')}
      className="flex items-center gap-2.5 rounded-[12px] py-1 pr-2 pl-1 text-sm transition-colors hover:bg-white/10"
    >
      <Avatar name={user.full_name} />
      <span className="leading-tight">
        <strong className="block font-semibold">{user.full_name}</strong>
        <span className="text-xs text-ink-300">{t(`roles.${user.role}`)}</span>
      </span>
    </Link>
  );
}

/** Logged-in header: everything in the bar on wide screens, behind one button on phones. */
function UserMenu({ user, onLogout }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <>
      <nav aria-label={t('nav.main')} className="hidden gap-1 md:flex">
        <NavLinks user={user} />
      </nav>
      <div className="ml-auto hidden items-center gap-3.5 md:flex">
        <LanguageSwitcher />
        <ProfileLink user={user} />
        <button type="button" onClick={onLogout} className={OUTLINE_BUTTON}>
          {t('nav.logout')}
        </button>
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((value) => !value)}
        className="ml-auto flex min-h-11 items-center gap-2.5 rounded-[12px] pr-1 pl-3 text-sm font-semibold hover:bg-white/10 md:hidden"
      >
        <span>
          {t(open ? 'nav.closeMenu' : 'nav.menu')}
          {!open && <UnreadBadge />}
        </span>
        <Avatar name={user.full_name} />
      </button>
      {open && (
        <div
          id="mobile-menu"
          // Any link or button in the panel does its job, then the panel closes.
          onClick={(event) => {
            if (event.target.closest('a')) setOpen(false);
          }}
          className="basis-full border-t border-white/12 pt-3 pb-1 md:hidden"
        >
          <nav aria-label={t('nav.main')} className="flex flex-col gap-1">
            <NavLinks user={user} />
          </nav>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/12 pt-3">
            <ProfileLink user={user} />
            <LanguageSwitcher />
          </div>
          <button
            type="button"
            onClick={onLogout}
            className={`${OUTLINE_BUTTON} mt-3 w-full justify-center`}
          >
            {t('nav.logout')}
          </button>
        </div>
      )}
    </>
  );
}

function VisitorMenu() {
  const { t } = useI18n();
  return (
    <div className="ml-auto flex items-center gap-2 sm:gap-3">
      <LanguageSwitcher />
      <Link to="/login" className={OUTLINE_BUTTON}>
        {t('login.submit')}
      </Link>
      <Link
        to="/register"
        className="hidden min-h-10 items-center rounded-[10px] bg-white px-3.5 text-sm font-semibold text-ink-900 transition-colors hover:bg-brand-100 sm:inline-flex"
      >
        {t('login.createAccount')}
      </Link>
    </div>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  // During a quiz the menu gives way to a single exit (which asks first, see TakeQuizPage).
  const inQuiz = Boolean(useMatch('/attempts/:attemptId')) && Boolean(user);
  useUnreadMessages(
    user,
    Boolean(user) && user.role !== 'admin' && !user.must_change_password && !inQuiz,
  );
  // The visitors' home page lays out its own full-width sections.
  const fullWidth = pathname === '/' && !user;

  // A new page starts at the top; Back / Forward keep the browser's position.
  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  function handleLogout() {
    authApi.logout().catch(() => {}); // the request carries the token before it is cleared
    logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <ColdStartBanner />
      <header className="bg-ink-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-7 gap-y-2 px-4 py-3 sm:px-8 sm:py-3.5">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight"
          >
            <LogoMark />
            <span className={inQuiz ? 'max-sm:sr-only' : 'max-[350px]:sr-only'}>QuizArena</span>
          </Link>
          {!user && <VisitorMenu />}
          {user && !inQuiz && <UserMenu user={user} onLogout={handleLogout} />}
          {inQuiz && (
            <div className="ml-auto flex items-center gap-3">
              <LanguageSwitcher />
              <Link to="/student" className={OUTLINE_BUTTON}>
                {t('take.exit')}
              </Link>
            </div>
          )}
        </div>
      </header>
      {fullWidth ? (
        <main className="flex-1">
          <Outlet />
        </main>
      ) : (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-10">
          <Outlet />
        </main>
      )}
      {!inQuiz && (
        <footer
          className={`py-6 text-center text-sm ${
            fullWidth
              ? 'border-t border-white/12 bg-ink-900 text-ink-300'
              : 'border-t border-ink-200 text-ink-500'
          }`}
        >
          {t('nav.footer')}
        </footer>
      )}
    </div>
  );
}
