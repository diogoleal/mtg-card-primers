/**
 * Where everything goes in a decklist image (Export image): pure, no DOM, so it can be tested.
 * Sizes are in pixels of the final image.
 */

export type ImageView = 'images' | 'grid' | 'text';

export interface ImageCard {
	name: string;
	quantity: number;
	manaCost: string;
	imageUrl?: string;
	finish?: string;
	/** Game Changer badges: "gc", plus "fast" for fast mana. */
	flags?: ('gc' | 'fast')[];
}

export interface ImageGroup {
	label: string;
	cards: ImageCard[];
	/** Commander or companion: drawn larger, above the rest. */
	featured?: string;
}

export type LayoutItem =
	| { kind: 'heading'; x: number; y: number; w: number; label: string; count: number }
	| { kind: 'card'; x: number; y: number; w: number; h: number; card: ImageCard }
	| { kind: 'row'; x: number; y: number; w: number; card: ImageCard; featured?: string };

export interface Layout {
	width: number;
	height: number;
	items: LayoutItem[];
}

/** Width of the image and the margin around everything. */
export const IMAGE_WIDTH = 1600;
export const MARGIN = 48;
/** A card's height for its width (Scryfall's 488 × 680). */
export const CARD_RATIO = 680 / 488;
/** In a stack, how much of each card shows under the next one: its name bar. */
export const STACK_STEP = 0.1355;
export const HEADING = 44;
export const TEXT_ROW = 34;

const GAP = 24;
const STACK_MIN = 200;
const GRID_MIN = 160;
const GRID_GAP = 14;
const TEXT_MIN = 300;
const TEXT_GAP = 40;
const FEATURED_WIDTH = 250;

export function cardCount(cards: ImageCard[]): number {
	return cards.reduce((n, c) => n + c.quantity, 0);
}

/** How many columns of at least min wide fit in width, and how wide each one is. */
export function columns(width: number, min: number, gap: number, most = Infinity): { count: number; size: number } {
	const count = Math.max(1, Math.min(most, Math.floor((width + gap) / (min + gap))));
	return { count, size: (width - gap * (count - 1)) / count };
}

/** The body of the image (the cards), from y = 0, for the given inner width. */
export function layoutDeck(groups: ImageGroup[], view: ImageView, width: number): Layout {
	if (view === 'text') return layoutText(groups, width);
	const items: LayoutItem[] = [];
	let y = 0;
	const featured = groups.filter((g) => g.featured && g.cards.length);
	if (featured.length) {
		let x = 0;
		for (const group of featured) {
			const w = group.cards.length * FEATURED_WIDTH + (group.cards.length - 1) * GAP;
			if (x > 0 && x + w > width) {
				x = 0;
				y = bottom(items) + GAP;
			}
			items.push({ kind: 'heading', x, y, w, label: group.label, count: cardCount(group.cards) });
			group.cards.forEach((card, i) => {
				items.push({ kind: 'card', x: x + i * (FEATURED_WIDTH + GAP), y: y + HEADING, w: FEATURED_WIDTH, h: FEATURED_WIDTH * CARD_RATIO, card });
			});
			x += w + GAP * 2;
		}
		y = bottom(items) + GAP * 1.5;
	}
	const rest = groups.filter((g) => !g.featured && g.cards.length);
	if (view === 'grid') {
		const { count, size } = columns(width, GRID_MIN, GRID_GAP);
		const h = size * CARD_RATIO;
		for (const group of rest) {
			items.push({ kind: 'heading', x: 0, y, w: width, label: group.label, count: cardCount(group.cards) });
			group.cards.forEach((card, i) => {
				const col = i % count;
				const row = Math.floor(i / count);
				items.push({ kind: 'card', x: col * (size + GRID_GAP), y: y + HEADING + row * (h + GRID_GAP), w: size, h, card });
			});
			y += HEADING + Math.ceil(group.cards.length / count) * (h + GRID_GAP) + GAP - GRID_GAP;
		}
		return { width, height: Math.max(y - GAP, 0), items };
	}

	// Stacks: each group is a column of overlapping cards; a group goes into the shortest column.
	const { count, size } = columns(width, STACK_MIN, GAP, rest.length || 1);
	const h = size * CARD_RATIO;
	const tops = Array.from({ length: count }, () => y);
	for (const group of rest) {
		const col = tops.indexOf(Math.min(...tops));
		const x = col * (size + GAP);
		const top = tops[col]!;
		items.push({ kind: 'heading', x, y: top, w: size, label: group.label, count: cardCount(group.cards) });
		group.cards.forEach((card, i) => {
			items.push({ kind: 'card', x, y: top + HEADING + i * size * STACK_STEP, w: size, h, card });
		});
		tops[col] = top + HEADING + (group.cards.length - 1) * size * STACK_STEP + h + GAP * 1.5;
	}
	return { width, height: Math.max(0, Math.max(...tops, y) - GAP * 1.5), items };
}

/** Text: groups in columns, in order, balanced by height like a newspaper (as in the note). */
function layoutText(groups: ImageGroup[], width: number): Layout {
	const shown = groups.filter((g) => g.cards.length);
	const { count, size } = columns(width, TEXT_MIN, TEXT_GAP, shown.length || 1);
	const heights = shown.map((g) => HEADING + g.cards.length * TEXT_ROW);
	const total = heights.reduce((a, b) => a + b, 0);
	const items: LayoutItem[] = [];
	const tops = Array.from({ length: count }, () => 0);
	let col = 0;
	let filled = 0;
	shown.forEach((group, i) => {
		const height = heights[i]!;
		// Next column once this group's middle would pass this column's share.
		if (col < count - 1 && filled > 0 && filled + height / 2 > (total * (col + 1)) / count) col++;
		const x = col * (size + TEXT_GAP);
		const top = tops[col]!;
		items.push({ kind: 'heading', x, y: top, w: size, label: group.label, count: cardCount(group.cards) });
		group.cards.forEach((card, r) => {
			items.push({ kind: 'row', x, y: top + HEADING + r * TEXT_ROW, w: size, card, ...(group.featured ? { featured: group.featured } : {}) });
		});
		tops[col] = top + height + GAP;
		filled += height;
	});
	return { width, height: Math.max(0, Math.max(...tops) - GAP), items };
}

function bottom(items: LayoutItem[]): number {
	return Math.max(0, ...items.map((i) => i.y + (i.kind === 'card' ? i.h : i.kind === 'row' ? TEXT_ROW : HEADING)));
}

/** "{2}{B}{G}" → ["{2}", "{B}", "{G}"] */
export function costSymbols(cost: string): string[] {
	return cost.match(/\{[^{}]+\}/g) ?? [];
}

/** A file name for the image from the deck's title: no characters that vaults or systems refuse. */
export function imageFileName(title: string): string {
	const clean = title
		.replace(/[\\/:*?"<>|#^[\]]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return `${clean || 'Decklist'}.png`;
}

/** The curve's bars: each height from 0 to 1, relative to the tallest. */
export function curveBars(curve: number[]): number[] {
	const max = Math.max(0, ...curve);
	return curve.map((n) => (max ? n / max : 0));
}
