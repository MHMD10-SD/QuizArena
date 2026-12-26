import { useEffect } from 'react';
import { Link, Outlet, useLocation, useMatch, useNavigate, useNavigationType } from 'react-router';
import { authApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { buttonClass } from '../utils/styles';
import { AppShell } from './AppShell';
import { ColdStartBanner } from './ColdStartBanner';
import { LanguageSwitcher } from './LanguageSwitcher';
import { LogoLink, LogoMark } from './Logo';
import { ThemeToggle } from './ThemeToggle';

const SECTIONS = [
  { href: '#how', label: 'nav.how' },
  { href: '#features', label: 'nav.features' },
  { href: '#platform', label: 'nav.platform' },
  { href: '#faq', label: 'nav.faq' },
];

function VisitorHeader({ home }) {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-20 border-b border-ink-200 bg-surface">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:px-8">
        <LogoLink compact />
        {home && (
          <nav aria-label={t('nav.main')} className="mx-auto hidden gap-6 lg:flex">
            {SECTIONS.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className="rounded text-sm font-medium text-ink-500 transition-colors hover:text-ink-900"
              >
                {t(label)}
              </a>
            ))}
          </nav>
        )}
        <div className={`flex items-center gap-2 sm:gap-3 ${home ? 'max-lg:ml-auto' : 'ml-auto'}`}>
          <LanguageSwitcher />
          <ThemeToggle />
          <Link to="/login" className={`${buttonClass('secondary')} sm:border-0 sm:bg-transparent`}>
            {t('login.submit')}
          </Link>
          <Link to="/register" className={`${buttonClass('primary')} max-sm:hidden`}>
            {t('login.createAccount')}
          </Link>
        </div>
      </div>
    </header>
  );
}

function VisitorFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-ink-200 bg-canvas">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-10 text-sm text-ink-500 sm:px-8">
        <p className="flex items-center gap-2">
          <LogoMark className="h-7 w-7" />
          <strong className="text-base font-semibold text-ink-900">QuizArena</strong>
          <span>{t('nav.footer')}</span>
        </p>
        <nav aria-label={t('nav.footerNav')} className="flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/login" className="hover:text-ink-900">
            {t('login.submit')}
          </Link>
          <Link to="/register" className="hover:text-ink-900">
            {t('login.createAccount')}
          </Link>
          <Link to="/privacy" className="hover:text-ink-900">
            {t('privacy.title')}
          </Link>
          <a href="https://github.com/MHMD10-SD/QuizArena" className="hover:text-ink-900">
            {t('nav.sourceCode')}
          </a>
        </nav>
      </div>
    </footer>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  // A quiz takes the whole screen, with its own header (see TakeQuizPage).
  const inQuiz = Boolean(useMatch('/attempts/:attemptId')) && Boolean(user);
  // The visitors' home page lays out its own full-width sections.
  const home = pathname === '/' && !user;

  // A new page starts at the top; Back / Forward keep the browser's position.
  useEffect(() => {
    if (navigationType !== 'POP' && !hash) window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);

  function handleLogout() {
    authApi.logout().catch(() => {}); // the request carries the token before it is cleared
    logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <ColdStartBanner />
      {inQuiz ? (
        <Outlet />
      ) : user ? (
        <AppShell user={user} onLogout={handleLogout} />
      ) : (
        <>
          <VisitorHeader home={home} />
          {home ? (
            <main className="flex-1">
              <Outlet />
            </main>
          ) : (
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-10">
              <Outlet />
            </main>
          )}
          <VisitorFooter />
        </>
      )}
    </div>
  );
}
