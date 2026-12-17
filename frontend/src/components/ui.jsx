/* Reusable UI building blocks — "Arena scoreboard" theme (see the Claude Design canvas). */

import { useI18n } from '../hooks/useI18n';
import { buttonClass } from '../utils/styles';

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
      <Spinner className="h-6 w-6 text-brand-600" />
      <span>{label ?? t('common.loading')}</span>
    </div>
  );
}

export function SkeletonCards({ count = 2 }) {
  return (
    <div className="grid gap-5 md:grid-cols-2" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="h-72 animate-pulse rounded-[20px] bg-ink-200/70" />
      ))}
    </div>
  );
}

export function Alert({ variant = 'error', title, children, onRetry }) {
  const { t } = useI18n();
  const styles = {
    error: 'border-red-200 bg-red-50 text-red-800',
    warning: 'border-gold-200 bg-gold-50 text-gold-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    info: 'border-brand-200 bg-brand-50 text-brand-900',
  };
  return (
    <div className={`rounded-2xl border px-4 py-3 text-sm ${styles[variant]}`} role="alert">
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

export function Card({ className = '', children }) {
  return (
    <div className={`rounded-[20px] border border-ink-200 bg-white p-6 ${className}`}>
      {children}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-sm font-semibold tracking-[0.08em] text-brand-600 uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-3xl font-bold text-ink-900 sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-ink-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="rounded-[20px] border-2 border-dashed border-ink-200 bg-white/60 px-6 py-12 text-center">
      <p className="font-display text-lg font-semibold text-ink-800">{title}</p>
      {children && <p className="mt-1 text-sm text-ink-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const BADGE_COLORS = {
  slate: 'bg-ink-100 text-ink-700',
  green: 'bg-[#DDF5EB] text-[#0B6B49]',
  amber: 'bg-gold-100 text-gold-800',
  red: 'bg-[#FDE7EA] text-[#A01B2C]',
  blue: 'bg-brand-50 text-brand-700',
  brand: 'bg-brand-50 text-brand-700',
};

export function Badge({ color = 'slate', children }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${BADGE_COLORS[color]}`}
    >
      {children}
    </span>
  );
}

export function Field({ label, hint, error, htmlFor, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-ink-700">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

const STAT_TONES = {
  light: 'border border-ink-200 bg-white text-ink-900',
  dark: 'bg-ink-900 text-white',
  gold: 'bg-gold-400 text-ink-900',
  glass: 'bg-white/10 text-white',
};

/** Scoreboard tile: small label, big Space Grotesk number. */
export function StatCard({ label, value, hint, tone = 'light', valueClassName = '' }) {
  const muted =
    tone === 'light' ? 'text-ink-500' : tone === 'gold' ? 'text-ink-900' : 'text-ink-300';
  return (
    <div className={`rounded-2xl p-4 ${STAT_TONES[tone]}`}>
      <p className={`text-xs font-semibold ${muted}`}>{label}</p>
      <p
        className={`mt-1 font-display text-2xl font-bold tabular-nums sm:text-[28px] ${valueClassName}`}
      >
        {value}
      </p>
      {hint && <p className={`mt-0.5 text-xs ${muted}`}>{hint}</p>}
    </div>
  );
}

/** Thin bar showing how many easy / medium / hard questions a quiz draws. */
export function DifficultyMix({ easy, medium, hard, label }) {
  const total = easy + medium + hard;
  return (
    <div>
      <div
        className="flex h-2 gap-[3px] overflow-hidden rounded-full bg-ink-100"
        aria-hidden="true"
      >
        {total > 0 && (
          <>
            <span className="bg-[#12A06E]" style={{ flex: easy }} />
            <span className="bg-gold-400" style={{ flex: medium }} />
            <span className="bg-[#E0384B]" style={{ flex: hard }} />
          </>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-500">{label}</p>
    </div>
  );
}
