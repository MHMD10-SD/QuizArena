import { Link } from 'react-router';
import { useI18n } from '../hooks/useI18n';
import { buttonClass } from '../utils/styles';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="py-24 text-center">
      <p className="text-6xl font-bold text-link">404</p>
      <h1 className="mt-4 text-2xl font-semibold text-ink-900">{t('notFound.title')}</h1>
      <p className="mt-2 text-ink-500">{t('notFound.body')}</p>
      <Link to="/" className={`mt-6 ${buttonClass('primary')}`}>
        {t('notFound.home')}
      </Link>
    </div>
  );
}
