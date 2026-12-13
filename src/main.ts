import { Editor, MarkdownView, Notice, Plugin, TFile, type WorkspaceLeaf } from 'obsidian';
import { blockText, cardBlockText, sharedBlockText, type BlockKind, type BlockText } from './blocks';
import { toCardInfo, type CardInfo, type ScryfallCard } from './card';
import { renderCardBlock } from './codeblock';
import { renderComboBlock } from './combo-view';
import { renderDeckBlock } from './deck';
import { CardHoverPopup } from './hover';
import { cardImageMarkdown, cardTextMarkdown, setSymbolToken } from './insert';
import { configureSetLookup, replaceManaInElement } from './mana';
import { removeRarityGradients } from './svg';
import { manaLivePreview } from './mana-editor';
import { CardSuggestModal, confirm, FolderSuggestModal, PrintSuggestModal, SymbolSuggestModal, TemplateSuggestModal } from './modal';
import { parseMoxfieldLine, type CardQuery } from './moxfield';
import { createDeckPrimer, createPrimer, createTemplate, createTemplateNotes, findPrimerByOracleId, templateFolders, type TemplateInfo } from './primers';
import { ScryfallClient } from './scryfall';
import { SpellbookClient } from './spellbook-client';
import { openCardCombos, openNoteDeckCombos } from './spellbook-view';
import { renderSwapBlock, SWAP_BLOCKS } from './swap-view';
import { renderHandBlock } from './hand-view';
import { renderSharedBlock } from './shared-view';
import { askGame, renderGamesBlock, today } from './games-view';
import { addGame } from './games';
import { exportToMoxfield } from './moxfield-export-view';
import { DEFAULT_SETTINGS, MtgCardPrimersSettings, MtgCardPrimersSettingTab } from './settings';

export default class MtgCardPrimersPlugin extends Plugin {
	settings!: MtgCardPrimersSettings;
	scryfall!: ScryfallClient;
	spellbook!: SpellbookClient;
	/** Side panel tab used for primers opened from a decklist; reused for the next card. */
	private primerLeaf: WorkspaceLeaf | null = null;

	async onload() {
		await this.loadSettings();
		this.scryfall = new ScryfallClient(this.manifest.version);
		this.spellbook = new SpellbookClient(this.manifest.version);

		this.addCommand({
			id: 'new-card-primer',
			name: 'New card primer',
			callback: () => this.pickCard('New card: name or Moxfield line', (q) => this.openOrCreate(q, false)),
		});

		this.addCommand({
			id: 'new-deck-primer',
			name: 'New deck primer',
			callback: () =>
				this.pickCard('Commander: name or Moxfield line', async (q) => {
					const card = await this.resolveCard(q);
					const file = await createDeckPrimer(this.app, this.settings, card);
					new Notice(`Deck primer created: ${file.basename}`);
					await this.openFile(file);
				}),
		});

		this.addCommand({
			id: 'create-template',
			name: 'Create template note',
			callback: () => new TemplateSuggestModal(this.app, (t) => this.pickTemplateFolder(`Save “${t.name}” in…`, (folder) => void this.createTemplate(t, folder))).open(),
		});

		this.addCommand({
			id: 'open-card-primer',
			name: 'Open card primer',
			callback: () => this.pickCard('Open card: name or Moxfield line', (q) => this.openOrCreate(q, true)),
		});

		this.addCommand({
			id: 'insert-card-text',
			name: 'Insert card text',
			editorCallback: (editor) =>
				this.pickCard('Card text: name or Moxfield line', async (q) => {
					const card = await this.scryfall.resolve(q);
					insertBlock(editor, cardTextMarkdown(card));
				}),
		});

		this.addCommand({
			id: 'insert-card-art',
			name: 'Insert card art (illustration only)',
			editorCallback: (editor) =>
				this.pickPrint('Card art: name or Moxfield line', (print) => {
					insertBlock(editor, requireMarkdown(cardImageMarkdown(print, 'art')));
				}),
		});

		this.addCommand({
			id: 'insert-card-image',
			name: 'Insert full card image (choose edition)',
			editorCallback: (editor) =>
				this.pickPrint('Card image: name or Moxfield line', (print) => {
					editor.replaceSelection(requireMarkdown(cardImageMarkdown(print, 'card')));
				}),
		});

		this.addCommand({
			id: 'insert-set-symbol',
			name: 'Insert set symbol',
			editorCallback: (editor) =>
				this.pickPrint('Set symbol: name or Moxfield line', (print) => {
					editor.replaceSelection(setSymbolToken(print));
				}),
		});

		this.addCommand({
			id: 'insert-card-block',
			name: 'Insert card block',
			editorCallback: (editor) =>
				this.pickCard('Card block: name or Moxfield line', async (q) => {
					const card = await this.scryfall.resolve(q);
					insertBlock(editor, cardBlockText({ ...q, name: card.name }));
				}),
		});

		const blocks: [BlockKind, string, string][] = [
			['mtg-deck', 'insert-decklist', 'Insert decklist'],
			['mtg-combo', 'insert-combo', 'Insert combo'],
			['mtg-hand', 'insert-opening-hand', 'Insert opening hand'],
			['mtg-sideboard', 'insert-sideboard-guide', 'Insert sideboard guide'],
			['mtg-changes', 'insert-deck-changes', 'Insert deck changes log'],
			['mtg-games', 'insert-game-log', 'Insert game log'],
		];
		for (const [kind, id, name] of blocks) {
			// With a selection (a pasted decklist), the selected lines go inside the block.
			this.addCommand({
				id,
				name,
				editorCallback: (editor) => insertBlock(editor, blockText(kind, editor.getSelection(), today())),
			});
		}

		this.addCommand({
			id: 'insert-shared-card',
			name: 'Insert shared card',
			editorCallback: (editor) => {
				if (editor.getSelection().trim()) {
					insertBlock(editor, blockText('mtg-shared', editor.getSelection(), ''));
					return;
				}
				this.pickCard('Shared card: name or Moxfield line', async (q) => {
					const card = await this.scryfall.resolve(q);
					insertBlock(editor, sharedBlockText({ ...q, name: card.name }));
				});
			},
		});

		this.addCommand({
			id: 'insert-symbol',
			name: 'Insert symbol (mana, loyalty, bracket…)',
			editorCallback: (editor) => new SymbolSuggestModal(this.app, (token) => editor.replaceSelection(token)).open(),
		});

		this.addCommand({
			id: 'open-linked-card-primer',
			name: 'Open primer of the card link at the cursor',
			editorCallback: (editor) => {
				const name = linkAtCursor(editor) ?? editor.getSelection().trim();
				const query = name ? parseMoxfieldLine(name) : null;
				if (!query) {
					new Notice('Put the cursor on a [[Card name]] link, or select a card name.');
					return;
				}
				void this.scryfall
					.resolve(query)
					.then((card) => this.openPrimer(card, 'panel'))
					.catch(showError);
			},
		});

		this.addCommand({
			id: 'log-game',
			name: 'Log a game',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== 'md') return false;
				if (!checking) {
					void askGame(this.app).then(async (line) => {
						if (!line) return;
						await this.app.vault.process(file, (note) => addGame(note, line));
						new Notice(`Game logged in ${file.basename}.`);
					});
				}
				return true;
			},
		});

		this.addCommand({
			id: 'find-deck-combos',
			name: 'Find combos in the decklist (Commander Spellbook)',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== 'md') return false;
				if (!checking) void openNoteDeckCombos(this, file).catch(showError);
				return true;
			},
		});

		this.addCommand({
			id: 'find-card-combos',
			name: 'Find combos with a card (Commander Spellbook)',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== 'md') return false;
				if (!checking) {
					this.pickCard('Combos with: name or Moxfield line', async (q) => {
						openCardCombos(this, file, (await this.scryfall.resolve(q)).name);
					});
				}
				return true;
			},
		});

		this.addCommand({
			id: 'export-to-moxfield',
			name: 'Export primer to Moxfield (copy or save)',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== 'md') return false;
				if (!checking) void exportToMoxfield(this, file).catch(showError);
				return true;
			},
		});
		this.registerEvent(
			this.app.workspace.on('file-menu', (menu, file) => {
				if (!(file instanceof TFile) || file.extension !== 'md') return;
				menu.addItem((item) =>
					item
						.setTitle('Export primer to Moxfield')
						.setIcon('clipboard-copy')
						.onClick(() => void exportToMoxfield(this, file).catch(showError)),
				);
			}),
		);

		this.addCommand({
			id: 'toggle-hover-popup',
			name: 'Toggle card previews on hover',
			callback: async () => {
				this.settings.hoverPopup = !this.settings.hoverPopup;
				await this.saveSettings();
				new Notice(`Card previews on hover: ${this.settings.hoverPopup ? 'on' : 'off'}`);
			},
		});

		this.addCommand({
			id: 'toggle-symbols',
			name: 'Toggle symbols in notes',
			callback: async () => {
				this.settings.manaSymbols = !this.settings.manaSymbols;
				await this.saveSettings();
				this.refreshSymbols();
				new Notice(`Symbols in notes: ${this.settings.manaSymbols ? 'on' : 'off'}`);
			},
		});

		configureSetLookup(
			(code) => this.scryfall.setInfo(code),
			(url) => this.scryfall.setIconSvg(url),
		);
		// Gradients are added to each window that shows a set symbol, so they are removed from all of them.
		this.register(() => this.windowDocuments().forEach(removeRarityGradients));

		this.registerMarkdownCodeBlockProcessor('mtg-card', (source, el, ctx) =>
			renderCardBlock(this, source, el, ctx),
		);
		this.registerMarkdownCodeBlockProcessor('mtg-deck', (source, el, ctx) =>
			renderDeckBlock(this, source, el, ctx),
		);
		this.registerMarkdownCodeBlockProcessor('mtg-combo', (source, el, ctx) =>
			renderComboBlock(this, source, el, ctx),
		);
		this.registerMarkdownCodeBlockProcessor('mtg-hand', (source, el, ctx) =>
			renderHandBlock(this, source, el, ctx),
		);
		this.registerMarkdownCodeBlockProcessor('mtg-shared', (source, el, ctx) =>
			renderSharedBlock(this, source, el, ctx),
		);
		this.registerMarkdownCodeBlockProcessor('mtg-games', (source, el, ctx) =>
			renderGamesBlock(this, source, el, ctx),
		);
		for (const language of Object.keys(SWAP_BLOCKS)) {
			this.registerMarkdownCodeBlockProcessor(language, (source, el, ctx) =>
				renderSwapBlock(this, language, source, el, ctx),
			);
		}

		new CardHoverPopup(this).register();

		this.registerMarkdownPostProcessor((el) => {
			if (this.settings.manaSymbols) replaceManaInElement(el);
		});
		this.registerEditorExtension(manaLivePreview(() => this.settings.manaSymbols));

		this.addSettingTab(new MtgCardPrimersSettingTab(this.app, this));
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, (await this.loadData()) as Partial<MtgCardPrimersSettings>);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	private pickCard(placeholder: string, onPick: (q: CardQuery) => Promise<void>) {
		new CardSuggestModal(this.app, this.scryfall, (q) => void onPick(q).catch(showError), placeholder).open();
	}

	/**
	 * Card, then edition. A Moxfield line with a set ("Sol Ring (C21) 263") already names the edition,
	 * so the edition list is skipped. Otherwise the list starts with the default print (see settings).
	 */
	private pickPrint(placeholder: string, onPick: (print: ScryfallCard) => void) {
		this.pickCard(placeholder, async (q) => {
			if (q.set) return onPick(await this.scryfall.resolve(q));
			const chosen = await this.resolveScryfallCard(q);

			const notice = new Notice('Fetching editions…', 0);
			let prints: ScryfallCard[];
			try {
				prints = await this.scryfall.prints(toCardInfo(chosen).oracleId);
			} finally {
				notice.hide();
			}
			const list = [chosen, ...prints.filter((p) => p.id !== chosen.id)];
			if (list.length === 1) return onPick(chosen);
			new PrintSuggestModal(this.app, list, (p) => {
				try {
					onPick(p);
				} catch (e) {
					showError(e);
				}
			}).open();
		});
	}

	/** Opens the existing primer for the card, or creates one (asking first when askBeforeCreate). */
	private async openOrCreate(query: CardQuery, askBeforeCreate: boolean): Promise<void> {
		const card = await this.resolveCard(query);

		const existing = findPrimerByOracleId(this.app, this.settings, card.oracleId);
		if (existing) {
			if (!askBeforeCreate) new Notice(`A primer for ${card.name} already exists. Opening it.`);
			await this.openFile(existing);
			return;
		}

		if (askBeforeCreate) {
			const ok = await confirm(
				this.app,
				'Primer not found',
				`There is no primer for "${card.name}" yet. Create it now?`,
				'Create primer',
			);
			if (!ok) return;
		}

		const file = await createPrimer(this.app, this.settings, card);
		new Notice(`Primer created: ${file.basename}`);
		await this.openFile(file);
	}

	/**
	 * Opens the card's primer, creating it (with this printing's data) when there is none yet.
	 * 'panel': in a right sidebar tab, so the note it was opened from stays visible. 'tab': in a new tab.
	 */
	async openPrimer(card: ScryfallCard, where: 'panel' | 'tab'): Promise<void> {
		try {
			const info = toCardInfo(card);
			let file = findPrimerByOracleId(this.app, this.settings, info.oracleId);
			if (!file) {
				file = await createPrimer(this.app, this.settings, info);
				new Notice(`Primer created: ${file.basename}`);
			}
			const leaf = where === 'tab' ? this.app.workspace.getLeaf('tab') : this.primerPanel();
			if (!leaf) return;
			await leaf.openFile(file);
			const { workspace } = this.app;
			if (where === 'panel' && workspace.rightSplit.collapsed) workspace.rightSplit.expand();
			workspace.setActiveLeaf(leaf, { focus: true });
		} catch (e) {
			showError(e);
		}
	}

	private primerPanel(): WorkspaceLeaf | null {
		const { workspace } = this.app;
		const leaf = this.primerLeaf;
		// Still open, and still in the right sidebar (the user may have closed or dragged it).
		if (leaf && leaf.getRoot() === workspace.rightSplit && workspace.getLeavesOfType('markdown').includes(leaf)) {
			return leaf;
		}
		this.primerLeaf = workspace.getRightLeaf(false);
		return this.primerLeaf;
	}

	private async resolveCard(query: CardQuery): Promise<CardInfo> {
		return toCardInfo(await this.resolveScryfallCard(query));
	}

	/** The card the user asked for, in the preferred print (see settings). */
	private async resolveScryfallCard(query: CardQuery): Promise<ScryfallCard> {
		const card = await this.scryfall.resolve(query);
		if (this.settings.preferredPrint === 'latest') {
			return (await this.scryfall.latestPaperPrint(toCardInfo(card).oracleId)) ?? card;
		}
		return card;
	}

	/** Draws the open notes again after the symbols setting changes (editor and reading view). */
	refreshSymbols(): void {
		this.app.workspace.updateOptions();
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof MarkdownView) leaf.view.previewMode.rerender(true);
		});
	}

	/** The main window's document and each open popout window's. */
	windowDocuments(): Document[] {
		const docs = new Set<Document>([this.app.workspace.containerEl.ownerDocument]);
		this.app.workspace.iterateAllLeaves((leaf) => docs.add(leaf.view.containerEl.ownerDocument));
		return [...docs];
	}

	/** One of the plugin's templates as a new note in Templates/, used by its template setting if that one is empty. */
	async createTemplate(template: TemplateInfo, folder: string): Promise<void> {
		try {
			const { file, linked } = await createTemplate(this.app, this.settings, template, folder);
			if (linked) await this.saveSettings();
			const setting = template.kind === 'card' ? 'Template' : 'Deck primer template';
			const used = linked ? `; new ${template.kind} primers now use it` : `. To use it, pick it in "${setting}" in the settings`;
			new Notice(`Template created: ${file.path}${used}.`);
			await this.openFile(file);
		} catch (e) {
			new Notice(`Could not create the template: ${e instanceof Error ? e.message : String(e)}`);
		}
	}

	/** Asks for the folder new template notes go in. */
	pickTemplateFolder(placeholder: string, onPick: (folder: string) => void): void {
		new FolderSuggestModal(this.app, templateFolders(this.app, this.settings), onPick, placeholder).open();
	}

	/** Asks for a folder, then saves the two default templates there; `done` runs once they are saved. */
	createTemplateNotes(done?: () => void): void {
		this.pickTemplateFolder('Save the default templates in…', (folder) => void this.saveTemplateNotes(folder).then(done));
	}

	private async saveTemplateNotes(folder: string): Promise<void> {
		try {
			const { card, created, linked } = await createTemplateNotes(this.app, this.settings, folder);
			if (linked) await this.saveSettings();
			const made = created ? `${created} template note${created > 1 ? 's' : ''} created` : 'The template notes already exist';
			const used = linked ? '; new primers now use them' : '';
			new Notice(`${made} in ${card.parent?.path ?? folder}${used}.`);
			await this.openFile(card);
		} catch (e) {
			new Notice(`Could not create the template notes: ${e instanceof Error ? e.message : String(e)}`);
		}
	}

	private async openFile(file: TFile) {
		await this.app.workspace.getLeaf(false).openFile(file);
	}
}

function showError(e: unknown): void {
	console.error('[mtg-card-primers]', e);
	new Notice(`MTG Card Primers: ${e instanceof Error ? e.message : String(e)}`);
}

/**
 * Inserts Markdown as its own block, separated by blank lines from the text around it.
 * Without the blank line after, text that follows a blockquote would be pulled into it.
 */
function insertBlock(editor: Editor, markdown: string | BlockText): void {
	const { markdown: text, cursor } = typeof markdown === 'string' ? { markdown, cursor: undefined } : markdown;
	const from = editor.getCursor('from');
	const to = editor.getCursor('to');
	const before = editor.getLine(from.line).slice(0, from.ch);
	const after = editor.getLine(to.line).slice(to.ch);
	const prevLine = from.line > 0 ? editor.getLine(from.line - 1) : '';
	const nextLine = to.line + 1 < editor.lineCount() ? editor.getLine(to.line + 1) : '';
	const prefix = before.trim() !== '' ? '\n\n' : prevLine.trim() !== '' ? '\n' : '';
	const suffix = after.trim() !== '' ? '\n\n' : nextLine.trim() !== '' ? '\n' : '';
	const start = editor.posToOffset(from);
	editor.replaceSelection(`${prefix}${text}${suffix}`);
	// A new block: the cursor on the first line to fill in.
	if (cursor !== undefined) editor.setCursor(editor.offsetToPos(start + prefix.length + cursor));
}


/** The target of the [[wikilink]] under the cursor ("Sol Ring" in "[[Sol Ring|the ring]]"). */
function linkAtCursor(editor: Editor): string | null {
	const { line, ch } = editor.getCursor();
	for (const m of editor.getLine(line).matchAll(/\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g)) {
		if (m.index <= ch && ch <= m.index + m[0].length) return m[1]!.trim();
	}
	return null;
}

/** Card images are missing for a few cards (some digital-only printings). */
function requireMarkdown(markdown: string): string {
	if (!markdown) throw new Error('Scryfall has no image for this printing.');
	return markdown;
}
