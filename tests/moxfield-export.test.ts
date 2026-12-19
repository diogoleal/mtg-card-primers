import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportNeeds, toMoxfield, type ExportLookup } from '../src/moxfield-export.ts';

const CARDS = new Set(['Sol Ring', 'Phyrexian Altar', 'Reassembling Skeleton', 'Pitiless Plunderer', 'Zulaport Cutthroat', 'Swamp', 'Grist, the Hunger Tide', 'Fabled Passage', 'Verdant Catacombs', 'Rest in Peace']);
const lookup: ExportLookup = {
	card: (q) => [...CARDS].find((c) => c.toLowerCase() === q.name.toLowerCase()) ?? null,
	link: (t) => (CARDS.has(t) ? t : null),
};

test('frontmatter, comments, links, embeds and symbols', () => {
	const note = [
		'---',
		'mtg_commander: Grist, the Hunger Tide',
		'---',
		'> How the deck wins: [[Grist, the Hunger Tide|Grist]] and [[Sol Ring]].',
		'',
		'## Summary',
		'Cast it for {1}{B}{G}, then [+1] and ==value==. Plays at [BRACKET 3] {set:dsc:m}. A {creature} deck with one {gc}.',
		'See [[Grist Primer|my other note]] and [the docs](Other note.md) or [Scryfall](https://scryfall.com).',
		'![[diagram.png]]',
		'%% private %%',
		'- [ ] a task',
		'  - nested `code`',
		'',
		'---',
		'',
		'## Tutors',
		'',
		'## Notes',
		'Done.',
	].join('\n');
	assert.equal(
		toMoxfield(note, lookup),
		[
			'*How the deck wins: [[Grist, the Hunger Tide]] and [[Sol Ring]].*',
			'',
			'## Summary',
			'Cast it for {1}{B}{G}, then +1 and **value**. Plays at Bracket 3 (Clash). A Creature deck with one Game Changer.',
			'See my other note and the docs or [Scryfall](https://scryfall.com).',
			'',
			'* a task',
			'  * nested code',
			'',
			'## Notes',
			'Done.',
		].join('\n'),
	);
});

test('blocks become Moxfield Markdown; deck and shared blocks are left out', () => {
	const note = [
		'```mtg-deck',
		'1 Sol Ring',
		'```',
		'```mtg-combo',
		'title: Skeleton loop',
		'keyword: infinite death triggers',
		'battlefield:',
		'Phyrexian Altar - Reassembling Skeleton + Pitiless Plunderer + Zulaport Cutthroat > each opponent',
		'result: each opponent loses the game',
		'how: Sacrifice the [[Reassembling Skeleton]], get a Treasure, bring it back.',
		'weak: [[Rest in Peace]]',
		'```',
		'```mtg-hand',
		'keep',
		'on the play',
		'Sol Ring — turn 1',
		'2 Swamp',
		'why: Fast mana.',
		'```',
		'```mtg-sideboard',
		'vs. Aggro:',
		'2 Fabled Passage -> 2 Verdant Catacombs — faster',
		'```',
		'```mtg-shared',
		'1 Sol Ring',
		'- [x] A',
		'```',
	].join('\n');
	const text = toMoxfield(note, lookup);
	assert.ok(!text.includes('```'));
	assert.ok(text.startsWith('**Skeleton loop**\n*infinite death triggers*\n* **Battlefield:** [[Phyrexian Altar]]'), text);
	assert.match(text, /\[\[Zulaport Cutthroat\]\] → Each opponent/);
	assert.match(text, /\*\*Result:\*\* each opponent loses the game/);
	assert.match(text, /Sacrifice the \[\[Reassembling Skeleton\]\]/);
	assert.match(text, /\*\*Weak points:\*\*\n\[\[Rest in Peace\]\]/);
	assert.match(text, /\*\*Opening hand: Keep\*\* · \*on the play\*\n\* \[\[Sol Ring\]\] — turn 1\n\* 2 \[\[Swamp\]\]\n\n\*\*Why keep:\*\*\nFast mana\./);
	assert.match(text, /\*\*vs\. Aggro\*\*\n\* \*\*Out:\*\* 2 \[\[Fabled Passage\]\] · \*\*In:\*\* 2 \[\[Verdant Catacombs\]\] — faster/);
	assert.ok(!text.includes('[x]'));
});

test('callouts, tables and empty starter blocks', () => {
	const note = [
		'> [!tip]- Mulligan tips',
		'> Keep [[Sol Ring]] hands.',
		'',
		'> [!note] Plan',
		'> Win.',
		'',
		'| Card | Effect |',
		'| --- | --- |',
		'| [[Rest in Peace]] | Stops the graveyard |',
		'|  |  |',
		'',
		'```mtg-hand',
		'keep',
		'// The seven cards',
		'```',
		'```mtg-combo',
		'title: Grist combo',
		'battlefield:',
		'[[Grist, the Hunger Tide]]',
		'how:',
		'```',
	].join('\n');
	assert.equal(
		toMoxfield(note, lookup),
		[
			'===accordion',
			'===panel: Mulligan tips',
			'Keep [[Sol Ring]] hands.',
			'===endpanel',
			'===endaccordion',
			'',
			'**Plan**',
			'Win.',
			'',
			'* **[[Rest in Peace]]**: Stops the graveyard',
		].join('\n'),
	);
});

test('a card primer: the empty mtg-card block is the note card; links are listed for lookup', () => {
	assert.equal(toMoxfield('```mtg-card\n```\n## Summary\nGood.', { ...lookup, noteCard: 'Sol Ring' }), '[[Sol Ring]]\n\n## Summary\nGood.');
	const needs = exportNeeds('[[Sol Ring]] [[My deck|deck]]\n```mtg-hand\nkeep\n2 swamp\n```');
	assert.deepEqual(needs.links, ['Sol Ring', 'My deck']);
	assert.deepEqual(needs.cards.map((q) => q.name), ['swamp']);
});

test('a game log becomes the record and a list of games', () => {
	const note = "```mtg-games\n2026-11-21: loss vs Kinnan, Bonder Prodigy, Atraxa — mana screw\n2026-11-28: win · turn 9 vs Atraxa, Praetors' Voice, Yuriko — {B} loop\n```";
	const exact: Record<string, string> = {
		"Atraxa, Praetors' Voice": "Atraxa, Praetors' Voice",
		"Praetors' Voice": "Atraxa, Praetors' Voice",
		'Bonder Prodigy': 'Kinnan, Bonder Prodigy',
	};
	const lookup = { card: (q: { name: string }) => exact[q.name] ?? null, link: () => null };
	assert.equal(
		toMoxfield(note, lookup),
		[
			'**Record: 1 win, 1 loss** · 50% win rate in 2 games',
			"* **2026-11-28 · Win · turn 9** vs [[Atraxa, Praetors' Voice]], Yuriko — {B} loop",
			"* **2026-11-21 · Loss** vs [[Kinnan, Bonder Prodigy]], [[Atraxa, Praetors' Voice]] — mana screw",
		].join('\n'),
	);
});
