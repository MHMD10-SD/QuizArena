import { useState } from 'react';
import { questionApi } from '../../api/endpoints';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { formatPercent } from '../../utils/format';
import { DIFFICULTY_COLORS } from '../../utils/styles';
import { plainText } from '../../utils/richText';
import { RichText } from '../RichText';
import { Badge, Button, EmptyState, ErrorAlert, LoadingBlock } from '../ui';
import { QuestionForm } from './QuestionForm';

const LETTERS = 'ABCDEF';

function SuccessBar({ rate }) {
  const { t } = useI18n();
  const color = rate >= 0.7 ? 'bg-[#12A06E]' : rate >= 0.4 ? 'bg-gold-400' : 'bg-[#E0384B]';
  return (
    <div className="mt-3 flex items-center gap-2.5">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
        <div className={`h-1.5 ${color}`} style={{ width: `${Math.round(rate * 100)}%` }} />
      </div>
      <span className="w-28 text-right text-xs font-semibold text-ink-500">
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
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('questions.lockedNotice')}
        </p>
      )}
      <ErrorAlert error={actionError} title={t('common.actionFailed')} />

      {editing === 'new' ? (
        <QuestionForm onSubmit={handleCreate} onCancel={() => setEditing(null)} />
      ) : (
        <Button onClick={() => setEditing('new')}>{t('questions.new')}</Button>
      )}

      {questions.length === 0 && editing !== 'new' && (
        <EmptyState title={t('questions.emptyTitle')}>{t('questions.emptyBody')}</EmptyState>
      )}

      <ol className="space-y-3">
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
            <li key={question.id} className="rounded-[20px] border border-ink-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-[1_1_280px] font-semibold text-ink-900">
                  <span className="mr-2 text-ink-400">{index + 1}.</span>
                  <RichText text={question.text} className="flex-1" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge color={DIFFICULTY_COLORS[question.difficulty]}>
                    {t(`difficulty.${question.difficulty}`)}
                  </Badge>
                  <Badge>{t(`source.${question.source}`)}</Badge>
                </div>
              </div>
              <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                {question.choices.map((choice, i) => (
                  <li
                    key={choice.id}
                    className={`flex min-w-0 gap-1.5 ${
                      choice.is_correct ? 'font-semibold text-emerald-700' : 'text-ink-600'
                    }`}
                  >
                    <span>{LETTERS[i]}.</span> <RichText text={choice.text} />{' '}
                    {choice.is_correct && '✓'}
                  </li>
                ))}
              </ul>
              {statsById.get(question.id)?.success_rate !== undefined &&
                statsById.get(question.id)?.success_rate !== null && (
                  <SuccessBar rate={statsById.get(question.id).success_rate} />
                )}
              {question.explanation && (
                <div className="mt-2 flex gap-1.5 text-xs text-ink-500">
                  <span aria-hidden="true">💡</span>
                  <RichText text={question.explanation} className="flex-1" />
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={locked}
                  onClick={() => setEditing(question.id)}
                >
                  {t('common.edit')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={locked}
                  onClick={() => handleDelete(question)}
                >
                  {t('common.delete')}
                </Button>
              </div>
            </li>
          ),
        )}
      </ol>
    </div>
  );
}
