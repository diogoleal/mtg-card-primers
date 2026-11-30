import { Modal, normalizePath, Notice, Setting, TFile } from 'obsidian';
import type MtgCardPrimersPlugin from './main';
import { exportNeeds, toMoxfield, type ExportLookup } from './moxfield-export';
import { frontFaceName } from './moxfield';

/**
 * "Export primer to Moxfield": the note as a Moxfield primer, shown before you copy it
 * or save it as "<note> (Moxfield).md" next to the note.
 */
export async function exportToMoxfield(plugin: MtgCardPrimersPlugin, file: TFile): Promise<void> {
	const { app } = plugin;
	const note = await app.vault.cachedRead(file);
	const needs = exportNeeds(note);
	const notice = new Notice('Looking up the cards…', 0);
	let lookup: ExportLookup;
	try {
		lookup = await buildLookup(plugin, file, needs);
	} finally {
		notice.hide();
	}
	new MoxfieldExportModal(plugin, file, toMoxfield(note, lookup)).open();
}

async function buildLookup(plugin: MtgCardPrimersPlugin, file: TFile, needs: ReturnType<typeof exportNeeds>): Promise<ExportLookup> {
	const { app } = plugin;
	const mtgName = (f: TFile): string | null => {
		const name: unknown = app.metadataCache.getFileCache(f)?.frontmatter?.['mtg_name'];
		return typeof name === 'string' ? name : null;
	};

	// A [[link]] to a card primer is that card; a link to no note may be a card; links to other notes are not.
	const links = new Map<string, string | null>();
	const unresolved: string[] = [];
	for (const target of needs.links) {
		const dest = app.metadataCache.getFirstLinkpathDest(target, file.path);
		if (dest) links.set(target, mtgName(dest));
		else unresolved.push(target);
	}

	const blockCards = new Map<string, string | null>();
	try {
		const found = await plugin.scryfall.cards([...needs.cards, ...unresolved.map((name) => ({ name }))]);
		needs.cards.forEach((q, i) => blockCards.set(JSON.stringify(q), found[i]?.name ?? null));
		unresolved.forEach((target, i) => {
			const card = found[needs.cards.length + i];
			// Only an exact name: "Combos" must not become a card that merely looks like it.
			const exact = card && [card.name, frontFaceName(card.name)].some((n) => fold(n) === fold(target));
			links.set(target, exact ? card.name : null);
		});
	} catch (e) {
		new Notice(`Scryfall unavailable (${e instanceof Error ? e.message : String(e)}): card names are kept as written.`);
	}

	return {
		card: (q) => blockCards.get(JSON.stringify(q)) ?? null,
		link: (t) => links.get(t) ?? null,
		noteCard: mtgName(file) ?? undefined,
	};
}

class MoxfieldExportModal extends Modal {
	constructor(
		private plugin: MtgCardPrimersPlugin,
		private file: TFile,
		private text: string,
	) {
		super(plugin.app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.titleEl.setText('Moxfield primer');
		this.modalEl.addClass('mtg-moxfield-modal');
		contentEl.createEl('p', {
			cls: 'mtg-moxfield-hint',
			text: "Paste it in the deck's Primer tab on Moxfield. The decklist block is left out: the deck has its own list.",
		});
		const area = contentEl.createEl('textarea', { cls: 'mtg-moxfield-text', attr: { readonly: 'true', spellcheck: 'false' } });
		area.value = this.text;
		new Setting(contentEl)
			.addButton((b) => b.setButtonText('Save file').onClick(() => void this.save()))
			.addButton((b) =>
				b
					.setButtonText('Copy')
					.setCta()
					.onClick(() => void this.copy()),
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private async copy(): Promise<void> {
		try {
			await navigator.clipboard.writeText(this.text);
			new Notice('Moxfield primer copied.');
			this.close();
		} catch {
			new Notice('Could not copy: select the text and copy it by hand.');
		}
	}

	private async save(): Promise<void> {
		const { vault } = this.app;
		const folder = this.file.parent?.path ?? '';
		const path = normalizePath(`${folder === '/' ? '' : `${folder}/`}${this.file.basename} (Moxfield).md`);
		const existing = vault.getFileByPath(path);
		if (existing) await vault.modify(existing, this.text);
		else await vault.create(path, this.text);
		new Notice(`Saved: ${path}`);
		this.close();
	}
}

function fold(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}
