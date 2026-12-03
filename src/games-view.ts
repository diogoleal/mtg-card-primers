import { MarkdownRenderChild, MarkdownRenderer, Modal, Setting, setIcon, type App, type MarkdownPostProcessorContext } from 'obsidian';
import type { ScryfallCard } from './card';
import { editBlock } from './deck';
import { chronological, fold, gameLine, gameStats, joinOpponents, parseGames, shortNameMatch, splitOpponents, type Game, type GameResult, type GameStats, type Reason } from './games';
import type MtgCardPrimersPlugin from './main';
import { replaceManaInElement } from './mana';
import { openCard } from './swap-view';

const RESULTS: Record<GameResult, { label: string; letter: string }> = {
	win: { label: 'Win', letter: 'W' },
	loss: { label: 'Loss', letter: 'L' },
	draw: { label: 'Draw', letter: 'D' },
};

/** Games listed before "Show all". */
const SHOWN = 10;

/** An opponent's commander, with the card it was found as. */
interface Opponent {
	name: string;
	card: ScryfallCard | null;
}

interface Context {
	plugin: MtgCardPrimersPlugin;
	sourcePath: string;
	opponents: Map<Game, Opponent[]>;
	/** Card for an opponent's name as the stats group it. */
	byKey: Map<string, Opponent>;
	markdown: (parent: HTMLElement, cls: string, text: string) => Promise<void>;
}

/**
 * ```mtg-games
 * 2026-11-28: win vs Atraxa, Yuriko, Krenko — Pitiless Plunderer loop
 * 2026-11-21: loss vs Kinnan; Tymna the Weaver — mana screw
 * ```
 * The games a deck played: its record, how it does against each commander, and why it wins or loses.
 */
export async function renderGamesBlock(
	plugin: MtgCardPrimersPlugin,
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext,
): Promise<void> {
	const parsed = parseGames(source);
	const root = el.createDiv({ cls: 'mtg-games' });
	const header = root.createDiv({ cls: 'mtg-games-header' });
	const titleEl = header.createDiv({ cls: 'mtg-games-title' });
	setIcon(titleEl.createSpan({ cls: 'mtg-games-title-icon' }), 'trophy');
	titleEl.createSpan({ text: parsed.title ?? 'Games' });
	const log = header.createEl('button', { cls: 'mtg-games-log', attr: { 'aria-label': 'Log a game' } });
	setIcon(log.createSpan({ cls: 'mtg-games-log-icon' }), 'plus');
	log.createSpan({ text: 'Log game' });
	log.addEventListener('mousedown', (e) => e.preventDefault()); // Live Preview: keep the cursor out of the block
	log.addEventListener('click', (e) => {
		e.preventDefault();
		e.stopPropagation();
		void askGame(plugin.app).then((line) => {
			if (line) void editBlock(plugin, source, el, ctx, (src) => appendLine(src, line), ['mtg-games']);
		});
	});

	const child = new MarkdownRenderChild(root);
	ctx.addChild(child);
	const markdown = async (parent: HTMLElement, cls: string, text: string) => {
		const box = parent.createDiv({ cls });
		await MarkdownRenderer.render(plugin.app, text, box, ctx.sourcePath, child);
		if (plugin.settings.manaSymbols) replaceManaInElement(box);
	};

	if (!parsed.games.length) {
		root.createDiv({
			cls: 'mtg-games-empty-hint',
			text: 'Write one game per line: 2026-11-28: win vs Atraxa, Yuriko, Krenko — how it won',
		});
		if (parsed.notes.length) await markdown(root, 'mtg-games-notes', parsed.notes.join('\n'));
		return;
	}

	// The opponents' commanders on Scryfall: art, links, and the same commander however it was written.
	const names = [...new Set(parsed.games.flatMap((g) => g.opponents))];
	let found: (ScryfallCard | null)[] = names.map(() => null);
	if (names.length) {
		const loading = root.createDiv({ cls: 'mtg-card-loading', text: 'Loading commanders…' });
		try {
			found = await plugin.scryfall.cards(names.map((name) => ({ name })));
		} catch (e) {
			root.createDiv({ cls: 'mtg-card-warning', text: `Scryfall unavailable (${e instanceof Error ? e.message : String(e)}).` });
		}
		loading.remove();
	}
	const cardOf = new Map(names.map((n, i) => [n, found[i] ?? null]));
	const byName = new Map(found.filter((c): c is ScryfallCard => !!c).map((c) => [c.name, c]));
	const joined = parsed.games.map((g) => joinOpponents(g.opponents, g.opponents.map((o) => cardOf.get(o)?.name ?? null)));
	// Short names Scryfall can't tell apart ("Atraxa") are the commander written in full elsewhere in the block.
	const full = joined.flat().flatMap((o) => (o.card ? [o.card] : []));
	const opponents = new Map<Game, Opponent[]>();
	const games: Game[] = parsed.games.map((g, i) => {
		const list = joined[i]!.map(({ name, card }) => {
			const match = card ?? shortNameMatch(name, full);
			return { name, card: match ? (byName.get(match) ?? null) : null };
		});
		const game = { ...g, opponents: list.map((o) => o.card?.name ?? o.name) };
		opponents.set(game, list);
		return game;
	});
	const byKey = new Map<string, Opponent>();
	for (const list of opponents.values()) {
		for (const o of list) {
			const key = fold(o.card?.name ?? o.name);
			if (!byKey.has(key)) byKey.set(key, o);
		}
	}

	const stats = gameStats(games);
	const context: Context = { plugin, sourcePath: ctx.sourcePath, opponents, byKey, markdown };

	renderSummary(root, stats);
	await renderList(root, games, context);
	if (stats.opponents.length) renderOpponents(root, stats, context);
	if (stats.winReasons.length || stats.lossReasons.length) await renderReasons(root, stats, context);
	if (parsed.notes.length) await markdown(root, 'mtg-games-notes', parsed.notes.join('\n'));
}

/** Win rate, record, streak and the last games as dots. */
function renderSummary(root: HTMLElement, s: GameStats): void {
	const summary = root.createDiv({ cls: 'mtg-games-summary' });
	const rate = summary.createDiv({ cls: 'mtg-games-rate' });
	rate.createDiv({ cls: 'mtg-games-rate-value', text: percent(s.winRate) });
	rate.createDiv({ cls: 'mtg-games-rate-label', text: 'win rate' });

	const facts = summary.createDiv({ cls: 'mtg-games-facts' });
	const record = facts.createDiv({ cls: 'mtg-games-record' });
	record.createSpan({ cls: 'mtg-games-count is-win', text: `${s.wins}W` });
	record.createSpan({ cls: 'mtg-games-count is-loss', text: `${s.losses}L` });
	if (s.draws) record.createSpan({ cls: 'mtg-games-count is-draw', text: `${s.draws}D` });
	record.createSpan({ cls: 'mtg-games-total', text: plural(s.games, 'game') });

	const chips = facts.createDiv({ cls: 'mtg-games-chips' });
	if (s.expected !== undefined) {
		const above = s.winRate - s.expected;
		chips.createSpan({
			cls: `mtg-games-chip ${above > 0.005 ? 'is-win' : above < -0.005 ? 'is-loss' : ''}`,
			text: `${percent(s.expected)} expected`,
			attr: { title: 'The win rate by chance: one game in the number of players at the table' },
		});
	}
	if (s.streak && s.streak.count > 1) {
		chips.createSpan({
			cls: `mtg-games-chip is-${s.streak.result}`,
			text: `${s.streak.count} ${s.streak.result === 'win' ? 'wins' : s.streak.result === 'loss' ? 'losses' : 'draws'} in a row`,
		});
	}

	const form = facts.createDiv({ cls: 'mtg-games-form', attr: { 'aria-label': 'Last games, oldest first' } });
	for (const r of s.form) form.createSpan({ cls: `mtg-games-dot is-${r}`, text: RESULTS[r].letter, attr: { title: RESULTS[r].label } });
}

/** The games, most recent first; past ten behind "Show all". */
async function renderList(root: HTMLElement, games: Game[], context: Context): Promise<void> {
	const section = root.createDiv({ cls: 'mtg-games-section' });
	const scroll = section.createDiv({ cls: 'mtg-games-table-scroll' });
	const table = scroll.createEl('table', { cls: 'mtg-games-table' });
	const details = games.some((g) => g.details.length);
	const notes = games.some((g) => g.note);
	const head = table.createEl('thead').createEl('tr');
	for (const title of ['Date', 'Result', 'Opponents', ...(details ? ['Details'] : []), ...(notes ? ['How it went'] : [])]) {
		head.createEl('th', { text: title });
	}
	const body = table.createEl('tbody');
	const recent = chronological(games).reverse();
	const renderRows = async (rows: Game[]) => {
		for (const g of rows) await renderGame(body, g, context, details, notes);
	};
	await renderRows(recent.slice(0, SHOWN));
	if (recent.length > SHOWN) {
		const more = section.createEl('button', { cls: 'mtg-games-more', text: `Show all ${recent.length} games` });
		more.addEventListener('click', (e) => {
			e.preventDefault();
			e.stopPropagation(); // Live Preview: don't move the cursor into the block
			more.remove();
			void renderRows(recent.slice(SHOWN));
		});
	}
}

async function renderGame(body: HTMLElement, g: Game, context: Context, details: boolean, notes: boolean): Promise<void> {
	const row = body.createEl('tr', { cls: `is-${g.result}` });
	row.createEl('td', { cls: 'mtg-games-date', text: g.date ? formatDate(g.date) : '' });
	row.createEl('td').createSpan({ cls: `mtg-games-badge is-${g.result}`, text: RESULTS[g.result].label });
	const vs = row.createEl('td').createDiv({ cls: 'mtg-games-vs' });
	for (const o of context.opponents.get(g) ?? []) opponentLink(vs, o, context, 'mtg-games-opponent');
	if (details) {
		const cell = row.createEl('td');
		for (const d of g.details) cell.createSpan({ cls: 'mtg-games-detail', text: d });
	}
	if (notes) {
		const cell = row.createEl('td');
		if (g.note) await context.markdown(cell, 'mtg-games-note', g.note);
	}
}

/** How the deck does against each commander it played. */
function renderOpponents(root: HTMLElement, s: GameStats, context: Context): void {
	const section = root.createDiv({ cls: 'mtg-games-section' });
	section.createDiv({ cls: 'mtg-deck-group-title', text: 'Against' });
	const table = section.createDiv({ cls: 'mtg-games-table-scroll' }).createEl('table', { cls: 'mtg-games-table' });
	const head = table.createEl('thead').createEl('tr');
	head.createEl('th', { text: 'Commander' });
	for (const title of ['Games', 'Wins', 'Losses', 'Win rate']) head.createEl('th', { cls: 'mtg-games-number', text: title });
	const body = table.createEl('tbody');
	for (const r of s.opponents) {
		const o = context.byKey.get(fold(r.name)) ?? { name: r.name, card: null };
		const losses = r.games - r.wins;
		const row = body.createEl('tr');
		opponentLink(row.createEl('td'), o, context, 'mtg-games-opponent');
		row.createEl('td', { cls: 'mtg-games-number', text: String(r.games) });
		row.createEl('td', { cls: 'mtg-games-number', text: String(r.wins) });
		row.createEl('td', { cls: 'mtg-games-number', text: String(losses) });
		row.createEl('td', {
			cls: `mtg-games-number mtg-games-opponent-record ${r.wins > losses ? 'is-win' : r.wins < losses ? 'is-loss' : ''}`,
			text: percent(r.wins / r.games),
		});
	}
}

/** Art and name of a commander; click opens its primer in the side panel. */
function opponentLink(parent: HTMLElement, o: Opponent, context: Context, cls: string): void {
	const name = o.card?.name ?? o.name;
	const link = parent.createEl('a', { cls, href: '#', attr: { title: `${name}\nClick: open primer in the side panel` } });
	const avatar = link.createSpan({ cls: 'mtg-games-avatar' });
	const images = o.card?.image_uris ?? o.card?.card_faces?.[0]?.image_uris;
	if (images?.art_crop) {
		const img = avatar.createEl('img', { attr: { src: images.art_crop, alt: '', loading: 'lazy' } });
		img.addEventListener('error', () => img.remove());
	}
	link.createSpan({ text: o.card ? shortName(o.card.name) : o.name });
	link.addEventListener('click', (e) => openCard(e, context.plugin, { name }, o.card, context.sourcePath));
}

/** The notes of the games, counted: what wins the games and what loses them. */
async function renderReasons(root: HTMLElement, s: GameStats, context: Context): Promise<void> {
	const section = root.createDiv({ cls: 'mtg-games-section mtg-games-reasons' });
	const column = async (title: string, cls: string, reasons: Reason[]) => {
		if (!reasons.length) return;
		const box = section.createDiv({ cls: `mtg-games-reason-column ${cls}` });
		box.createDiv({ cls: 'mtg-deck-group-title', text: title });
		const text = reasons.slice(0, 6).map((r) => `- ${r.text}${r.count > 1 ? ` **×${r.count}**` : ''}`).join('\n');
		await context.markdown(box, 'mtg-games-reason-list', text);
	};
	await column('How it wins', 'is-win', s.winReasons);
	await column('Why it loses', 'is-loss', s.lossReasons);
}

/** "Atraxa, Praetors' Voice" → "Atraxa"; front face of a double-faced card. */
function shortName(name: string): string {
	return (name.split(' // ')[0] ?? name).split(', ')[0] ?? name;
}

function formatDate(iso: string): string {
	const [y, m, d] = iso.split('-').map(Number);
	const date = new Date(y!, (m ?? 1) - 1, d ?? 1);
	return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function percent(n: number): string {
	return `${Math.round(n * 100)}%`;
}

function plural(n: number, word: string): string {
	return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** The block's source with a game added after the last line. */
function appendLine(source: string, line: string): string {
	const body = source.replace(/\s+$/, '');
	return body ? `${body}\n${line}` : line;
}

/** Asks for a game (result, date, opponents, how it went) and gives its line, or null when cancelled. */
export function askGame(app: App): Promise<string | null> {
	return new Promise((resolve) => {
		new GameModal(app, resolve).open();
	});
}

class GameModal extends Modal {
	private result: GameResult = 'win';
	private date = today();
	private opponents = '';
	private note = '';
	private done = false;

	constructor(
		app: App,
		private onDone: (line: string | null) => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.titleEl.setText('Log a game');
		this.modalEl.addClass('mtg-games-modal');

		const results = new Setting(contentEl).setName('Result');
		const buttons = (Object.keys(RESULTS) as GameResult[]).map((r) => {
			let button!: HTMLButtonElement;
			results.addButton((b) => {
				button = b.buttonEl;
				b.setButtonText(RESULTS[r].label).onClick(() => select(r));
			});
			return [r, button] as const;
		});
		const select = (r: GameResult) => {
			this.result = r;
			for (const [key, button] of buttons) {
				button.toggleClass('mod-cta', key === r);
				button.setAttr('aria-pressed', String(key === r));
			}
		};
		select(this.result);

		new Setting(contentEl).setName('Date').addText((t) => {
			t.inputEl.type = 'date';
			t.setValue(this.date).onChange((v) => (this.date = v));
		});
		new Setting(contentEl)
			.setName('Opponents')
			.setDesc("Their commanders, separated by commas (or by ; when a name has a comma).")
			.addText((t) => {
				t.setPlaceholder('Atraxa, Yuriko, Krenko').onChange((v) => (this.opponents = v));
				window.setTimeout(() => t.inputEl.focus(), 0);
			});
		new Setting(contentEl)
			.setName('How it went')
			.setDesc('How the deck won, or why it lost.')
			.addText((t) => t.setPlaceholder('Pitiless Plunderer loop').onChange((v) => (this.note = v)));

		new Setting(contentEl)
			.addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((b) =>
				b
					.setButtonText('Add game')
					.setCta()
					.onClick(() => this.submit()),
			);
		contentEl.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' && !e.isComposing) {
				e.preventDefault();
				this.submit();
			}
		});
	}

	private submit(): void {
		this.done = true;
		const line = gameLine({
			date: /^\d{4}-\d{2}-\d{2}$/.test(this.date) ? this.date : undefined,
			result: this.result,
			opponents: splitOpponents(this.opponents),
			details: [],
			note: this.note.trim() || undefined,
		});
		this.onDone(line);
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.done) this.onDone(null);
	}
}

/** Today as YYYY-MM-DD, in local time. */
export function today(): string {
	const d = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
