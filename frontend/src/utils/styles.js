export const inputClass =
  'block w-full min-h-[42px] rounded-lg border border-ink-200 bg-surface px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-500 focus:border-brand-600 focus:outline-2 focus:outline-offset-0 focus:outline-brand-600/30 disabled:cursor-not-allowed disabled:bg-ink-100 disabled:text-ink-500';

export const DIFFICULTY_COLORS = { easy: 'green', medium: 'amber', hard: 'red' };

export const STATUS_COLORS = { in_progress: 'blue', submitted: 'green', expired: 'amber' };

const BUTTON_VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700',
  secondary: 'border border-ink-200 bg-surface text-ink-900 hover:bg-ink-100',
  danger: 'border border-ink-200 bg-surface text-bad hover:bg-bad-soft',
  ghost: 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
};

const BUTTON_SIZES = {
  sm: 'min-h-9 px-3 py-1.5 text-[13px]',
  md: 'min-h-10 px-4 py-2 text-sm pointer-coarse:min-h-11',
  lg: 'min-h-11 px-6 py-2.5 text-sm',
};

/** Classes of the shared button look (also used to style links as buttons). */
export function buttonClass(variant = 'primary', size = 'md') {
  return `inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]}`;
}

export const linkClass = 'font-medium text-link hover:underline underline-offset-4';

/** Colour of a success rate, from 0 to 1. */
export function rateTone(rate) {
  if (rate === null || rate === undefined) return 'slate';
  if (rate >= 0.7) return 'green';
  return rate >= 0.4 ? 'amber' : 'red';
}
