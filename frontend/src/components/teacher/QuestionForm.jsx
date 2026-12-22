import { useRef, useState } from 'react';
import { useI18n } from '../../hooks/useI18n';
import { answerKey, hasCode, wrapCode } from '../../utils/richText';
import { inputClass } from '../../utils/styles';
import { Icon } from '../Icon';
import { RichText } from '../RichText';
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

/** A field grows with its content, so a pasted block of code is entirely visible. */
function rowsFor(text, min) {
  return Math.min(14, Math.max(min, text.split('\n').length));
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
  else if (new Set(texts.map(answerKey)).size !== texts.length)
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
  // Last text field used, for the "Code" button: { element, multiline, apply(newValue) }.
  const activeField = useRef(null);

  function track(event, multiline, apply) {
    activeField.current = { element: event.target, multiline, apply };
  }

  function markAsCode() {
    const field = activeField.current;
    if (!field?.element.isConnected) return;
    const { element, multiline, apply } = field;
    const { value, selection } = wrapCode(
      element.value,
      element.selectionStart,
      element.selectionEnd,
      multiline,
    );
    apply(value);
    // After React has written the new value: select the code, ready to be typed over.
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(...selection);
    });
  }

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
      className="space-y-5 rounded-2xl border border-ink-200 bg-surface p-5 shadow-xs ring-2 ring-brand-600/25 sm:p-6"
      noValidate
    >
      <ErrorAlert error={submitError} title={t('common.saveFailed')} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Button variant="secondary" size="sm" onClick={markAsCode}>
          <span aria-hidden="true" className="font-mono">
            {'</>'}
          </span>
          {t('questionForm.code')}
        </Button>
        <p className="min-w-0 flex-[1_1_240px] text-xs text-ink-500">
          {t('questionForm.codeHint')}
        </p>
      </div>
      <Field label={t('questionForm.text')} htmlFor="q-text" error={error('text')}>
        <textarea
          id="q-text"
          rows={rowsFor(form.text, 2)}
          className={inputClass}
          value={form.text}
          onFocus={(event) =>
            track(event, true, (text) => setForm((previous) => ({ ...previous, text })))
          }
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
            <textarea
              id="q-explanation"
              rows={rowsFor(form.explanation, 1)}
              className={inputClass}
              value={form.explanation}
              onFocus={(event) =>
                track(event, true, (explanation) =>
                  setForm((previous) => ({ ...previous, explanation })),
                )
              }
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
            />
          </Field>
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-900">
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
                className="h-5 w-5 shrink-0 accent-brand-600"
              />
              <span className="w-5 text-sm font-medium text-ink-500">{LETTERS[index]}</span>
              <textarea
                rows={rowsFor(choice.text, 1)}
                className={`${inputClass} ${choice.is_correct ? '!border-good-strong !bg-good-soft !text-good' : ''}`}
                value={choice.text}
                aria-label={t('questionForm.choicePlaceholder', { letter: LETTERS[index] })}
                onFocus={(event) => track(event, false, (text) => setChoice(index, { text }))}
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
                <Icon name="close" className="h-[18px] w-[18px]" />
              </Button>
            </div>
          ))}
        </div>
        {errors.choices && <p className="mt-2 text-xs font-medium text-bad">{t(errors.choices)}</p>}
        {form.choices.length < MAX_CHOICES && (
          <Button variant="ghost" size="sm" className="mt-2" onClick={addChoice}>
            {t('questionForm.addChoice')}
          </Button>
        )}
      </fieldset>

      {(hasCode(form.text) || form.choices.some((c) => hasCode(c.text))) && (
        <div className="rounded-lg bg-ink-100 p-4">
          <p className="text-xs font-medium text-ink-600">{t('questionForm.preview')}</p>
          <RichText text={form.text} className="mt-2 font-semibold" />
          <ul className="mt-2 space-y-1.5 text-sm">
            {form.choices.map((choice, index) => (
              <li key={index} className="flex gap-2">
                <span className="font-medium text-ink-600">{LETTERS[index]}</span>
                <RichText text={choice.text} className="flex-1" />
              </li>
            ))}
          </ul>
        </div>
      )}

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
