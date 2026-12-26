import { en } from './en.js';
import { fr } from './fr.js';

export const DICTIONARIES = { fr, en };
export const DEFAULT_LANGUAGE = 'fr';
export const LANGUAGES = [
  { code: 'fr', label: 'FR', name: 'Français' },
  { code: 'en', label: 'EN', name: 'English' },
];

function lookup(dictionary, key) {
  return key
    .split('.')
    .reduce(
      (node, part) => (node && typeof node === 'object' ? node[part] : undefined),
      dictionary,
    );
}

function isPlural(value) {
  return value && typeof value === 'object' && ('one' in value || 'other' in value);
}

/** French puts a space before ! ? : ; » and after «: the line must never break there. */
function keepPunctuation(text) {
  return text.replace(/ (?=[!?:;»])/g, '\u00a0').replace(/« /g, '«\u00a0');
}

/**
 * Build t(key, params) for a language.
 * - "{name}" placeholders are replaced by params.name;
 * - a value {one, other} is picked with params.count (French: 0 and 1 are singular);
 * - a missing key falls back to French, then to the key itself.
 */
export function createTranslator(lang) {
  const dictionary = DICTIONARIES[lang] ?? DICTIONARIES[DEFAULT_LANGUAGE];

  function resolve(key) {
    const value = lookup(dictionary, key);
    return value === undefined ? lookup(DICTIONARIES[DEFAULT_LANGUAGE], key) : value;
  }

  function t(key, params = {}) {
    let value = resolve(key);
    if (isPlural(value)) {
      const count = Math.abs(Number(params.count ?? 0));
      const singular = lang === 'fr' ? count < 2 : count === 1;
      value = singular ? value.one : value.other;
    }
    if (typeof value !== 'string') return key;
    if (lang === 'fr') value = keepPunctuation(value);
    return value.replace(/\{(\w+)\}/g, (match, name) =>
      params[name] === undefined || params[name] === null ? match : String(params[name]),
    );
  }

  t.has = (key) => resolve(key) !== undefined;
  t.lang = lang;
  return t;
}

function formatValidationErrors(detail, t) {
  return detail
    .map((item) => {
      const field = [...(item.loc || [])].reverse().find((part) => typeof part === 'string');
      const label =
        field && field !== 'body'
          ? t.has(`fields.${field}`)
            ? t(`fields.${field}`)
            : field
          : null;
      const type = item.type;
      const message =
        type && type !== 'value_error' && t.has(`pydantic.${type}`)
          ? t(`pydantic.${type}`, item.ctx || {})
          : String(item.msg || t('pydantic.value_error')).replace(/^Value error, /, '');
      const separator = t.lang === 'fr' ? ' : ' : ': '; // French typography: space before ":"
      return label ? `${label}${separator}${message}` : message;
    })
    .join(' · ');
}

/** Turn any error (API or not) into a message in the current language. */
export function describeError(error, t) {
  if (!error) return '';
  const code = error.code;
  const params = error.data?.params ?? {};
  const detail = error.data?.detail;

  if (code === 'invalid_import_file' && params.reason && t.has(`importFormat.${params.reason}`)) {
    return t(`importFormat.${params.reason}`, params);
  }
  if (code === 'quiz_not_publishable' && Array.isArray(params.problems)) {
    const problems = params.problems
      .map((problem) =>
        problem.type === 'shortage'
          ? t('publish.shortage', {
              ...problem,
              difficulty: t(`difficulty.${problem.difficulty}`).toLowerCase(),
            })
          : t('publish.noQuestions'),
      )
      .join(' ; ');
    return t('errors.quiz_not_publishable', { problems });
  }
  if (code && t.has(`errors.${code}`)) return t(`errors.${code}`, params);
  if (Array.isArray(detail)) return formatValidationErrors(detail, t);
  if (typeof detail === 'string' && detail) return detail;
  if (error.status) {
    if (t.has(`errors.status${error.status}`)) return t(`errors.status${error.status}`);
    if (error.status >= 500) return t('errors.server');
    return t('errors.unexpected', { status: error.status });
  }
  return error.message || t('common.errorTitle');
}

/** Message of one rejected import row (falls back to the server's French text). */
export function describeRejection(row, t) {
  if (row.code && row.code !== 'invalid_row' && t.has(`importReasons.${row.code}`)) {
    return t(`importReasons.${row.code}`, row.params || {});
  }
  return row.reason;
}
