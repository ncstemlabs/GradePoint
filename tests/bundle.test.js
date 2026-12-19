import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildHtml, bundleScript } from '../build.js';

const htmlPath = new URL('../index.html', import.meta.url);

test('index.html carries an up-to-date inline bundle of js/', async () => {
  const current = await readFile(htmlPath, 'utf8');
  assert.equal(current, await buildHtml(), 'Run "node build.js" to refresh the inline script.');
});

test('the inline bundle parses as a classic script', async () => {
  const script = await bundleScript();
  assert.doesNotThrow(() => new Function(script));
});

test('index.html is self-contained: no external scripts or stylesheets', async () => {
  const html = await readFile(htmlPath, 'utf8');
  assert.doesNotMatch(html, /<script[^>]*\ssrc=/i);
  assert.doesNotMatch(html, /<link[^>]*rel=["']stylesheet["']/i);
  assert.doesNotMatch(html, /@import\s/i);
});

test('index.html inlines the styles before the page body', async () => {
  const html = await readFile(htmlPath, 'utf8');
  const style = html.indexOf('<style>');
  const body = html.indexOf('<body');
  assert.ok(style > 0 && style < body);
  assert.match(html, /--font: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text'/);
});
