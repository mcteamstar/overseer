import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RETRIEVE_TOOL,
  parseRetrieveResult,
  retrieveReferenceCards,
  buildReferenceSection,
} from './reference-cards';

const sample = {
  retrievalResults: [
    { content: { text: 'Fishing boat' }, score: 0.9 },
    { content: { text: 'SCPF hide a card' }, score: 0.83 },
    { content: { text: 'Third card' }, score: 0.7 },
    { content: { text: 'Fourth card' }, score: 0.6 },
  ],
};

test('parses structuredContent into top-K cards', () => {
  const cards = parseRetrieveResult({ structuredContent: sample }, 3);
  assert.deepEqual(cards.map((c) => c.text), ['Fishing boat', 'SCPF hide a card', 'Third card']);
  assert.equal(cards[0].score, 0.9);
});

test('parses JSON inside MCP content text', () => {
  const raw = { content: [{ type: 'text', text: JSON.stringify(sample) }] };
  assert.equal(parseRetrieveResult(raw, 2).length, 2);
});

test('returns [] for gateway error, null, and malformed shapes', () => {
  assert.deepEqual(parseRetrieveResult(null), []);
  assert.deepEqual(parseRetrieveResult({ isError: true, structuredContent: sample }), []);
  assert.deepEqual(parseRetrieveResult({ content: [{ type: 'text', text: 'not json' }] }), []);
  assert.deepEqual(parseRetrieveResult({ structuredContent: { other: 1 } }), []);
});

test('skips empty text and truncates long text', () => {
  const long = 'x'.repeat(2000);
  const cards = parseRetrieveResult({
    structuredContent: { retrievalResults: [{ content: { text: '  ' } }, { content: { text: long } }] },
  });
  assert.equal(cards.length, 1);
  assert.equal(cards[0].text.length, 500);
});

test('retrieve sends the query under retrievalQuery.text', async () => {
  let seen: { name: string; args: unknown } | undefined;
  const call = async (name: string, args: object) => {
    seen = { name, args };
    return { structuredContent: sample };
  };
  const cards = await retrieveReferenceCards(call, 'hello\nworld', { topK: 2, timeoutMs: 1000 });
  assert.equal(seen?.name, RETRIEVE_TOOL);
  assert.deepEqual(seen?.args, { retrievalQuery: { text: 'hello\nworld' } });
  assert.equal(cards.length, 2);
});

test('times out to [] when the gateway never resolves', async () => {
  const call = () => new Promise<unknown>(() => {});
  const started = Date.now();
  const cards = await retrieveReferenceCards(call, 'query', { timeoutMs: 100 });
  assert.deepEqual(cards, []);
  assert.ok(Date.now() - started < 1000);
});

test('returns [] when the call rejects', async () => {
  const call = async () => {
    throw new Error('boom');
  };
  assert.deepEqual(await retrieveReferenceCards(call, 'query', { timeoutMs: 1000 }), []);
});

test('returns [] for an empty query without calling the gateway', async () => {
  let called = false;
  const call = async () => {
    called = true;
    return null;
  };
  assert.deepEqual(await retrieveReferenceCards(call, '   ', { timeoutMs: 1000 }), []);
  assert.equal(called, false);
});

test('reference section is empty when there are no cards', () => {
  assert.equal(buildReferenceSection([]), '');
});

test('reference section numbers cards and labels them as comparison only', () => {
  const section = buildReferenceSection([{ text: 'A' }, { text: 'B' }]);
  assert.match(section, /for comparison only/);
  assert.match(section, /1\. A\n2\. B/);
});
