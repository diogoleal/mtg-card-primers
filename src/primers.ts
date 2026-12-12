import { App, normalizePath, stringifyYaml, TFile, TFolder, Vault } from 'obsidian';
import type { CardInfo } from './card';
import { starterCombo } from './combo';
import { primerDecklist } from './decklist';
import { frontFaceName } from './moxfield';
import { sanitizeFileName } from './sanitize';
import type { MtgCardPrimersSettings } from './settings';
import cardPrimer from '../templates/card-primer.md';
import cardPrimerFull from '../templates/card-primer-full.md';
import deckPrimer from '../templates/deck-primer.md';
import deckPrimerFull from '../templates/deck-primer-full.md';

/** Body of a new card primer, unless the settings name a template (templates/card-primer.md). */
export const DEFAULT_TEMPLATE = cardPrimer;

/** Body of a new deck primer ("New deck primer"), unless the settings name a deck template (templates/deck-primer.md). */
export const DEFAULT_DECK_TEMPLATE = deckPrimer;

/** Added to the default template when "Decklist in new primers" is on. */
const DECKLIST_SECTION = `
## Decklist

{{decklist}}
`;

/** Where "Create template notes" puts the default templates. */
/** The folder offered first for new templates when nothing better is known. */
export const TEMPLATES_FOLDER = 'Templates';
/** The names of the default templates' notes, as "Create template notes" writes them. */
const TEMPLATE_NOTES = { card: 'MTG card primer.md', deck: 'MTG deck primer.md' };

/**
 * The vault's folders, for picking where a template goes: the folder of a template already in use first,
 * then Templates/, then the rest by path. Folder paths only; no note is read.
 */
export function templateFolders(app: App, settings: Pick<MtgCardPrimersSettings, 'templatePath' | 'deckTemplatePath'>): string[] {
	const folders: string[] = [];
	Vault.recurseChildren(app.vault.getRoot(), (f) => {
		if (f instanceof TFolder) folders.push(f === app.vault.getRoot() ? '/' : f.path);
	});
	const parent = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '/');
	const preferred = [settings.templatePath, settings.deckTemplatePath].filter(Boolean).map((p) => parent(normalizePath(p)));
	preferred.push(TEMPLATES_FOLDER);
	const rank = (f: string) => {
		const i = preferred.indexOf(f);
		return i < 0 ? preferred.length : i;
	};
	return folders.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function inFolder(folder: string, name: string): string {
	const f = normalizePath(folder || '/');
	return normalizePath(f === '/' ? name : `${f}/${name}`);
}

/** The default templates, as the plugin uses them with these settings (the card template with or without its Decklist). */
export function defaultTemplates(settings: Pick<MtgCardPrimersSettings, 'primerDecklist'>): { card: string; deck: string } {
	return { card: settings.primerDecklist ? DEFAULT_TEMPLATE + DECKLIST_SECTION : DEFAULT_TEMPLATE, deck: DEFAULT_DECK_TEMPLATE };
}

/** A template the plugin ships (the files in templates/), for "Create template note". */
export interface TemplateInfo {
	/** The note's name in Templates/. */
	name: string;
	kind: 'card' | 'deck';
	description: string;
	/** The note's text; the default card template has its Decklist only while "Decklist in new primers" is on. */
	text: (settings: Pick<MtgCardPrimersSettings, 'primerDecklist'>) => string;
}

/** Every template the plugin ships, default ones first. */
export const TEMPLATES: TemplateInfo[] = [
	{ name: 'MTG card primer', kind: 'card', description: 'The default card template: the sections, a combo and a decklist.', text: (s) => defaultTemplates(s).card },
	{
		name: 'MTG card primer (full)',
		kind: 'card',
		description: 'Every feature for a card: summary, how to play, synergies, combos, hate, an opening hand, shared decks and changes.',
		text: () => cardPrimerFull,
	},
	{ name: 'MTG deck primer', kind: 'deck', description: 'The default deck template: decklist, combos, a hand, games and changes.', text: () => deckPrimer },
	{
		name: 'MTG deck primer (full)',
		kind: 'deck',
		description: 'Every feature for a deck: commander, payoffs, tutors, two hands, sideboard, games, changes, candidates and shared cards.',
		text: () => deckPrimerFull,
	},
];

/**
 * Saves one of the plugin's templates as a new note in the folder ("Name.md", then "Name 2.md"...),
 * and points the card or deck template setting at it if that setting is empty.
 */
export async function createTemplate(
	app: App,
	settings: MtgCardPrimersSettings,
	template: TemplateInfo,
	folder: string,
): Promise<{ file: TFile; linked: boolean }> {
	await ensureFolder(app, normalizePath(folder || '/'));
	let path = inFolder(folder, `${template.name}.md`);
	for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = inFolder(folder, `${template.name} ${i}.md`);
	const file = await app.vault.create(path, template.text(settings));
	const key = template.kind === 'card' ? 'templatePath' : 'deckTemplatePath';
	const linked = !settings[key];
	if (linked) settings[key] = file.path;
	return { file, linked };
}

/**
 * Writes the default templates as notes to edit, and points the template settings that are empty at them.
 * A note that already exists is kept as it is, and a template setting already in use is not changed.
 */
export async function createTemplateNotes(
	app: App,
	settings: MtgCardPrimersSettings,
	folder: string,
): Promise<{ card: TFile; deck: TFile; created: number; linked: number }> {
	const texts = defaultTemplates(settings);
	let created = 0;
	const note = async (path: string, text: string): Promise<TFile> => {
		const existing = app.vault.getFileByPath(path);
		if (existing) return existing;
		await ensureFolder(app, normalizePath(folder || '/'));
		created++;
		return app.vault.create(path, text);
	};
	const card = await note(inFolder(folder, TEMPLATE_NOTES.card), texts.card);
	const deck = await note(inFolder(folder, TEMPLATE_NOTES.deck), texts.deck);
	let linked = 0;
	if (!settings.templatePath) {
		settings.templatePath = card.path;
		linked++;
	}
	if (!settings.deckTemplatePath) {
		settings.deckTemplatePath = deck.path;
		linked++;
	}
	return { card, deck, created, linked };
}

type Frontmatter = Record<string, unknown> | undefined;

function frontmatterOf(app: App, file: TFile): Frontmatter {
	return app.metadataCache.getFileCache(file)?.frontmatter;
}

/**
 * The notes the plugin looks through: the Markdown files in the primers folder and the deck primers folder,
 * with their subfolders. Notes elsewhere in the vault are never listed.
 */
export function pluginNotes(app: App, settings: Pick<MtgCardPrimersSettings, 'folder' | 'deckFolder'>): TFile[] {
	const notes = new Map<string, TFile>();
	for (const path of [settings.folder, settings.deckFolder]) {
		const folder = !path || normalizePath(path) === '/' ? app.vault.getRoot() : app.vault.getFolderByPath(normalizePath(path));
		if (!folder) continue;
		Vault.recurseChildren(folder, (f) => {
			if (f instanceof TFile && f.extension === 'md') notes.set(f.path, f);
		});
	}
	return [...notes.values()];
}

/** Finds the primer with this oracle_id in the plugin's folders, using only the metadata cache. */
export function findPrimerByOracleId(app: App, settings: MtgCardPrimersSettings, oracleId: string): TFile | null {
	const wanted = oracleId.toLowerCase();
	for (const file of pluginNotes(app, settings)) {
		const id = frontmatterOf(app, file)?.['mtg_oracle_id'];
		if (typeof id === 'string' && id.toLowerCase() === wanted) return file;
	}
	return null;
}

/** Offline helper: finds a primer in the plugin's folders by card name (full or front face), case-insensitive. */
export function findPrimerByName(app: App, settings: MtgCardPrimersSettings, name: string): TFile | null {
	const wanted = frontFaceName(name).toLowerCase();
	for (const file of pluginNotes(app, settings)) {
		const n = frontmatterOf(app, file)?.['mtg_name'];
		if (typeof n === 'string' && frontFaceName(n).toLowerCase() === wanted) return file;
	}
	return null;
}

export function buildFrontmatter(card: CardInfo): string {
	const data = {
		mtg_oracle_id: card.oracleId,
		mtg_name: card.name,
		mtg_scryfall_id: card.scryfallId,
		mtg_set: card.set,
		mtg_collector_number: card.collectorNumber,
		mtg_type_line: card.typeLine,
		mtg_mana_cost: card.manaCost,
		mtg_color_identity: card.colorIdentity,
		mtg_oracle_text: card.oracleText,
		tags: ['mtg/primer'],
	};
	return `---\n${stringifyYaml(data)}---\n`;
}

async function loadTemplate(app: App, settings: MtgCardPrimersSettings): Promise<string> {
	if (!settings.templatePath) return settings.primerDecklist ? DEFAULT_TEMPLATE + DECKLIST_SECTION : DEFAULT_TEMPLATE;
	return readTemplate(app, settings.templatePath);
}

/** A template note's text, without its own frontmatter (the plugin writes its own). */
async function readTemplate(app: App, templatePath: string): Promise<string> {
	let path = normalizePath(templatePath);
	if (!path.endsWith('.md')) path += '.md';
	const file = app.vault.getFileByPath(path);
	if (!file) throw new Error(`Template not found: ${path}`);
	const text = await app.vault.cachedRead(file);
	// The template's own frontmatter (if any) is dropped; the plugin writes its own.
	return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

function fillTemplate(template: string, card: CardInfo): string {
	return template
		.replace(/\{\{\s*name\s*\}\}/g, () => card.name)
		.replace(/\{\{\s*front_name\s*\}\}/g, () => card.frontName)
		.replace(/\{\{\s*oracle_id\s*\}\}/g, () => card.oracleId)
		.replace(/\{\{\s*decklist\s*\}\}/g, () => primerDecklist(card))
		.replace(/\{\{\s*combo\s*\}\}/g, () => starterCombo(card));
}

async function ensureFolder(app: App, folder: string): Promise<void> {
	if (!folder || folder === '/') return;
	let current = '';
	for (const part of folder.split('/')) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) await app.vault.createFolder(current);
	}
}

/** First free path: "Name.md", then "Name (SET).md", then "Name (SET) 2.md"... */
function freePath(app: App, folder: string, card: CardInfo, suffix = ''): string {
	const base = sanitizeFileName(card.frontName) + suffix;
	const prefix = folder && folder !== '/' ? `${folder}/` : '';
	const candidates = [base, `${base} (${card.set.toUpperCase()})`];
	for (const c of candidates) {
		const p = normalizePath(`${prefix}${c}.md`);
		if (!app.vault.getAbstractFileByPath(p)) return p;
	}
	for (let i = 2; ; i++) {
		const p = normalizePath(`${prefix}${candidates[1]} ${i}.md`);
		if (!app.vault.getAbstractFileByPath(p)) return p;
	}
}

export async function createPrimer(app: App, settings: MtgCardPrimersSettings, card: CardInfo): Promise<TFile> {
	const folder = normalizePath(settings.folder || '/');
	const body = fillTemplate(await loadTemplate(app, settings), card);
	await ensureFolder(app, folder);
	const path = freePath(app, folder, card);
	return app.vault.create(path, buildFrontmatter(card) + '\n' + body);
}

/**
 * A deck primer for a commander: "Grist Primer.md" in the decks folder, with the decklist and a combo
 * block that start with the commander. Its frontmatter has no mtg_oracle_id, so it is never taken for
 * the commander's card primer.
 */
export async function createDeckPrimer(app: App, settings: MtgCardPrimersSettings, card: CardInfo): Promise<TFile> {
	const folder = normalizePath(settings.deckFolder || '/');
	const template = settings.deckTemplatePath ? await readTemplate(app, settings.deckTemplatePath) : DEFAULT_DECK_TEMPLATE;
	const body = fillTemplate(template, card);
	await ensureFolder(app, folder);
	const path = freePath(app, folder, card, ' Primer');
	const data = {
		mtg_commander: card.name,
		mtg_color_identity: card.colorIdentity,
		tags: ['mtg/deck-primer'],
	};
	return app.vault.create(path, `---\n${stringifyYaml(data)}---\n\n${body}`);
}
