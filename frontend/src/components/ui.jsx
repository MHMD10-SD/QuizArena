import { useI18n } from '../hooks/useI18n';
import { buttonClass } from '../utils/styles';
import { Icon } from './Icon';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${buttonClass(variant, size)} disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4Z" />
    </svg>
  );
}

export function LoadingBlock({ label }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-ink-500" role="status">
      <Spinner className="h-6 w-6 text-link" />
      <span>{label ?? t('common.loading')}</span>
    </div>
  );
}

export function SkeletonCards({ count = 2 }) {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="h-52 animate-pulse rounded-xl bg-ink-200/70" />
      ))}
    </div>
  );
}

const ALERT_STYLES = {
  error: 'bg-bad-soft text-bad',
  warning: 'bg-warn-soft text-warn',
  success: 'bg-good-soft text-good',
  info: 'bg-brand-100 text-accent',
};

export function Alert({ variant = 'error', title, children, onRetry }) {
  const { t } = useI18n();
  return (
    <div className={`rounded-lg px-4 py-3 text-sm ${ALERT_STYLES[variant]}`} role="alert">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
        </div>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        )}
      </div>
    </div>
  );
}

export function ErrorAlert({ error, onRetry, title }) {
  const { t, describeError } = useI18n();
  if (!error) return null;
  return (
    <Alert variant="error" title={title ?? t('common.errorTitle')} onRetry={onRetry}>
      {describeError(error)}
    </Alert>
  );
}

export function Card({ as: Tag = 'div', className = 'p-5 sm:p-6', children, ...props }) {
  return (
    <Tag
      className={`rounded-xl border border-ink-200 bg-surface shadow-xs ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-9 font-bold break-words text-ink-900 sm:text-4xl sm:leading-11">
          {title}
        </h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-ink-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ id, title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="text-xl leading-7 font-semibold text-ink-900">
          {title}
        </h2>
        {subtitle && <p className="text-sm text-ink-500">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="rounded-xl border border-dashed border-ink-300 bg-surface px-6 py-12 text-center">
      <p className="text-lg font-semibold text-ink-900">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-lg text-sm text-ink-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const BADGE_COLORS = {
  slate: 'bg-ink-100 text-ink-700',
  green: 'bg-good-soft text-good',
  amber: 'bg-warn-soft text-warn',
  red: 'bg-bad-soft text-bad',
  blue: 'bg-brand-100 text-accent',
};

export function Badge({ color = 'slate', icon, children }) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${BADGE_COLORS[color]}`}
    >
      {icon && <Icon name={icon} className="h-4 w-4" />}
      {children}
    </span>
  );
}

export function Field({ label, hint, error, htmlFor, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink-900">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-ink-500">{hint}</p>}
      {error && <p className="mt-1.5 text-xs font-medium text-bad">{error}</p>}
    </div>
  );
}

const HINT_TONES = { muted: 'text-ink-500', good: 'text-good', warn: 'text-warn', bad: 'text-bad' };

/** Key figure: small label and icon, big number, one line of context. */
export function StatCard({ label, value, hint, hintTone = 'muted', icon, valueClassName = '' }) {
  return (
    <Card className="flex min-w-0 flex-col p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs leading-4 font-medium text-ink-500">{label}</p>
        {icon && <Icon name={icon} className="h-5 w-5 text-link" />}
      </div>
      <p
        className={`mt-2.5 text-xl leading-8 font-semibold tabular-nums sm:text-2xl ${valueClassName || 'text-ink-900'}`}
      >
        {value}
      </p>
      {hint && <p className={`mt-auto pt-2 text-xs font-medium ${HINT_TONES[hintTone]}`}>{hint}</p>}
    </Card>
  );
}

/** Segmented control. `items`: [{ id, label }]. As tabs, or as a filter with `role="group"`. */
export function Segmented({ items, value, onChange, label, role = 'tablist', className = '' }) {
  const tabs = role === 'tablist';
  return (
    <div
      role={role}
      aria-label={label}
      className={`flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-ink-200 bg-ink-100 p-1 ${className}`}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? selected : undefined}
            aria-pressed={tabs ? undefined : selected}
            onClick={() => onChange(item.id)}
            className={`min-h-8 rounded-lg px-4 text-sm font-medium transition-colors pointer-coarse:min-h-10 ${
              selected ? 'bg-surface text-ink-900 shadow-xs' : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/** Card around a table. The table scrolls sideways inside it on narrow screens. */
export function TableCard({ title, subtitle, action, children }) {
  return (
    <Card className="overflow-hidden">
      {title && (
        <div className="px-5 py-5 sm:px-6">
          <SectionTitle title={title} subtitle={subtitle}>
            {action}
          </SectionTitle>
        </div>
      )}
      <div className={`overflow-x-auto ${title ? 'border-t border-ink-200' : ''}`}>
        <table className="w-full text-left text-sm">{children}</table>
      </div>
    </Card>
  );
}

/** Header row. `columns`: strings, or { label, className, hidden } (hidden: for screen readers). */
export function TableHead({ columns }) {
  return (
    <thead className="border-b border-ink-200 bg-ink-100 text-xs tracking-wider text-ink-900 uppercase">
      <tr>
        {columns.map((column, index) => {
          const {
            label,
            className = '',
            hidden,
          } = typeof column === 'string' ? { label: column } : column;
          return (
            <th
              key={index}
              scope="col"
              className={`px-5 py-3 font-medium whitespace-nowrap sm:px-6 ${className}`}
            >
              {hidden ? <span className="sr-only">{label}</span> : label}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

export const cellClass = 'px-5 py-4 sm:px-6';

const BAR_COLORS = {
  blue: 'bg-brand-600',
  green: 'bg-good-strong',
  amber: 'bg-warn-strong',
  red: 'bg-bad-strong',
  slate: 'bg-ink-300',
};

/** Horizontal bar, `share` from 0 to 1. The figure is always written next to it. */
export function ProgressBar({ share, color = 'blue', className = 'h-2' }) {
  return (
    <div className={`overflow-hidden rounded-full bg-ink-100 ${className}`} aria-hidden="true">
      <div
        className={`h-full rounded-full transition-[width] ${BAR_COLORS[color]}`}
        style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` }}
      />
    </div>
  );
}

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/** We store no photos: the initials stand for the person. */
export function Avatar({ name, className = 'h-9 w-9 text-xs' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-accent ${className}`}
    >
      {initials(name)}
    </span>
  );
}
