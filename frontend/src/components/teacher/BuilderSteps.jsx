import { useI18n } from '../../hooks/useI18n';
import { STEPS } from '../../utils/builder';

/** Steps of the quiz builder. `onSelect` is missing while the quiz does not exist yet. */
export function BuilderSteps({ current, onSelect }) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t('builder.steps')}
      className="mb-6 overflow-x-auto rounded-xl border border-ink-200 bg-surface p-3"
    >
      <ol className="flex min-w-max gap-2 lg:min-w-0">
        {STEPS.map((step, index) => {
          const active = step === current;
          return (
            <li key={step} className="flex-1">
              <button
                type="button"
                aria-current={active ? 'step' : undefined}
                disabled={!onSelect && !active}
                onClick={() => onSelect?.(step)}
                className={`min-h-8 w-full rounded-lg px-3 text-left text-xs font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-11 ${
                  active
                    ? 'bg-brand-600 text-white'
                    : 'bg-ink-100 text-ink-900 enabled:hover:bg-ink-200 disabled:text-ink-500'
                }`}
              >
                {index + 1}. {t(`builder.${step}`)}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Heading of a step, with its main action on the right. */
export function StepHeader({ step, action }) {
  const { t } = useI18n();
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-2xl leading-8 font-semibold text-ink-900">
          {t('builder.stepTitle', { n: STEPS.indexOf(step) + 1, title: t(`builder.${step}`) })}
        </h2>
        <p className="text-sm text-ink-500">{t(`builder.${step}Body`)}</p>
      </div>
      {action}
    </div>
  );
}
