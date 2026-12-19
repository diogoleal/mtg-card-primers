import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bracketReason, isFastMana, summarizeGameChangers } from '../src/game-changers.ts';

const gc = (...names: string[]) => names.map((name) => ({ name, gameChanger: true }));

test('fast mana list', () => {
	assert.ok(isFastMana('Mana Vault'));
	assert.ok(isFastMana("gaea's cradle"));
	assert.ok(!isFastMana('Sol Ring'));
	assert.ok(!isFastMana('Demonic Tutor'));
});

test('no Game Changers: bracket 1 and up', () => {
	const s = summarizeGameChangers([{ name: 'Sol Ring', gameChanger: false }]);
	assert.deepEqual(s, { gameChangers: [], fastMana: [], minBracket: 1 });
	assert.match(bracketReason(s), /any bracket/);
});

test('up to three, none fast mana: bracket 3', () => {
	const s = summarizeGameChangers(gc('Rhystic Study', 'Demonic Tutor', 'Rhystic Study'));
	assert.deepEqual(s.gameChangers, ['Demonic Tutor', 'Rhystic Study']);
	assert.equal(s.minBracket, 3);
});

test('one fast mana Game Changer: bracket 4', () => {
	const s = summarizeGameChangers(gc('Mana Vault'));
	assert.deepEqual(s.fastMana, ['Mana Vault']);
	assert.equal(s.minBracket, 4);
	assert.match(bracketReason(s), /no fast mana/);
});

test('four Game Changers: bracket 4', () => {
	assert.equal(summarizeGameChangers(gc('A', 'B', 'C', 'D')).minBracket, 4);
});

test('seven Game Changers or four fast mana: bracket 5', () => {
	assert.equal(summarizeGameChangers(gc('A', 'B', 'C', 'D', 'E', 'F', 'G')).minBracket, 5);
	const s = summarizeGameChangers(gc('Mana Vault', 'Mox Opal', 'Mox Amber', 'Chrome Mox'));
	assert.equal(s.minBracket, 5);
	assert.match(bracketReason(s), /up to 3 fast mana/);
});
