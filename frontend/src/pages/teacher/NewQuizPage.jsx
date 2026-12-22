import { useNavigate } from 'react-router';
import { quizApi } from '../../api/endpoints';
import { BuilderSteps, StepHeader } from '../../components/teacher/BuilderSteps';
import { QuizSettingsForm } from '../../components/teacher/QuizSettingsForm';
import { Card, PageHeader } from '../../components/ui';
import { useI18n } from '../../hooks/useI18n';

const DEFAULT_DURATION = 10 * 60; // seconds, changed in the "Settings" step

/** First step of the builder: the quiz is created as a draft, the other steps complete it. */
export function NewQuizPage() {
  const { t } = useI18n();
  const navigate = useNavigate();

  async function create(info) {
    const quiz = await quizApi.create({ ...info, duration_seconds: DEFAULT_DURATION });
    navigate(`/teacher/quizzes/${quiz.id}?step=questions`, { replace: true });
  }

  return (
    <>
      <PageHeader title={t('builder.newTitle')} subtitle={t('builder.newBody')} />
      <BuilderSteps current="info" />
      <StepHeader step="info" />
      <Card>
        <QuizSettingsForm
          section="info"
          submitLabel={t('builder.createNext')}
          onSubmit={create}
          onCancel={() => navigate('/teacher/quizzes')}
        />
      </Card>
    </>
  );
}
