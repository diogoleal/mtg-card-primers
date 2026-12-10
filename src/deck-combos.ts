/**
 * The combos of a deck: the mtg-combo blocks of the note a decklist is in, matched against its cards.
 * Pure module (no Obsidian imports) so it can be unit-tested with node:test.
 */
import { comboStyle, type Combo, type ComboCard, type Tone } from './combo.ts';
import { frontFaceName, type CardQuery } from './moxfield.ts';

/** One piece of a combo: any one of its options does the job. */
export interface DeckComboPiece {
	/** The options' card names, as Scryfall knows them when found. */
	names: string[];
	/** The option the deck has, if any. */
	inDeck?: string;
}

export interface DeckCombo {
	title: string;
	/** What the combo does: its keywords, or else its results. */
	labels: string[];
	icon: string;
	tone: Tone;
	pieces: DeckComboPiece[];
	/** Every piece is in the deck. */
	complete: boolean;
}

const FENCE = /^\s*(`{3,}|~{3,})\s*mtg-combo\b.*$/;

/** The text inside each mtg-combo block of a note, in order. */
export function comboBlocks(note: string): string[] {
	const blocks: string[] = [];
	const lines = note.replace(/\r/g, '').split('\n');
	for (let i = 0; i < lines.length; i++) {
		const open = FENCE.exec(lines[i]!);
		if (!open) continue;
		const fence = open[1]!;
		const body: string[] = [];
		for (i++; i < lines.length; i++) {
			const line = lines[i]!;
			const close = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1];
			if (close && close[0] === fence[0] && close.length >= fence.length) break;
			body.push(line);
		}
		blocks.push(body.join('\n'));
	}
	return blocks;
}

/** The card pieces of a combo, each with its options: cards in every zone and cards it targets (tokens left out). */
export function comboPieces(combo: Combo): CardQuery[][] {
	const pieces: CardQuery[][] = [];
	const add = (card: ComboCard) => {
		if (card.options.length) pieces.push(card.options);
		for (const target of card.targets) if (target.kind === 'card') add(target.card);
	};
	for (const zone of combo.zones) for (const row of zone.rows) for (const card of row) add(card);
	return pieces;
}

/** Same card for matching: front face, no accents, any case. */
export function cardKey(name: string): string {
	return frontFaceName(name)
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.trim();
}

/**
 * The note's combos that have at least one card in the deck.
 * `nameOf` gives a piece's name as Scryfall knows it ("anel solar" → "Sol Ring"), or the name as written.
 */
export function deckCombos(combos: Combo[], deckNames: string[], nameOf: (query: CardQuery) => string): DeckCombo[] {
	const deck = new Map(deckNames.map((n) => [cardKey(n), n]));
	const out: DeckCombo[] = [];
	for (const combo of combos) {
		const pieces = dedupe(comboPieces(combo).map((options) => options.map(nameOf))).map((names): DeckComboPiece => {
			const owned = names.map((n) => deck.get(cardKey(n))).find((n) => n !== undefined);
			return owned ? { names, inDeck: owned } : { names };
		});
		if (!pieces.some((p) => p.inDeck)) continue;
		const labels = combo.keywords.length ? combo.keywords : combo.results;
		const style = labels[0] ? comboStyle(labels[0]) : { icon: 'infinity', tone: 'other' as Tone };
		out.push({
			title: combo.title || pieces.map((p) => p.inDeck ?? p.names[0]).join(' + '),
			labels,
			...style,
			pieces,
			complete: pieces.every((p) => p.inDeck),
		});
	}
	return out;
}

/** The deck's cards that belong to a combo, by card key, with the combos they are in. */
export function comboCards(combos: DeckCombo[]): Map<string, DeckCombo[]> {
	const cards = new Map<string, DeckCombo[]>();
	for (const combo of combos) {
		for (const piece of combo.pieces) {
			if (!piece.inDeck) continue;
			const key = cardKey(piece.inDeck);
			const list = cards.get(key) ?? [];
			if (!list.includes(combo)) list.push(combo);
			cards.set(key, list);
		}
	}
	return cards;
}

/** A card written twice in a combo (in two zones, or as a target) is one piece. */
function dedupe(pieces: string[][]): string[][] {
	const seen = new Set<string>();
	return pieces.filter((names) => {
		const key = names.map(cardKey).sort().join('|');
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
