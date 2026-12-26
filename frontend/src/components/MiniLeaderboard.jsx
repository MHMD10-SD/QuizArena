import { Link } from 'react-router';
import { useI18n } from '../hooks/useI18n';
import { formatNumber } from '../utils/format';
import { buttonClass } from '../utils/styles';
import { Avatar, Card } from './ui';

/** The first three of a quiz, plus the student's own line when it is further down. */
export function MiniLeaderboard({ board }) {
  const { t } = useI18n();
  if (!board?.entries.length) return null;
  const top = board.entries.slice(0, 3);
  const mine = board.entries.find((entry) => entry.is_me);
  const rows = mine && !top.includes(mine) ? [...top, mine] : top;
  return (
    <Card as="section" aria-labelledby="board-title" className="p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="board-title" className="min-w-0 text-xl leading-7 font-semibold text-ink-900">
          {board.quiz_title}
        </h2>
        <span className="text-xs font-medium text-ink-500">{t('common.leaderboard')}</span>
      </div>
      <ol className="mt-4 space-y-3">
        {rows.map((entry) => (
          <li
            key={entry.attempt_id}
            className={`flex items-center gap-3 rounded-lg p-3 text-sm ${
              entry.is_me
                ? 'bg-brand-100 text-accent ring-2 ring-brand-600 ring-inset'
                : 'bg-ink-100 text-ink-900'
            }`}
          >
            <span className="w-5 text-base font-semibold">{entry.rank}</span>
            <Avatar name={entry.student_name} className="h-8 w-8 bg-surface text-xs" />
            <span className="min-w-0 flex-1 truncate">
              {entry.student_name}
              {entry.is_me && <span className="sr-only"> {t('common.you')}</span>}
            </span>
            <span className="font-medium tabular-nums">
              {t('leaderboard.points', { points: formatNumber(entry.score), count: entry.score })}
            </span>
          </li>
        ))}
      </ol>
      <Link
        to={`/quizzes/${board.quiz_id}/leaderboard`}
        className={`mt-4 w-full ${buttonClass('secondary')}`}
      >
        {t('leaderboard.viewFull')}
      </Link>
    </Card>
  );
}
