import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCombo } from '../src/combo.ts';
import { cardKey, comboBlocks, comboCards, comboPieces, deckCombos } from '../src/deck-combos.ts';

const note = `# Deck

\`\`\`mtg-deck
1 Sol Ring
\`\`\`

\`\`\`mtg-combo
title: Gravecrawler loop
keyword: infinite mana
battlefield:
~Phyrexian Altar or Ashnod's Altar - Gravecrawler + Blood Artist > each opponent
\`\`\`

~~~mtg-combo
Kiki-Jiki, Mirror Breaker + Zealous Conscripts
result: infinite hasty tokens
~~~

\`\`\`mtg-combo
Isochron Scepter + Dramatic Reversal
\`\`\`
`;

const byName = (q: { name: string }) => q.name;

test('comboBlocks reads every mtg-combo block, with ``` or ~~~', () => {
	const blocks = comboBlocks(note);
	assert.equal(blocks.length, 3);
	assert.match(blocks[0]!, /^title: Gravecrawler loop/);
	assert.equal(blocks[1], 'Kiki-Jiki, Mirror Breaker + Zealous Conscripts\nresult: infinite hasty tokens');
});

test('comboBlocks ignores other blocks and an unclosed fence keeps the rest of the note', () => {
	assert.deepEqual(comboBlocks('```mtg-deck\n1 Sol Ring\n```'), []);
	assert.deepEqual(comboBlocks('```mtg-combo\nA + B'), ['A + B']);
});

test('comboPieces: alternatives stay together, card targets count, tokens do not', () => {
	const pieces = comboPieces(parseCombo('Phyrexian Altar or Ashnod\'s Altar - Gravecrawler > Blood Artist + [Zombie 2/2]'));
	assert.deepEqual(
		pieces.map((p) => p.map((q) => q.name)),
		[['Phyrexian Altar', "Ashnod's Altar"], ['Gravecrawler'], ['Blood Artist']],
	);
});

test('cardKey ignores case, accents and the back face', () => {
	assert.equal(cardKey('Delver of Secrets // Insectile Aberration'), 'delver of secrets');
	assert.equal(cardKey('Lim-Dûl the Necromancer'), 'lim-dul the necromancer');
});

test('deckCombos keeps the combos with a card in the deck and finds what is missing', () => {
	const combos = comboBlocks(note).map(parseCombo);
	const deck = ["Ashnod's Altar", 'Gravecrawler', 'Blood Artist', 'Kiki-Jiki, Mirror Breaker', 'Sol Ring'];
	const found = deckCombos(combos, deck, byName);
	assert.equal(found.length, 2);

	const [loop, kiki] = found;
	assert.equal(loop!.title, 'Gravecrawler loop');
	assert.deepEqual(loop!.labels, ['infinite mana']);
	assert.equal(loop!.icon, 'gem');
	assert.equal(loop!.tone, 'mana');
	assert.equal(loop!.complete, true);
	assert.equal(loop!.pieces[0]!.inDeck, "Ashnod's Altar");

	assert.equal(kiki!.title, 'Kiki-Jiki, Mirror Breaker + Zealous Conscripts');
	assert.deepEqual(kiki!.labels, ['infinite hasty tokens']);
	assert.equal(kiki!.complete, false);
	assert.deepEqual(kiki!.pieces[1], { names: ['Zealous Conscripts'] });
});

test('deckCombos matches names as Scryfall knows them', () => {
	const combos = [parseCombo('anel solar + Basalt Monolith')];
	const found = deckCombos(combos, ['Sol Ring'], (q) => (q.name === 'anel solar' ? 'Sol Ring' : q.name));
	assert.equal(found[0]!.pieces[0]!.inDeck, 'Sol Ring');
});

test('a card written twice in a combo is one piece', () => {
	const found = deckCombos([parseCombo('battlefield: Gravecrawler\ngraveyard: Gravecrawler')], ['Gravecrawler'], byName);
	assert.equal(found[0]!.pieces.length, 1);
});

test('comboCards lists the combos of each card in the deck', () => {
	const combos = deckCombos(comboBlocks(note).map(parseCombo), ['Gravecrawler', 'Kiki-Jiki, Mirror Breaker'], byName);
	const cards = comboCards(combos);
	assert.deepEqual([...cards.keys()].sort(), ['gravecrawler', 'kiki-jiki, mirror breaker']);
	assert.equal(cards.get('gravecrawler')![0]!.title, 'Gravecrawler loop');
});
