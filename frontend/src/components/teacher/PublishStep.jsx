import { useI18n } from '../../hooks/useI18n';
import { formatDuration, formatNumber, formatPoints } from '../../utils/format';
import { linkClass } from '../../utils/styles';
import { Icon } from '../Icon';
import { Button, Card } from '../ui';

const LEVELS = ['easy', 'medium', 'hard'];

/** What the server checks before publishing, shown in advance (it always has the last word). */
function shortages(quiz) {
  return LEVELS.filter((level) => quiz[`${level}_count`] > quiz.questions_by_difficulty[level]);
}

export function PublishStep({ quiz, busy, onToggle, onDelete, onGoTo }) {
  const { t } = useI18n();
  const missing = shortages(quiz);
  const checks = [
    {
      ok: quiz.question_count > 0,
      text: t('builder.checkQuestions', { count: quiz.question_count }),
      step: 'questions',
    },
    {
      ok: missing.length === 0,
      text:
        missing.length === 0
          ? t('builder.checkDraw', { count: quiz.questions_per_attempt })
          : t('builder.checkDrawMissing', {
              levels: missing.map((level) => t(`difficulty.${level}`)).join(', '),
            }),
      step: 'settings',
    },
    {
      ok: true,
      text: t('builder.checkRules', {
        duration: formatDuration(quiz.duration_seconds),
        plus: formatPoints(quiz.points_correct),
        minus: formatPoints(-quiz.penalty_wrong),
        attempts: formatNumber(quiz.max_attempts),
      }),
      step: 'settings',
    },
  ];
  const ready = checks.every((check) => check.ok);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_336px]">
      <Card>
        <h3 className="leading-6 font-semibold text-ink-900">{t('builder.checksTitle')}</h3>
        <ul className="mt-4 divide-y divide-ink-200">
          {checks.map((check) => (
            <li key={check.text} className="flex items-center gap-3 py-3.5 text-sm text-ink-900">
              <Icon
                name={check.ok ? 'checkCircle' : 'cancel'}
                className={`h-5 w-5 ${check.ok ? 'text-good-strong' : 'text-bad-strong'}`}
              />
              <span className="flex-1">{check.text}</span>
              <button type="button" onClick={() => onGoTo(check.step)} className={linkClass}>
                {t('common.edit')}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-ink-500">
          {t(quiz.is_published ? 'builder.isPublished' : 'builder.isDraft')}
        </p>
        <Button
          size="lg"
          className="mt-4"
          variant={quiz.is_published ? 'secondary' : 'primary'}
          onClick={onToggle}
          loading={busy}
          disabled={!quiz.is_published && !ready}
        >
          {t(quiz.is_published ? 'editor.unpublish' : 'editor.publish')}
        </Button>
      </Card>
      <Card>
        <h3 className="leading-6 font-semibold text-ink-900">{t('builder.deleteTitle')}</h3>
        <p className="mt-1 text-sm text-ink-500">
          {t(quiz.has_attempts ? 'builder.deleteAttempts' : 'builder.deleteBody')}
        </p>
        <Button variant="danger" className="mt-4" onClick={onDelete} disabled={busy}>
          <Icon name="delete" />
          {t('common.delete')}
        </Button>
      </Card>
    </div>
  );
}
