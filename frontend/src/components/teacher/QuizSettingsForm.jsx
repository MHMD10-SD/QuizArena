import { useState } from 'react';
import { useI18n } from '../../hooks/useI18n';
import { inputClass } from '../../utils/styles';
import { Button, ErrorAlert, Field } from '../ui';

const DECIMALS_OK = (value) => /^\d+(\.\d{1,2})?$/.test(String(value));

function toForm(quiz) {
  return {
    title: quiz?.title ?? '',
    description: quiz?.description ?? '',
    duration_minutes: quiz ? String(quiz.duration_seconds / 60) : '10',
    points_correct: quiz ? String(quiz.points_correct) : '1',
    penalty_wrong: quiz ? String(quiz.penalty_wrong) : '0',
    max_attempts: quiz ? String(quiz.max_attempts) : '1',
    easy_count: quiz ? String(quiz.easy_count) : '0',
    medium_count: quiz ? String(quiz.medium_count) : '0',
    hard_count: quiz ? String(quiz.hard_count) : '0',
    help_enabled: quiz?.help_enabled ?? false,
  };
}

const INFO_FIELDS = ['title', 'description'];
const inSection = (section, field) => INFO_FIELDS.includes(field) === (section === 'info');

/** Returns {field: translation key}. */
function validate(form) {
  const errors = {};
  const title = form.title.trim();
  if (title.length < 3 || title.length > 200) errors.title = 'validation.titleLength';
  if (form.description.length > 5000) errors.description = 'validation.descriptionLength';
  const minutes = Number(form.duration_minutes);
  if (!Number.isFinite(minutes) || minutes < 0.5 || minutes > 240)
    errors.duration_minutes = 'validation.duration';
  const points = Number(form.points_correct);
  if (!DECIMALS_OK(form.points_correct) || points <= 0 || points > 100)
    errors.points_correct = 'validation.points';
  const penalty = Number(form.penalty_wrong);
  if (!DECIMALS_OK(form.penalty_wrong) || penalty < 0 || penalty > 100)
    errors.penalty_wrong = 'validation.penalty';
  if (!/^\d+$/.test(form.max_attempts) || +form.max_attempts < 1 || +form.max_attempts > 10)
    errors.max_attempts = 'validation.maxAttempts';
  for (const key of ['easy_count', 'medium_count', 'hard_count']) {
    if (!/^\d+$/.test(form[key]) || +form[key] > 200) errors[key] = 'validation.count';
  }
  return errors;
}

function toPayload(form) {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    duration_seconds: Math.round(Number(form.duration_minutes) * 60),
    points_correct: Number(form.points_correct),
    penalty_wrong: Number(form.penalty_wrong),
    max_attempts: Number(form.max_attempts),
    easy_count: Number(form.easy_count),
    medium_count: Number(form.medium_count),
    hard_count: Number(form.hard_count),
    help_enabled: form.help_enabled,
  };
}

/**
 * Create / edit a quiz, one section at a time: 'info' (title, description) or 'rules' (timing,
 * scoring, draw...). Only the fields of the section are checked and sent.
 * `locked` (attempts exist) disables the timing, scoring and draw fields.
 */
export function QuizSettingsForm({
  section,
  quiz,
  locked = false,
  submitLabel,
  cancelLabel,
  onSubmit,
  onCancel,
}) {
  const { t } = useI18n();
  const [form, setForm] = useState(() => toForm(quiz));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);
    const ours = ([field]) => inSection(section, field);
    const found = Object.fromEntries(Object.entries(validate(form)).filter(ours));
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await onSubmit(Object.fromEntries(Object.entries(toPayload(form)).filter(ours)));
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSaving(false);
    }
  }

  const error = (field) => errors[field] && t(errors[field]);
  const available = quiz?.questions_by_difficulty;
  const counts = [
    ['easy_count', 'settings.easy', available?.easy],
    ['medium_count', 'settings.medium', available?.medium],
    ['hard_count', 'settings.hard', available?.hard],
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <ErrorAlert error={submitError} title={t('common.saveFailed')} />
      {section === 'info' && (
        <>
          <Field label={t('settings.title')} htmlFor="title" error={error('title')}>
            <input
              id="title"
              className={inputClass}
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
            />
          </Field>
          <Field
            label={t('settings.description')}
            htmlFor="description"
            error={error('description')}
          >
            <textarea
              id="description"
              rows={3}
              className={inputClass}
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
            />
          </Field>
        </>
      )}
      {section === 'rules' && (
        <>
          {locked && (
            <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
              {t('settings.lockedNotice')}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              label={t('settings.duration')}
              htmlFor="duration"
              error={error('duration_minutes')}
            >
              <input
                id="duration"
                type="number"
                min="0.5"
                max="240"
                step="0.5"
                disabled={locked}
                className={inputClass}
                value={form.duration_minutes}
                onChange={(e) => update('duration_minutes', e.target.value)}
              />
            </Field>
            <Field label={t('settings.points')} htmlFor="points" error={error('points_correct')}>
              <input
                id="points"
                type="number"
                min="0.01"
                step="0.25"
                disabled={locked}
                className={inputClass}
                value={form.points_correct}
                onChange={(e) => update('points_correct', e.target.value)}
              />
            </Field>
            <Field label={t('settings.penalty')} htmlFor="penalty" error={error('penalty_wrong')}>
              <input
                id="penalty"
                type="number"
                min="0"
                step="0.25"
                disabled={locked}
                className={inputClass}
                value={form.penalty_wrong}
                onChange={(e) => update('penalty_wrong', e.target.value)}
              />
            </Field>
            <Field
              label={t('settings.maxAttempts')}
              htmlFor="attempts"
              error={error('max_attempts')}
              hint={Number(form.max_attempts) > 1 ? t('settings.maxAttemptsHint') : undefined}
            >
              <input
                id="attempts"
                type="number"
                min="1"
                max="10"
                step="1"
                className={inputClass}
                value={form.max_attempts}
                onChange={(e) => update('max_attempts', e.target.value)}
              />
            </Field>
          </div>

          <fieldset className="rounded-lg border border-ink-200 p-4">
            <legend className="px-1 text-sm font-medium text-ink-900">
              {t('settings.drawTitle')}
            </legend>
            <p className="mb-3 text-xs text-ink-500">{t('settings.drawHint')}</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {counts.map(([key, label, pool]) => (
                <Field
                  key={key}
                  label={t(label)}
                  htmlFor={key}
                  error={error(key)}
                  hint={pool !== undefined ? t('settings.available', { count: pool }) : undefined}
                >
                  <input
                    id={key}
                    type="number"
                    min="0"
                    step="1"
                    disabled={locked}
                    className={inputClass}
                    value={form[key]}
                    onChange={(e) => update(key, e.target.value)}
                  />
                </Field>
              ))}
            </div>
          </fieldset>

          <div className="rounded-lg border border-ink-200 p-4">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
                checked={form.help_enabled}
                onChange={(e) => update('help_enabled', e.target.checked)}
              />
              <span>
                <span className="block text-sm font-medium text-ink-900">{t('settings.help')}</span>
                <span className="mt-0.5 block text-xs text-ink-500">{t('settings.helpHint')}</span>
              </span>
            </label>
            {form.help_enabled && quiz && !quiz.ai_available && (
              <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
                {t('settings.helpUnavailable')}
              </p>
            )}
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} className="mr-auto">
            {cancelLabel ?? t('common.cancel')}
          </Button>
        )}
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
