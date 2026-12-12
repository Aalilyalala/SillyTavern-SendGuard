import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/compat/07-usage-database-b.js'), 'utf8');
const functionText = source.match(/  function applyOutputTokenPolicy\(body, url\) \{[\s\S]*?\n  \}/)?.[0];
if (!functionText) throw new Error('Could not extract output-token policy');
const policy = new Function('config', 'parsePositiveInteger', `return (${functionText});`);
const make = (config, url, input) => {
  const fn = policy(config, value => Number.parseInt(value, 10));
  return { input, result: fn(input, url) };
};

test('rewrites legacy OpenAI max_tokens', () => {
  const state = make({ outputTokenEnabled: true, outputTokens: 4096, outputField: 'auto', outputAddMissing: true, outputTestOnly: false }, 'https://example.test/v1/chat/completions', { max_tokens: 300 });
  assert.equal(state.result.changed, true);
  assert.equal(state.input.max_tokens, 4096);
});

test('rewrites max_completion_tokens and removes conflict', () => {
  const input = { max_completion_tokens: 300, max_tokens: 200 };
  const state = make({ outputTokenEnabled: true, outputTokens: 2048, outputField: 'auto', outputAddMissing: true, outputTestOnly: false }, 'https://example.test/v1/chat/completions', input);
  assert.equal(state.result.field, 'max_completion_tokens');
  assert.equal(input.max_completion_tokens, 2048);
  assert.equal(Object.hasOwn(input, 'max_tokens'), false);
});

test('rewrites Gemini nested generation config', () => {
  const input = { generationConfig: { maxOutputTokens: 100 } };
  const state = make({ outputTokenEnabled: true, outputTokens: 1024, outputField: 'auto', outputAddMissing: true, outputTestOnly: false }, 'https://generativelanguage.googleapis.com/v1beta/models/x:generateContent', input);
  assert.equal(state.result.field, 'generationConfig.maxOutputTokens');
  assert.equal(input.generationConfig.maxOutputTokens, 1024);
});

test('test-only mode reports but does not mutate', () => {
  const input = { max_tokens: 300 };
  const state = make({ outputTokenEnabled: true, outputTokens: 4096, outputField: 'max_tokens', outputAddMissing: true, outputTestOnly: true }, 'https://example.test/v1/chat/completions', input);
  assert.equal(state.result.changed, true);
  assert.equal(input.max_tokens, 300);
});
