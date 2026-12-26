import { Link } from 'react-router';
import { useI18n } from '../../hooks/useI18n';
import { formatDuration, formatPercent } from '../../utils/format';
import { linkClass } from '../../utils/styles';
import { Icon } from '../Icon';
import { Badge, TableCard, TableHead, cellClass } from '../ui';

const ACTION =
  'inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 disabled:opacity-50 pointer-coarse:h-11 pointer-coarse:w-11';

/** The teacher's quizzes. `figures`: Map of quiz id -> { participants, average }. */
export function QuizTable({ quizzes, figures, title, subtitle, action, onDuplicate, copyingId }) {
  const { t } = useI18n();
  return (
    <TableCard title={title} subtitle={subtitle} action={action}>
      <TableHead
        columns={[
          t('teacherDashboard.colTitle'),
          { label: t('teacherDashboard.questions'), className: 'text-right max-md:hidden' },
          { label: t('teacherDashboard.duration'), className: 'max-lg:hidden' },
          { label: t('teacherDashboard.colParticipants'), className: 'text-right max-sm:hidden' },
          { label: t('teacherDashboard.colAverage'), className: 'text-right max-sm:hidden' },
          t('teacherDashboard.colStatus'),
          { label: t('teacherDashboard.colActions'), hidden: true },
        ]}
      />
      <tbody className="divide-y divide-ink-200">
        {quizzes.map((quiz) => {
          const figure = figures?.get(quiz.id);
          const actions = [
            [`/teacher/quizzes/${quiz.id}`, 'edit', 'teacherDashboard.manage'],
            [`/teacher/quizzes/${quiz.id}/stats`, 'analytics', 'common.statistics'],
            [`/quizzes/${quiz.id}/leaderboard`, 'leaderboard', 'common.leaderboard'],
          ];
          return (
            <tr key={quiz.id}>
              <td className={cellClass}>
                <Link to={`/teacher/quizzes/${quiz.id}`} className={`${linkClass} !text-ink-900`}>
                  {quiz.title}
                </Link>
              </td>
              <td className={`${cellClass} text-right tabular-nums max-md:hidden`}>
                {quiz.question_count}
              </td>
              <td className={`${cellClass} whitespace-nowrap text-ink-500 max-lg:hidden`}>
                {formatDuration(quiz.duration_seconds)}
              </td>
              <td className={`${cellClass} text-right tabular-nums max-sm:hidden`}>
                {figures ? (figure?.participants ?? 0) : '—'}
              </td>
              <td className={`${cellClass} text-right tabular-nums max-sm:hidden`}>
                {formatPercent(figure?.average)}
              </td>
              <td className={cellClass}>
                <Badge color={quiz.is_published ? 'green' : 'blue'}>
                  {t(quiz.is_published ? 'teacherDashboard.published' : 'teacherDashboard.draft')}
                </Badge>
              </td>
              <td className="px-3 py-2.5 text-right whitespace-nowrap">
                {actions.map(([to, icon, label]) => (
                  <Link
                    key={to}
                    to={to}
                    className={ACTION}
                    title={t(label)}
                    aria-label={`${t(label)} : ${quiz.title}`}
                  >
                    <Icon name={icon} />
                  </Link>
                ))}
                {onDuplicate && (
                  <button
                    type="button"
                    className={ACTION}
                    title={t(copyingId === quiz.id ? 'editor.duplicating' : 'editor.duplicate')}
                    aria-label={`${t('editor.duplicate')} : ${quiz.title}`}
                    disabled={copyingId !== null}
                    onClick={() => onDuplicate(quiz)}
                  >
                    <Icon name="copy" />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </TableCard>
  );
}
