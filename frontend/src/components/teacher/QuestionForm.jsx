import { useState } from 'react';
import { useI18n } from '../../hooks/useI18n';
import { inputClass } from '../../utils/styles';
import { Button, ErrorAlert, Field } from '../ui';

const LETTERS = 'ABCDEF';
const MIN_CHOICES = 2;
const MAX_CHOICES = 6;
const DIFFICULTIES = ['easy', 'medium', 'hard'];

function emptyChoices() {
  return [
    { text: '', is_correct: true },
    { text: '', is_correct: false },
    { text: '', is_correct: false },
    { text: '', is_correct: false },
  ];
}

/** Returns {field: translation key}. */
function validate(form) {
  const errors = {};
  const text = form.text.trim();
  if (text.length < 3 || text.length > 1000) errors.text = 'validation.questionLength';
  if (form.explanation.length > 2000) errors.explanation = 'validation.explanationLength';
  const texts = form.choices.map((c) => c.text.trim());
  if (texts.some((value) => !value)) errors.choices = 'validation.choicesEmpty';
  else if (texts.some((value) => value.length > 500)) errors.choices = 'validation.choiceTooLong';
  else if (new Set(texts.map((value) => value.toLowerCase())).size !== texts.length)
    errors.choices = 'validation.choicesDuplicate';
  else if (form.choices.filter((c) => c.is_correct).length !== 1)
    errors.choices = 'validation.oneCorrect';
  return errors;
}

/** Create or edit a single-answer multiple-choice question. */
export function QuestionForm({ question, onSubmit, onCancel }) {
  const { t } = useI18n();
  const [form, setForm] = useState(() => ({
    text: question?.text ?? '',
    difficulty: question?.difficulty ?? 'medium',
    explanation: question?.explanation ?? '',
    choices: question
      ? question.choices.map((c) => ({ text: c.text, is_correct: c.is_correct }))
      : emptyChoices(),
  }));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);

  function setChoice(index, patch) {
    setForm((previous) => ({
      ...previous,
      choices: previous.choices.map((choice, i) => {
        if (patch.is_correct) return { ...choice, is_correct: i === index };
        return i === index ? { ...choice, ...patch } : choice;
      }),
    }));
  }

  function addChoice() {
    setForm((previous) => ({
      ...previous,
      choices: [...previous.choices, { text: '', is_correct: false }],
    }));
  }

  function removeChoice(index) {
    setForm((previous) => {
      const choices = previous.choices.filter((_, i) => i !== index);
      if (!choices.some((c) => c.is_correct)) choices[0] = { ...choices[0], is_correct: true };
      return { ...previous, choices };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await onSubmit({
        text: form.text.trim(),
        difficulty: form.difficulty,
        explanation: form.explanation.trim() || null,
        choices: form.choices.map((c) => ({ text: c.text.trim(), is_correct: c.is_correct })),
      });
    } catch (error) {
      setSubmitError(error);
      setSaving(false);
    }
  }

  const error = (field) => errors[field] && t(errors[field]);

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-brand-200 bg-brand-50/40 p-4"
      noValidate
    >
      <ErrorAlert error={submitError} title={t('common.saveFailed')} />
      <Field label={t('questionForm.text')} htmlFor="q-text" error={error('text')}>
        <textarea
          id="q-text"
          rows={2}
          className={inputClass}
          value={form.text}
          onChange={(e) => setForm({ ...form, text: e.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('questionForm.difficulty')} htmlFor="q-difficulty">
          <select
            id="q-difficulty"
            className={inputClass}
            value={form.difficulty}
            onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
          >
            {DIFFICULTIES.map((difficulty) => (
              <option key={difficulty} value={difficulty}>
                {t(`difficulty.${difficulty}`)}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field
            label={t('questionForm.explanation')}
            htmlFor="q-explanation"
            error={error('explanation')}
            hint={t('questionForm.explanationHint')}
          >
            <input
              id="q-explanation"
              className={inputClass}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
            />
          </Field>
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-700">
          {t('questionForm.choicesLegend')}
        </legend>
        <div className="space-y-2">
          {form.choices.map((choice, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct-choice"
                aria-label={t('questionForm.correctAria', { letter: LETTERS[index] })}
                checked={choice.is_correct}
                onChange={() => setChoice(index, { is_correct: true })}
                className="h-4 w-4 accent-emerald-600"
              />
              <span className="w-5 text-sm font-bold text-ink-500">{LETTERS[index]}</span>
              <input
                className={inputClass}
                value={choice.text}
                placeholder={t('questionForm.choicePlaceholder', { letter: LETTERS[index] })}
                onChange={(e) => setChoice(index, { text: e.target.value })}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => removeChoice(index)}
                disabled={form.choices.length <= MIN_CHOICES}
                aria-label={t('questionForm.removeChoice', { letter: LETTERS[index] })}
              >
                ✕
              </Button>
            </div>
          ))}
        </div>
        {errors.choices && (
          <p className="mt-2 text-xs font-medium text-red-600">{t(errors.choices)}</p>
        )}
        {form.choices.length < MAX_CHOICES && (
          <Button variant="ghost" size="sm" className="mt-2" onClick={addChoice}>
            {t('questionForm.addChoice')}
          </Button>
        )}
      </fieldset>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={saving}>
          {question ? t('questionForm.submitEdit') : t('questionForm.submitNew')}
        </Button>
      </div>
    </form>
  );
}
