import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { quizApi } from '../../api/endpoints';
import { QuizSettingsForm } from '../../components/teacher/QuizSettingsForm';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  PageHeader,
  SkeletonCards,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useDuplicateQuiz } from '../../hooks/useDuplicateQuiz';
import { useI18n } from '../../hooks/useI18n';
import { formatDuration, formatPoints } from '../../utils/format';
import { buttonClass } from '../../utils/styles';

export function TeacherDashboard() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data: quizzes, error, loading, reload } = useApiData(() => quizApi.list());
  const [creating, setCreating] = useState(false);
  const { duplicate, copyingId, error: copyError } = useDuplicateQuiz();

  async function handleCreate(payload) {
    const quiz = await quizApi.create(payload);
    navigate(`/teacher/quizzes/${quiz.id}`);
  }

  return (
    <>
      <PageHeader
        title={t('teacherDashboard.title')}
        subtitle={t('teacherDashboard.subtitle')}
        actions={
          !creating && (
            <Button onClick={() => setCreating(true)}>{t('teacherDashboard.new')}</Button>
          )
        }
      />

      {creating && (
        <Card className="mb-6">
          <h2 className="mb-4 text-lg font-bold text-ink-900">{t('teacherDashboard.newTitle')}</h2>
          <QuizSettingsForm
            submitLabel={t('teacherDashboard.create')}
            onSubmit={handleCreate}
            onCancel={() => setCreating(false)}
          />
        </Card>
      )}

      {error && <ErrorAlert error={error} onRetry={reload} />}
      {copyError && (
        <div className="mb-4">
          <ErrorAlert error={copyError} title={t('common.actionFailed')} />
        </div>
      )}
      {loading && !quizzes && <SkeletonCards />}
      {quizzes && quizzes.length === 0 && !creating && (
        <EmptyState
          title={t('teacherDashboard.emptyTitle')}
          action={
            <Button onClick={() => setCreating(true)}>{t('teacherDashboard.createFirst')}</Button>
          }
        />
      )}
      {quizzes && quizzes.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => (
            <Card key={quiz.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-bold text-ink-900">{quiz.title}</h2>
                {quiz.is_published ? (
                  <Badge color="green">{t('teacherDashboard.published')}</Badge>
                ) : (
                  <Badge color="amber">{t('teacherDashboard.draft')}</Badge>
                )}
              </div>
              <dl className="mt-3 space-y-1 text-sm text-ink-600">
                <div className="flex justify-between gap-2">
                  <dt>{t('teacherDashboard.questions')}</dt>
                  <dd className="text-right font-semibold text-ink-900">
                    {t('teacherDashboard.questionsValue', {
                      total: quiz.question_count,
                      perAttempt: quiz.questions_per_attempt,
                    })}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{t('teacherDashboard.duration')}</dt>
                  <dd className="font-semibold text-ink-900">
                    {formatDuration(quiz.duration_seconds)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{t('teacherDashboard.scoring')}</dt>
                  <dd className="font-semibold text-ink-900">
                    {formatPoints(quiz.points_correct)} / {formatPoints(-quiz.penalty_wrong)}
                  </dd>
                </div>
              </dl>
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-5 text-sm font-semibold">
                <Link to={`/teacher/quizzes/${quiz.id}`} className={buttonClass('primary')}>
                  {t('teacherDashboard.manage')}
                </Link>
                {[
                  [`/teacher/quizzes/${quiz.id}/stats`, 'common.statistics'],
                  [`/quizzes/${quiz.id}/leaderboard`, 'common.leaderboard'],
                ].map(([to, label]) => (
                  <Link
                    key={to}
                    to={to}
                    className="py-2 text-ink-700 underline-offset-4 hover:text-brand-700 hover:underline"
                  >
                    {t(label)}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={() => duplicate(quiz)}
                  disabled={copyingId !== null}
                  className="py-2 text-ink-700 underline-offset-4 hover:text-brand-700 hover:underline disabled:opacity-60"
                >
                  {t(copyingId === quiz.id ? 'editor.duplicating' : 'editor.duplicate')}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
