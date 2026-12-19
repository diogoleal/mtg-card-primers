import { MarkdownRenderChild, MarkdownView, Menu, Notice, setIcon, type MarkdownPostProcessorContext } from 'obsidian';
import type { ScryfallCard } from './card';
import { parseCombo } from './combo';
import { cardKey, comboBlocks, comboCards, comboPieces, deckCombos, type DeckCombo } from './deck-combos';
import {
	DECK_SORTS,
	groupDeck,
	manaCurve,
	parseDecklist,
	setDeckOption,
	sortCardsBy,
	typeGroup,
	withPrinting,
	type DeckEntry,
	type DeckSort,
	type DeckView,
	type TypeGroup,
} from './decklist';
import { appendCardType, appendFlag, appendManaSymbol, appendManaText } from './mana';
import { bracketReason, isFastMana, summarizeGameChangers } from './game-changers';
import { typeOfGroup } from './card-types';
import type MtgCardPrimersPlugin from './main';
import { PrintSuggestModal } from './modal';
import { draw, HAND_SIZE, keep, libraryOf, mulligan, newHand, toggleBottom, type Playtest } from './playtest';
import { frontFaceName } from './moxfield';
import { openDeckCombos } from './spellbook-view';
import { DeckImageModal } from './deck-image-view';
import type { ImageGroup } from './deck-image-layout';

/** A decklist line with its Scryfall card (null when Scryfall has no such card). */
interface DeckCard {
	entry: DeckEntry;
	card: ScryfallCard | null;
	name: string;
	manaCost: string;
	manaValue: number;
	group: TypeGroup;
	colors: string[];
	imageUrl?: string;
	/** The art alone (Scryfall art_crop), for the header. */
	artUrl?: string;
	/** On the Commander Game Changers list (Scryfall). */
	gameChanger: boolean;
}

interface Group {
	label: string;
	cards: DeckCard[];
	/** Commander/companion section. */
	featured?: 'Commander' | 'Companion';
}

const SORT_LABELS: Record<DeckSort, string> = { type: 'Type', name: 'Name', cmc: 'Mana value', color: 'Color' };
// Sections that count as the deck (card count, colours, curve); the rest are listed but not counted.
const MAIN_SECTIONS = ['Commander', 'Companion', 'Deck'];

/** Rewrites the block's source in the note; false when the block couldn't be located safely. */
type EditBlock = (change: (source: string) => string) => Promise<boolean>;

const CURVE_LABELS = ['0', '1', '2', '3', '4', '5', '6', '7+'];
const COLOR_ORDER = ['W', 'U', 'B', 'R', 'G'];

/**
 * ```mtg-deck
 * title: Hunger Tide Aristocrats
 * view: images
 * Commander
 * 1 Grist, the Hunger Tide (DSC) 220
 * Deck
 * 1 Sol Ring
 * ```
 * A pasted Moxfield/Arena/MTGO list, shown as a text list grouped by type, as stacks of card images
 * (only the name bars show) or as a grid of whole cards.
 */
export async function renderDeckBlock(
	plugin: MtgCardPrimersPlugin,
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext,
): Promise<void> {
	const deck = parseDecklist(source);
	const root = el.createDiv({ cls: 'mtg-deck' });
	const entries = deck.sections.flatMap((s) => s.entries);
	if (entries.length === 0) {
		root.createDiv({ cls: 'mtg-card-warning', text: 'Paste a decklist inside the block: one "1 Card Name" per line.' });
		return;
	}

	const loading = root.createDiv({ cls: 'mtg-card-loading', text: `Loading ${count(entries)} cards…` });
	let cards: (ScryfallCard | null)[];
	try {
		cards = await plugin.scryfall.cards(entries.map((e) => e.query));
	} catch (e) {
		loading.remove();
		root.createDiv({ cls: 'mtg-card-warning', text: `Scryfall unavailable (${e instanceof Error ? e.message : String(e)}).` });
		cards = entries.map(() => null);
	}
	loading.remove();

	const byEntry = new Map(entries.map((entry, i) => [entry, deckCard(entry, cards[i] ?? null)]));
	const sections = deck.sections.map((section) => ({
		name: section.name,
		cards: mergeSameCard(section.entries.map((e) => byEntry.get(e)!)),
	}));
	const main = sections.filter((s) => MAIN_SECTIONS.includes(s.name)).flatMap((s) => s.cards);

	/** Commander/companion first as they are; the deck split by the chosen order; other sections sorted. */
	const buildGroups = (by: DeckSort): Group[] =>
		sections.flatMap((section): Group[] => {
			if (section.name === 'Commander' || section.name === 'Companion') {
				return [{ label: section.name, cards: section.cards, featured: section.name }];
			}
			if (section.name === 'Deck') return groupDeck(section.cards, by);
			return [{ label: section.name, cards: sortCardsBy(section.cards, by) }];
		});
	let sort: DeckSort = deck.sort ?? 'type';
	let groups = buildGroups(sort);

	const edit: EditBlock = (change) => editBlock(plugin, source, el, ctx, change);
	let view: DeckView = deck.view ?? 'text';
	const header = root.createDiv({ cls: 'mtg-deck-header' });
	const commanders = sections.find((s) => s.name === 'Commander')?.cards ?? [];
	renderCommanderArt(plugin, header, commanders, ctx.sourcePath);
	const titleEl = header.createDiv({ cls: 'mtg-deck-title' });
	const title = deck.title ?? (commanders.map((c) => frontFaceName(c.name)).join(' & ') || 'Decklist');
	titleEl.createSpan({ text: title });
	for (const c of commanders) {
		if (c.manaCost) appendManaText(titleEl.createSpan({ cls: 'mtg-deck-title-cost' }), c.manaCost.split(' // ')[0] ?? '');
	}
	const meta = header.createDiv({ cls: 'mtg-deck-meta' });
	const colors = deckColors(main);
	if (colors.length) {
		const pips = meta.createSpan({ cls: 'mtg-deck-colors' });
		for (const c of colors) appendManaSymbol(pips, `{${c}}`);
	}
	meta.createSpan({ text: `${count(main.map((c) => c.entry))} cards` });
	renderGameChangers(plugin, meta, main, ctx.sourcePath);

	// Sort and view stay together on the right, also when the header wraps.
	const controls = header.createDiv({ cls: 'mtg-deck-controls' });
	const sortSelect = controls.createEl('select', { cls: 'dropdown mtg-deck-sort', attr: { 'aria-label': 'Sort by' } });
	for (const key of DECK_SORTS) {
		const option = sortSelect.createEl('option', { text: `Sort: ${SORT_LABELS[key]}`, attr: { value: key } });
		option.selected = key === sort;
	}

	const toggle = controls.createDiv({ cls: 'mtg-deck-toggle', attr: { role: 'group', 'aria-label': 'Decklist view' } });
	const buttons: Record<DeckView, HTMLButtonElement> = {
		text: toggle.createEl('button', { text: 'Text' }),
		images: toggle.createEl('button', { text: 'Images' }),
		grid: toggle.createEl('button', { text: 'Grid' }),
		hand: toggle.createEl('button', { text: 'Hand', attr: { title: 'Draw a sample hand' } }),
	};

	// Cards that belong to a combo of this note (its mtg-combo blocks), marked in every view.
	let combos: DeckCombo[] = [];
	let marks = new Map<string, DeckCombo[]>();
	const combosOf = (c: DeckCard) => marks.get(cardKey(c.name));

	// Sample hand: drawn from the Deck section (not the commander, companion or sideboard), kept while the note is open.
	const sample: Sample = {
		commanders: sections.filter((s) => s.name === 'Commander' || s.name === 'Companion').flatMap((s) => s.cards),
		deck: libraryOf(sections.filter((s) => s.name === 'Deck').flatMap((s) => s.cards.map((card) => ({ quantity: card.entry.quantity, card })))),
	};

	const body = root.createDiv({ cls: 'mtg-deck-body' });
	const show = (next: DeckView) => {
		view = next;
		for (const [key, button] of Object.entries(buttons)) {
			button.toggleClass('is-active', key === view);
			button.setAttr('aria-pressed', String(key === view));
		}
		root.toggleClass('mtg-deck-view-images', view !== 'text');
		sortSelect.toggleClass('is-hidden', view === 'hand');
		body.empty();
		if (view === 'hand') renderPlaytest(plugin, body, sample, ctx.sourcePath);
		else if (view === 'text') renderText(plugin, body, groups, ctx.sourcePath, combosOf);
		else renderImages(plugin, body, groups, ctx.sourcePath, edit, view === 'grid' ? 'grid' : 'stacks', combosOf);
	};
	const choose = (next: DeckView, e: MouseEvent) => {
		e.preventDefault();
		e.stopPropagation(); // Live Preview: don't move the cursor into the block
		if (next === view) return;
		show(next);
		void edit((src) => setDeckOption(src, 'view', next));
	};
	sortSelect.addEventListener('click', (e) => e.stopPropagation()); // Live Preview: keep the cursor out
	sortSelect.addEventListener('change', () => {
		sort = sortSelect.value as DeckSort;
		groups = buildGroups(sort);
		show(view);
		void edit((src) => setDeckOption(src, 'sort', sort));
	});
	buttons.text.addEventListener('click', (e) => choose('text', e));
	buttons.images.addEventListener('click', (e) => choose('images', e));
	buttons.grid.addEventListener('click', (e) => choose('grid', e));
	buttons.hand.addEventListener('click', (e) => choose('hand', e));
	show(view);

	const exportButton = controls.createEl('button', {
		cls: 'clickable-icon mtg-deck-export',
		attr: { 'aria-label': 'Export image', title: 'Export image (PNG)' },
	});
	setIcon(exportButton, 'image-down');
	exportButton.addEventListener('click', (e) => {
		e.preventDefault();
		e.stopPropagation(); // Live Preview: don't move the cursor into the block
		const file = plugin.app.vault.getFileByPath(ctx.sourcePath);
		if (!file) return;
		new DeckImageModal(plugin, {
			data: {
				title,
				colors,
				count: count(main.map((c) => c.entry)),
				...gameChangersText(main),
				arts: commanders.flatMap((c) => (c.artUrl ? [c.artUrl] : [])),
				curve: curveOf(main),
			},
			groups: groups.map(imageGroup),
			view: view === 'hand' ? 'images' : view,
			file,
			embed: (text) => insertAfterBlock(plugin, source, el, ctx, text),
		}).open();
	});

	renderCurve(root, main);
	const combosEl = root.createDiv({ cls: 'mtg-deck-combos' });

	// Asks Commander Spellbook only when clicked.
	const findCombos = () => {
		const file = plugin.app.vault.getFileByPath(ctx.sourcePath);
		if (!file) return;
		const cards = main.map((c) => ({ name: c.name, quantity: c.entry.quantity, commander: commanders.includes(c) }));
		openDeckCombos(plugin, file, title, () => Promise.resolve(cards));
	};

	// Drawn once the note's combos are read, and again when they change.
	const child = new MarkdownRenderChild(root);
	ctx.addChild(child);
	let signature: string | null = null;
	const refresh = async () => {
		const file = plugin.app.vault.getFileByPath(ctx.sourcePath);
		const blocks = file ? comboBlocks(await plugin.app.vault.cachedRead(file)) : [];
		const next = blocks.join('\n```\n');
		if (next === signature) return;
		signature = next;
		combos = await loadCombos(plugin, blocks, main.map((c) => c.name));
		marks = comboCards(combos);
		show(view);
		renderCombos(combosEl, combos, findCombos);
	};
	child.registerEvent(
		plugin.app.metadataCache.on('changed', (file) => {
			if (file.path === ctx.sourcePath) void refresh();
		}),
	);
	void refresh();

	const missing = [...byEntry.values()].filter((c) => !c.card);
	if (missing.length) {
		root.createDiv({
			cls: 'mtg-card-warning',
			text: `Not found on Scryfall: ${missing.map((c) => c.entry.line).join(' · ')}`,
		});
	}
}

/**
 * Applies change to this block's source in the note: the view ("view: images") or a card's edition.
 * Obsidian then re-renders the block. Skipped when the block can't be located safely
 * (e.g. inside a callout, or the note was edited after the block was drawn).
 */
export async function editBlock(
	plugin: MtgCardPrimersPlugin,
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext,
	change: (source: string) => string,
	languages: string[] = ['mtg-deck'],
): Promise<boolean> {
	const opening = new RegExp(`^\\s*(\`\`\`|~~~)\\s*(?:${languages.join('|')})\\b`);
	const info = ctx.getSectionInfo(el);
	const file = plugin.app.vault.getFileByPath(ctx.sourcePath);
	if (!info || !file) return false;
	const normalize = (t: string) => t.replace(/\r/g, '').trim();
	/** The block's lines in the note, or null when they are not this block any more. */
	const inner = (lines: string[]): string[] | null => {
		const fence = lines[info.lineStart] ?? '';
		const body = lines.slice(info.lineStart + 1, info.lineEnd);
		return opening.test(fence) && normalize(body.join('\n')) === normalize(source) ? body : null;
	};

	// The note is open in an editor: change only the block's lines there, so the cursor
	// and the scroll stay where they are (rewriting the whole file sends them to the top).
	const editor = plugin.app.workspace
		.getLeavesOfType('markdown')
		.map((leaf) => leaf.view)
		.find((view): view is MarkdownView => view instanceof MarkdownView && view.file?.path === file.path && view.getMode() === 'source')?.editor;
	if (editor) {
		const lines = editor.getValue().split('\n');
		const body = inner(lines);
		if (!body) return false;
		const updated = change(body.join('\n'));
		const scroll = editor.getScrollInfo();
		if (body.length) {
			const last = info.lineStart + body.length;
			editor.replaceRange(updated, { line: info.lineStart + 1, ch: 0 }, { line: last, ch: lines[last]!.length });
		} else {
			editor.replaceRange(`${updated}\n`, { line: info.lineStart + 1, ch: 0 });
		}
		editor.scrollTo(scroll.left, scroll.top);
		return true;
	}

	let done = false;
	try {
		await plugin.app.vault.process(file, (data) => {
			const lines = data.split('\n');
			const body = inner(lines);
			if (!body) return data;
			lines.splice(info.lineStart + 1, body.length, ...change(body.join('\n')).split('\n'));
			done = true;
			return lines.join('\n');
		});
	} catch (e) {
		console.warn('[mtg-card-primers] could not update the block', e);
		return false;
	}
	return done;
}

/**
 * Adds text on its own line right after this block's closing fence (the exported image's embed).
 * False when the block can't be located safely, as for editBlock.
 */
export async function insertAfterBlock(
	plugin: MtgCardPrimersPlugin,
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext,
	text: string,
): Promise<boolean> {
	const info = ctx.getSectionInfo(el);
	const file = plugin.app.vault.getFileByPath(ctx.sourcePath);
	if (!info || !file) return false;
	const normalize = (t: string) => t.replace(/\r/g, '').trim();
	const isBlock = (lines: string[]) =>
		/^\s*(```|~~~)\s*mtg-deck\b/.test(lines[info.lineStart] ?? '') &&
		normalize(lines.slice(info.lineStart + 1, info.lineEnd).join('\n')) === normalize(source);

	const editor = plugin.app.workspace
		.getLeavesOfType('markdown')
		.map((leaf) => leaf.view)
		.find((v): v is MarkdownView => v instanceof MarkdownView && v.file?.path === file.path && v.getMode() === 'source')?.editor;
	if (editor) {
		const lines = editor.getValue().split('\n');
		if (!isBlock(lines)) return false;
		const end = lines[info.lineEnd] ?? '';
		editor.replaceRange(`\n${text}`, { line: info.lineEnd, ch: end.length });
		return true;
	}
	let done = false;
	await plugin.app.vault.process(file, (data) => {
		const lines = data.split('\n');
		if (!isBlock(lines)) return data;
		lines.splice(info.lineEnd + 1, 0, text);
		done = true;
		return lines.join('\n');
	});
	return done;
}

/** Edition picker for one card; the chosen printing is written into its line as "(SET) 123". */
async function chooseEdition(plugin: MtgCardPrimersPlugin, c: DeckCard, edit: EditBlock): Promise<void> {
	const oracleId = c.card?.oracle_id ?? c.card?.card_faces?.[0]?.oracle_id;
	if (!c.card || !oracleId) return;
	const current = c.card;
	const notice = new Notice('Fetching editions…', 0);
	let prints: ScryfallCard[];
	try {
		prints = await plugin.scryfall.prints(oracleId);
	} catch (e) {
		new Notice(`MTG Card Primers: ${e instanceof Error ? e.message : String(e)}`);
		return;
	} finally {
		notice.hide();
	}
	const list = [current, ...prints.filter((p) => p.id !== current.id)];
	new PrintSuggestModal(plugin.app, list, (print) => {
		const line = withPrinting(c.entry.line, print.set, print.collector_number);
		void edit((src) => replaceLine(src, c.entry.line, line)).then((ok) => {
			if (!ok) new Notice(`Couldn't update the decklist. Change the line by hand to: ${line}`);
		});
	}).open();
}

/** Replaces the first line that reads `from` (ignoring indentation), keeping its indentation. */
function replaceLine(source: string, from: string, to: string): string {
	const lines = source.split('\n');
	const i = lines.findIndex((l) => l.trim() === from.trim());
	if (i >= 0) lines[i] = lines[i]!.replace(/^(\s*)[^\r]*/, `$1${to}`);
	return lines.join('\n');
}

function deckCard(entry: DeckEntry, card: ScryfallCard | null): DeckCard {
	if (!card) {
		return { entry, card, name: entry.query.name, manaCost: '', manaValue: 0, group: 'Other', colors: [], gameChanger: false };
	}
	const front = card.card_faces?.[0];
	const typeLine = card.type_line ?? front?.type_line ?? '';
	const images = card.image_uris ?? front?.image_uris;
	return {
		entry,
		card,
		name: card.name,
		// Double-faced cards: the cost of the front face (the one you cast).
		manaCost: card.mana_cost ?? front?.mana_cost ?? '',
		manaValue: card.cmc ?? 0,
		group: typeGroup(typeLine),
		colors: card.colors ?? front?.colors ?? [],
		imageUrl: images?.normal ?? images?.large ?? images?.small,
		artUrl: images?.art_crop,
		gameChanger: card.game_changer === true,
	};
}

/** "Anel Solar" and "Sol Ring (C21) 263" are the same card: one row, quantities added. */
function mergeSameCard(cards: DeckCard[]): DeckCard[] {
	const out: DeckCard[] = [];
	for (const c of cards) {
		const same = c.card
			? out.find((o) => o.card?.oracle_id === c.card?.oracle_id && o.entry.finish === c.entry.finish)
			: undefined;
		if (same) same.entry = { ...same.entry, quantity: same.entry.quantity + c.entry.quantity };
		else out.push({ ...c });
	}
	return out;
}

function count(entries: DeckEntry[]): number {
	return entries.reduce((n, e) => n + e.quantity, 0);
}

function deckColors(cards: DeckCard[]): string[] {
	const set = new Set(cards.flatMap((c) => c.card?.color_identity ?? []));
	return COLOR_ORDER.filter((c) => set.has(c));
}

function renderText(
	plugin: MtgCardPrimersPlugin,
	body: HTMLElement,
	groups: Group[],
	sourcePath: string,
	combosOf: (c: DeckCard) => DeckCombo[] | undefined,
): void {
	const columns = body.createDiv({ cls: 'mtg-deck-columns' });
	const groupEls: HTMLElement[] = [];
	for (const group of groups) {
		const groupEl = columns.createDiv({ cls: 'mtg-deck-group' });
		groupEls.push(groupEl);
		groupHeading(groupEl, group);
		const list = groupEl.createEl('ul', { cls: 'mtg-deck-list' });
		for (const c of group.cards) {
			const row = list.createEl('li', { cls: c.card ? 'mtg-deck-row' : 'mtg-deck-row is-missing' });
			row.createSpan({ cls: 'mtg-deck-qty', text: String(c.entry.quantity) });
			const nameEl = row.createSpan({ cls: 'mtg-deck-name' });
			if (group.featured) {
				row.addClass(`is-${group.featured.toLowerCase()}`);
				setIcon(nameEl.createSpan({ cls: 'mtg-deck-zone-icon', attr: { 'aria-label': group.featured } }), ZONE_ICONS[group.featured]);
			}
			cardLink(plugin, nameEl, c, sourcePath).setText(c.name);
			if (c.entry.finish) nameEl.createSpan({ cls: `mtg-deck-finish is-${c.entry.finish}`, text: c.entry.finish });
			gameChangerFlags(nameEl, c);
			comboMark(nameEl, combosOf(c));
			if (c.manaCost) appendManaText(row.createSpan({ cls: 'mtg-deck-cost' }), c.manaCost.split(' // ')[0] ?? '');
		}
	}
	layoutColumns(columns, groupEls, groups.map((g) => g.cards.length + 2));
}

/**
 * 'stacks': one column per group, cards overlap so only their name bar shows (hovering one shows it whole).
 * 'grid': whole cards, one grid per group.
 */
const COLUMN_MIN_WIDTH = 240;
const COLUMN_GAP = 32;
const observers = new WeakMap<HTMLElement, ResizeObserver>();

/**
 * Text view: groups in as many columns as fit, filled in order and balanced by height (rows),
 * like a newspaper. Re-laid out when the note's width changes.
 */
function layoutColumns(container: HTMLElement, items: HTMLElement[], rows: number[]): void {
	let count = 0;
	const layout = () => {
		const width = container.clientWidth;
		const fit = Math.floor((width + COLUMN_GAP) / (COLUMN_MIN_WIDTH + COLUMN_GAP));
		const next = Math.max(1, Math.min(items.length, width > 0 ? fit : 1));
		if (next === count) return;
		count = next;
		container.empty();
		const cols = Array.from({ length: count }, () => container.createDiv({ cls: 'mtg-deck-column' }));
		const total = rows.reduce((a, b) => a + b, 0);
		let col = 0;
		let filled = 0;
		items.forEach((item, i) => {
			const size = rows[i] ?? 1;
			// Next column once this group's middle would pass this column's share.
			if (col < count - 1 && filled > 0 && filled + size / 2 > (total * (col + 1)) / count) col++;
			cols[col]!.appendChild(item);
			filled += size;
		});
	};
	layout();
	observers.get(container)?.disconnect();
	const win = container.ownerDocument.defaultView ?? window;
	const observer = new win.ResizeObserver(() => {
		if (!container.isConnected) observer.disconnect();
		else layout();
	});
	observer.observe(container);
	observers.set(container, observer);
}

function renderImages(
	plugin: MtgCardPrimersPlugin,
	body: HTMLElement,
	groups: Group[],
	sourcePath: string,
	edit: EditBlock,
	layout: 'stacks' | 'grid',
	combosOf: (c: DeckCard) => DeckCombo[] | undefined,
): void {
	// The commander and companion: larger, side by side, framed, above the rest of the deck.
	const featured = groups.filter((g) => g.featured);
	if (featured.length) {
		const zone = body.createDiv({ cls: 'mtg-deck-command-zone' });
		for (const group of featured) {
			const groupEl = zone.createDiv({ cls: `mtg-deck-group is-${group.featured!.toLowerCase()}` });
			groupHeading(groupEl, group);
			const row = groupEl.createDiv({ cls: 'mtg-deck-featured' });
			for (const c of group.cards) {
				const tile = deckTile(plugin, row, c, sourcePath, edit, combosOf);
				tile.addClass('is-featured');
				const badge = tile.createDiv({ cls: 'mtg-deck-zone-badge' });
				setIcon(badge.createSpan(), ZONE_ICONS[group.featured!]);
				badge.createSpan({ text: group.featured! });
			}
		}
	}
	const columns = body.createDiv({ cls: layout === 'grid' ? 'mtg-deck-grids' : 'mtg-deck-stacks' });
	for (const group of groups.filter((g) => !g.featured)) {
		const groupEl = columns.createDiv({ cls: 'mtg-deck-group' });
		groupHeading(groupEl, group);
		const stack = groupEl.createDiv({ cls: layout === 'grid' ? 'mtg-deck-grid' : 'mtg-deck-stack' });
		for (const c of group.cards) deckTile(plugin, stack, c, sourcePath, edit, combosOf);
	}
}

/** One card in Images or Grid: its image, copies, combo mark, click to open the primer, edition button. */
function deckTile(
	plugin: MtgCardPrimersPlugin,
	parent: HTMLElement,
	c: DeckCard,
	sourcePath: string,
	edit: EditBlock,
	combosOf: (c: DeckCard) => DeckCombo[] | undefined,
): HTMLElement {
	const finish = c.entry.finish ? ` (${c.entry.finish})` : '';
	const tile = parent.createDiv({
		cls: c.entry.finish ? `mtg-deck-tile is-${c.entry.finish}` : 'mtg-deck-tile',
		attr: { title: `${c.entry.quantity} ${c.name}${finish}\nClick: open primer in the side panel` },
	});
	if (c.entry.quantity > 1) {
		tile.addClass('has-copies');
		tile.createSpan({ cls: 'mtg-deck-badge', text: `×${c.entry.quantity}` });
	}
	comboMark(tile, combosOf(c));
	if (c.gameChanger) gameChangerFlags(tile.createSpan({ cls: 'mtg-deck-flags' }), c);
	if (c.imageUrl) {
		const img = tile.createEl('img', { attr: { src: c.imageUrl, alt: c.name, loading: 'lazy' } });
		img.addEventListener('error', () => {
			img.remove();
			tile.createDiv({ cls: 'mtg-deck-placeholder', text: c.name });
		});
	} else {
		tile.createDiv({ cls: 'mtg-deck-placeholder', text: c.name });
	}
	tile.addEventListener('click', (e) => openCard(plugin, c, sourcePath, e));
	if (c.card) {
		const pick = (e: MouseEvent) => {
			e.preventDefault();
			e.stopPropagation();
			void chooseEdition(plugin, c, edit);
		};
		const button = tile.createEl('button', {
			cls: 'mtg-deck-edition clickable-icon',
			attr: { 'aria-label': 'Choose edition', title: 'Choose edition' },
		});
		setIcon(button, 'images');
		button.addEventListener('click', pick);
		tile.addEventListener('contextmenu', pick); // right-click, or long-press on mobile
	}
	return tile;
}

/** The header text of the exported image: "2 Game Changers · bracket 3+" (nothing when there are none). */
function gameChangersText(cards: DeckCard[]): { gameChangers?: string } {
	const s = summarizeGameChangers(cards);
	if (!s.gameChangers.length) return {};
	const fast = s.fastMana.length ? ` (${s.fastMana.length} fast mana)` : '';
	return { gameChangers: `${plural(s.gameChangers.length, 'Game Changer')}${fast} · bracket ${s.minBracket}${s.minBracket < 5 ? '+' : ''}` };
}

/** "GC" (and "FAST" for fast mana) after a Game Changer's name or on its image. */
function gameChangerFlags(parent: HTMLElement, c: DeckCard): void {
	if (!c.gameChanger) return;
	appendFlag(parent, 'gc');
	if (isFastMana(c.name)) appendFlag(parent, 'fast');
}

/**
 * "2 Game Changers · bracket 3+" in the header, from the Commander, Companion and Deck sections.
 * Click: the list, each opens its primer. Nothing when the deck has none.
 */
function renderGameChangers(plugin: MtgCardPrimersPlugin, meta: HTMLElement, cards: DeckCard[], sourcePath: string): void {
	const summary = summarizeGameChangers(cards);
	const total = summary.gameChangers.length;
	if (!total) return;
	const reason = bracketReason(summary);
	const button = meta.createEl('button', {
		cls: `mtg-deck-gc is-bracket-${summary.minBracket}`,
		attr: { title: `${reason}\nClick: list them`, 'aria-label': reason },
	});
	appendFlag(button, 'gc');
	button.appendText(gameChangersText(cards).gameChangers ?? '');
	button.addEventListener('click', (e) => {
		const menu = new Menu();
		for (const name of summary.gameChangers) {
			const c = cards.find((card) => card.name === name);
			menu.addItem((item) =>
				item
					.setTitle(isFastMana(name) ? `${name} (fast mana)` : name)
					.setIcon(isFastMana(name) ? 'zap' : 'gem')
					.onClick((ev) => {
						if (c && ev instanceof MouseEvent) openCard(plugin, c, sourcePath, ev);
						else if (c) void plugin.app.workspace.openLinkText(frontFaceName(c.name), sourcePath, false);
					}),
			);
		}
		menu.showAtMouseEvent(e);
	});
}

const ZONE_ICONS: Record<'Commander' | 'Companion', string> = { Commander: 'crown', Companion: 'paw-print' };

/** The commander's art next to the deck's title (both partners'). Click: its primer. */
function renderCommanderArt(plugin: MtgCardPrimersPlugin, header: HTMLElement, commanders: DeckCard[], sourcePath: string): void {
	const arts = commanders.filter((c) => c.artUrl);
	if (!arts.length) return;
	const box = header.createDiv({ cls: 'mtg-deck-art' });
	for (const c of arts) {
		const img = box.createEl('img', { attr: { src: c.artUrl!, alt: c.name, title: `${c.name}\nClick: open primer in the side panel` } });
		img.addEventListener('error', () => img.remove());
		img.addEventListener('click', (e) => openCard(plugin, c, sourcePath, e));
	}
}

function groupHeading(parent: HTMLElement, group: Group): void {
	const heading = parent.createDiv({ cls: 'mtg-deck-group-title' });
	const type = typeOfGroup(group.label);
	if (type) appendCardType(heading, type);
	heading.createSpan({ text: group.label });
	heading.createSpan({ cls: 'mtg-deck-group-count', text: String(count(group.cards.map((c) => c.entry))) });
}

/** Behaves like a [[wikilink]]: hover shows the card, click opens (or creates) the note. */
function cardLink(plugin: MtgCardPrimersPlugin, parent: HTMLElement, c: DeckCard, sourcePath: string): HTMLElement {
	const target = frontFaceName(c.name);
	const resolved = plugin.app.metadataCache.getFirstLinkpathDest(target, sourcePath);
	const link = parent.createEl('a', {
		cls: resolved ? 'internal-link' : 'internal-link is-unresolved',
		title: 'Open primer in the side panel',
		href: target,
		attr: { 'data-href': target, target: '_blank', rel: 'noopener' },
	});
	link.addEventListener('click', (e) => openCard(plugin, c, sourcePath, e));
	return link;
}

/** Click: the card's primer in the side panel, next to the deck. Ctrl/Cmd-click: in a new tab. */
function openCard(plugin: MtgCardPrimersPlugin, c: DeckCard, sourcePath: string, e: MouseEvent): void {
	e.preventDefault();
	const newTab = e.ctrlKey || e.metaKey;
	if (!c.card) {
		// Not on Scryfall: behave like a plain [[link]].
		void plugin.app.workspace.openLinkText(frontFaceName(c.name), sourcePath, newTab);
		return;
	}
	void plugin.openPrimer(c.card, newTab ? 'tab' : 'panel');
}

function curveOf(cards: DeckCard[]): number[] {
	return manaCurve(cards.map((c) => ({ quantity: c.entry.quantity, manaValue: c.manaValue, group: c.group })));
}

function imageGroup(group: Group): ImageGroup {
	return {
		label: group.label,
		...(group.featured ? { featured: group.featured } : {}),
		cards: group.cards.map((c) => ({
			name: c.name,
			quantity: c.entry.quantity,
			manaCost: c.manaCost.split(' // ')[0] ?? '',
			...(c.imageUrl ? { imageUrl: c.imageUrl } : {}),
			...(c.entry.finish ? { finish: c.entry.finish } : {}),
			...(c.gameChanger ? { flags: isFastMana(c.name) ? ['gc', 'fast'] : ['gc'] } : {}),
		})),
	};
}

function renderCurve(root: HTMLElement, cards: DeckCard[]): void {
	const curve = curveOf(cards);
	const max = Math.max(...curve);
	if (max === 0) return;
	const footer = root.createDiv({ cls: 'mtg-deck-footer' });
	const chart = footer.createDiv({ cls: 'mtg-deck-curve', attr: { 'aria-label': 'Mana curve' } });
	curve.forEach((n, i) => {
		const col = chart.createDiv({ cls: 'mtg-deck-curve-col', attr: { title: `${n} card${n === 1 ? '' : 's'} with mana value ${CURVE_LABELS[i]}` } });
		col.createSpan({ cls: 'mtg-deck-curve-count', text: n ? String(n) : '' });
		col.createDiv({ cls: 'mtg-deck-curve-bar' }).setCssProps({ '--mtg-curve': String(n / max) });
		col.createSpan({ cls: 'mtg-deck-curve-label', text: CURVE_LABELS[i] });
	});
}

/** The note's combos with a card in the deck; the pieces' names as Scryfall knows them when it can. */
async function loadCombos(plugin: MtgCardPrimersPlugin, blocks: string[], deckNames: string[]): Promise<DeckCombo[]> {
	const parsed = blocks.map(parseCombo);
	const queries = parsed.flatMap((combo) => comboPieces(combo).flat());
	let found: (ScryfallCard | null)[];
	try {
		found = await plugin.scryfall.cards(queries);
	} catch {
		found = queries.map(() => null);
	}
	const names = new Map(queries.map((q, i) => [q, found[i]?.name ?? q.name]));
	return deckCombos(parsed, deckNames, (q) => names.get(q) ?? q.name);
}

/** Small combo icon on a card that belongs to a combo; its tooltip names the combos. */
function comboMark(parent: HTMLElement, combos: DeckCombo[] | undefined): void {
	if (!combos?.length) return;
	const label = `Combo: ${combos.map((c) => c.title).join(' · ')}`;
	const mark = parent.createSpan({ cls: 'mtg-deck-combo-mark', attr: { 'aria-label': label, title: label } });
	setIcon(mark, 'infinity');
}

/**
 * "Combos" under the decklist: each combo with what it does and its pieces; the ones the deck lacks are struck out.
 * The button looks for more on Commander Spellbook.
 */
function renderCombos(el: HTMLElement, combos: DeckCombo[], findCombos: () => void): void {
	el.empty();
	const heading = el.createDiv({ cls: 'mtg-deck-group-title mtg-deck-combos-title' });
	heading.createSpan({ text: 'Combos' });
	if (combos.length) heading.createSpan({ cls: 'mtg-deck-group-count', text: String(combos.length) });
	const find = heading.createEl('button', {
		cls: 'mtg-deck-find-combos',
		text: 'Find combos',
		attr: { title: "Sends the deck's card names to Commander Spellbook" },
	});
	find.addEventListener('click', (e) => {
		e.preventDefault();
		e.stopPropagation(); // Live Preview: don't move the cursor into the block
		findCombos();
	});
	for (const combo of combos) {
		const row = el.createDiv({ cls: `mtg-deck-combo is-${combo.tone}${combo.complete ? '' : ' is-incomplete'}` });
		setIcon(row.createSpan({ cls: 'mtg-deck-combo-icon' }), combo.icon);
		const text = row.createDiv({ cls: 'mtg-deck-combo-text' });
		const title = text.createDiv({ cls: 'mtg-deck-combo-title' });
		title.createSpan({ text: combo.title });
		for (const label of combo.labels) title.createSpan({ cls: 'mtg-deck-combo-label', text: label });
		const pieces = text.createDiv({ cls: 'mtg-deck-combo-pieces' });
		combo.pieces.forEach((piece, i) => {
			if (i) pieces.createSpan({ cls: 'mtg-deck-combo-plus', text: ' + ' });
			const missing = !piece.inDeck;
			pieces.createSpan({
				cls: missing ? 'mtg-deck-combo-piece is-missing' : 'mtg-deck-combo-piece',
				text: piece.inDeck ?? piece.names.join(' or '),
				attr: missing ? { title: 'Not in this deck' } : {},
			});
		});
	}
}

interface Sample {
	commanders: DeckCard[];
	/** One entry per copy. */
	deck: DeckCard[];
	game?: Playtest<DeckCard>;
}

/**
 * Hand view: a random opening hand from the deck, with the command zone on the left and the library on the right.
 * New hand, London mulligan (pick the cards for the bottom, then keep) and Draw, as in a playtest. Not saved in the note.
 */
function renderPlaytest(plugin: MtgCardPrimersPlugin, body: HTMLElement, sample: Sample, sourcePath: string): void {
	const root = body.createDiv({ cls: 'mtg-playtest' });
	if (sample.deck.length < HAND_SIZE) {
		root.createDiv({ cls: 'mtg-card-warning', text: `A sample hand needs at least ${HAND_SIZE} cards in the Deck section.` });
		return;
	}
	const update = (game: Playtest<DeckCard>) => {
		sample.game = game;
		root.empty();
		paint(game);
	};
	const paint = (game: Playtest<DeckCard>) => {
		const bar = root.createDiv({ cls: 'mtg-playtest-bar' });
		const status = bar.createDiv({ cls: 'mtg-playtest-status' });
		if (game.toBottom) {
			status.createSpan({ cls: 'mtg-playtest-state', text: `Mulligan ${game.mulligans}` });
			status.createSpan({ text: ` · put ${plural(game.toBottom, 'card')} on the bottom` });
		} else if (game.drawn !== undefined) {
			status.createSpan({ cls: 'mtg-playtest-state', text: `Turn ${game.turn}` });
			status.createSpan({ text: ` · drew ${game.hand[game.drawn]?.name ?? ''}` });
		} else {
			status.createSpan({ cls: 'mtg-playtest-state', text: game.mulligans ? `Mulligan ${game.mulligans}` : 'Opening hand' });
			status.createSpan({ text: ` · Turn ${game.turn}` });
		}
		const actions = bar.createDiv({ cls: 'mtg-playtest-actions' });
		const action = (text: string, title: string, run: () => void, disabled = false) => {
			const button = actions.createEl('button', { text, attr: { title } });
			button.disabled = disabled;
			button.addEventListener('click', (e) => {
				e.preventDefault();
				e.stopPropagation(); // Live Preview: don't move the cursor into the block
				run();
			});
		};
		action('New hand', 'Shuffle and draw 7', () => update(newHand(sample.deck)));
		action('Mulligan', 'London mulligan: draw 7 again, then put one more card on the bottom for each mulligan', () =>
			update(mulligan(game)),
		);
		action('Draw', 'Draw the top card of the library', () => update(draw(game)), game.toBottom > 0 || !game.library.length);

		const lands = game.hand.filter(isLand);
		const spells = game.hand.filter((c) => !isLand(c));
		const left = game.toBottom - game.bottom.length;
		const facts = left > 0 ? [`Select ${plural(left, 'card')}`] : [];
		facts.push(plural(lands.length, 'land'), plural(spells.length, 'spell'));
		if (spells.length && !game.toBottom) {
			const average = spells.reduce((n, c) => n + c.manaValue, 0) / spells.length;
			facts.push(`avg mana value ${average.toFixed(1)}`);
		}
		facts.push(`${game.library.length} cards in library`);
		bar.createDiv({ cls: 'mtg-playtest-facts', text: facts.join(' · ') });

		if (game.toBottom) {
			const prompt = root.createDiv({ cls: 'mtg-playtest-prompt' });
			prompt.createSpan({ text: 'Click a card to put it on the bottom of the library' });
			const kept = game.hand.length - game.toBottom;
			const button = prompt.createEl('button', { cls: 'mod-cta', text: `Keep ${kept}` });
			button.disabled = game.bottom.length !== game.toBottom;
			button.addEventListener('click', (e) => {
				e.preventDefault();
				e.stopPropagation();
				update(keep(game));
			});
		}

		const table = root.createDiv({ cls: 'mtg-playtest-table' });
		const zone = table.createDiv({ cls: 'mtg-playtest-zone is-command' });
		for (const c of sample.commanders) {
			const tile = zone.createDiv({ cls: 'mtg-playtest-commander', attr: { title: `${c.name}\nClick: open primer in the side panel` } });
			cardImage(tile, c);
			tile.addEventListener('click', (e) => openCard(plugin, c, sourcePath, e));
		}
		if (sample.commanders.length) zone.createDiv({ cls: 'mtg-playtest-zone-label', text: 'Command zone' });

		table.setCssProps({ '--mtg-hand-n': String(game.hand.length) });
		const fan = table.createDiv({ cls: 'mtg-hand-fan mtg-playtest-fan' });
		const middle = (game.hand.length - 1) / 2;
		const step = Math.min(5, 28 / Math.max(game.hand.length, 1));
		game.hand.forEach((c, i) => {
			const offset = i - middle;
			const bottom = game.bottom.includes(i);
			const tile = fan.createDiv({
				cls: `mtg-hand-card${bottom ? ' is-bottom' : ''}${game.drawn === i ? ' is-drawn' : ''}`,
				attr: {
					title: game.toBottom
						? `${c.name}\nClick: ${bottom ? 'keep in hand' : 'put on the bottom'}`
						: `${c.name}\nClick: open primer in the side panel`,
				},
			});
			tile.setCssProps({
				'--mtg-hand-angle': `${(offset * step).toFixed(2)}deg`,
				'--mtg-hand-drop': `${(offset * offset * step * 0.6).toFixed(2)}px`,
			});
			cardImage(tile.createDiv({ cls: 'mtg-hand-face' }), c);
			if (bottom) tile.createDiv({ cls: 'mtg-playtest-tag is-bottom', text: 'Bottom' });
			if (game.drawn === i) tile.createDiv({ cls: 'mtg-playtest-tag is-drawn', text: 'Drawn' });
			tile.addEventListener('click', (e) => {
				if (!game.toBottom) return openCard(plugin, c, sourcePath, e);
				e.preventDefault();
				e.stopPropagation();
				update(toggleBottom(game, i));
			});
		});

		const library = table.createDiv({ cls: 'mtg-playtest-zone is-library' });
		library.createDiv({ cls: 'mtg-playtest-library', text: String(game.library.length), attr: { title: 'Cards in library' } });
		library.createDiv({ cls: 'mtg-playtest-zone-label', text: 'Library' });
	};
	update(sample.game ?? newHand(sample.deck));
}

function cardImage(parent: HTMLElement, c: DeckCard): void {
	const placeholder = () => parent.createDiv({ cls: 'mtg-deck-placeholder', text: c.name });
	if (!c.imageUrl) {
		placeholder();
		return;
	}
	const img = parent.createEl('img', { attr: { src: c.imageUrl, alt: c.name, loading: 'lazy' } });
	img.addEventListener('error', () => {
		img.remove();
		placeholder();
	});
}

function isLand(c: DeckCard): boolean {
	const type = c.card?.card_faces?.[0]?.type_line ?? c.card?.type_line ?? '';
	return /\bLand\b/.test(type.split(' // ')[0] ?? '');
}

function plural(n: number, word: string): string {
	return `${n} ${word}${n === 1 ? '' : 's'}`;
}
