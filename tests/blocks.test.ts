import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockText, cardBlockText, sharedBlockText } from '../src/blocks.ts';
import { parseShared } from '../src/shared.ts';
import { parseSwaps } from '../src/swap.ts';
import { parseHand } from '../src/hand.ts';
import { parseDecklist } from '../src/decklist.ts';

const inner = (markdown: string) => markdown.split('\n').slice(1, -1).join('\n');

test('an empty block puts the cursor on the first line to fill in', () => {
	const { markdown, cursor } = blockText('mtg-hand', '', '2026-11-29');
	assert.equal(markdown, '```mtg-hand\nkeep\n\n\nwhy:\n```');
	assert.equal(markdown.slice(0, cursor), '```mtg-hand\nkeep\n');
	assert.equal(parseHand(inner(markdown)).verdict, 'keep');
});

test('the selection goes inside the block, cursor at its end', () => {
	const list = 'Commander\n1 Grist, the Hunger Tide\n\nDeck\n1 Sol Ring\n';
	const { markdown, cursor } = blockText('mtg-deck', list, '');
	assert.equal(markdown, '```mtg-deck\nCommander\n1 Grist, the Hunger Tide\n\nDeck\n1 Sol Ring\n```');
	assert.equal(markdown.slice(cursor), '\n```');
	assert.equal(parseDecklist(inner(markdown)).sections.length, 2);
	// A "|" in the selection is text, not the cursor.
	assert.ok(blockText('mtg-shared', '1 Sol Ring\n- [[Grist Primer|Grist]]', '').markdown.includes('[[Grist Primer|Grist]]'));
});

test('a selection with its own fence gets a longer one', () => {
	assert.ok(blockText('mtg-combo', '```\nA + B\n```', '').markdown.startsWith('````mtg-combo\n'));
});

test('the deck changes log starts with today as its heading', () => {
	const { markdown } = blockText('mtg-changes', '', '2026-11-29');
	assert.equal(parseSwaps(inner(markdown)).groups[0]?.title, '2026-11-29');
});

test('card and shared card blocks keep the edition', () => {
	const card = cardBlockText({ name: 'Sol Ring', set: 'c21', collectorNumber: '263' });
	assert.equal(card.markdown, '```mtg-card\nSol Ring (C21) 263\n```');
	const shared = sharedBlockText({ name: 'Blackblade Reforged' });
	assert.equal(shared.markdown, '```mtg-shared\n1 Blackblade Reforged\n- [x] \n- [ ] \n```');
	assert.equal(shared.markdown.slice(0, shared.cursor), '```mtg-shared\n1 Blackblade Reforged\n- [x] ');
	assert.equal(parseShared(inner(shared.markdown)).cards[0]?.card.query.name, 'Blackblade Reforged');
});
