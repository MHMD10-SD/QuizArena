export const inputClass =
  'block w-full min-h-11 rounded-xl border-0 bg-white px-3 py-2.5 text-sm text-ink-900 shadow-sm ring-1 ring-inset ring-ink-300 placeholder:text-ink-400 focus:ring-2 focus:ring-inset focus:ring-brand-600 disabled:cursor-not-allowed disabled:bg-ink-100 disabled:text-ink-500';

export const DIFFICULTY_COLORS = { easy: 'green', medium: 'amber', hard: 'red' };

export const STATUS_COLORS = { in_progress: 'blue', submitted: 'green', expired: 'amber' };

const BUTTON_VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 focus-visible:outline-brand-600',
  secondary:
    'bg-white text-ink-900 ring-1 ring-inset ring-ink-300 hover:bg-ink-50 focus-visible:outline-ink-400',
  danger:
    'bg-white text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-50 focus-visible:outline-red-600',
  ghost: 'text-ink-600 hover:bg-ink-100 hover:text-ink-900 focus-visible:outline-ink-400',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:outline-emerald-600',
  dark: 'bg-ink-900 text-white hover:bg-ink-800 focus-visible:outline-ink-900',
};

const BUTTON_SIZES = {
  sm: 'min-h-9 px-3 py-1.5 text-xs rounded-lg',
  md: 'min-h-11 px-4 py-2.5 text-sm rounded-xl',
  lg: 'min-h-12 px-5 py-3 text-base rounded-xl',
};

/** Classes of the shared button look (also used to style links as buttons). */
export function buttonClass(variant = 'primary', size = 'md') {
  return `inline-flex items-center justify-center gap-2 font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]}`;
}
