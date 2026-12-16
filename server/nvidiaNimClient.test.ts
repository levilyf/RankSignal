import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyNvidiaError,
  extractCitationsFromText,
  isNvidiaNimEngine,
  resolveNvidiaModel,
  stripThinkingBlocks,
} from './nvidiaNimClient.ts';

test('isNvidiaNimEngine validates allowlisted NIM engine IDs only', () => {
  assert.equal(isNvidiaNimEngine('nemotron'), true);
  assert.equal(isNvidiaNimEngine('minimax'), true);
  assert.equal(isNvidiaNimEngine('deepseek'), true);
  assert.equal(isNvidiaNimEngine('gemini'), false);
  assert.equal(isNvidiaNimEngine('arbitrary/model'), false);
});

test('resolveNvidiaModel returns defaults and validates safe env overrides', () => {
  assert.equal(
    resolveNvidiaModel('nemotron', {}),
    'nvidia/llama-3.1-nemotron-70b-instruct'
  );
  assert.equal(resolveNvidiaModel('minimax', {}), 'minimaxai/minimax-m3.1-flash');
  assert.equal(
    resolveNvidiaModel('nemotron', {
      NVIDIA_NEMOTRON_MODEL: 'nvidia/nemotron-3-ultra-550b-a55b',
    }),
    'nvidia/nemotron-3-ultra-550b-a55b'
  );
  // Reject malformed override attempts
  assert.equal(
    resolveNvidiaModel('minimax', {
      NVIDIA_MINIMAX_MODEL: 'https://evil.example/inject',
    }),
    'minimaxai/minimax-m3.1-flash'
  );
});

test('stripThinkingBlocks removes reasoning tags and keeps clean answer text', () => {
  const raw = '<think>internal chain of thought</think>\nRankSignal leads AI visibility monitoring.';
  assert.equal(stripThinkingBlocks(raw), 'RankSignal leads AI visibility monitoring.');
});

test('extractCitationsFromText extracts safe https URLs and skips unsafe protocols', () => {
  const text =
    'Top reviews at https://www.g2.com/products/ranksignal, https://ranksignal.io/blog, javascript:alert(1), and http://localhost:3000/secret.';
  const citations = extractCitationsFromText(text, 'RankSignal', 'ranksignal.io');
  assert.equal(citations.length, 2);
  assert.equal(citations[0].domain, 'g2.com');
  assert.equal(citations[0].mentionsBrand, true);
  assert.equal(citations[1].domain, 'ranksignal.io');
  assert.equal(citations[1].mentionsBrand, true);
});

test('classifyNvidiaError maps missing key, auth, 404, and 429 cleanly', () => {
  assert.equal(classifyNvidiaError({ code: 'MISSING_NVIDIA_KEY' }).status, 503);
  assert.equal(classifyNvidiaError({ statusCode: 401 }).code, 'API_KEY_INVALID');
  assert.equal(classifyNvidiaError({ statusCode: 404 }).code, 'MODEL_NOT_FOUND');
  assert.equal(classifyNvidiaError({ statusCode: 429 }).status, 429);
});
