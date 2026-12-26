import { Link } from 'react-router';
import { useI18n } from '../../hooks/useI18n';
import { formatDuration, formatNumber } from '../../utils/format';
import { quizState } from '../../utils/results';
import { buttonClass } from '../../utils/styles';
import { Icon } from '../Icon';
import { ICON_BUTTON } from '../ThemeToggle';
import { Badge, Card } from '../ui';

const BADGES = {
  running: { color: 'amber', label: 'studentDashboard.inProgress' },
  open: { color: 'blue', label: 'studentDashboard.open' },
  done: { color: 'slate', label: 'studentDashboard.finished' },
};

export function QuizCard({ quiz, running }) {
  const { t } = useI18n();
  const state = quizState(quiz, running);
  return (
    <Card
      as="article"
      className={`flex flex-col p-5 sm:p-6 ${state === 'running' ? 'ring-2 ring-warn-strong' : ''}`}
    >
      <div className="flex items-center justify-between gap-3">
        <Badge color={BADGES[state].color}>{t(BADGES[state].label)}</Badge>
        <span className="text-right text-xs font-medium text-ink-500">
          {t('studentDashboard.size', {
            duration: formatDuration(quiz.duration_seconds),
            count: quiz.questions_per_attempt,
          })}
        </span>
      </div>
      <h3 className="mt-2.5 leading-6 font-semibold break-words text-ink-900">{quiz.title}</h3>
      <p className="mt-1.5 text-sm text-ink-500">{t('common.by', { name: quiz.owner_name })}</p>
      {quiz.description && (
        <p className="mt-2 line-clamp-2 text-sm text-ink-500">{quiz.description}</p>
      )}
      <div className="mt-auto pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-200 pt-4">
          <span className="text-xs font-medium text-ink-900">
            {t('studentDashboard.maxPoints', { max: formatNumber(quiz.max_score) })}
            <span className="mt-0.5 block text-ink-500">
              {t('studentDashboard.attemptsUsed', {
                used: quiz.attempts_used,
                max: quiz.max_attempts,
              })}
            </span>
          </span>
          <span className="flex gap-2">
            <Link
              to={`/quizzes/${quiz.id}/leaderboard`}
              aria-label={t('leaderboard.titleWith', { title: quiz.title })}
              title={t('common.leaderboard')}
              className={ICON_BUTTON}
            >
              <Icon name="leaderboard" />
            </Link>
            {state === 'running' && (
              <Link to={`/attempts/${running}`} className={buttonClass('primary')}>
                {t('studentDashboard.resume')}
              </Link>
            )}
            {state === 'open' && (
              <Link to={`/quizzes/${quiz.id}/start`} className={buttonClass('primary')}>
                {t('studentDashboard.start')}
              </Link>
            )}
          </span>
        </div>
      </div>
    </Card>
  );
}
