import { questionApi } from '../../api/endpoints';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { formatDuration, formatNumber } from '../../utils/format';
import { DIFFICULTY_COLORS } from '../../utils/styles';
import { Icon } from '../Icon';
import { RichText } from '../RichText';
import { Badge, Card, EmptyState, ErrorAlert, LoadingBlock } from '../ui';

const LETTERS = 'ABCDEF';

/** The questions as students see them: no correct answer, no explanation. */
export function PreviewStep({ quiz }) {
  const { t } = useI18n();
  const {
    data: questions,
    error,
    loading,
    reload,
  } = useApiData(() => questionApi.list(quiz.id), [quiz.id]);
  if (loading && !questions) return <LoadingBlock />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;
  if (questions.length === 0)
    return <EmptyState title={t('questions.emptyTitle')}>{t('questions.emptyBody')}</EmptyState>;

  const drawn = quiz.questions_per_attempt < questions.length;
  return (
    <div className="space-y-4">
      <p className="flex gap-2.5 rounded-lg bg-brand-100 px-4 py-3 text-sm text-accent">
        <Icon name="info" />
        {t(drawn ? 'builder.previewDrawn' : 'builder.previewAll', {
          count: quiz.questions_per_attempt,
          duration: formatDuration(quiz.duration_seconds),
        })}
      </p>
      <ol className="grid items-start gap-4 lg:grid-cols-2">
        {questions.map((question, index) => (
          <Card as="li" key={question.id}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-ink-500">
              <span>{t('result.question', { n: index + 1 })}</span>
              <span className="flex items-center gap-2">
                <Badge color={DIFFICULTY_COLORS[question.difficulty]}>
                  {t(`difficulty.${question.difficulty}`)}
                </Badge>
                {t('take.pointsSingle', {
                  points: formatNumber(quiz.points_correct),
                  count: quiz.points_correct,
                })}
              </span>
            </div>
            <h3 className="mt-3 leading-6 font-semibold text-ink-900">
              <RichText text={question.text} />
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {question.choices.map((choice, i) => (
                <li
                  key={choice.id}
                  className="flex items-center gap-3 rounded-lg border border-ink-200 px-3 py-2.5 text-ink-900"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-medium">
                    {LETTERS[i]}
                  </span>
                  <RichText text={choice.text} className="flex-1" />
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </ol>
    </div>
  );
}
