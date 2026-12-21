/* CSV files that open directly in Excel, LibreOffice and Google Sheets. */

// Excel expects the separators of the reader's language: "1,5;2" in French, "1.5,2" in English.
const FORMATS = {
  fr: { separator: ';', decimal: ',' },
  en: { separator: ',', decimal: '.' },
};

/**
 * One cell. Text starting with = + - @ would run as a formula in a spreadsheet: a student could
 * hide one in their own name. A leading apostrophe makes it plain text again.
 */
function cell(value, { separator, decimal }) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value).replace('.', decimal);
  const text = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return text.includes(separator) || /["\r\n]/.test(text)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

export function toCsv(rows, lang) {
  const format = FORMATS[lang] ?? FORMATS.fr;
  return rows
    .map((row) => row.map((value) => cell(value, format)).join(format.separator))
    .join('\r\n');
}

/** "Révision : les réseaux" -> "revision-les-reseaux" */
export function fileSlug(text) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');
}

export function downloadCsv(filename, csv) {
  // The byte order mark tells Excel the file is UTF-8 (accents).
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
