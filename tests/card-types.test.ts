import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARD_TYPES, cardTypeOf, typeOfGroup, typesInLine } from '../src/card-types.ts';

test('every type has a glyph', () => {
	for (const glyph of Object.values(CARD_TYPES)) {
		assert.ok(glyph.d.startsWith('M'));
		assert.ok(glyph.width > 0);
	}
});

test('names between braces', () => {
	assert.equal(cardTypeOf('{Creature}'), 'creature');
	assert.equal(cardTypeOf('{encantamento}'), 'enchantment');
	assert.equal(cardTypeOf('{goblin}'), null);
	assert.equal(cardTypeOf('creature'), null);
});

test('types on the front face of a type line, in order', () => {
	assert.deepEqual(typesInLine('Legendary Artifact Creature — Golem'), ['artifact', 'creature']);
	assert.deepEqual(typesInLine('Kindred Instant — Elf'), ['kindred', 'instant']);
	assert.deepEqual(typesInLine('Creature — Human Werewolf // Creature — Werewolf'), ['creature']);
	assert.deepEqual(typesInLine('Legendary Planeswalker — Grist'), ['planeswalker']);
	assert.deepEqual(typesInLine('Basic Land — Forest'), ['land']);
	assert.deepEqual(typesInLine('Battle — Siege'), ['battle']);
	assert.deepEqual(typesInLine('Conspiracy'), []);
});

test('decklist group headings', () => {
	assert.equal(typeOfGroup('Creatures'), 'creature');
	assert.equal(typeOfGroup('Sorceries'), 'sorcery');
	assert.equal(typeOfGroup('Lands'), 'land');
	assert.equal(typeOfGroup('Other'), null);
	assert.equal(typeOfGroup('Mana value 3'), null);
});
