/**
 * Render every Mermaid diagram of docs/UML.md to docs/uml/<name>.svg and .png.
 * A syntax error makes the script fail, so it also validates the diagrams.
 *
 * Usage (from the repository root):  node docs/uml/render-diagrams.mjs
 * Uses @mermaid-js/mermaid-cli through npx. Set PUPPETEER_EXECUTABLE_PATH to a local
 * Chrome/Edge to avoid downloading a browser (Microsoft Edge is used by default on Windows).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MERMAID_CLI = '@mermaid-js/mermaid-cli@12.2.0';
const NAMES = [
  '1-cas-utilisation',
  '2-classes',
  '3-sequence-tentative',
  '3bis-sequence-assistant-ia',
  '4-etats-tentative',
  '5-activite-import-csv',
  '6-deploiement',
];

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '..', 'UML.md'), 'utf8');
const blocks = [...source.matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => m[1]);
if (blocks.length !== NAMES.length) {
  console.error(`Expected ${NAMES.length} diagrams in UML.md, found ${blocks.length}.`);
  process.exit(1);
}

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const executablePath =
  process.env.PUPPETEER_EXECUTABLE_PATH || (process.platform === 'win32' && existsSync(edge) ? edge : undefined);
const workDir = join(here, '.build');
mkdirSync(workDir, { recursive: true });
const puppeteerConfig = join(workDir, 'puppeteer.json');
writeFileSync(puppeteerConfig, JSON.stringify(executablePath ? { executablePath } : {}));
const mermaidConfig = join(workDir, 'mermaid.json');
writeFileSync(mermaidConfig, JSON.stringify({ theme: 'default', fontFamily: 'Segoe UI, Arial, sans-serif' }));

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const env = { ...process.env, PUPPETEER_SKIP_DOWNLOAD: executablePath ? '1' : process.env.PUPPETEER_SKIP_DOWNLOAD };

blocks.forEach((code, index) => {
  const name = NAMES[index];
  const input = join(workDir, `${name}.mmd`);
  writeFileSync(input, code);
  for (const [extension, extra] of [
    ['svg', []],
    ['png', ['--scale', '2', '--backgroundColor', 'white']],
  ]) {
    execFileSync(
      npx,
      ['--yes', MERMAID_CLI, '--quiet', '-i', input, '-o', join(here, `${name}.${extension}`),
        '-p', puppeteerConfig, '-c', mermaidConfig, ...extra],
      { stdio: 'inherit', env, shell: process.platform === 'win32' },
    );
  }
  console.log(`✓ ${name}`);
});
console.log(`${blocks.length} diagrams rendered to docs/uml/`);
