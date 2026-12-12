import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const file = path.join(root, 'dist', 'sillytavern-send-guard-v19.json');

test('distribution JSON has the expected plugin shape', () => {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(data.type, 'script');
  assert.equal(data.id, 'st-send-guard-usage-stats-v19');
  assert.match(data.content, /outputTokenEnabled/);
  assert.match(data.content, /max_completion_tokens/);
  assert.match(data.content, /backdrop-filter:\s*blur/);
});

test('generated plugin content parses as JavaScript', () => {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.doesNotThrow(() => new vm.Script(data.content));
});
