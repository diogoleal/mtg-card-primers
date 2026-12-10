/**
 * Sample hand for the mtg-deck block: shuffle the deck, draw 7, London mulligan, draw a card a turn.
 * Pure module (no Obsidian imports) so it can be unit-tested with node:test.
 */

export const HAND_SIZE = 7;

/** A random number in [0, 1), like Math.random; tests pass a seeded one. */
export type Random = () => number;

export interface Playtest<T> {
	/** Top of the library first. */
	library: T[];
	hand: T[];
	/** 0 for the first hand, 1 after the first mulligan… */
	mulligans: number;
	/** Cards still to put on the bottom of the library before keeping (London mulligan). */
	toBottom: number;
	/** Indexes in the hand picked to go to the bottom. */
	bottom: number[];
	/** 1 for the opening hand, one more for each card drawn. */
	turn: number;
	/** Index in the hand of the card drawn last, if any. */
	drawn?: number;
}

/** Fisher–Yates: every order is equally likely. Returns a new array. */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j]!, out[i]!];
	}
	return out;
}

/** The library: one entry per copy ("8 Forest" is eight cards). */
export function libraryOf<T>(cards: readonly { quantity: number; card: T }[]): T[] {
	return cards.flatMap((c) => Array.from({ length: Math.max(0, c.quantity) }, () => c.card));
}

/** A new game: the deck shuffled and 7 cards drawn. */
export function newHand<T>(deck: readonly T[], random: Random = Math.random): Playtest<T> {
	const library = shuffle(deck, random);
	const hand = library.splice(0, HAND_SIZE);
	return { library, hand, mulligans: 0, toBottom: 0, bottom: [], turn: 1 };
}

/** London mulligan: the hand goes back, the deck is shuffled, 7 new cards, then one more card to the bottom per mulligan. */
export function mulligan<T>(game: Playtest<T>, random: Random = Math.random): Playtest<T> {
	const next = newHand([...game.hand, ...game.library], random);
	const mulligans = game.mulligans + 1;
	return { ...next, mulligans, toBottom: Math.min(mulligans, next.hand.length) };
}

/** Picks or unpicks a card of the hand to go to the bottom; at most as many as the mulligan asks. */
export function toggleBottom<T>(game: Playtest<T>, index: number): Playtest<T> {
	if (!game.toBottom || index < 0 || index >= game.hand.length) return game;
	if (game.bottom.includes(index)) return { ...game, bottom: game.bottom.filter((i) => i !== index) };
	if (game.bottom.length >= game.toBottom) return game;
	return { ...game, bottom: [...game.bottom, index] };
}

/** Keeps the hand: the picked cards go to the bottom of the library, in the order they were picked. */
export function keep<T>(game: Playtest<T>): Playtest<T> {
	if (game.bottom.length !== game.toBottom) return game;
	const hand = game.hand.filter((_, i) => !game.bottom.includes(i));
	const library = [...game.library, ...game.bottom.map((i) => game.hand[i]!)];
	return { ...game, hand, library, toBottom: 0, bottom: [] };
}

/** Next turn: the top card of the library goes to the hand. Not while cards still have to go to the bottom. */
export function draw<T>(game: Playtest<T>): Playtest<T> {
	if (game.toBottom || !game.library.length) return game;
	const [top, ...library] = game.library;
	return { ...game, library, hand: [...game.hand, top!], turn: game.turn + 1, drawn: game.hand.length };
}
