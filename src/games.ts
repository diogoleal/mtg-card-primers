/**
 * Parser for the mtg-games block: a log of the games a deck played, one per line, and its record.
 * Pure module (no Obsidian imports) so it can be unit-tested with node:test.
 *
 * ```mtg-games
 * 2026-11-28: win vs Atraxa, Yuriko, Krenko — Pitiless Plunderer loop
 * 2026-11-21: loss vs Kinnan; Tymna the Weaver — mana screw
 * 2026-11-14: win · turn 11 · vs Edgar Markov — Craterhoof
 * ```
 */

export type GameResult = 'win' | 'loss' | 'draw';

export interface Game {
	/** "2026-11-28" (dates written as 28/11/2026 are turned into this). */
	date?: string;
	result: GameResult;
	/** The opponents' commanders, as written ("Atraxa"). */
	opponents: string[];
	/** Anything else between the result and the opponents ("turn 11", "2nd", "bracket 3"). */
	details: string[];
	/** How it won or why it lost, as Markdown. */
	note?: string;
}

export interface Games {
	title?: string;
	games: Game[];
	/** Lines that are not games, as Markdown. */
	notes: string[];
}

const TITLE = /^(?:title|t[ií]tulo)\s*:\s*(.*)$/i;
const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})/;
const DAY_MONTH = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})/;
// The result, first after the date: words in English and Portuguese, "W"/"L"/"V", or the place ("1st", "2º").
const RESULT =
	/^(wins?|won|victory|w|v|vit[oó]ria|venci|ganhei|loss|lose|lost|defeat|l|derrota|perdi|draw|tie|drew|empate|empatei|(\d)\s*(?:st|nd|rd|th|º|°|o|a|ª))(?=$|[\s·|,:;—–-])/i;
const VERSUS = /(?:^|[\s·|,])(?:vs\.?|versus|against|contra|x)(?:\s*:)?\s+/i;
// " — note", " – note", " -- note"
const NOTE = /\s+(?:—|–|--)\s+/;
const BULLET = /^(?:[-*•]|\d+[.)])\s+/;
// Opponents: "A; B", "A + B", "A / B"; when there are none of these, commas.
const STRONG_SEPARATOR = /\s*;\s*|\s+\+\s+|\s+\/\s+/;

export function parseGames(source: string): Games {
	const result: Games = { games: [], notes: [] };
	for (const raw of source.split('\n')) {
		const line = raw.trim();
		if (!line || line.startsWith('//')) continue;
		const title = TITLE.exec(line);
		if (title) {
			result.title = title[1]!.trim() || undefined;
			continue;
		}
		const game = parseGame(line);
		if (game) result.games.push(game);
		else result.notes.push(raw.replace(/\s+$/, ''));
	}
	return result;
}

/** "2026-11-28: win vs Atraxa, Yuriko — Plunderer loop" → the game; null when the line has no result. */
export function parseGame(line: string): Game | null {
	let text = line.trim().replace(BULLET, '');
	const date = parseDate(text);
	if (date) text = text.slice(date.length).replace(/^\s*[:—–-]?\s*/, '');

	const noteAt = NOTE.exec(text);
	const note = noteAt ? text.slice(noteAt.index + noteAt[0].length).trim() : '';
	if (noteAt) text = text.slice(0, noteAt.index);

	const r = RESULT.exec(text.replace(/^\*\*|\*\*$/g, ''));
	if (!r) return null;
	const place = r[2] ? Number(r[2]) : undefined;
	const outcome: GameResult = place !== undefined ? (place === 1 ? 'win' : 'loss') : toResult(r[1]!);
	let rest = text.replace(/^\*\*/, '').slice(r[0].length).replace(/^\*\*/, '');
	// "Won the game with…" is a sentence, not a game: after the result comes a separator, "vs" or nothing.
	if (rest.trim() && !/^\s*[·|,;:]/.test(rest) && VERSUS.exec(rest)?.index !== 0) return null;

	let opponents: string[] = [];
	const vs = VERSUS.exec(rest);
	if (vs) {
		opponents = splitOpponents(rest.slice(vs.index + vs[0].length));
		rest = rest.slice(0, vs.index);
	}
	const details = rest
		.split(/[·|,;]/)
		.map((d) => d.replace(/\*\*/g, '').trim())
		.filter(Boolean);
	if (place !== undefined) details.unshift(r[1]!.replace(/\s+/g, ''));

	const game: Game = { result: outcome, opponents, details };
	if (date) game.date = date.iso;
	if (note) game.note = note;
	return game;
}

/** "Kinnan, Bonder Prodigy; Tymna" or "Atraxa, Yuriko, Krenko" → the names. */
export function splitOpponents(text: string): string[] {
	const clean = text.replace(/[.\s·|]+$/, '').trim();
	if (!clean) return [];
	if (STRONG_SEPARATOR.test(clean)) return clean.split(STRONG_SEPARATOR).map(unlink).filter(Boolean);
	// Commas separate the commanders, except before "the": "Grist, the Hunger Tide".
	// Other names with a comma ("Kinnan, Bonder Prodigy") are joined back when both halves are the same card.
	const names: string[] = [];
	for (const part of clean.split(/\s*,\s*/)) {
		const prev = names.length - 1;
		if (prev >= 0 && /^the\s/.test(part)) names[prev] += `, ${part}`;
		else names.push(part);
	}
	return names.map(unlink).filter(Boolean);
}

/** "[[Atraxa]]" → "Atraxa". */
function unlink(name: string): string {
	return name
		.replace(/^\[\[([^\]|]*)(?:\|[^\]]*)?\]\]$/, '$1')
		.replace(/\*\*/g, '')
		.trim();
}

function parseDate(text: string): { iso: string; length: number } | null {
	const iso = ISO_DATE.exec(text);
	if (iso) return { iso: ymd(iso[1]!, iso[2]!, iso[3]!), length: iso[0].length };
	const dm = DAY_MONTH.exec(text);
	if (dm) {
		const year = dm[3]!.length === 2 ? `20${dm[3]}` : dm[3]!;
		return { iso: ymd(year, dm[2]!, dm[1]!), length: dm[0].length };
	}
	return null;
}

function ymd(y: string, m: string, d: string): string {
	return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function toResult(word: string): GameResult {
	const w = word.toLowerCase();
	if (/^(draw|tie|drew|empate|empatei)$/.test(w)) return 'draw';
	if (/^(wins?|won|victory|w|v|vit[oó]ria|venci|ganhei)$/.test(w)) return 'win';
	return 'loss';
}

export interface OpponentRecord {
	/** The name as first written. */
	name: string;
	games: number;
	wins: number;
}

export interface Reason {
	text: string;
	count: number;
}

export interface GameStats {
	games: number;
	wins: number;
	losses: number;
	draws: number;
	/** 0–1. */
	winRate: number;
	/**
	 * The win rate a deck would have by chance: one over the players at the table, averaged over the games
	 * whose opponents are written (0.25 for 4-player pods). Undefined when no game lists them.
	 */
	expected?: number;
	/** The last results in a row, from the most recent game. */
	streak?: { result: GameResult; count: number };
	/** The last ten results, oldest first. */
	form: GameResult[];
	/** Commanders faced, most played first. */
	opponents: OpponentRecord[];
	/** How it won and why it lost, most frequent first. */
	winReasons: Reason[];
	lossReasons: Reason[];
}

/** Games from oldest to newest: by date when written (undated games keep their place), else as written. */
export function chronological(games: Game[]): Game[] {
	if (!games.some((g) => g.date)) return [...games];
	let last = '';
	const keyed = games.map((g, i) => {
		if (g.date) last = g.date;
		return { g, i, key: g.date ?? last };
	});
	return keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.i - b.i)).map((k) => k.g);
}

/** The record. key: how two opponents are the same commander (default: the name, case and accents ignored). */
export function gameStats(games: Game[], key: (name: string) => string = fold): GameStats {
	const ordered = chronological(games);
	const count = (r: GameResult) => games.filter((g) => g.result === r).length;
	const stats: GameStats = {
		games: games.length,
		wins: count('win'),
		losses: count('loss'),
		draws: count('draw'),
		winRate: games.length ? count('win') / games.length : 0,
		form: ordered.slice(-10).map((g) => g.result),
		opponents: [],
		winReasons: reasons(games.filter((g) => g.result === 'win')),
		lossReasons: reasons(games.filter((g) => g.result === 'loss')),
	};

	const withOpponents = games.filter((g) => g.opponents.length);
	if (withOpponents.length) {
		stats.expected = withOpponents.reduce((sum, g) => sum + 1 / (g.opponents.length + 1), 0) / withOpponents.length;
	}

	const last = ordered[ordered.length - 1];
	if (last) {
		let n = 0;
		for (let i = ordered.length - 1; i >= 0 && ordered[i]!.result === last.result; i--) n++;
		stats.streak = { result: last.result, count: n };
	}

	const byKey = new Map<string, OpponentRecord>();
	for (const g of games) {
		for (const name of new Set(g.opponents.map(key))) {
			const record = byKey.get(name) ?? { name: g.opponents.find((o) => key(o) === name)!, games: 0, wins: 0 };
			record.games++;
			if (g.result === 'win') record.wins++;
			byKey.set(name, record);
		}
	}
	stats.opponents = [...byKey.values()].sort((a, b) => b.games - a.games || b.wins - a.wins);
	return stats;
}

function reasons(games: Game[]): Reason[] {
	const byKey = new Map<string, Reason>();
	for (const g of games) {
		if (!g.note) continue;
		const k = fold(g.note);
		const r = byKey.get(k) ?? { text: g.note, count: 0 };
		r.count++;
		byKey.set(k, r);
	}
	return [...byKey.values()].sort((a, b) => b.count - a.count);
}

/** A line for a new game, to add to the block: "2026-11-28: win vs Atraxa — note". */
export function gameLine(game: Game): string {
	const parts = [game.result, ...game.details].join(' · ');
	const vs = game.opponents.length ? ` vs ${game.opponents.join(game.opponents.some((o) => o.includes(',')) ? '; ' : ', ')}` : '';
	return `${game.date ? `${game.date}: ` : ''}${parts}${vs}${game.note ? ` — ${game.note}` : ''}`;
}

/**
 * The card a short name stands for, among the cards found in the block: "Atraxa" is
 * "Atraxa, Praetors' Voice" when that is the only Atraxa written in full. Null when none or several match.
 */
export function shortNameMatch(name: string, cards: string[]): string | null {
	const wanted = fold(name);
	const matches = [...new Set(cards)].filter((c) => fold((c.split(' // ')[0] ?? c).split(',')[0]!) === wanted);
	return matches.length === 1 ? matches[0]! : null;
}

/** Lowercase, no accents, single spaces. */
export function fold(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Joins the halves of a name that had a comma ("Kinnan" + "Bonder Prodigy") when both are the same card.
 * cards[i] is the card name opponents[i] was found as, or null.
 */
export function joinOpponents(opponents: string[], cards: (string | null)[]): { name: string; card: string | null }[] {
	const out: { name: string; card: string | null }[] = [];
	opponents.forEach((name, i) => {
		const card = cards[i] ?? null;
		const prev = out[out.length - 1];
		// "Kinnan" (not found: there are two) + "Bonder Prodigy" (found as Kinnan, Bonder Prodigy).
		const halves = prev && card && (prev.card === card || (!prev.card && fold(card) === fold(`${prev.name}, ${name}`)));
		if (halves) {
			prev.name += `, ${name}`;
			prev.card = card;
		} else {
			out.push({ name, card });
		}
	});
	return out;
}

const GAMES_FENCE = /^(\s*)(`{3,}|~{3,})\s*mtg-games\b/;

/**
 * The note with a game added at the end of its first mtg-games block,
 * or, when it has none, in a new "Games" section at the end of the note.
 */
export function addGame(note: string, line: string): string {
	const lines = note.split('\n');
	const start = lines.findIndex((l) => GAMES_FENCE.test(l));
	if (start >= 0) {
		const [, indent = '', fence = '```'] = GAMES_FENCE.exec(lines[start]!)!;
		let end = start + 1;
		while (end < lines.length && !new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(lines[end]!)) end++;
		// After the last game, before blank lines at the end of the block.
		let at = end;
		while (at > start + 1 && !lines[at - 1]!.trim()) at--;
		lines.splice(at, 0, `${indent}${line}`);
		return lines.join('\n');
	}
	const body = note.replace(/\s+$/, '');
	return `${body}${body ? '\n\n' : ''}## Games\n\n\`\`\`mtg-games\n${line}\n\`\`\`\n`;
}
