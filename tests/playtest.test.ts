import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draw, HAND_SIZE, keep, libraryOf, mulligan, newHand, shuffle, toggleBottom } from '../src/playtest.ts';

/** Deterministic random numbers (mulberry32). */
function seeded(seed: number): () => number {
	return () => {
		seed |= 0;
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const deck = Array.from({ length: 99 }, (_, i) => `card ${i}`);
const sorted = (cards: string[]) => [...cards].sort();

test('shuffle keeps every card and does not change the input', () => {
	const input = [...deck];
	const out = shuffle(input, seeded(1));
	assert.deepEqual(input, deck);
	assert.deepEqual(sorted(out), sorted(deck));
	assert.notDeepEqual(out, deck);
});

test('shuffle is uniform enough: each card lands first about as often', () => {
	const counts = [0, 0, 0, 0];
	const random = seeded(7);
	for (let i = 0; i < 8000; i++) counts[['a', 'b', 'c', 'd'].indexOf(shuffle(['a', 'b', 'c', 'd'], random)[0]!)]!++;
	for (const n of counts) assert.ok(n > 1800 && n < 2200, `${counts}`);
});

test('libraryOf has one entry per copy', () => {
	assert.deepEqual(libraryOf([{ quantity: 2, card: 'Forest' }, { quantity: 1, card: 'Sol Ring' }]), ['Forest', 'Forest', 'Sol Ring']);
});

test('newHand draws 7 from the shuffled deck', () => {
	const game = newHand(deck, seeded(2));
	assert.equal(game.hand.length, HAND_SIZE);
	assert.equal(game.library.length, 92);
	assert.deepEqual(sorted([...game.hand, ...game.library]), sorted(deck));
	assert.equal(game.turn, 1);
	assert.equal(game.mulligans, 0);
	assert.equal(game.toBottom, 0);
});

test('London mulligan: 7 new cards, then one more to the bottom per mulligan', () => {
	const random = seeded(3);
	let game = mulligan(newHand(deck, random), random);
	assert.equal(game.hand.length, 7);
	assert.equal(game.mulligans, 1);
	assert.equal(game.toBottom, 1);
	assert.deepEqual(sorted([...game.hand, ...game.library]), sorted(deck));
	game = mulligan(game, random);
	assert.equal(game.mulligans, 2);
	assert.equal(game.toBottom, 2);
});

test('picking the cards for the bottom, then keeping', () => {
	const random = seeded(4);
	let game = mulligan(mulligan(newHand(deck, random), random), random);
	const [first, , third] = game.hand;
	assert.equal(keep(game), game, 'cannot keep before picking');
	game = toggleBottom(game, 0);
	game = toggleBottom(game, 2);
	assert.equal(toggleBottom(game, 4), game, 'no more than the mulligan asks');
	assert.deepEqual(toggleBottom(game, 0).bottom, [2], 'a picked card can be unpicked');
	game = keep(game);
	assert.equal(game.hand.length, 5);
	assert.equal(game.toBottom, 0);
	assert.deepEqual(game.library.slice(-2), [first, third]);
	assert.equal(game.library.length, 94);
});

test('draw: the top card goes to the hand and the turn moves on', () => {
	let game = newHand(deck, seeded(5));
	const top = game.library[0];
	game = draw(game);
	assert.equal(game.hand.length, 8);
	assert.equal(game.hand[game.drawn!], top);
	assert.equal(game.turn, 2);
	assert.equal(game.library.length, 91);
});

test('no draw while cards still have to go to the bottom, nor from an empty library', () => {
	const random = seeded(6);
	const pending = mulligan(newHand(deck, random), random);
	assert.equal(draw(pending), pending);
	const empty = newHand(deck.slice(0, 7), random);
	assert.equal(draw(empty), empty);
});

test('toggleBottom does nothing outside a mulligan', () => {
	const game = newHand(deck, seeded(8));
	assert.equal(toggleBottom(game, 0), game);
});
