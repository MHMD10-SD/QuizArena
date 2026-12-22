import { useState } from 'react';
import { questionApi } from '../../api/endpoints';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { formatPercent } from '../../utils/format';
import { DIFFICULTY_COLORS, rateTone } from '../../utils/styles';
import { plainText } from '../../utils/richText';
import { RichText } from '../RichText';
import { Icon } from '../Icon';
import { Badge, Button, Card, EmptyState, ErrorAlert, LoadingBlock, ProgressBar } from '../ui';
import { QuestionForm } from './QuestionForm';

const LETTERS = 'ABCDEF';

function SuccessBar({ rate }) {
  const { t } = useI18n();
  return (
    <div className="mt-4 flex items-center gap-3">
      <ProgressBar share={rate} color={rateTone(rate)} className="h-1.5 flex-1" />
      <span className="text-right text-xs font-medium text-ink-500">
        {t('editor.successRate', { rate: formatPercent(rate) })}
      </span>
    </div>
  );
}

export function QuestionsPanel({ quiz, onChanged, questionStats }) {
  const { t } = useI18n();
  const {
    data: questions,
    error,
    loading,
    reload,
  } = useApiData(() => questionApi.list(quiz.id), [quiz.id]);
  const [editing, setEditing] = useState(null); // 'new' | question id | null
  const [actionError, setActionError] = useState(null);
  const locked = quiz.has_attempts;
  const statsById = new Map((questionStats ?? []).map((stat) => [stat.question_id, stat]));

  async function afterChange() {
    setEditing(null);
    await Promise.all([reload(), onChanged()]);
  }

  async function handleCreate(payload) {
    await questionApi.create(quiz.id, payload);
    await afterChange();
  }

  async function handleUpdate(questionId, payload) {
    await questionApi.update(quiz.id, questionId, payload);
    await afterChange();
  }

  async function handleDelete(question) {
    if (
      !window.confirm(t('questions.deleteConfirm', { text: plainText(question.text).slice(0, 80) }))
    )
      return;
    setActionError(null);
    try {
      await questionApi.remove(quiz.id, question.id);
      await afterChange();
    } catch (err) {
      setActionError(err);
    }
  }

  if (loading && !questions) return <LoadingBlock />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  return (
    <div className="space-y-4">
      {locked && (
        <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          {t('questions.lockedNotice')}
        </p>
      )}
      <ErrorAlert error={actionError} title={t('common.actionFailed')} />

      {editing === 'new' ? (
        <QuestionForm onSubmit={handleCreate} onCancel={() => setEditing(null)} />
      ) : (
        <Button onClick={() => setEditing('new')}>
          <Icon name="add" className="h-[18px] w-[18px]" />
          {t('questions.new')}
        </Button>
      )}

      {questions.length === 0 && editing !== 'new' && (
        <EmptyState title={t('questions.emptyTitle')}>{t('questions.emptyBody')}</EmptyState>
      )}

      <ol className="space-y-4">
        {questions.map((question, index) =>
          editing === question.id ? (
            <li key={question.id}>
              <QuestionForm
                question={question}
                onSubmit={(payload) => handleUpdate(question.id, payload)}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <Card as="li" key={question.id} className="rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge color="blue">{t('questions.badge', { n: index + 1 })}</Badge>
                  <Badge color={DIFFICULTY_COLORS[question.difficulty]}>
                    {t(`difficulty.${question.difficulty}`)}
                  </Badge>
                  <Badge>{t(`source.${question.source}`)}</Badge>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={locked}
                    onClick={() => setEditing(question.id)}
                  >
                    <Icon name="edit" className="h-4 w-4" />
                    {t('common.edit')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={locked}
                    onClick={() => handleDelete(question)}
                  >
                    <Icon name="delete" className="h-4 w-4" />
                    {t('common.delete')}
                  </Button>
                </div>
              </div>
              <h3 className="mt-4 leading-6 font-semibold text-ink-900">
                <RichText text={question.text} />
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {question.choices.map((choice, i) => (
                  <li
                    key={choice.id}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
                      choice.is_correct
                        ? 'border-good-strong bg-good-soft text-good'
                        : 'border-ink-200 bg-canvas text-ink-900'
                    }`}
                  >
                    <span className="font-medium">{LETTERS[i]}.</span>
                    <RichText text={choice.text} className="flex-1" />
                    {choice.is_correct && (
                      <span className="flex items-center gap-1 text-xs font-medium">
                        <Icon name="checkCircle" className="h-4 w-4" />
                        {t('questions.correct')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {question.explanation && (
                <div className="mt-4 rounded-lg bg-ink-100 px-4 py-3 text-sm text-ink-900">
                  <strong className="font-medium">{t('result.explanation')}</strong>
                  <RichText text={question.explanation} />
                </div>
              )}
              {typeof statsById.get(question.id)?.success_rate === 'number' && (
                <SuccessBar rate={statsById.get(question.id).success_rate} />
              )}
            </Card>
          ),
        )}
      </ol>
    </div>
  );
}
