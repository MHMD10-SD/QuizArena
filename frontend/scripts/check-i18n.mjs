/**
 * i18n consistency check (run by CI: `npm run i18n:check`).
 *  1. fr and en have exactly the same keys and the same {placeholders};
 *  2. every literal key used in src/ with t('...') exists;
 *  3. every code the backend can send (errors, import reasons, file format errors) is translated.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { en } from '../src/i18n/en.js';
import { fr } from '../src/i18n/fr.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const problems = [];

function flatten(node, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const isPlural = value && typeof value === 'object' && ('one' in value || 'other' in value);
    if (value && typeof value === 'object' && !isPlural) flatten(value, path, out);
    else out[path] = isPlural ? `${value.one} ${value.other}` : value;
  }
  return out;
}

const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const flatFr = flatten(fr);
const flatEn = flatten(en);
for (const key of Object.keys(flatFr)) {
  if (!(key in flatEn)) problems.push(`missing in en: ${key}`);
  else if (placeholders(flatFr[key]).join() !== placeholders(flatEn[key]).join())
    problems.push(`placeholders differ for ${key}`);
}
for (const key of Object.keys(flatEn)) {
  if (!(key in flatFr)) problems.push(`missing in fr: ${key}`);
}

function walk(dir, extensions, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.venv' || name === '__pycache__') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, extensions, out);
    else if (extensions.some((ext) => name.endsWith(ext))) out.push(path);
  }
  return out;
}

// 2. literal keys used by the code (t('a.b'), also keys stored in variables like 'validation.x')
const keyPattern = /['"`]((?:[a-z][A-Za-z0-9]*)\.(?:[A-Za-z0-9_]+)(?:\.[A-Za-z0-9_]+)*)['"`]/g;
const knownSections = new Set(Object.keys(fr));
for (const file of walk(join(root, 'src'), ['.js', '.jsx'])) {
  if (file.includes(`${join('src', 'i18n')}`)) continue;
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(keyPattern)) {
    const key = match[1];
    if (!knownSections.has(key.split('.')[0])) continue; // not an i18n key (file names...)
    if (!(key in flatFr)) problems.push(`unknown key ${key} in ${relative(root, file)}`);
  }
}

// 3. codes sent by the backend
const backend = join(root, '..', 'backend', 'app');
const backendSource = walk(backend, ['.py'])
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');
const expect = (section, code) => {
  if (!(`${section}.${code}` in flatFr))
    problems.push(`backend code not translated: ${section}.${code}`);
};
// raise XxxError("message" ..., "code"
for (const m of backendSource.matchAll(
  /raise \w+Error\(\s*(?:f?["'][^\n]*["']\s*\n?\s*)+,\s*"([a-z_]+)"/g,
))
  if (!m[0].startsWith('raise ImportFormatError')) expect('errors', m[1]);
for (const m of backendSource.matchAll(
  /raise ImportFormatError\(\s*(?:f?["'][^\n]*["']\s*\n?\s*)+,\s*"([a-z_]+)"/g,
))
  expect('importFormat', m[1]);
for (const m of backendSource.matchAll(/Problem\(\s*"([a-z_]+)"/g)) expect('importReasons', m[1]);
for (const m of backendSource.matchAll(/code="([a-z_]+)"/g)) expect('importReasons', m[1]);
// Codes raised with a computed message, which the patterns above cannot see.
expect('errors', 'internal_error');
expect('errors', 'quiz_not_publishable');
expect('errors', 'invalid_import_file');
expect('importFormat', 'missing_columns');

if (problems.length) {
  console.error(`i18n check failed (${problems.length} problem(s)):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(
  `i18n OK: ${Object.keys(flatFr).length} keys in fr and en, all used keys and backend codes translated.`,
);
