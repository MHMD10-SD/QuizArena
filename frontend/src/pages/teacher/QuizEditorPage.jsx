import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { quizApi } from '../../api/endpoints';
import { ImportPanel } from '../../components/teacher/ImportPanel';
import { QuestionsPanel } from '../../components/teacher/QuestionsPanel';
import { QuizSettingsForm } from '../../components/teacher/QuizSettingsForm';
import {
  Alert,
  Badge,
  Button,
  Card,
  ErrorAlert,
  LoadingBlock,
  StatCard,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useDuplicateQuiz } from '../../hooks/useDuplicateQuiz';
import { useI18n } from '../../hooks/useI18n';
import { plainText } from '../../utils/richText';
import { buttonClass } from '../../utils/styles';
import { formatNumber, formatPercent } from '../../utils/format';

const TABS = [
  { id: 'questions', label: 'editor.tabQuestions' },
  { id: 'settings', label: 'editor.tabSettings' },
  { id: 'import', label: 'editor.tabImport' },
];

/** Fresh page state for each quiz: duplicating goes straight from one editor to another. */
export function QuizEditorPage() {
  const { quizId } = useParams();
  return <QuizEditor key={quizId} quizId={quizId} />;
}

function QuizEditor({ quizId }) {
  const copiedFrom = useLocation().state?.copiedFrom;
  const { t } = useI18n();
  const navigate = useNavigate();
  const {
    data: quiz,
    error,
    loading,
    reload,
    setData,
  } = useApiData(() => quizApi.get(quizId), [quizId]);
  const { data: stats } = useApiData(
    () => quizApi.stats(quizId).catch(() => null),
    [quizId, quiz?.updated_at],
  );
  const [tab, setTab] = useState('questions');
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { duplicate, copyingId, error: copyError } = useDuplicateQuiz();

  async function togglePublish() {
    setBusy(true);
    setActionError(null);
    try {
      setData(await quizApi.update(quiz.id, { is_published: !quiz.is_published }));
    } catch (err) {
      setActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    const warning = quiz.has_attempts
      ? t('editor.deleteConfirmAttempts')
      : t('editor.deleteConfirm');
    if (!window.confirm(warning)) return;
    setBusy(true);
    setActionError(null);
    try {
      await quizApi.remove(quiz.id);
      navigate('/teacher', { replace: true });
    } catch (err) {
      setActionError(err);
      setBusy(false);
    }
  }

  async function saveSettings(payload) {
    setData(await quizApi.update(quiz.id, payload));
  }

  if (loading && !quiz) return <LoadingBlock />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  return (
    <>
      <Link to="/teacher" className="text-sm font-semibold text-brand-700 hover:underline">
        {t('editor.back')}
      </Link>

      <div className="mt-3.5 mb-6 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-ink-900 sm:text-[38px]">{quiz.title}</h1>
            {quiz.is_published ? (
              <Badge color="green">{t('teacherDashboard.published')}</Badge>
            ) : (
              <Badge color="amber">{t('teacherDashboard.draft')}</Badge>
            )}
          </div>
          <p className="mt-2 text-[15px] text-ink-600">
            {t('editor.summary', {
              count: quiz.question_count,
              perAttempt: quiz.questions_per_attempt,
              max: formatNumber(quiz.max_score),
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={quiz.is_published ? 'secondary' : 'success'}
            onClick={togglePublish}
            loading={busy}
          >
            {quiz.is_published ? t('editor.unpublish') : t('editor.publish')}
          </Button>
          <Link to={`/teacher/quizzes/${quiz.id}/stats`} className={buttonClass('secondary')}>
            {t('common.statistics')}
          </Link>
          <Link to={`/quizzes/${quiz.id}/leaderboard`} className={buttonClass('secondary')}>
            {t('common.leaderboard')}
          </Link>
          <Button
            variant="secondary"
            onClick={() => duplicate(quiz)}
            loading={copyingId !== null}
            disabled={busy}
          >
            {t('editor.duplicate')}
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={busy}>
            {t('common.delete')}
          </Button>
        </div>
      </div>

      {copiedFrom && !quiz.is_published && (
        <div className="mb-4">
          <Alert variant="success" title={t('editor.copyTitle')}>
            {t('editor.copyBody', { title: copiedFrom })}
          </Alert>
        </div>
      )}

      {(actionError ?? copyError) && (
        <div className="mb-4">
          <ErrorAlert error={actionError ?? copyError} title={t('common.actionFailed')} />
        </div>
      )}

      {stats && stats.total_attempts > 0 && (
        <div className="mb-7 grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
          <StatCard label={t('editor.statAttempts')} value={stats.total_attempts} />
          <StatCard
            label={t('editor.statAverage')}
            value={
              stats.scores.mean === null
                ? '—'
                : `${formatNumber(stats.scores.mean)}${stats.max_score !== null ? ` / ${formatNumber(stats.max_score)}` : ''}`
            }
          />
          <StatCard label={t('stats.passRate')} value={formatPercent(stats.scores.pass_rate)} />
          {stats.questions[0]?.success_rate !== null && stats.questions[0] && (
            <div className="rounded-2xl border border-gold-200 bg-gold-50 p-4">
              <p className="text-xs font-bold text-gold-900">{t('editor.statHardest')}</p>
              <p className="mt-1.5 line-clamp-2 text-sm font-semibold text-[#4A2A00]">
                {plainText(stats.questions[0].text)}
              </p>
              <p className="mt-1 text-xs font-semibold text-gold-900">
                {t('editor.successRate', { rate: formatPercent(stats.questions[0].success_rate) })}
              </p>
            </div>
          )}
        </div>
      )}

      <div
        className="mb-5 flex w-fit max-w-full flex-wrap gap-1.5 rounded-[14px] bg-ink-200/70 p-[5px]"
        role="tablist"
        aria-label={t('editor.tabsLabel')}
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-10 rounded-[10px] px-4.5 text-sm transition ${
              tab === item.id
                ? 'bg-white font-bold text-ink-900 shadow-sm'
                : 'font-semibold text-ink-600 hover:text-ink-900'
            }`}
          >
            {t(item.label)}
            {item.id === 'questions' && ` (${quiz.question_count})`}
          </button>
        ))}
      </div>

      {tab === 'questions' && (
        <QuestionsPanel quiz={quiz} onChanged={reload} questionStats={stats?.questions} />
      )}
      {tab === 'settings' && (
        <Card>
          <QuizSettingsForm
            quiz={quiz}
            locked={quiz.has_attempts}
            submitLabel={t('common.save')}
            onSubmit={saveSettings}
          />
        </Card>
      )}
      {tab === 'import' && <ImportPanel quiz={quiz} onImported={reload} />}
    </>
  );
}
