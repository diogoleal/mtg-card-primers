/**
 * Draws a decklist as a PNG (Export image) on a canvas, from the deck's data rather than from the note's HTML:
 * a fixed width, the same result on desktop and mobile, and card images downloaded with requestUrl
 * (drawing them from <img> tags would taint the canvas).
 */
import { MANA_SYMBOLS, SYMBOL_BASE_URL } from './mana-symbols';
import { CARD_TYPES, GLYPH_HEIGHT, GLYPH_TOP, typeOfGroup, type TypeGlyph } from './card-types';
import {
	costSymbols,
	curveBars,
	HEADING,
	IMAGE_WIDTH,
	layoutDeck,
	MARGIN,
	TEXT_ROW,
	type ImageGroup,
	type ImageView,
	type LayoutItem,
} from './deck-image-layout';

export interface DeckImageData {
	title: string;
	/** Colour identity: "W", "U"… */
	colors: string[];
	count: number;
	/** "2 Game Changers · bracket 3+", after the card count. */
	gameChangers?: string;
	/** The commanders' art (Scryfall art_crop). */
	arts: string[];
	groups: ImageGroup[];
	/** Cards per mana value 0…7+. */
	curve: number[];
}

export type ImageTheme = 'dark' | 'light';

interface Palette {
	background: string;
	panel: string;
	text: string;
	muted: string;
	line: string;
	accent: string;
	onAccent: string;
}

const PALETTES: Record<ImageTheme, Omit<Palette, 'accent' | 'onAccent'>> = {
	dark: { background: '#1e1e1e', panel: '#2a2a2a', text: '#dcddde', muted: '#9a9a9a', line: '#3a3a3a' },
	light: { background: '#ffffff', panel: '#f2f2f2', text: '#222222', muted: '#6b6b6b', line: '#dddddd' },
};

const CURVE_LABELS = ['0', '1', '2', '3', '4', '5', '6', '7+'];

/** Downloads, kept while the export window is open; close() frees the decoded images. */
export class ImageCache {
	private readonly images = new Map<string, Promise<ImageBitmap | null>>();
	private readonly symbols = new Map<string, Promise<HTMLImageElement | null>>();

	constructor(
		private readonly doc: Document,
		private readonly bytes: (url: string) => Promise<ArrayBuffer>,
		private readonly svg: (url: string) => Promise<string>,
	) {}

	image(url: string | undefined): Promise<ImageBitmap | null> {
		if (!url) return Promise.resolve(null);
		let found = this.images.get(url);
		if (!found) {
			const win = this.doc.defaultView ?? window;
			found = this.bytes(url)
				.then((data) => win.createImageBitmap(new Blob([data])))
				.catch(() => null);
			this.images.set(url, found);
		}
		return found;
	}

	symbol(symbol: string): Promise<HTMLImageElement | null> {
		const entry = MANA_SYMBOLS[symbol];
		if (!entry) return Promise.resolve(null);
		let found = this.symbols.get(symbol);
		if (!found) {
			found = this.svg(SYMBOL_BASE_URL + entry[0])
				.then(async (text) => {
					const img = createEl('img');
					img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
					await img.decode();
					return img;
				})
				.catch(() => null);
			this.symbols.set(symbol, found);
		}
		return found;
	}

	/** Downloads at most `limit` at a time. */
	async preload(urls: (string | undefined)[], limit = 8): Promise<void> {
		const queue = [...new Set(urls.filter((u): u is string => !!u))];
		const worker = async () => {
			for (let url = queue.shift(); url; url = queue.shift()) await this.image(url);
		};
		await Promise.all(Array.from({ length: limit }, worker));
	}

	close(): void {
		for (const p of this.images.values()) void p.then((b) => b?.close());
		this.images.clear();
		this.symbols.clear();
	}
}

/** The whole image: header (art, title, colours, count), the cards in the chosen view, the mana curve. */
export async function drawDeckImage(
	doc: Document,
	data: DeckImageData,
	view: ImageView,
	theme: ImageTheme,
	cache: ImageCache,
): Promise<HTMLCanvasElement> {
	const style = getComputedStyle(doc.body);
	const font = style.getPropertyValue('--font-interface').trim() || 'sans-serif';
	const palette: Palette = {
		...PALETTES[theme],
		accent: style.getPropertyValue('--interactive-accent').trim() || '#7c5cff',
		onAccent: '#ffffff',
	};
	const inner = IMAGE_WIDTH - MARGIN * 2;
	const body = layoutDeck(data.groups, view, inner);

	const cards = body.items.filter((i): i is Extract<LayoutItem, { kind: 'card' }> => i.kind === 'card');
	const symbols = new Set([
		...data.colors.map((c) => `{${c}}`),
		...body.items.flatMap((i) => (i.kind === 'row' ? costSymbols(i.card.manaCost) : [])),
	]);
	await Promise.all([
		cache.preload([...data.arts, ...cards.map((c) => c.card.imageUrl)]),
		...[...symbols].map((s) => cache.symbol(s)),
	]);

	const HEADER = 168;
	const CURVE = 200;
	const bodyTop = MARGIN + HEADER + 40;
	const curveTop = bodyTop + body.height + 56;
	const height = Math.ceil(curveTop + (data.curve.some((n) => n) ? CURVE : 0) + MARGIN);

	const canvas = createEl('canvas');
	canvas.width = IMAGE_WIDTH;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('This device cannot draw images.');
	ctx.fillStyle = palette.background;
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.textBaseline = 'middle';

	await drawHeader(ctx, data, palette, font, cache, HEADER);
	ctx.strokeStyle = palette.line;
	ctx.lineWidth = 2;
	line(ctx, MARGIN, MARGIN + HEADER + 20, IMAGE_WIDTH - MARGIN, MARGIN + HEADER + 20);

	ctx.save();
	ctx.translate(MARGIN, bodyTop);
	for (const item of body.items) {
		if (item.kind === 'heading') drawHeading(ctx, item, palette, font);
		else if (item.kind === 'card') drawCard(ctx, item, await cache.image(item.card.imageUrl), palette, font, view === 'images');
		else await drawRow(ctx, item, palette, font, cache);
	}
	ctx.restore();

	if (data.curve.some((n) => n)) drawCurve(ctx, data.curve, MARGIN, curveTop, palette, font);
	return canvas;
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be made.'))), 'image/png');
	});
}

async function drawHeader(
	ctx: CanvasRenderingContext2D,
	data: DeckImageData,
	palette: Palette,
	font: string,
	cache: ImageCache,
	height: number,
): Promise<void> {
	let x = MARGIN;
	for (const url of data.arts) {
		const art = await cache.image(url);
		if (!art) continue;
		const w = Math.round((height * art.width) / art.height);
		ctx.save();
		roundRect(ctx, x, MARGIN, w, height, 14);
		ctx.clip();
		ctx.drawImage(art, x, MARGIN, w, height);
		ctx.restore();
		x += w + 16;
	}
	if (x > MARGIN) x += 16;
	ctx.fillStyle = palette.text;
	ctx.font = `700 52px ${font}`;
	ctx.fillText(ellipsize(ctx, data.title, IMAGE_WIDTH - MARGIN - x), x, MARGIN + height / 2 - 30);
	let px = x;
	const py = MARGIN + height / 2 + 36;
	for (const c of data.colors) {
		const img = await cache.symbol(`{${c}}`);
		if (img) ctx.drawImage(img, px, py - 18, 36, 36);
		else {
			ctx.font = `600 28px ${font}`;
			ctx.fillText(c, px, py);
		}
		px += 42;
	}
	if (data.colors.length) px += 12;
	ctx.fillStyle = palette.muted;
	ctx.font = `500 30px ${font}`;
	const cardsText = `${data.count} cards`;
	ctx.fillText(cardsText, px, py);
	if (data.gameChangers) {
		px += ctx.measureText(cardsText).width + 28;
		px += drawFlags(ctx, ['gc'], px, py, 34, font, 'left') + 10;
		ctx.fillStyle = palette.muted;
		ctx.font = `500 30px ${font}`;
		ctx.fillText(data.gameChangers, px, py);
	}
}

const FLAG_STYLE = { gc: { text: 'GC', color: '#b45309' }, fast: { text: 'FAST', color: '#b91c1c' } };

/** Game Changer badges, height h, centred on y, from x to the right (or ending at x). Returns their width. */
function drawFlags(
	ctx: CanvasRenderingContext2D,
	flags: ('gc' | 'fast')[],
	x: number,
	y: number,
	h: number,
	font: string,
	from: 'left' | 'right',
): number {
	ctx.font = `700 ${Math.round(h * 0.6)}px ${font}`;
	const widths = flags.map((f) => ctx.measureText(FLAG_STYLE[f].text).width + h * 0.6);
	const gap = h * 0.15;
	const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, flags.length - 1);
	let bx = from === 'left' ? x : x - total;
	flags.forEach((f, i) => {
		const bw = widths[i]!;
		roundRect(ctx, bx, y - h / 2, bw, h, h * 0.2);
		ctx.fillStyle = FLAG_STYLE[f].color;
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.textAlign = 'center';
		ctx.fillText(FLAG_STYLE[f].text, bx + bw / 2, y + 1);
		ctx.textAlign = 'left';
		bx += bw + gap;
	});
	return total;
}

function drawHeading(ctx: CanvasRenderingContext2D, item: Extract<LayoutItem, { kind: 'heading' }>, palette: Palette, font: string): void {
	const y = item.y + HEADING / 2 - 4;
	ctx.font = `500 22px ${font}`;
	const countWidth = ctx.measureText(String(item.count)).width;
	ctx.fillStyle = palette.text;
	const type = typeOfGroup(item.label);
	const iconWidth = type ? drawTypeIcon(ctx, CARD_TYPES[type], item.x, y, 26) + 10 : 0;
	ctx.font = `700 24px ${font}`;
	const label = ellipsize(ctx, item.label, item.w - iconWidth - countWidth - 10);
	ctx.fillText(label, item.x + iconWidth, y);
	const w = iconWidth + ctx.measureText(label).width;
	ctx.fillStyle = palette.muted;
	ctx.font = `500 22px ${font}`;
	ctx.fillText(String(item.count), item.x + w + 10, y);
	ctx.strokeStyle = palette.line;
	ctx.lineWidth = 2;
	line(ctx, item.x, item.y + HEADING - 10, item.x + item.w, item.y + HEADING - 10);
}

/** A card type glyph, size px tall, left edge at x, vertically centred on y, in the current fill. Returns its width. */
function drawTypeIcon(ctx: CanvasRenderingContext2D, glyph: TypeGlyph, x: number, y: number, size: number): number {
	const scale = size / GLYPH_HEIGHT;
	ctx.save();
	ctx.translate(x - glyph.x * scale, y - size / 2 + GLYPH_TOP * scale);
	ctx.scale(scale, -scale);
	ctx.fill(new Path2D(glyph.d));
	ctx.restore();
	return glyph.width * scale;
}

function drawCard(
	ctx: CanvasRenderingContext2D,
	item: Extract<LayoutItem, { kind: 'card' }>,
	image: ImageBitmap | null,
	palette: Palette,
	font: string,
	stacked: boolean,
): void {
	const { x, y, w, h, card } = item;
	const radius = w * 0.0475;
	ctx.save();
	if (stacked) {
		ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
		ctx.shadowBlur = 6;
		ctx.shadowOffsetY = -1;
	}
	roundRect(ctx, x, y, w, h, radius);
	ctx.fillStyle = palette.panel;
	ctx.fill();
	ctx.restore();

	ctx.save();
	roundRect(ctx, x, y, w, h, radius);
	ctx.clip();
	if (image) ctx.drawImage(image, x, y, w, h);
	else placeholder(ctx, card.name, x, y, w, h, palette, font);
	if (card.finish === 'foil' || card.finish === 'etched') sheen(ctx, card.finish, x, y, w, h);
	ctx.restore();

	// Badges inside the name bar, so they show in a stack too.
	const bh = w * 0.11;
	const by = y + h * 0.015;
	let right = x + w + 4;
	if (card.quantity > 1) {
		const text = `×${card.quantity}`;
		ctx.font = `700 ${Math.round(w * 0.085)}px ${font}`;
		const bw = ctx.measureText(text).width + w * 0.07;
		const bx = x + w - bw + 4;
		right = bx - 4;
		roundRect(ctx, bx, by, bw, bh, 6);
		ctx.fillStyle = palette.accent;
		ctx.fill();
		ctx.fillStyle = palette.onAccent;
		ctx.textAlign = 'center';
		ctx.fillText(text, bx + bw / 2, by + bh / 2 + 1);
		ctx.textAlign = 'left';
	}
	if (card.flags?.length) drawFlags(ctx, card.flags, right, by + bh / 2, bh, font, 'right');
}

/** A static version of the foil shine of the note. */
function sheen(ctx: CanvasRenderingContext2D, finish: string, x: number, y: number, w: number, h: number): void {
	const g = ctx.createLinearGradient(x, y, x + w, y + h);
	const stops: [number, string][] =
		finish === 'foil'
			? [
					[0.2, 'rgba(255, 0, 128, 0)'],
					[0.32, 'rgba(255, 0, 128, 0.22)'],
					[0.42, 'rgba(255, 220, 0, 0.22)'],
					[0.52, 'rgba(0, 255, 160, 0.22)'],
					[0.62, 'rgba(0, 160, 255, 0.22)'],
					[0.72, 'rgba(170, 0, 255, 0.22)'],
					[0.84, 'rgba(170, 0, 255, 0)'],
				]
			: [
					[0.25, 'rgba(255, 255, 255, 0)'],
					[0.45, 'rgba(255, 255, 255, 0.25)'],
					[0.55, 'rgba(200, 210, 220, 0.3)'],
					[0.75, 'rgba(255, 255, 255, 0)'],
				];
	for (const [at, color] of stops) g.addColorStop(at, color);
	ctx.fillStyle = g;
	ctx.fillRect(x, y, w, h);
}

function placeholder(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number, palette: Palette, font: string): void {
	ctx.fillStyle = palette.panel;
	ctx.fillRect(x, y, w, h);
	ctx.fillStyle = palette.text;
	ctx.font = `600 ${Math.round(w * 0.075)}px ${font}`;
	ctx.fillText(ellipsize(ctx, name, w * 0.88), x + w * 0.06, y + w * 0.08);
}

async function drawRow(
	ctx: CanvasRenderingContext2D,
	item: Extract<LayoutItem, { kind: 'row' }>,
	palette: Palette,
	font: string,
	cache: ImageCache,
): Promise<void> {
	const { x, w, card } = item;
	const y = item.y + TEXT_ROW / 2;
	const size = 22;
	const cost = costSymbols(card.manaCost);
	const costWidth = cost.length * (size + 2);
	const flagsWidth = card.flags?.length ? drawFlags(ctx, card.flags, x + w - costWidth - 8, y, 26, font, 'right') + 12 : 0;
	let cx = x + w - costWidth;
	for (const s of cost) {
		const img = await cache.symbol(s);
		if (img) ctx.drawImage(img, cx, y - size / 2, size, size);
		cx += size + 2;
	}
	ctx.fillStyle = palette.muted;
	ctx.font = `600 22px ${font}`;
	ctx.fillText(String(card.quantity), x, y);
	ctx.fillStyle = palette.text;
	ctx.font = `${item.featured ? 700 : 400} 22px ${font}`;
	const finish = card.finish ? ` (${card.finish})` : '';
	ctx.fillText(ellipsize(ctx, card.name + finish, w - 40 - costWidth - flagsWidth - 12), x + 40, y);
}

function drawCurve(ctx: CanvasRenderingContext2D, curve: number[], x: number, y: number, palette: Palette, font: string): void {
	ctx.fillStyle = palette.text;
	ctx.font = `700 24px ${font}`;
	ctx.fillText('Mana curve', x, y + 14);
	const bars = curveBars(curve);
	const barWidth = 56;
	const gap = 18;
	const maxHeight = 110;
	const base = y + 48 + maxHeight + 18;
	ctx.textAlign = 'center';
	bars.forEach((size, i) => {
		const bx = x + i * (barWidth + gap);
		const bh = Math.max(size * maxHeight, curve[i] ? 4 : 0);
		ctx.fillStyle = palette.accent;
		roundRect(ctx, bx, base - bh, barWidth, bh, 4);
		ctx.fill();
		ctx.fillStyle = palette.text;
		ctx.font = `600 20px ${font}`;
		if (curve[i]) ctx.fillText(String(curve[i]), bx + barWidth / 2, base - bh - 14);
		ctx.fillStyle = palette.muted;
		ctx.fillText(CURVE_LABELS[i] ?? '', bx + barWidth / 2, base + 18);
	});
	ctx.textAlign = 'left';
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
	ctx.beginPath();
	ctx.moveTo(x1, y1);
	ctx.lineTo(x2, y2);
	ctx.stroke();
}

/** text, cut with "…" to fit width in the current font. */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, width: number): string {
	if (ctx.measureText(text).width <= width) return text;
	let cut = text;
	while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
	return `${cut.trimEnd()}…`;
}
