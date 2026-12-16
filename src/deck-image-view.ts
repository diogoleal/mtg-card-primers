import { Modal, Notice, Platform, Setting, type TFile } from 'obsidian';
import { canvasToPng, drawDeckImage, ImageCache, type DeckImageData, type ImageTheme } from './deck-image';
import { imageFileName, type ImageGroup, type ImageView } from './deck-image-layout';
import type MtgCardPrimersPlugin from './main';

export interface DeckImageSource {
	/** The deck as drawn in the note, without the groups. */
	data: Omit<DeckImageData, 'groups'>;
	/** The groups in the decklist's current sort. */
	groups: ImageGroup[];
	view: ImageView;
	file: TFile;
	/** Puts the embed (![[…]]) under the decklist; false when the block can't be found. */
	embed: (text: string) => Promise<boolean>;
}

const VIEW_LABELS: Record<ImageView, string> = { images: 'Images', grid: 'Grid', text: 'Text' };
const THEME_LABELS: Record<ImageTheme, string> = { dark: 'Dark', light: 'Light' };

/** Export image: a preview, the view and background to use, then save to the vault or copy. */
export class DeckImageModal extends Modal {
	private view: ImageView;
	private theme: ImageTheme;
	private embed = true;
	private canvas: HTMLCanvasElement | null = null;
	private readonly cache: ImageCache;
	private preview!: HTMLElement;
	private buttons: HTMLButtonElement[] = [];
	private drawing = 0;

	constructor(
		private plugin: MtgCardPrimersPlugin,
		private source: DeckImageSource,
	) {
		super(plugin.app);
		this.view = source.view;
		this.theme = activeDocument.body.hasClass('theme-light') ? 'light' : 'dark';
		this.cache = new ImageCache(
			activeDocument,
			(url) => plugin.scryfall.imageBytes(url),
			(url) => plugin.scryfall.setIconSvg(url),
		);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.titleEl.setText('Export decklist image');
		this.modalEl.addClass('mtg-deck-image-modal');
		this.preview = contentEl.createDiv({ cls: 'mtg-deck-image-preview' });

		new Setting(contentEl).setName('View').addDropdown((d) =>
			d
				.addOptions(VIEW_LABELS)
				.setValue(this.view)
				.onChange((v) => {
					this.view = v as ImageView;
					void this.draw();
				}),
		);
		new Setting(contentEl).setName('Background').addDropdown((d) =>
			d
				.addOptions(THEME_LABELS)
				.setValue(this.theme)
				.onChange((v) => {
					this.theme = v as ImageTheme;
					void this.draw();
				}),
		);
		new Setting(contentEl)
			.setName('Embed in the note')
			.setDesc('Put the image under the decklist after saving it.')
			.addToggle((t) => t.setValue(this.embed).onChange((v) => (this.embed = v)));

		const actions = new Setting(contentEl);
		// The clipboard takes images on desktop; on mobile, save and share the file instead.
		if (Platform.isDesktopApp) {
			actions.addButton((b) => {
				b.setButtonText('Copy image').onClick(() => void this.copy());
				this.buttons.push(b.buttonEl);
			});
		}
		actions.addButton((b) => {
			b.setButtonText('Save to vault')
				.setCta()
				.onClick(() => void this.save());
			this.buttons.push(b.buttonEl);
		});
		void this.draw();
	}

	onClose(): void {
		this.drawing++;
		this.cache.close();
		this.contentEl.empty();
	}

	private async draw(): Promise<void> {
		const run = ++this.drawing;
		this.canvas = null;
		for (const b of this.buttons) b.disabled = true;
		this.preview.empty();
		this.preview.createDiv({ cls: 'mtg-card-loading', text: 'Drawing the image…' });
		try {
			const canvas = await drawDeckImage(
				activeDocument,
				{ ...this.source.data, groups: this.source.groups },
				this.view,
				this.theme,
				this.cache,
			);
			if (run !== this.drawing) return;
			this.canvas = canvas;
			this.preview.empty();
			canvas.addClass('mtg-deck-image-canvas');
			this.preview.appendChild(canvas);
			for (const b of this.buttons) b.disabled = false;
		} catch (e) {
			if (run !== this.drawing) return;
			this.preview.empty();
			this.preview.createDiv({ cls: 'mtg-card-warning', text: `Could not draw the image (${e instanceof Error ? e.message : String(e)}).` });
		}
	}

	private async copy(): Promise<void> {
		if (!this.canvas) return;
		try {
			const blob = await canvasToPng(this.canvas);
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
			new Notice('Decklist image copied.');
			this.close();
		} catch {
			new Notice('Could not copy the image: save it to the vault instead.');
		}
	}

	private async save(): Promise<void> {
		if (!this.canvas) return;
		const { app } = this;
		const { file } = this.source;
		try {
			const blob = await canvasToPng(this.canvas);
			// Where the vault keeps attachments (Settings → Files and links), with a free name.
			const path = await app.fileManager.getAvailablePathForAttachment(imageFileName(this.source.data.title), file.path);
			const image = await app.vault.createBinary(path, await blob.arrayBuffer());
			if (this.embed) {
				const link = app.fileManager.generateMarkdownLink(image, file.path);
				const embed = link.startsWith('!') ? link : `!${link}`;
				if (!(await this.source.embed(embed))) new Notice(`Saved: ${path}. Couldn't add it to the note: paste ${embed}`);
				else new Notice(`Saved: ${path}`);
			} else {
				new Notice(`Saved: ${path}`);
			}
			this.close();
		} catch (e) {
			new Notice(`Could not save the image (${e instanceof Error ? e.message : String(e)}).`);
		}
	}
}
