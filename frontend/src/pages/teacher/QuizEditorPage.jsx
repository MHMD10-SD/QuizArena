import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { quizApi } from '../../api/endpoints';
import { Icon } from '../../components/Icon';
import { BuilderSteps, StepHeader } from '../../components/teacher/BuilderSteps';
import { ImportPanel } from '../../components/teacher/ImportPanel';
import { PreviewStep } from '../../components/teacher/PreviewStep';
import { PublishStep } from '../../components/teacher/PublishStep';
import { QuestionsPanel } from '../../components/teacher/QuestionsPanel';
import { QuizSettingsForm } from '../../components/teacher/QuizSettingsForm';
import {
  Alert,
  Badge,
  Button,
  Card,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  Segmented,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useDuplicateQuiz } from '../../hooks/useDuplicateQuiz';
import { useI18n } from '../../hooks/useI18n';
import { STEPS } from '../../utils/builder';
import { formatNumber } from '../../utils/format';
import { buttonClass } from '../../utils/styles';

/** Fresh page state for each quiz: duplicating goes straight from one editor to another. */
export function QuizEditorPage() {
  const { quizId } = useParams();
  return <QuizEditor key={quizId} quizId={quizId} />;
}

function QuizEditor({ quizId }) {
  const copiedFrom = useLocation().state?.copiedFrom;
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const step = STEPS.includes(params.get('step')) ? params.get('step') : 'questions';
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
  const [source, setSource] = useState('write'); // how questions are added: write | import
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { duplicate, copyingId, error: copyError } = useDuplicateQuiz();

  function goTo(next) {
    setActionError(null);
    setParams({ step: next });
    window.scrollTo(0, 0);
  }
  const position = STEPS.indexOf(step);
  const previous = () => goTo(STEPS[position - 1]);
  const next = () => goTo(STEPS[position + 1]);

  async function saveAndContinue(payload) {
    setData(await quizApi.update(quiz.id, payload));
    next();
  }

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
      navigate('/teacher/quizzes', { replace: true });
    } catch (err) {
      setActionError(err);
      setBusy(false);
    }
  }

  if (loading && !quiz) return <LoadingBlock />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const steps = (
    <div className="mt-8 flex justify-between gap-3">
      <Button variant="secondary" onClick={previous}>
        {t('builder.previous')}
      </Button>
      {position < STEPS.length - 1 && <Button onClick={next}>{t('builder.next')}</Button>}
    </div>
  );

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {quiz.title}
            <Badge color={quiz.is_published ? 'green' : 'blue'}>
              {t(quiz.is_published ? 'teacherDashboard.published' : 'teacherDashboard.draft')}
            </Badge>
          </span>
        }
        subtitle={t('editor.summary', {
          count: quiz.question_count,
          perAttempt: quiz.questions_per_attempt,
          max: formatNumber(quiz.max_score),
        })}
        actions={
          <>
            <Link to={`/teacher/quizzes/${quiz.id}/stats`} className={buttonClass('secondary')}>
              <Icon name="analytics" />
              {t('common.statistics')}
            </Link>
            <Link to={`/quizzes/${quiz.id}/leaderboard`} className={buttonClass('secondary')}>
              <Icon name="leaderboard" />
              {t('common.leaderboard')}
            </Link>
            <Button
              variant="secondary"
              onClick={() => duplicate(quiz)}
              loading={copyingId !== null}
              disabled={busy}
            >
              {copyingId === null && <Icon name="copy" />}
              {t('editor.duplicate')}
            </Button>
          </>
        }
      />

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

      <BuilderSteps current={step} onSelect={goTo} />
      <StepHeader
        step={step}
        action={
          step === 'questions' && (
            <Segmented
              role="group"
              label={t('builder.sourceLabel')}
              value={source}
              onChange={setSource}
              items={[
                { id: 'write', label: t('builder.write') },
                { id: 'import', label: t('editor.tabImport') },
              ]}
            />
          )
        }
      />

      {(step === 'info' || step === 'settings') && (
        <Card>
          <QuizSettingsForm
            key={step}
            section={step === 'info' ? 'info' : 'rules'}
            quiz={quiz}
            locked={quiz.has_attempts}
            submitLabel={t('builder.saveNext')}
            onSubmit={saveAndContinue}
            onCancel={step === 'settings' ? previous : undefined}
            cancelLabel={t('builder.previous')}
          />
        </Card>
      )}
      {step === 'questions' && (
        <>
          {source === 'write' ? (
            <QuestionsPanel quiz={quiz} onChanged={reload} questionStats={stats?.questions} />
          ) : (
            <ImportPanel quiz={quiz} onImported={reload} />
          )}
          {steps}
        </>
      )}
      {step === 'preview' && (
        <>
          <PreviewStep quiz={quiz} />
          {steps}
        </>
      )}
      {step === 'publish' && (
        <>
          <PublishStep
            quiz={quiz}
            busy={busy}
            onToggle={togglePublish}
            onDelete={handleDelete}
            onGoTo={goTo}
          />
          {steps}
        </>
      )}
    </>
  );
}
