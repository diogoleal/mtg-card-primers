/**
 * Combos from Commander Spellbook (https://commanderspellbook.com): reading its answers,
 * writing a combo as an mtg-combo block and placing it in a note.
 * Pure module (no Obsidian imports) so it can be unit-tested with node:test.
 */
import { parseCombo } from './combo.ts';
import { cardKey, comboBlocks, comboPieces } from './deck-combos.ts';
import { frontFaceName } from './moxfield.ts';

/** Where a piece starts, and in what state ("exiled by Fiend Hunter"). */
interface SpellbookPiece {
	zoneLocations: string[];
	battlefieldCardState: string;
	exileCardState: string;
	graveyardCardState: string;
	libraryCardState: string;
	mustBeCommander: boolean;
	quantity: number;
}

/** A combo as the API sends it (the fields the plugin uses). */
export interface SpellbookVariant {
	id: string;
	uses: (SpellbookPiece & { card: { name: string } })[];
	/** Pieces that are a kind of card, not one card: "Creature with Undying". */
	requires: (SpellbookPiece & { template: { name: string } })[];
	/** status: S stands on its own, C depends on the context, H helps other combos. */
	produces: { feature: { name: string; status: string }; quantity: number }[];
	manaNeeded: string;
	easyPrerequisites: string;
	notablePrerequisites: string;
	description: string;
	notes: string;
	popularity: number | null;
}

export interface SpellbookEstimate {
	bracketTag: string;
	cards: { card: { name: string }; banned: boolean; gameChanger: boolean; massLandDenial: boolean; extraTurn: boolean }[];
	combos: { combo: SpellbookVariant; relevant: boolean; arguablyTwoCard: boolean }[];
}

/** A deck's card, with its full name ("Fire // Ice"): the API skips a card it only gets the front face of. */
export interface SpellbookDeckCard {
	name: string;
	quantity: number;
	commander: boolean;
}

export interface BracketHint {
	/** "3–4+", or null when the deck has banned cards. */
	range: string | null;
	meaning: string;
	/** What weighs on it: game changers, two-card combos, extra turns, mass land denial. */
	reasons: string[];
}

/** Commander Spellbook's tags, as the brackets its site shows for them. */
const BRACKETS: Record<string, [string | null, string]> = {
	E: ['1+', 'fits any bracket'],
	C: ['2+', 'fits bracket 2 and up'],
	O: ['2–3+', 'probably 2 or 3, hard to classify'],
	P: ['3+', 'fits bracket 3 and up'],
	S: ['3–4+', 'probably 3 or 4, hard to classify'],
	R: ['4+', 'fits bracket 4 and up'],
	B: [null, 'has cards that are banned in Commander'],
};

const TWO_CARD_COMBO = 'has a two-card combo, so bracket 4 and up';

const ZONES: Record<string, string> = { B: 'battlefield', H: 'hand', G: 'graveyard', C: 'command zone', E: 'exile', L: 'library' };
const ZONE_ORDER = ['command zone', 'battlefield', 'hand', 'graveyard', 'exile', 'library'];

/** The API's request body for a deck. */
export function deckRequest(cards: SpellbookDeckCard[]) {
	const list = (commander: boolean) =>
		cards.filter((c) => c.commander === commander).map((c) => ({ card: c.name, quantity: c.quantity }));
	return { commanders: list(true), main: list(false) };
}

/** Most played first. */
export function byPopularity(variants: SpellbookVariant[]): SpellbookVariant[] {
	return [...variants].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
}

export function bracketHint(estimate: SpellbookEstimate): BracketHint {
	const [range, meaning] = BRACKETS[estimate.bracketTag] ?? [null, 'could not be estimated'];
	const reasons: string[] = [];
	const cards = (key: 'banned' | 'gameChanger' | 'extraTurn' | 'massLandDenial', one: string, many: string) => {
		const names = estimate.cards.filter((c) => c[key]).map((c) => frontFaceName(c.card.name));
		if (names.length) reasons.push(`${names.length} ${names.length === 1 ? one : many}: ${names.join(', ')}`);
	};
	cards('banned', 'banned card', 'banned cards');
	cards('gameChanger', 'game changer', 'game changers');
	const pairs = estimate.combos.filter((c) => c.arguablyTwoCard && c.relevant).map((c) => variantTitle(c.combo));
	if (pairs.length) reasons.push(`${pairs.length} two-card ${pairs.length === 1 ? 'combo' : 'combos'}: ${pairs.join(', ')}`);
	cards('extraTurn', 'extra turn card', 'extra turn cards');
	cards('massLandDenial', 'mass land denial card', 'mass land denial cards');
	// Since the December 14, 2026 update, brackets 1 to 3 allow no two-card combos at all.
	if (range && pairs.length && Number(range[0]) < 4) return { range: '4+', meaning: TWO_CARD_COMBO, reasons };
	return { range, meaning, reasons };
}

/** "Exquisite Blood + Sanguine Bond" */
export function variantTitle(variant: SpellbookVariant): string {
	return variant.uses.map((u) => frontFaceName(u.card.name)).join(' + ');
}

/** What the combo does: the results that matter by themselves, and the others. */
export function variantResults(variant: SpellbookVariant): { main: string[]; other: string[] } {
	const main: string[] = [];
	const other: string[] = [];
	for (const { feature } of variant.produces) (feature.status === 'S' ? main : other).push(resultText(feature.name));
	return { main, other };
}

export function variantUrl(variant: SpellbookVariant): string {
	return `https://commanderspellbook.com/combo/${encodeURIComponent(variant.id)}/`;
}

/** The lines of a multi-line field. */
export function textLines(text: string): string[] {
	return text
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);
}

/** What has to be true before the combo starts, one item per line. */
export function variantPrerequisites(variant: SpellbookVariant): string[] {
	const out = variant.requires.map(
		(r) => `You also need: ${r.quantity > 1 ? `${r.quantity}× ` : ''}${r.template.name}${zoneNote(r.zoneLocations)}.`,
	);
	for (const use of variant.uses) {
		const name = frontFaceName(use.card.name);
		const states = [use.battlefieldCardState, use.graveyardCardState, use.exileCardState, use.libraryCardState].filter(Boolean);
		if (states.length) out.push(`${name}: ${states.join(', ')}.`);
		if (use.zoneLocations.length > 1) out.push(`${name} can start in any of these zones: ${zones(use.zoneLocations).join(', ')}.`);
	}
	out.push(...textLines(variant.easyPrerequisites), ...textLines(variant.notablePrerequisites));
	if (variant.manaNeeded) out.push(`Mana available: ${variant.manaNeeded}.`);
	return out;
}

/** The combo as an mtg-combo block: pieces in their zones, results, and the prerequisites and steps under "how:". */
export function variantBlock(variant: SpellbookVariant): string {
	const { main, other } = variantResults(variant);
	const lines = ['```mtg-combo', `title: ${variantTitle(variant)}`];
	if (main.length) lines.push(`keyword: ${main.join(', ')}`);

	const byZone = new Map<string, string[]>();
	for (const use of variant.uses) {
		const zone = startZone(use);
		byZone.set(zone, [...(byZone.get(zone) ?? []), pieceText(use.card.name, use.quantity)]);
	}
	for (const zone of ZONE_ORDER) {
		const pieces = byZone.get(zone);
		if (pieces) lines.push(`${zone}:`, pieces.join(' + '));
	}
	if (other.length) lines.push(`result: ${other.join(', ')}`);

	const prerequisites = variantPrerequisites(variant);
	const steps = textLines(variant.description);
	const how: string[] = [];
	if (prerequisites.length) how.push('Before you start:', '', ...prerequisites.map((p) => `- ${p}`), '');
	how.push(...steps.map((s, i) => `${i + 1}. ${s}`));
	for (const note of textLines(variant.notes)) how.push('', note);
	how.push('', `Source: [Commander Spellbook](${variantUrl(variant)})`);
	lines.push('how:', linkFirst(how.join('\n'), variant.uses.map((u) => frontFaceName(u.card.name))), '```');
	return lines.join('\n');
}

/**
 * The note with the block added where its combos are: after the last mtg-combo block, or else under a "Combos"
 * heading, after the decklist, or at the end.
 */
export function addComboBlock(note: string, block: string): string {
	const lines = note.split('\n');
	let combo = -1;
	let deck = -1;
	let heading = -1;
	for (let i = 0; i < lines.length; i++) {
		const open = /^\s*(`{3,}|~{3,})\s*(\S*)/.exec(lines[i]!);
		if (!open) {
			if (heading < 0 && /^#{1,6}\s+combos?\s*$/i.test(lines[i]!)) heading = i;
			continue;
		}
		const fence = open[1]!;
		let end = i + 1;
		while (end < lines.length) {
			const close = /^\s*(`{3,}|~{3,})\s*$/.exec(lines[end]!)?.[1];
			if (close && close[0] === fence[0] && close.length >= fence.length) break;
			end++;
		}
		if (end >= lines.length) break; // never closed: the rest of the note is the block
		if (open[2] === 'mtg-combo') combo = end;
		else if (open[2] === 'mtg-deck' && deck < 0) deck = end;
		i = end;
	}
	const after = [combo, heading, deck].find((at) => at >= 0);
	if (after === undefined) return `${note.trimEnd()}${note.trim() ? '\n\n' : ''}${block}\n`;
	const before = lines.slice(0, after + 1).join('\n');
	const rest = lines.slice(after + 1).join('\n').replace(/^(?:[ \t]*\r?\n)+/, '');
	return `${before}\n\n${block}\n${rest.trim() ? `\n${rest}` : ''}`;
}

/** Tells whether the note already has a combo: added from here before, or written with the same pieces. */
export function noteHasCombo(note: string): (variant: SpellbookVariant) => boolean {
	const blocks = comboBlocks(note).map((source) => ({
		source,
		cards: new Set(
			comboPieces(parseCombo(source))
				.flat()
				.map((q) => cardKey(q.name)),
		),
	}));
	return (variant) =>
		blocks.some(
			({ source, cards }) =>
				source.includes(variantUrl(variant)) ||
				(variant.uses.length > 0 && variant.uses.every((u) => cards.has(cardKey(u.card.name)))),
		);
}

function zones(locations: string[]): string[] {
	return locations.map((z) => ZONES[z]).filter((z): z is string => !!z);
}

function zoneNote(locations: string[]): string {
	const names = zones(locations);
	return names.length ? ` (${names.join(' or ')})` : '';
}

function startZone(use: SpellbookPiece): string {
	if (use.mustBeCommander && use.zoneLocations.includes('C')) return 'command zone';
	const names = zones(use.zoneLocations);
	return names.includes('battlefield') ? 'battlefield' : (names[0] ?? 'battlefield');
}

/** A card for a zone line; as a link when its name has something the block would read as an operator. */
function pieceText(name: string, quantity: number): string {
	const front = frontFaceName(name);
	const plain = /^\p{L}[\p{L}',.\- ]*$/u.test(front) && !/\s(?:or|ou|-\S*)\s/i.test(front);
	return `${quantity > 1 ? `${quantity} ` : ''}${plain ? front : `[[${front}]]`}`;
}

/** "Infinite mana" → "infinite mana"; commas would split it in two in the block's list. */
function resultText(name: string): string {
	const text = name.replace(/,\s*and\s+/g, ' and ').replace(/\s*[,;]\s*/g, ' and ');
	return /^[A-Z][a-z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;
}

/** Links the first mention of each card. */
function linkFirst(text: string, names: string[]): string {
	const pending = new Set(names);
	const sorted = [...pending].sort((a, b) => b.length - a.length);
	if (!sorted.length) return text;
	const pattern = new RegExp(sorted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
	return text.replace(pattern, (name) => (pending.delete(name) ? `[[${name}]]` : name));
}
