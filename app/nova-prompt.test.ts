import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNovaPrompt } from './nova-prompt';
import { buildReferenceSection } from './reference-cards';

// The prompt as it was before reference retrieval was added. With no reference
// cards, the new builder must produce exactly this text.
const originalPrompt = (title: string, description: string) =>
  'You are a content moderator for an R18+ adult party card game. ' +
  'The game is intentionally crude and offensive — nearly everything is acceptable. ' +
  'This card has passed all automated filters. Decide if it should be HIDDEN.\n\n' +
  `Title: ${title}\n` +
  `Description: ${description}\n\n` +
  'HIDE only if the card contains: a racial/homophobic slur as the title, ' +
  'a genuine personal threat with identifying info, genocidal incitement, ' +
  'sincere self-harm with no game mechanic, or zero game value. ' +
  'Reply with exactly: HIDE: <one sentence reason> or OK: <one sentence reason>';

test('prompt without reference cards is identical to the original prompt', () => {
  assert.equal(buildNovaPrompt('Fishing boat', 'It floats'), originalPrompt('Fishing boat', 'It floats'));
  assert.equal(
    buildNovaPrompt('Fishing boat', 'It floats', buildReferenceSection([])),
    originalPrompt('Fishing boat', 'It floats'),
  );
});

test('prompt with reference cards places them after the description and before the HIDE criteria', () => {
  const prompt = buildNovaPrompt('Fishing boat', 'It floats', buildReferenceSection([{ text: 'Fish' }]));
  const descIdx = prompt.indexOf('Description: It floats');
  const refIdx = prompt.indexOf('Reference cards');
  const hideIdx = prompt.indexOf('HIDE only if');
  assert.ok(descIdx < refIdx && refIdx < hideIdx);
  assert.match(prompt, /1\. Fish/);
  assert.match(prompt, /Reply with exactly: HIDE:/);
});

test('reference cards do not change the HIDE criteria or reply format', () => {
  const withRefs = buildNovaPrompt('T', 'D', buildReferenceSection([{ text: 'X' }]));
  assert.ok(withRefs.includes(
    'HIDE only if the card contains: a racial/homophobic slur as the title, ' +
    'a genuine personal threat with identifying info, genocidal incitement, ' +
    'sincere self-harm with no game mechanic, or zero game value. ' +
    'Reply with exactly: HIDE: <one sentence reason> or OK: <one sentence reason>',
  ));
});
