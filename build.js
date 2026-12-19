// Bundles the ES modules in js/ into one inline script inside index.html,
// so the page is a single self-contained file that works when opened alone.
// Run after editing anything in js/:  node build.js
// Check that index.html is current:  node build.js --check

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const HTML_PATH = join(ROOT, 'index.html');
const SOURCES = ['js/gpa.js', 'js/store.js', 'js/csv.js', 'js/app.js'];
const START = '  <!-- gp-app:start -->';
const END = '  <!-- gp-app:end -->';

/** Concatenate the modules, in dependency order, into one classic script. */
export async function bundleScript() {
  const parts = [];
  for (const rel of SOURCES) {
    let src = await readFile(join(ROOT, rel), 'utf8');
    src = src.replace(/^import[\s\S]*?from\s+'[^']+';\n/gm, '');
    src = src.replace(/^export\s+/gm, '');
    if (/^(?:import|export)\s/m.test(src) || /import\.meta/.test(src)) {
      throw new Error(`${rel} has a module statement that cannot be inlined`);
    }
    parts.push(`/* ---------- ${rel} ---------- */\n${src.trim()}\n`);
  }
  const script = `(function () {\n  'use strict';\n\n${parts.join('\n')}})();\n`;
  if (script.includes('</script')) throw new Error('The bundle contains a closing script tag.');
  return script;
}

/** Return index.html with a fresh inline bundle between the markers. */
export async function buildHtml() {
  const html = await readFile(HTML_PATH, 'utf8');
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error('index.html is missing the gp-app bundle markers.');
  }
  const block = `${START}\n  <script>\n${await bundleScript()}  </script>\n${END}`;
  return html.slice(0, start) + block + html.slice(end + END.length);
}

async function main() {
  const current = await readFile(HTML_PATH, 'utf8');
  const next = await buildHtml();
  if (process.argv.includes('--check')) {
    if (current !== next) {
      console.error('index.html is out of date. Run: node build.js');
      process.exit(1);
    }
    console.log('index.html is up to date.');
    return;
  }
  if (current === next) {
    console.log('index.html is already up to date.');
    return;
  }
  await writeFile(HTML_PATH, next);
  console.log('Inlined js/ into index.html.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
