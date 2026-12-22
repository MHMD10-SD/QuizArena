import { Link } from 'react-router';
import { useI18n } from '../../hooks/useI18n';
import { formatDate, formatNumber, formatPercent } from '../../utils/format';
import { ratioOf } from '../../utils/results';
import { STATUS_COLORS, linkClass, rateTone } from '../../utils/styles';
import { Badge, TableCard, TableHead, cellClass } from '../ui';

/** A student's attempts, most recent first. */
export function AttemptsTable({ attempts, title, subtitle, action }) {
  const { t } = useI18n();
  return (
    <TableCard title={title} subtitle={subtitle} action={action}>
      <TableHead
        columns={[
          t('myAttempts.colQuiz'),
          { label: t('myAttempts.colStarted'), className: 'max-sm:hidden' },
          { label: t('myAttempts.colStatus'), className: 'max-md:hidden' },
          { label: t('myAttempts.colScore'), className: 'text-right' },
          { label: t('myAttempts.colReview'), className: 'text-right' },
        ]}
      />
      <tbody className="divide-y divide-ink-200">
        {attempts.map((attempt) => (
          <tr key={attempt.attempt_id}>
            <td className={`${cellClass} font-medium text-ink-900`}>
              {attempt.quiz_title}
              <span className="block text-xs font-normal text-ink-500 sm:hidden">
                {formatDate(attempt.started_at)}
              </span>
            </td>
            <td className={`${cellClass} whitespace-nowrap text-ink-500 max-sm:hidden`}>
              {formatDate(attempt.started_at)}
            </td>
            <td className={`${cellClass} max-md:hidden`}>
              <Badge color={STATUS_COLORS[attempt.status]}>{t(`status.${attempt.status}`)}</Badge>
            </td>
            <td className={`${cellClass} text-right`}>
              {attempt.score === null ? (
                <span className="text-ink-500">—</span>
              ) : (
                <Badge color={rateTone(ratioOf(attempt))}>
                  {formatPercent(ratioOf(attempt))} ({formatNumber(attempt.score)}/
                  {formatNumber(attempt.max_score)})
                </Badge>
              )}
            </td>
            <td className={`${cellClass} text-right whitespace-nowrap`}>
              {attempt.status === 'in_progress' ? (
                <Link to={`/attempts/${attempt.attempt_id}`} className={linkClass}>
                  {t('myAttempts.continue')}
                </Link>
              ) : (
                <Link to={`/attempts/${attempt.attempt_id}/result`} className={linkClass}>
                  {t('myAttempts.review')}
                </Link>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </TableCard>
  );
}
