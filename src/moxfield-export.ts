/**
 * Turns a primer note into a Moxfield primer: text to paste in the deck's Primer tab as it is.
 * Pure module (no Obsidian imports) so it can be unit-tested with node:test.
 *
 * Moxfield's primer understands: ## headers, **bold**, *italic*, ~~strike~~, "* " and "1. " lists,
 * [links](url), ![images](url), ||spoilers||, ===center, ===accordion / ===panel, [[Exact Card Name]],
 * [[youtube:id]] and mana symbols ({B}, {T}, {2/B}…). Everything else in the note is rewritten with these.
 */
import { parseCombo, PLAYER_TARGET_LABELS, ZONE_LABELS, type ComboCard, type Target } from './combo.ts';
import { chronological, gameStats, joinOpponents, parseGames, shortNameMatch } from './games.ts';
import { parseHand } from './hand.ts';
import { MANA_SYMBOLS } from './mana-symbols.ts';
import { CARD_TYPES, type CardType } from './card-types.ts';
import { findInlineSymbols } from './mana-scan.ts';
import { parseMoxfieldLine, type CardQuery } from './moxfield.ts';
import { parseSwaps, type SwapCard } from './swap.ts';

export interface ExportLookup {
	/** The exact card name for a card written in a block (null: not a card, written as plain text). */
	card(query: CardQuery): string | null;
	/** The exact card name a [[link]] points to, or null when it is a link to another note. */
	link(target: string): string | null;
	/** The card of the note itself (an empty mtg-card block in a card primer). */
	noteCard?: string;
}

/** What toMoxfield will ask the lookup, so the cards can be fetched before. */
export interface ExportNeeds {
	cards: CardQuery[];
	links: string[];
}

const BRACKET_NAMES: Record<string, string> = {
	'1': 'Exhibition',
	'2': 'Battlecruiser',
	'3': 'Clash',
	'4': 'High-Power',
	'5': 'Unlimited',
};
const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w-]*)/;
const CALLOUT = /^>\s*\[!([\w-]+)\]([+-]?)\s*(.*)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const WIKILINK = /(!?)\[\[([^\]|#]*)(#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;

/** The cards and links in the note, to look up before calling toMoxfield. */
export function exportNeeds(note: string): ExportNeeds {
	const needs: ExportNeeds = { cards: [], links: [] };
	toMoxfield(note, {
		card: (q) => {
			needs.cards.push(q);
			return null;
		},
		link: (t) => {
			if (!needs.links.includes(t)) needs.links.push(t);
			return null;
		},
	});
	return needs;
}

export function toMoxfield(note: string, lookup: ExportLookup): string {
	const lines = withoutComments(withoutFrontmatter(note)).split('\n');
	const out: string[] = [];
	const card = (q: CardQuery) => cardRef(q, lookup);

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!;

		const fence = FENCE.exec(line);
		if (fence) {
			const close = new RegExp(`^\\s*${fence[2]![0]}{${fence[2]!.length},}\\s*$`);
			let end = i + 1;
			while (end < lines.length && !close.test(lines[end]!)) end++;
			const body = lines.slice(i + 1, end).map((l) => l.slice(Math.min(fence[1]!.length, /^\s*/.exec(l)![0].length)));
			const converted = block(fence[3]!.toLowerCase(), body.join('\n'), lookup, card);
			if (converted.length) out.push('', ...converted, ''); // a block is its own paragraph
			i = end;
			continue;
		}

		const callout = CALLOUT.exec(line);
		if (callout) {
			const body: string[] = [];
			while (i + 1 < lines.length && /^>/.test(lines[i + 1]!)) body.push(lines[++i]!.replace(/^>\s?/, ''));
			const title = inline(callout[3]!.trim(), lookup) || capitalize(callout[1]!);
			const content = body.map((l) => convertLine(l, lookup)).filter((l): l is string => l !== null);
			if (callout[2]) {
				// A folding callout becomes a panel you open by clicking its title.
				out.push('===accordion', `===panel: ${title}`, ...content, '===endpanel', '===endaccordion');
			} else {
				out.push(`**${title}**`, ...content);
			}
			continue;
		}

		if (/^\s*\|/.test(line)) {
			const rows: string[][] = [];
			while (i < lines.length && /^\s*\|/.test(lines[i]!)) rows.push(cells(lines[i++]!));
			i--;
			out.push(...table(rows, lookup));
			continue;
		}

		const converted = convertLine(line, lookup);
		if (converted !== null) out.push(converted);
	}
	return tidy(out);
}

/** One line of Markdown; null drops it. */
function convertLine(line: string, lookup: ExportLookup): string | null {
	if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return null; // horizontal rule
	const heading = HEADING.exec(line);
	if (heading) return `${heading[1]} ${inline(heading[2]!, lookup)}`;
	const quote = /^>\s?(.*)$/.exec(line);
	if (quote) {
		const text = inline(quote[1]!, lookup).trim();
		return text ? `*${text}*` : '';
	}
	// "- item", "+ item", "- [ ] task" → "* item" (the list Moxfield shows), keeping the indent.
	const bullet = /^(\s*)[-+*]\s+(?:\[.\]\s+)?(.*)$/.exec(line);
	if (bullet) return `${bullet[1]}* ${inline(bullet[2]!, lookup)}`;
	return inline(line, lookup);
}

/** Links, highlights, inline code and symbols within a line. */
function inline(text: string, lookup: ExportLookup): string {
	let s = text.replace(WIKILINK, (_m, embed: string, target: string, heading: string | undefined, alias: string | undefined) => {
		if (embed) return ''; // files in the vault can't be shown on Moxfield
		const name = target.trim();
		const exact = name ? lookup.link(name) : null;
		if (exact) return `[[${exact}]]`;
		return (alias ?? (name || heading?.slice(1) || '')).trim();
	});
	// [text](Other note.md): a link inside the vault becomes its text.
	s = s.replace(/(!?)\[([^\]]*)\]\(([^)]+)\)/g, (m, embed: string, label: string, url: string) =>
		/^[a-z][\w+.-]*:/i.test(url) ? m : embed ? '' : label,
	);
	s = s.replace(/==([^=]+)==/g, '**$1**').replace(/`([^`]+)`/g, '$1');
	return symbols(s).replace(/\s+$/, '');
}

/** Moxfield draws {B}, {T}…; the plugin's other symbols become words. */
function symbols(text: string): string {
	let out = '';
	let last = 0;
	for (const m of findInlineSymbols(text, (s) => Object.prototype.hasOwnProperty.call(MANA_SYMBOLS, s))) {
		out += text.slice(last, m.from);
		if (m.kind === 'mana') out += m.symbol;
		else if (m.kind === 'loyalty') out += m.value.replace('−', '-');
		else if (m.kind === 'level') out += `LEVEL ${m.value}`;
		else if (m.kind === 'bracket') out += bracket(m.value);
		else if (m.kind === 'type') out += CARD_TYPES[m.value as CardType].name;
		else if (m.kind === 'flag') out += m.value === 'fast' ? 'fast mana' : 'Game Changer';
		else out = out.replace(/ $/, ''); // set symbols: nothing, nor the space before them
		last = m.to;
	}
	return (out + text.slice(last)).replace(/ {2,}/g, ' ');
}

function bracket(value: string): string {
	const [lo = '', hi] = value.split('-');
	return hi ? `Bracket ${lo}–${hi}` : `Bracket ${lo} (${BRACKET_NAMES[lo] ?? ''})`.replace(' ()', '');
}

function cardRef(query: CardQuery, lookup: ExportLookup): string {
	const exact = lookup.card(query);
	return exact ? `[[${exact}]]` : query.name;
}

function quantity(c: SwapCard, card: (q: CardQuery) => string): string {
	return `${c.quantity > 1 ? `${c.quantity} ` : ''}${card(c.query)}`;
}

interface Writer {
	/** A card as [[Exact Card Name]]. */
	card: (q: CardQuery) => string;
	/** Text the user wrote: links, symbols… converted. */
	text: (t: string) => string;
	/** Lines the user wrote, converted. */
	lines: (t: string[]) => string[];
}

/** The plugin's blocks, in Moxfield's Markdown. Other code blocks become plain text. */
function block(language: string, source: string, lookup: ExportLookup, card: (q: CardQuery) => string): string[] {
	const w: Writer = {
		card,
		text: (t) => inline(t, lookup),
		lines: (t) => t.map((l) => convertLine(l, lookup)).filter((l): l is string => l !== null),
	};
	switch (language) {
		case 'mtg-deck': // the deck on Moxfield has its own list
		case 'mtg-shared': // which of your decks has the card: yours only
			return [];
		case 'mtg-card': {
			const query = parseMoxfieldLine(source.trim().split('\n')[0] ?? '');
			if (query) return [card(query)];
			return lookup.noteCard ? [`[[${lookup.noteCard}]]`] : [];
		}
		case 'mtg-combo':
			return combo(source, w);
		case 'mtg-hand':
			return hand(source, w);
		case 'mtg-sideboard':
		case 'mtg-changes':
			return swaps(source, w);
		case 'mtg-games':
			return games(source, w, lookup);
		default:
			return w.lines(source.split('\n'));
	}
}

function combo(source: string, w: Writer): string[] {
	const c = parseCombo(source);
	const filled = c.results.length || c.how.length || c.steps.length || c.weak.length || c.keywords.length;
	if (!c.zones.length || !filled) return []; // the empty combo of a new primer
	const out: string[] = [];
	if (c.title) out.push(`**${w.text(c.title)}**`);
	if (c.keywords.length) out.push(`*${c.keywords.map(w.text).join(' · ')}*`);
	for (const zone of c.zones) {
		for (const row of zone.rows) out.push(`* **${ZONE_LABELS[zone.zone]}:** ${row.map((p, i) => piece(p, i, w.card)).join('')}`);
	}
	if (c.results.length) out.push('', `**Result:** ${c.results.map(w.text).join(' · ')}`);
	if (c.steps.length) out.push('', ...c.steps.map((s, i) => `${i + 1}. ${w.text(s)}`));
	if (c.how.length) out.push('', ...w.lines(c.how));
	if (c.weak.length) out.push('', '**Weak points:**', ...w.lines(c.weak));
	if (c.notes.length) out.push('', ...w.lines(c.notes));
	return out;
}

function piece(p: ComboCard, index: number, card: (q: CardQuery) => string): string {
	const name = p.token
		? `${p.token.quantity > 1 ? `${p.token.quantity} ` : ''}${p.token.name}${p.token.power ? ` ${p.token.power}/${p.token.toughness ?? ''}` : ''} token${p.token.quantity > 1 ? 's' : ''}`
		: p.options.map(card).join(' or ');
	const states = [p.removed && 'sacrificed', p.tapped && 'tapped', p.onStack && 'on the stack'].filter(Boolean);
	const targets = p.targets.map((t) => ` → ${target(t, card)}`).join('');
	const sep = index === 0 ? '' : ' + ';
	return `${sep}${name}${states.length ? ` (${states.join(', ')})` : ''}${targets}`;
}

function target(t: Target, card: (q: CardQuery) => string): string {
	if (t.kind === 'player') return PLAYER_TARGET_LABELS[t.who];
	if (t.kind === 'object') return t.label;
	return piece(t.card, 0, card);
}

function hand(source: string, w: Writer): string[] {
	const h = parseHand(source);
	if (!h.cards.length) return [];
	const verdict = h.verdict === 'keep' ? 'Keep' : h.verdict === 'mulligan' ? 'Mulligan' : '';
	const play = h.play === 'play' ? 'on the play' : h.play === 'draw' ? 'on the draw' : '';
	const title = `**${h.title ? w.text(h.title) : 'Opening hand'}${verdict ? `: ${verdict}` : ''}**`;
	const out = [play ? `${title} · *${play}*` : title];
	out.push(...h.cards.map((c) => `* ${quantity(c, w.card)}${c.note ? ` — ${w.text(c.note)}` : ''}`));
	if (h.why.length) out.push('', verdict ? `**Why ${verdict.toLowerCase()}:**` : '**Why:**', ...w.lines(h.why));
	return out;
}

function swaps(source: string, w: Writer): string[] {
	const s = parseSwaps(source);
	const out: string[] = [];
	if (s.title) out.push(`**${w.text(s.title)}**`);
	for (const group of s.groups) {
		if (out.length) out.push('');
		if (group.title) out.push(`**${w.text(group.title)}**`);
		for (const swap of group.swaps) {
			const side = (label: string, cards: SwapCard[]) =>
				cards.length ? `**${label}:** ${cards.map((c) => quantity(c, w.card)).join(', ')}` : '';
			const parts = [side('Out', swap.out), side('In', swap.in)].filter(Boolean).join(' · ');
			out.push(`* ${parts}${swap.note ? ` — ${w.text(swap.note)}` : ''}`);
		}
		out.push(...w.lines(group.notes));
	}
	return out;
}

/** The record, then the games from the most recent. */
function games(source: string, w: Writer, lookup: ExportLookup): string[] {
	const g = parseGames(source);
	if (!g.games.length) return [];
	// As in the block: names split at a comma joined back, short names matched with the ones written in full.
	const joined = new Map(g.games.map((game) => [game, joinOpponents(game.opponents, game.opponents.map((o) => lookup.card({ name: o })))]));
	const full = [...joined.values()].flat().flatMap((o) => (o.card ? [o.card] : []));
	const s = gameStats(g.games);
	const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
	const record = [n(s.wins, 'win', 'wins'), n(s.losses, 'loss', 'losses'), s.draws ? n(s.draws, 'draw', 'draws') : ''].filter(Boolean).join(', ');
	const out = [`**${g.title ? w.text(g.title) : 'Record'}: ${record}** · ${Math.round(s.winRate * 100)}% win rate in ${n(s.games, 'game', 'games')}`];
	const label = { win: 'Win', loss: 'Loss', draw: 'Draw' } as const;
	for (const game of chronological(g.games).reverse()) {
		const head = [game.date, label[game.result], ...game.details].filter(Boolean).join(' · ');
		const opponents = joined.get(game)!.map((o) => {
			const card = o.card ?? shortNameMatch(o.name, full);
			return card ? `[[${card}]]` : o.name;
		});
		const vs = opponents.length ? ` vs ${opponents.join(', ')}` : '';
		out.push(`* **${head}**${vs}${game.note ? ` — ${w.text(game.note)}` : ''}`);
	}
	if (g.notes.length) out.push('', ...w.lines(g.notes));
	return out;
}

/** A Markdown table as a list: "* **first cell**: the others". Empty rows are left out. */
function table(rows: string[][], lookup: ExportLookup): string[] {
	const body = rows.filter((r, i) => i > 0 && !r.every((c) => /^:?-+:?$/.test(c)) && r.some((c) => c));
	if (rows.length < 2 || !rows[1]!.every((c) => /^:?-*:?$/.test(c))) return rows.map((r) => inline(r.join(' · '), lookup));
	return body.map((r) => {
		const [first = '', ...rest] = r.map((c) => inline(c, lookup));
		const others = rest.filter(Boolean).join(' · ');
		return first && others ? `* **${first}**: ${others}` : `* ${first || others}`;
	});
}

function cells(line: string): string[] {
	// "|" inside a [[link|alias]] is not a cell border.
	const masked = line.replace(/\[\[[^\]]*\]\]/g, (m) => m.replace(/\|/g, '\uE000'));
	return masked
		.trim()
		.replace(/^\||\|$/g, '')
		.split('|')
		.map((c) => c.replace(/\uE000/g, '|').replace(/\\$/, '').trim());
}

function withoutFrontmatter(note: string): string {
	const text = note.replace(/\r\n?/g, '\n');
	const m = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(text);
	return m ? text.slice(m[0].length) : text;
}

/** Obsidian comments: %% … %%, on one line or several. */
function withoutComments(text: string): string {
	return text.replace(/%%[\s\S]*?%%/g, '');
}

/** No empty sections, no runs of blank lines, nothing at the ends. */
function tidy(lines: string[]): string {
	const kept: string[] = [];
	lines.forEach((line, i) => {
		const heading = HEADING.exec(line);
		if (heading) {
			const level = heading[1]!.length;
			const next = lines.slice(i + 1).find((l) => l.trim());
			const nextHeading = next ? HEADING.exec(next) : null;
			if (!next || (nextHeading && nextHeading[1]!.length <= level)) return;
		}
		kept.push(line.replace(/\s+$/, ''));
	});
	return kept
		.join('\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}
