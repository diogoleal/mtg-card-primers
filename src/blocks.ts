/**
 * The code blocks the "Insert …" commands put in a note: an empty block to fill in,
 * or the selected text wrapped in the block.
 * Pure module (no Obsidian imports) so it can be unit-tested with node:test.
 */
import type { CardQuery } from './moxfield.ts';

export type BlockKind = 'mtg-deck' | 'mtg-combo' | 'mtg-hand' | 'mtg-sideboard' | 'mtg-changes' | 'mtg-shared' | 'mtg-games';

export interface BlockText {
	markdown: string;
	/** Where the cursor goes, as an offset into markdown: the first line to fill in. */
	cursor: number;
}

/** "|" marks the cursor; it is removed from the text. */
const SKELETONS: Record<BlockKind, (today: string) => string> = {
	'mtg-deck': () => 'view: images\nCommander\n|\n\nDeck\n',
	'mtg-combo': () => 'title: |\nkeyword:\nbattlefield:\n\nresult:\nhow:\nweak:',
	'mtg-hand': () => 'keep\n|\n\nwhy:',
	'mtg-sideboard': () => 'vs. |:\n// Out -> In — why',
	'mtg-changes': (today) => `${today}:\n|\n// Out -> In — why`,
	'mtg-shared': () => '|\n- [x] \n- [ ] ',
	'mtg-games': (today) => `// date: result vs opponents — how it won or lost\n${today}: win vs |`,
};

/**
 * The block for a command. With a selection, the selected lines become its content
 * (paste a decklist, select it, run "Insert decklist"); otherwise an empty block to fill in.
 */
export function blockText(kind: BlockKind, selection: string, today: string): BlockText {
	if (selection.trim()) return fenced(kind, selection.replace(/\s+$/, ''), false);
	return fenced(kind, SKELETONS[kind](today), true);
}

/** An mtg-card block for one card, written as a Moxfield line so the chosen edition is kept. */
export function cardBlockText(query: CardQuery): BlockText {
	return fenced('mtg-card', `${cardLine(query)}|`, true);
}

/** An mtg-shared block for one card, with two decks to name; the cursor on the first one. */
export function sharedBlockText(query: CardQuery): BlockText {
	return fenced('mtg-shared', `1 ${cardLine(query)}\n- [x] |\n- [ ] `, true);
}

function cardLine(query: CardQuery): string {
	const set = query.set ? ` (${query.set.toUpperCase()})${query.collectorNumber ? ` ${query.collectorNumber}` : ''}` : '';
	return `${query.name}${set}`;
}

/** Wraps content in a fence; with marked, the first "|" is where the cursor goes (else the end of content). */
function fenced(language: string, content: string, marked: boolean): BlockText {
	// A longer fence when the content has one of its own.
	const fence = /^\s*```/m.test(content) ? '````' : '```';
	const at = marked ? content.indexOf('|') : -1;
	const body = at >= 0 ? content.slice(0, at) + content.slice(at + 1) : content;
	const head = `${fence}${language}\n`;
	return { markdown: `${head}${body}\n${fence}`, cursor: head.length + (at >= 0 ? at : body.length) };
}

/** Symbols offered by "Insert symbol" besides the mana symbols: loyalty, level and Commander brackets. */
export const EXTRA_SYMBOLS: readonly (readonly [string, string])[] = [
	['[+1]', 'Loyalty: plus ability'],
	['[−1]', 'Loyalty: minus ability'],
	['[0]', 'Loyalty: zero ability'],
	['[+X]', 'Loyalty: plus X'],
	['[−X]', 'Loyalty: minus X'],
	['[LEVEL 1-4]', 'Level up band'],
	['[LEVEL 5+]', 'Level up: top band'],
	['[BRACKET 1]', 'Commander bracket 1 · Exhibition'],
	['[BRACKET 2]', 'Commander bracket 2 · Battlecruiser'],
	['[BRACKET 3]', 'Commander bracket 3 · Clash'],
	['[BRACKET 4]', 'Commander bracket 4 · High-Power'],
	['[BRACKET 5]', 'Commander bracket 5 · Unlimited'],
	['{creature}', 'Card type: creature (criatura)'],
	['{planeswalker}', 'Card type: planeswalker'],
	['{battle}', 'Card type: battle (batalha)'],
	['{instant}', 'Card type: instant (instantânea)'],
	['{sorcery}', 'Card type: sorcery (feitiço)'],
	['{artifact}', 'Card type: artifact (artefato)'],
	['{enchantment}', 'Card type: enchantment (encantamento)'],
	['{land}', 'Card type: land (terreno)'],
	['{kindred}', 'Card type: kindred (tribal)'],
	['{gc}', 'Game Changer'],
	['{fastmana}', 'Fast mana Game Changer'],
];
