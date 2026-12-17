import { Link } from 'react-router';
import { useI18n } from '../hooks/useI18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="py-24 text-center">
      <p className="text-6xl font-extrabold text-brand-600">404</p>
      <h1 className="mt-4 text-2xl font-bold text-ink-900">{t('notFound.title')}</h1>
      <p className="mt-2 text-ink-500">{t('notFound.body')}</p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        {t('notFound.home')}
      </Link>
    </div>
  );
}
