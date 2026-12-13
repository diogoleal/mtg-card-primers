import { Modal, Notice, setIcon, type TFile } from 'obsidian';
import { comboStyle } from './combo';
import { cardKey } from './deck-combos';
import { parseDecklist } from './decklist';
import type MtgCardPrimersPlugin from './main';
import { appendManaText } from './mana';
import { frontFaceName } from './moxfield';
import {
	addComboBlock,
	bracketHint,
	noteHasCombo,
	textLines,
	variantBlock,
	variantPrerequisites,
	variantResults,
	variantTitle,
	variantUrl,
	type BracketHint,
	type SpellbookDeckCard,
	type SpellbookVariant,
} from './spellbook';

/** Rows drawn at a time: a deck can be one card away from hundreds of combos. */
const PAGE = 30;
const MAIN_SECTIONS = ['Commander', 'Companion', 'Deck'];

interface ComboList {
	label: string;
	combos: SpellbookVariant[];
	empty: string;
}

interface Results {
	/** "20 combos in the deck…" */
	summary: string;
	bracket?: BracketHint;
	lists: ComboList[];
	/** The deck's cards, to point out the piece it lacks. */
	deck?: Set<string>;
}

/** Combos of a deck: the complete ones, the ones a card away and the bracket they point to. */
export function openDeckCombos(plugin: MtgCardPrimersPlugin, file: TFile, title: string, load: () => Promise<SpellbookDeckCard[]>): void {
	new ComboModal(plugin, file, `Combos in ${title}`, async () => {
		const cards = await load();
		const { estimate, complete, almost } = await plugin.spellbook.deckCombos(cards);
		return {
			summary: `${complete.length} ${complete.length === 1 ? 'combo' : 'combos'} in the deck`,
			bracket: bracketHint(estimate),
			lists: [
				{ label: 'In the deck', combos: complete, empty: 'Commander Spellbook knows no combo with only these cards.' },
				{ label: 'One card away', combos: almost, empty: 'No combo is one card away.' },
			],
			deck: new Set(cards.map((c) => cardKey(c.name))),
		};
	}).open();
}

/** Combos of the first decklist in a note. */
export async function openNoteDeckCombos(plugin: MtgCardPrimersPlugin, file: TFile): Promise<void> {
	const source = firstDecklist(await plugin.app.vault.cachedRead(file));
	const entries = source === null ? [] : mainEntries(source);
	if (!entries.length) {
		new Notice('This note has no mtg-deck block with cards.');
		return;
	}
	openDeckCombos(plugin, file, (source && parseDecklist(source).title) || file.basename, async () => {
		const found = await plugin.scryfall.cards(entries.map((e) => e.query));
		return entries.map((e, i) => ({ name: found[i]?.name ?? e.query.name, quantity: e.quantity, commander: e.commander }));
	});
}

/** Combos that use a card, the most played first. */
export function openCardCombos(plugin: MtgCardPrimersPlugin, file: TFile, name: string): void {
	new ComboModal(plugin, file, `Combos with ${frontFaceName(name)}`, async () => {
		const { combos, total } = await plugin.spellbook.cardCombos(name);
		return {
			summary: total > combos.length ? `The ${combos.length} most played of ${total} combos` : `${total} ${total === 1 ? 'combo' : 'combos'}`,
			lists: [{ label: 'Combos', combos, empty: 'Commander Spellbook knows no combo with this card.' }],
		};
	}).open();
}

function mainEntries(source: string) {
	return parseDecklist(source)
		.sections.filter((s) => MAIN_SECTIONS.includes(s.name))
		.flatMap((s) => s.entries.map((e) => ({ query: e.query, quantity: e.quantity, commander: s.name === 'Commander' })));
}

function firstDecklist(note: string): string | null {
	const match = /^[ \t]*(`{3,}|~{3,})[ \t]*mtg-deck\b[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*\r?$/m.exec(note);
	return match ? match[2]! : null;
}

class ComboModal extends Modal {
	private results: Results | null = null;
	private active = 0;
	private filter = '';
	private shown = PAGE;
	private inNote: (variant: SpellbookVariant) => boolean = () => false;
	private listEl!: HTMLElement;

	constructor(
		private plugin: MtgCardPrimersPlugin,
		private file: TFile,
		private heading: string,
		private load: () => Promise<Results>,
	) {
		super(plugin.app);
	}

	onOpen(): void {
		this.titleEl.setText(this.heading);
		this.modalEl.addClass('mtg-spellbook-modal');
		this.contentEl.createDiv({ cls: 'mtg-spellbook-status', text: 'Asking Commander Spellbook…' });
		void this.start();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private async start(): Promise<void> {
		try {
			const results = await this.load();
			this.inNote = noteHasCombo(await this.app.vault.cachedRead(this.file));
			this.results = results;
			this.draw(results);
		} catch (e) {
			this.contentEl.empty();
			this.contentEl.createDiv({ cls: 'mtg-card-warning', text: e instanceof Error ? e.message : String(e) });
		}
	}

	private draw(results: Results): void {
		const { contentEl } = this;
		contentEl.empty();

		const summary = contentEl.createDiv({ cls: 'mtg-spellbook-summary' });
		summary.createSpan({ text: results.summary });
		if (results.bracket) {
			const { range, meaning, reasons } = results.bracket;
			const line = summary.createDiv({ cls: 'mtg-spellbook-bracket' });
			line.createSpan({ cls: 'mtg-spellbook-bracket-range', text: range ? `Bracket ${range}` : 'No bracket' });
			line.createSpan({ text: `${meaning} (estimate)` });
			if (reasons.length) {
				const list = summary.createEl('ul', { cls: 'mtg-spellbook-reasons' });
				for (const reason of reasons) list.createEl('li', { text: reason });
			}
		}

		const bar = contentEl.createDiv({ cls: 'mtg-spellbook-bar' });
		if (results.lists.length > 1) {
			const tabs = bar.createDiv({ cls: 'mtg-deck-toggle', attr: { role: 'group', 'aria-label': 'Combos to show' } });
			const buttons = results.lists.map((list, i) => {
				const button = tabs.createEl('button', { text: `${list.label} (${list.combos.length})` });
				button.addEventListener('click', () => choose(i));
				return button;
			});
			const choose = (index: number) => {
				this.active = index;
				this.shown = PAGE;
				buttons.forEach((b, i) => {
					b.toggleClass('is-active', i === index);
					b.setAttr('aria-pressed', String(i === index));
				});
				if (this.listEl) this.drawList();
			};
			choose(this.active);
		}
		const search = bar.createEl('input', { type: 'search', attr: { placeholder: 'Filter by card or result…', 'aria-label': 'Filter combos' } });
		search.addEventListener('input', () => {
			this.filter = cardKey(search.value);
			this.shown = PAGE;
			this.drawList();
		});

		this.listEl = contentEl.createDiv({ cls: 'mtg-spellbook-list' });
		this.drawList();
		contentEl.createDiv({ cls: 'mtg-spellbook-credit' }, (el) => {
			el.appendText('Combos and bracket estimate by ');
			el.createEl('a', { text: 'Commander Spellbook', href: 'https://commanderspellbook.com/' });
			el.appendText('.');
		});
	}

	private drawList(): void {
		const list = this.results?.lists[this.active];
		if (!list) return;
		this.listEl.empty();
		const combos = this.filter ? list.combos.filter((v) => searchText(v).includes(this.filter)) : list.combos;
		if (!combos.length) {
			this.listEl.createDiv({ cls: 'mtg-spellbook-status', text: list.combos.length ? 'No combo matches the filter.' : list.empty });
			return;
		}
		for (const combo of combos.slice(0, this.shown)) this.drawCombo(combo);
		const left = combos.length - this.shown;
		if (left > 0) {
			const more = this.listEl.createEl('button', { cls: 'mtg-spellbook-more', text: `Show more (${left} left)` });
			more.addEventListener('click', () => {
				this.shown += PAGE;
				this.drawList();
			});
		}
	}

	private drawCombo(combo: SpellbookVariant): void {
		const { main, other } = variantResults(combo);
		const row = this.listEl.createDiv({ cls: 'mtg-spellbook-combo' });
		const head = row.createDiv({ cls: 'mtg-spellbook-head' });

		const pieces = head.createDiv({ cls: 'mtg-spellbook-pieces' });
		const plus = () => {
			if (pieces.childElementCount) pieces.createSpan({ cls: 'mtg-deck-combo-plus', text: ' + ' });
		};
		for (const { card } of combo.uses) {
			plus();
			const name = frontFaceName(card.name);
			const missing = !!this.results?.deck && !this.results.deck.has(cardKey(name));
			// The same link a note has, so hovering it shows the card.
			const link = pieces.createEl('a', { cls: 'internal-link', text: name, attr: { 'data-href': name } });
			link.toggleClass('is-missing', missing);
			if (missing) pieces.createSpan({ cls: 'mtg-spellbook-missing', text: 'not in the deck' });
		}
		for (const { template } of combo.requires) {
			plus();
			pieces.createSpan({ cls: 'mtg-spellbook-template', text: template.name });
		}

		const add = head.createEl('button', { cls: 'mtg-spellbook-add' });
		const added = () => {
			add.setText('In the note');
			add.disabled = true;
		};
		if (this.inNote(combo)) added();
		else {
			add.setText('Add to note');
			add.addEventListener('click', () => {
				add.disabled = true;
				this.app.vault
					.process(this.file, (note) => addComboBlock(note, variantBlock(combo)))
					.then((note) => {
						this.inNote = noteHasCombo(note);
						added();
						new Notice(`Combo added to ${this.file.basename}.`);
					})
					.catch((e: unknown) => {
						add.disabled = false;
						new Notice(`Could not add the combo: ${e instanceof Error ? e.message : String(e)}`);
					});
			});
		}

		const chips = row.createDiv({ cls: 'mtg-deck-combos mtg-spellbook-results' });
		for (const result of main.length ? main : other) {
			const { icon, tone } = comboStyle(result);
			const chip = chips.createSpan({ cls: `mtg-deck-combo-label mtg-spellbook-result is-${tone}` });
			setIcon(chip.createSpan({ cls: 'mtg-deck-combo-icon' }), icon);
			chip.createSpan({ text: result });
		}

		const details = row.createEl('details', { cls: 'mtg-spellbook-details' });
		details.createEl('summary', { text: 'How it works' });
		// Drawn when opened: most rows never are.
		details.addEventListener('toggle', () => {
			if (details.open && details.childElementCount === 1) this.drawDetails(details, combo, main.length ? other : []);
		});
	}

	private drawDetails(parent: HTMLElement, combo: SpellbookVariant, other: string[]): void {
		const list = (tag: 'ul' | 'ol', lines: string[]) => {
			const el = parent.createEl(tag);
			for (const line of lines) appendManaText(el.createEl('li'), line);
		};
		const prerequisites = variantPrerequisites(combo);
		if (prerequisites.length) list('ul', prerequisites);
		list('ol', textLines(combo.description));
		for (const note of textLines(combo.notes)) appendManaText(parent.createEl('p'), note);
		if (other.length) parent.createEl('p', { text: `Also: ${other.join(', ')}.` });
		parent.createEl('a', { text: 'See it on Commander Spellbook', href: variantUrl(combo), attr: { 'aria-label': variantTitle(combo) } });
	}
}

function searchText(combo: SpellbookVariant): string {
	const { main, other } = variantResults(combo);
	const names = [...combo.uses.map((u) => u.card.name), ...combo.requires.map((r) => r.template.name)];
	return [...names.map(cardKey), ...main, ...other].join(' ').toLowerCase();
}
