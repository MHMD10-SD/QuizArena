import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { authApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { ColdStartBanner } from './ColdStartBanner';
import { LanguageSwitcher } from './LanguageSwitcher';

function navClass({ isActive }) {
  return `rounded-[10px] px-3.5 py-2 text-sm transition ${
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

export function Layout() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const role = user?.role;

  function handleLogout() {
    authApi.logout().catch(() => {}); // the request carries the token before it is cleared
    logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <ColdStartBanner />
      <header className="bg-ink-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-7 gap-y-3 px-4 py-3.5 sm:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight"
          >
            <LogoMark />
            QuizArena
          </Link>
          {user && (
            <nav aria-label={t('nav.main')} className="flex flex-wrap gap-1">
              {role === 'admin' && (
                <NavLink to="/admin" end className={navClass}>
                  {t('nav.users')}
                </NavLink>
              )}
              {role === 'teacher' && (
                <NavLink to="/teacher" end className={navClass}>
                  {t('nav.myQuizzes')}
                </NavLink>
              )}
              {role === 'student' && (
                <>
                  <NavLink to="/student" end className={navClass}>
                    {t('nav.availableQuizzes')}
                  </NavLink>
                  <NavLink to="/student/attempts" className={navClass}>
                    {t('nav.myResults')}
                  </NavLink>
                </>
              )}
            </nav>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-3.5 text-sm">
            <LanguageSwitcher />
            {user && (
              <Link
                to="/profile"
                aria-label={t('nav.profile')}
                title={t('nav.profile')}
                className="flex items-center gap-2.5 rounded-[12px] py-1 pr-2 pl-1 transition hover:bg-white/10"
              >
                <span
                  aria-hidden="true"
                  className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-gold-400 text-[13px] font-bold text-ink-900"
                >
                  {initials(user.full_name)}
                </span>
                <span className="hidden leading-tight sm:block">
                  <strong className="block font-semibold">{user.full_name}</strong>
                  <span className="text-xs text-ink-300">{t(`roles.${role}`)}</span>
                </span>
              </Link>
            )}
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-10 rounded-[10px] border border-white/25 px-3.5 font-semibold transition hover:bg-white/10"
              >
                {t('nav.logout')}
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <Outlet />
      </main>
      <footer className="border-t border-ink-200 py-5 text-center text-xs text-ink-500">
        {t('nav.footer')}
      </footer>
    </div>
  );
}
