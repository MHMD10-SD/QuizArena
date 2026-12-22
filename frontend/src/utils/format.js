/* Locale-aware formatting. The locale follows the interface language (see LanguageProvider). */

const LOCALES = { fr: 'fr-FR', en: 'en-GB' };

let formatters = buildFormatters('fr');

function buildFormatters(lang) {
  const locale = LOCALES[lang] ?? LOCALES.fr;
  return {
    number: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }),
    date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }),
    time: new Intl.DateTimeFormat(locale, { timeStyle: 'short' }),
    day: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }),
  };
}

export function setFormatLocale(lang) {
  formatters = buildFormatters(lang);
}

export function formatNumber(value) {
  if (value === null || value === undefined) return '—';
  return formatters.number.format(value);
}

export function formatPoints(value) {
  if (value === null || value === undefined) return '—';
  if (value === 0) return '0'; // also catches -0 (no penalty), which Intl would print as "-0"
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatters.number.format(value)}`;
}

export function formatPercent(ratio) {
  if (ratio === null || ratio === undefined) return '—';
  return formatters.percent.format(ratio);
}

export function formatDate(value) {
  if (!value) return '—';
  return formatters.date.format(new Date(value));
}

/** Short form for lists: the time today, otherwise the day. */
export function formatDay(value, now = new Date()) {
  const date = new Date(value);
  const today = date.toDateString() === now.toDateString();
  return (today ? formatters.time : formatters.day).format(date);
}

/** 125 -> "2 min 05 s", 600 -> "10 min", 3600 -> "1 h", 5400 -> "1 h 30 min" */
export function formatDuration(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined) return '—';
  const seconds = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return m > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
  if (m > 0) return s > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${m} min`;
  return `${s} s`;
}

/** Countdown display: 65 -> "01:05" */
export function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
