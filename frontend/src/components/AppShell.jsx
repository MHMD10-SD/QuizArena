import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { messageApi } from '../api/endpoints';
import { useI18n } from '../hooks/useI18n';
import { usePolling } from '../hooks/usePolling';
import { unreadMessages } from '../utils/messages';
import { Icon } from './Icon';
import { LanguageSwitcher } from './LanguageSwitcher';
import { LogoLink } from './Logo';
import { ICON_BUTTON, ThemeToggle } from './ThemeToggle';
import { Avatar } from './ui';

const UNREAD_POLL_MS = 30000;

const PROFILE = { to: '/profile', label: 'nav.profile', icon: 'person' };
const MESSAGES = { to: '/messages', label: 'nav.messages', icon: 'chat', messages: true };
const NAV = {
  admin: [{ to: '/admin', label: 'nav.users', icon: 'groups' }, PROFILE],
  teacher: [
    { to: '/teacher', label: 'nav.dashboard', icon: 'dashboard', end: true },
    {
      to: '/teacher/quizzes',
      label: 'nav.myQuizzes',
      icon: 'quiz',
      except: '/teacher/quizzes/new',
    },
    { to: '/teacher/quizzes/new', label: 'nav.createQuiz', icon: 'addCircle' },
    { to: '/leaderboards', label: 'nav.leaderboards', icon: 'leaderboard' },
    MESSAGES,
    PROFILE,
  ],
  student: [
    { to: '/student', label: 'nav.dashboard', icon: 'dashboard', end: true },
    { to: '/student/quizzes', label: 'nav.availableQuizzes', icon: 'quiz' },
    { to: '/student/attempts', label: 'nav.myResults', icon: 'results' },
    { to: '/leaderboards', label: 'nav.leaderboards', icon: 'leaderboard' },
    MESSAGES,
    PROFILE,
  ],
};

// Where the search box of the top bar looks.
const SEARCH_PAGE = { teacher: '/teacher/quizzes', student: '/student/quizzes' };

/** Pages of one section that live under another address keep that section highlighted. */
function sectionOf(pathname) {
  if (/^\/quizzes\/\d+\/leaderboard/.test(pathname)) return '/leaderboards';
  if (/^\/quizzes\//.test(pathname)) return '/student/quizzes';
  if (/^\/attempts\//.test(pathname)) return '/student/attempts';
  return pathname;
}

function UnreadBadge({ className = '' }) {
  const { t } = useI18n();
  const count = useSyncExternalStore(unreadMessages.subscribe, unreadMessages.getSnapshot);
  if (count === 0) return null;
  return (
    <span
      className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-medium text-white ${className}`}
    >
      {count > 99 ? '99+' : count}
      <span className="sr-only"> {t('messages.unread')}</span>
    </span>
  );
}

function NavLinks({ user }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const section = sectionOf(pathname);
  // Temporary password: only the profile is reachable.
  const items = user.must_change_password ? [PROFILE] : NAV[user.role];
  return items.map(({ to, label, icon, end, except, messages }) => {
    const active =
      section === to ||
      (!end && section.startsWith(`${to}/`) && !section.startsWith(except ?? '#'));
    return (
      <NavLink
        key={to}
        to={to}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors pointer-coarse:min-h-11 ${
          active ? 'bg-brand-100 text-accent' : 'text-ink-500 hover:bg-ink-100 hover:text-ink-900'
        }`}
      >
        <Icon name={icon} />
        {t(label)}
        {messages && <UnreadBadge className="ml-auto" />}
      </NavLink>
    );
  });
}

function SidebarContent({ user, onLogout }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-full flex-col p-4">
      <div className="px-2">
        <LogoLink />
      </div>
      <nav aria-label={t('nav.main')} className="mt-6 flex flex-col gap-1">
        <NavLinks user={user} />
      </nav>
      <div className="mt-auto pt-6">
        <Link
          to="/profile"
          className="flex items-center gap-3 rounded-xl bg-ink-100 p-3 transition-colors hover:bg-ink-200"
        >
          <Avatar name={user.full_name} className="h-9 w-9 bg-surface text-xs" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink-900">
              {user.full_name}
            </span>
            <span className="block text-xs font-medium text-ink-600">
              {t(`roles.${user.role}`)}
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onLogout}
          className="mt-2 flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-bad transition-colors hover:bg-bad-soft pointer-coarse:min-h-11"
        >
          <Icon name="logout" />
          {t('nav.logout')}
        </button>
      </div>
    </div>
  );
}

/** The same menu on small screens, in a native modal dialog (focus trap, Escape closes it). */
function MobileMenu({ open, onClose, children }) {
  const { t } = useI18n();
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={t('nav.main')}
      onClose={onClose}
      // The backdrop belongs to the dialog itself; a link does its job, then the menu closes.
      onClick={(event) => {
        if (event.target === ref.current || event.target.closest('a')) onClose();
      }}
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-y-auto border-r border-ink-200 bg-surface text-ink-900 backdrop:bg-black/50 lg:hidden"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t('nav.closeMenu')}
        className="absolute top-4 right-3 flex h-10 w-10 items-center justify-center rounded-lg text-ink-600 hover:bg-ink-100"
      >
        <Icon name="close" />
      </button>
      {children}
    </dialog>
  );
}

/** Filters the list of quizzes: live on that page, with Enter from anywhere else. */
export function QuizSearch({ page, className = '' }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const here = pathname === page;
  const query = here ? (params.get('q') ?? '') : '';
  const [draft, setDraft] = useState('');

  const go = (text) =>
    navigate(
      { pathname: page, search: text ? `?${new URLSearchParams({ q: text })}` : '' },
      { replace: here },
    );

  return (
    <form
      role="search"
      className={`relative ${className}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!here) go(draft.trim());
        setDraft('');
      }}
    >
      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-3 h-[18px] w-[18px] -translate-y-1/2 text-ink-500"
      />
      <input
        type="search"
        aria-label={t('nav.search')}
        placeholder={t('nav.search')}
        value={here ? query : draft}
        onChange={(event) => (here ? go(event.target.value) : setDraft(event.target.value))}
        className="h-[38px] w-full rounded-lg border border-ink-200 bg-canvas pr-3 pl-10 text-sm text-ink-900 placeholder:text-ink-500 focus:border-brand-600 focus:outline-2 focus:outline-offset-0 focus:outline-brand-600/30 pointer-coarse:h-11"
      />
    </form>
  );
}

/** Refresh the unread badge: at login, then regularly. */
function useUnreadMessages(user) {
  const active = user.role !== 'admin' && !user.must_change_password;
  const refresh = useCallback(() => {
    messageApi
      .unread()
      .then(({ count }) => unreadMessages.set(count))
      .catch(() => {}); // tried again at the next tick
  }, []);
  useEffect(() => {
    if (active) refresh();
    return () => unreadMessages.set(0); // the next person on this computer starts from zero
  }, [user.id, active, refresh]);
  usePolling(refresh, UNREAD_POLL_MS, active);
}

/** Frame of every page once logged in: menu on the left, search and settings at the top. */
export function AppShell({ user, onLogout }) {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const searchPage = user.must_change_password ? null : SEARCH_PAGE[user.role];
  useUnreadMessages(user);

  return (
    <div className="flex flex-1">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-ink-200 bg-surface lg:block">
        <SidebarContent user={user} onLogout={onLogout} />
      </aside>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)}>
        <SidebarContent user={user} onLogout={onLogout} />
      </MobileMenu>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ink-200 bg-surface px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={t('nav.menu')}
            className={`${ICON_BUTTON} lg:hidden`}
          >
            <Icon name="menu" />
            <UnreadBadge className="absolute -top-1.5 -right-1.5" />
          </button>
          <div className="lg:hidden">
            <LogoLink compact />
          </div>
          {searchPage && (
            <QuizSearch page={searchPage} className="hidden w-full max-w-md md:block" />
          )}
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <ThemeToggle />
            <Link
              to="/profile"
              aria-label={t('nav.profile')}
              title={t('nav.profile')}
              className="hidden rounded-full sm:block"
            >
              <Avatar name={user.full_name} />
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 pb-12 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
