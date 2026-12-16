import assert from 'node:assert/strict';
import test from 'node:test';
import {
	CARD_RATIO,
	columns,
	costSymbols,
	curveBars,
	imageFileName,
	layoutDeck,
	type ImageGroup,
	type LayoutItem,
} from '../src/deck-image-layout.ts';

const card = (name: string, quantity = 1) => ({ name, quantity, manaCost: '{1}{B}' });
const group = (label: string, n: number, featured?: string): ImageGroup => ({
	label,
	cards: Array.from({ length: n }, (_, i) => card(`${label} ${i}`)),
	...(featured ? { featured } : {}),
});
const cards = (items: LayoutItem[]) => items.filter((i) => i.kind === 'card');
const inside = (items: LayoutItem[], width: number) => items.every((i) => i.x >= 0 && i.x + i.w <= width + 0.001);

test('columns fit the width', () => {
	assert.deepEqual(columns(1504, 200, 24), { count: 6, size: (1504 - 5 * 24) / 6 });
	assert.equal(columns(100, 200, 24).count, 1);
	assert.equal(columns(1504, 200, 24, 3).count, 3);
});

test('stacks: the commander first, then each group in the shortest column', () => {
	const groups = [group('Commander', 1, 'Commander'), group('Creatures', 20), group('Lands', 30), group('Artifacts', 5)];
	const layout = layoutDeck(groups, 'images', 1504);
	assert.ok(inside(layout.items, 1504));
	assert.equal(cards(layout.items).length, 56);
	const commander = cards(layout.items)[0]!;
	assert.equal(commander.card.name, 'Commander 0');
	const headings = layout.items.filter((i) => i.kind === 'heading');
	// Three groups, three columns side by side, below the commander.
	assert.deepEqual(new Set(headings.slice(1).map((h) => h.y)).size, 1);
	assert.ok(headings[1]!.y > commander.y + commander.h);
	const last = cards(layout.items).at(-1)!;
	assert.ok(layout.height >= last.y + last.h - 0.001);
});

test('grid: rows of whole cards', () => {
	const layout = layoutDeck([group('Creatures', 20)], 'grid', 1504);
	const all = cards(layout.items);
	assert.ok(inside(layout.items, 1504));
	const perRow = all.filter((c) => c.y === all[0]!.y).length;
	assert.equal(perRow, columns(1504, 160, 14).count);
	assert.ok(Math.abs(all[0]!.h - all[0]!.w * CARD_RATIO) < 0.001);
	assert.ok(layout.height >= all.at(-1)!.y + all.at(-1)!.h - 0.001);
});

test('text: groups in balanced columns, in order', () => {
	const groups = [group('Commander', 1, 'Commander'), group('Creatures', 30), group('Instants', 10), group('Sorceries', 10), group('Lands', 35)];
	const layout = layoutDeck(groups, 'text', 1504);
	assert.ok(inside(layout.items, 1504));
	const headings = layout.items.filter((i) => i.kind === 'heading');
	assert.deepEqual(headings.map((h) => h.label), ['Commander', 'Creatures', 'Instants', 'Sorceries', 'Lands']);
	// Order kept: a group is never in a column left of the one before it.
	for (let i = 1; i < headings.length; i++) assert.ok(headings[i]!.x >= headings[i - 1]!.x);
	assert.ok(new Set(headings.map((h) => h.x)).size > 1);
	const rows = layout.items.filter((i) => i.kind === 'row');
	assert.equal(rows.length, 86);
	assert.equal(rows[0]!.kind === 'row' && rows[0]!.featured, 'Commander');
});

test('empty groups are left out', () => {
	assert.equal(layoutDeck([group('Creatures', 0)], 'images', 1504).items.length, 0);
	assert.equal(layoutDeck([group('Creatures', 0)], 'text', 1504).height, 0);
});

test('helpers', () => {
	assert.deepEqual(costSymbols('{2}{B/G}{G}'), ['{2}', '{B/G}', '{G}']);
	assert.deepEqual(costSymbols(''), []);
	assert.deepEqual(curveBars([0, 2, 4, 1]), [0, 0.5, 1, 0.25]);
	assert.deepEqual(curveBars([0, 0]), [0, 0]);
	assert.equal(imageFileName('Grist: Hunger/Tide #1'), 'Grist Hunger Tide 1.png');
	assert.equal(imageFileName('  '), 'Decklist.png');
});
