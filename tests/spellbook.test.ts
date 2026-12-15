import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCombo } from '../src/combo.ts';
import { comboBlocks } from '../src/deck-combos.ts';
import {
	addComboBlock,
	bracketHint,
	byPopularity,
	deckRequest,
	noteHasCombo,
	variantBlock,
	variantPrerequisites,
	variantResults,
	type SpellbookVariant,
} from '../src/spellbook.ts';

type Use = SpellbookVariant['uses'][number];

const piece = { battlefieldCardState: '', exileCardState: '', graveyardCardState: '', libraryCardState: '', mustBeCommander: false, quantity: 1 };
const use = (name: string, zones = 'B', extra: Partial<Use> = {}): Use => ({ ...piece, card: { name }, zoneLocations: [...zones], ...extra });

const variant = (uses: Use[], extra: Partial<SpellbookVariant> = {}): SpellbookVariant => ({
	id: '1-2',
	uses,
	requires: [],
	produces: [
		{ feature: { name: 'Infinite colorless mana', status: 'S' }, quantity: 1 },
		{ feature: { name: 'Infinite death triggers', status: 'H' }, quantity: 1 },
	],
	manaNeeded: '',
	easyPrerequisites: '',
	notablePrerequisites: '',
	description: 'Activate A.\nRepeat.',
	notes: '',
	popularity: 1,
	...extra,
});

const skeleton = variant([use('Pitiless Plunderer'), use("Ashnod's Altar"), use('Reassembling Skeleton', 'G')], {
	description: "Activate Ashnod's Altar by sacrificing Reassembling Skeleton, adding {C}{C}.\nWhen Reassembling Skeleton dies, Pitiless Plunderer triggers.\nRepeat.",
	easyPrerequisites: 'You control a Zombie.',
	manaNeeded: '{1}{B}',
});

test('a combo becomes a block the mtg-combo parser reads back', () => {
	const block = variantBlock(skeleton);
	const combo = parseCombo(comboBlocks(block)[0]!);
	assert.equal(combo.title, "Pitiless Plunderer + Ashnod's Altar + Reassembling Skeleton");
	assert.deepEqual(combo.keywords, ['infinite colorless mana']);
	assert.deepEqual(combo.results, ['infinite death triggers']);
	assert.deepEqual(
		combo.zones.map((z) => [z.zone, z.rows.flat().map((c) => c.options[0]!.name)]),
		[
			['battlefield', ['Pitiless Plunderer', "Ashnod's Altar"]],
			['graveyard', ['Reassembling Skeleton']],
		],
	);
	const how = combo.how.join('\n');
	assert.match(how, /- You control a Zombie\.\n- Mana available: \{1\}\{B\}\./);
	assert.match(how, /1\. Activate \[\[Ashnod's Altar\]\] by sacrificing \[\[Reassembling Skeleton\]\]/);
	assert.match(how, /2\. When Reassembling Skeleton dies, \[\[Pitiless Plunderer\]\]/);
	assert.match(how, /commanderspellbook\.com\/combo\/1-2\//);
});

test('names with operators, commas and two faces stay one card', () => {
	const names = ['Fight or Flight', 'Kiki-Jiki, Mirror Breaker', 'Fire // Ice', '+2 Mace', 'Borrowing 100,000 Arrows', 'Circle of Protection: Red'];
	const combo = parseCombo(comboBlocks(variantBlock(variant(names.map((n) => use(n)))))[0]!);
	assert.deepEqual(
		combo.zones[0]!.rows.flat().map((c) => c.options.map((o) => o.name)),
		[['Fight or Flight'], ['Kiki-Jiki, Mirror Breaker'], ['Fire'], ['+2 Mace'], ['Borrowing 100,000 Arrows'], ['Circle of Protection: Red']],
	);
});

test('a commander that has to be the commander starts in the command zone', () => {
	const combo = parseCombo(comboBlocks(variantBlock(variant([use('Teysa Karlov', 'BC', { mustBeCommander: true }), use('Sol Ring')])))[0]!);
	assert.deepEqual(combo.zones.map((z) => z.zone), ['command', 'battlefield']);
});

test('results with commas stay one result', () => {
	const v = variant([use('A')], {
		produces: [{ feature: { name: 'Destroy all lands, creatures, and artifacts your opponents control', status: 'S' }, quantity: 1 }],
	});
	assert.deepEqual(variantResults(v).main, ['destroy all lands and creatures and artifacts your opponents control']);
	assert.equal(parseCombo(comboBlocks(variantBlock(v))[0]!).keywords.length, 1);
});

test('prerequisites list the generic pieces, card states and zones', () => {
	const v = variant([use('Sun Titan', 'E', { exileCardState: 'exiled by Fiend Hunter' }), use('Carrion Feeder', 'HG')], {
		requires: [{ ...piece, template: { name: 'Creature with Undying' }, zoneLocations: ['B'] }],
	});
	assert.deepEqual(variantPrerequisites(v), [
		'You also need: Creature with Undying (battlefield).',
		'Sun Titan: exiled by Fiend Hunter.',
		'Carrion Feeder can start in any of these zones: hand, graveyard.',
	]);
});

test('the block goes after the last combo, the Combos heading, the decklist or the end', () => {
	const block = '```mtg-combo\nX\n```';
	const deck = '```mtg-deck\n1 Sol Ring\n```';
	assert.equal(addComboBlock(`${deck}\n\n~~~mtg-combo\nA\n~~~\n\ntext\n`, block), `${deck}\n\n~~~mtg-combo\nA\n~~~\n\n${block}\n\ntext\n`);
	assert.equal(addComboBlock(`${deck}\n\n## Combos\n\n## Tutors\n`, block), `${deck}\n\n## Combos\n\n${block}\n\n## Tutors\n`);
	assert.equal(addComboBlock(`${deck}\ntext`, block), `${deck}\n\n${block}\n\ntext`);
	assert.equal(addComboBlock('text\n', block), `text\n\n${block}\n`);
	assert.equal(addComboBlock('', block), `${block}\n`);
	// An example inside another fence is not a combo of the note.
	const example = '````markdown\n```mtg-combo\nA\n```\n````';
	assert.equal(addComboBlock(`${example}\n`, block), `${example}\n\n${block}\n`);
});

test('finds the combos the note already has', () => {
	assert.equal(noteHasCombo('')(skeleton), false);
	assert.equal(noteHasCombo(addComboBlock('', variantBlock(skeleton)))(skeleton), true);
	const written = "```mtg-combo\nReassembling Skeleton + Pitiless Plunderer + Ashnod's Altar or Phyrexian Altar\n```";
	assert.equal(noteHasCombo(written)(skeleton), true);
	assert.equal(noteHasCombo('```mtg-combo\nReassembling Skeleton + Pitiless Plunderer\n```')(skeleton), false);
});

test('the deck request keeps the commanders apart', () => {
	assert.deepEqual(
		deckRequest([
			{ name: 'Teysa Karlov', quantity: 1, commander: true },
			{ name: 'Plains', quantity: 9, commander: false },
		]),
		{ commanders: [{ card: 'Teysa Karlov', quantity: 1 }], main: [{ card: 'Plains', quantity: 9 }] },
	);
});

test('the bracket hint says what weighs on it', () => {
	const card = (name: string, extra = {}) => ({ card: { name }, banned: false, gameChanger: false, massLandDenial: false, extraTurn: false, ...extra });
	const pair = variant([use('Exquisite Blood'), use('Sanguine Bond')]);
	const hint = bracketHint({
		bracketTag: 'S',
		cards: [card('Sol Ring'), card('Demonic Tutor', { gameChanger: true })],
		combos: [
			{ combo: pair, relevant: true, arguablyTwoCard: true },
			{ combo: skeleton, relevant: true, arguablyTwoCard: false },
		],
	});
	// Brackets 1 to 3 allow no two-card combos (December 14, 2026 update).
	assert.equal(hint.range, '4+');
	assert.deepEqual(hint.reasons, ['1 game changer: Demonic Tutor', '1 two-card combo: Exquisite Blood + Sanguine Bond']);
	assert.equal(bracketHint({ bracketTag: 'S', cards: [], combos: [{ combo: skeleton, relevant: true, arguablyTwoCard: false }] }).range, '3–4+');
	assert.equal(bracketHint({ bracketTag: 'R', cards: [], combos: [{ combo: pair, relevant: true, arguablyTwoCard: true }] }).meaning, 'fits bracket 4 and up');
	assert.equal(bracketHint({ bracketTag: 'B', cards: [], combos: [] }).range, null);
	assert.equal(bracketHint({ bracketTag: '?', cards: [], combos: [] }).range, null);
});

test('the most played combos come first', () => {
	const list = [3, null, 9].map((popularity) => variant([], { popularity }));
	assert.deepEqual(byPopularity(list).map((v) => v.popularity), [9, 3, null]);
});
