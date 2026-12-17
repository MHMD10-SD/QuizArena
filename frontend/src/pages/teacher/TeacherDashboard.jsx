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
import { useI18n } from '../../hooks/useI18n';
import { formatDuration, formatPoints } from '../../utils/format';

export function TeacherDashboard() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data: quizzes, error, loading, reload } = useApiData(() => quizApi.list());
  const [creating, setCreating] = useState(false);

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
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                <Link
                  to={`/teacher/quizzes/${quiz.id}`}
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  {t('teacherDashboard.manage')}
                </Link>
                <Link
                  to={`/teacher/quizzes/${quiz.id}/stats`}
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-300 hover:bg-ink-50"
                >
                  {t('common.statistics')}
                </Link>
                <Link
                  to={`/quizzes/${quiz.id}/leaderboard`}
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-300 hover:bg-ink-50"
                >
                  {t('common.leaderboard')}
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
