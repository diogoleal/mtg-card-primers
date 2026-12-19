/**
 * Game Changers and fast mana, for the Commander brackets (December 14, 2026 update).
 * Whether a card is a Game Changer comes from Scryfall (the card's game_changer field), which
 * follows the official list. Fast mana is the update's "Permanent Fast Mana" list, which Scryfall
 * doesn't mark: all of them are Game Changers. Sol Ring is left out on purpose (allowed everywhere).
 * Pure module (no Obsidian imports) so it can be unit-tested with node:test.
 */

export const FAST_MANA: readonly string[] = [
	'Ancient Tomb',
	'Chrome Mox',
	"Gaea's Cradle",
	'Gemstone Caverns',
	'Grim Monolith',
	"Lion's Eye Diamond",
	'Mana Vault',
	"Mishra's Workshop",
	'Mox Amber',
	'Mox Diamond',
	'Mox Opal',
	"Serra's Sanctum",
];

const FAST = new Set(FAST_MANA.map((n) => n.toLowerCase()));

/** True for the fast mana Game Changers ("Mana Vault"; the front face of a double-faced card counts). */
export function isFastMana(name: string): boolean {
	return FAST.has((name.split(' // ')[0] ?? '').trim().toLowerCase());
}

export interface GameChangerSummary {
	/** Game Changers in the deck, one entry per card, A–Z. */
	gameChangers: string[];
	/** The ones that are fast mana. */
	fastMana: string[];
	/** Lowest bracket these allow: 1 (none), 3 (up to 3, no fast mana), 4 (up to 6, up to 3 fast mana) or 5. */
	minBracket: 1 | 3 | 4 | 5;
}

export function summarizeGameChangers(cards: { name: string; gameChanger: boolean }[]): GameChangerSummary {
	const gameChangers = [...new Set(cards.filter((c) => c.gameChanger).map((c) => c.name))].sort((a, b) => a.localeCompare(b));
	const fastMana = gameChangers.filter(isFastMana);
	const gc = gameChangers.length;
	const fast = fastMana.length;
	const minBracket = gc === 0 ? 1 : gc <= 3 && fast === 0 ? 3 : gc <= 6 && fast <= 3 ? 4 : 5;
	return { gameChangers, fastMana, minBracket };
}

/** Why the Game Changers put the deck in that bracket, for a tooltip. */
export function bracketReason(s: GameChangerSummary): string {
	const gc = s.gameChangers.length;
	const fast = s.fastMana.length;
	if (gc === 0) return 'No Game Changers: fits any bracket.';
	const count = `${gc} Game Changer${gc === 1 ? '' : 's'}${fast ? `, ${fast} of them fast mana` : ''}`;
	if (s.minBracket === 3) return `${count}: bracket 3 and up (brackets 1–2 allow none).`;
	if (s.minBracket === 4) {
		const why = gc > 3 ? 'bracket 3 allows up to 3' : 'bracket 3 allows no fast mana';
		return `${count}: bracket 4 and up (${why}).`;
	}
	const why = gc > 6 ? 'bracket 4 allows up to 6' : 'bracket 4 allows up to 3 fast mana';
	return `${count}: bracket 5 (${why}).`;
}
