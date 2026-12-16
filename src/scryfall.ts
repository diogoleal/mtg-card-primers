import { requestUrl } from 'obsidian';
import { printedName, type ScryfallCard } from './card';
import { bestPrintedMatches, printedNameQuery, type NamedPrint } from './localized';
import type { CardQuery } from './moxfield';

const API = 'https://api.scryfall.com';

// https://scryfall.com/docs/api/rate-limits
const DELAY_SLOW = 500; // /cards/named, /cards/search: 2/s
const DELAY_FAST = 100; // all other endpoints: 10/s
const PAUSE_AFTER_429 = 30_000;

export class ScryfallError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = 'ScryfallError';
	}
}

interface ScryfallList<T> {
	object: 'list' | 'catalog';
	data: T[];
	has_more?: boolean;
}

interface ScryfallCollection {
	data: ScryfallCard[];
	not_found: Record<string, string>[];
}

type Identifier = Record<string, string>;

/** /cards/collection accepts at most 75 identifiers per request. */
const COLLECTION_BATCH = 75;

interface ScryfallSet {
	code: string;
	name: string;
	icon_svg_uri: string;
}

/** What the set symbol renderer needs. */
export interface SetInfo {
	code: string;
	name: string;
	iconUrl: string;
}

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/**
 * Scryfall client: one serial queue honouring per-endpoint rate limits,
 * required headers, and an in-memory cache for the session.
 */
export class ScryfallClient {
	private queue: Promise<unknown> = Promise.resolve();
	private nextAllowedAt = 0;
	private cache = new Map<string, Promise<unknown>>();
	private setsByCode: Promise<Map<string, SetInfo>> | null = null;
	private icons = new Map<string, Promise<string>>();
	private deckCards = new Map<string, Promise<ScryfallCard | null>>();
	private tokens = new Map<string, Promise<ScryfallCard | null>>();
	private readonly headers: Record<string, string>;

	constructor(version: string) {
		this.headers = {
			'User-Agent': `MtgCardPrimers/${version}`,
			Accept: 'application/json',
		};
	}

	autocomplete(q: string): Promise<string[]> {
		if (q.trim().length < 2) return Promise.resolve([]);
		return this.get<ScryfallList<string>>('/cards/autocomplete', { q }, DELAY_FAST).then((c) => c.data);
	}

	cardById(id: string): Promise<ScryfallCard> {
		return this.get<ScryfallCard>(`/cards/${encodeURIComponent(id)}`, {}, DELAY_FAST);
	}

	cardBySetNumber(set: string, number: string): Promise<ScryfallCard> {
		const path = `/cards/${encodeURIComponent(set)}/${encodeURIComponent(number)}`;
		return this.get<ScryfallCard>(path, {}, DELAY_FAST);
	}

	cardNamed(fuzzy: string, set?: string): Promise<ScryfallCard> {
		const params: Record<string, string> = { fuzzy };
		if (set) params.set = set;
		return this.get<ScryfallCard>('/cards/named', params, DELAY_SLOW);
	}

	/** Exact English name (any face name works). 404 when it is not a card. */
	cardExact(name: string, set?: string): Promise<ScryfallCard> {
		const params: Record<string, string> = { exact: name };
		if (set) params.set = set;
		return this.get<ScryfallCard>('/cards/named', params, DELAY_SLOW);
	}

	/**
	 * Cards whose printed name in any language contains every typed word
	 * ("anel sol" → Anel Solar, "sonnen" → Sonnenring; one result per card, in the language that matches best).
	 * Scryfall does not ignore accents here, so "laboratorio" won't find "Laboratório".
	 */
	async searchPrintedNames(input: string): Promise<NamedPrint[]> {
		const q = printedNameQuery(input);
		if (!q) return [];
		try {
			// unique=prints: one printing per card could be in a language that doesn't match the input.
			const list = await this.get<ScryfallList<ScryfallCard>>(
				'/cards/search',
				{ q, unique: 'prints', order: 'name' },
				DELAY_SLOW,
			);
			const prints: NamedPrint[] = [];
			for (const card of list.data) {
				const printed = printedName(card);
				if (printed) prints.push({ name: card.name, printedName: printed, lang: card.lang ?? '' });
			}
			return bestPrintedMatches(prints, input);
		} catch (e) {
			if (e instanceof ScryfallError && e.status === 404) return [];
			throw e;
		}
	}

	/** Card by its exact printed name in any language ("Anel Solar", "Sonnenring"), as the English printing. 404 when none. */
	async cardByPrintedName(name: string): Promise<ScryfallCard> {
		const list = await this.get<ScryfallList<ScryfallCard>>(
			'/cards/search',
			{ q: `lang:any !"${name.replace(/"/g, '')}"`, unique: 'cards' },
			DELAY_SLOW,
		);
		const card = list.data[0];
		if (!card) throw new ScryfallError(`No card named "${name}".`, 404);
		return this.englishPrint(card);
	}

	/**
	 * Fuzzy name search matches names in any language and then returns that language's printing
	 * ("anel solar" → the Portuguese Sol Ring). Swap it for the English printing of the same set
	 * so primers, images and links stay consistent; any English printing if that set has none.
	 */
	async englishPrint(card: ScryfallCard): Promise<ScryfallCard> {
		if (!card.lang || card.lang === 'en') return card;
		try {
			return await this.cardExact(card.name, card.set);
		} catch (e) {
			if (!(e instanceof ScryfallError && e.status === 404)) throw e;
		}
		try {
			return await this.cardExact(card.name);
		} catch (e) {
			if (e instanceof ScryfallError && e.status === 404) return card;
			throw e;
		}
	}

	/** Most recent paper printing of an oracle card, or null when none exists. */
	async latestPaperPrint(oracleId: string): Promise<ScryfallCard | null> {
		try {
			const list = await this.get<ScryfallList<ScryfallCard>>(
				'/cards/search',
				{ q: `oracleid:${oracleId} game:paper`, order: 'released', dir: 'desc', unique: 'prints' },
				DELAY_SLOW,
			);
			return list.data[0] ?? null;
		} catch (e) {
			if (e instanceof ScryfallError && e.status === 404) return null;
			throw e;
		}
	}

	/**
	 * Every printing of an oracle card, newest first (first page only: up to 175 prints).
	 * Includes promos and digital prints, so the user can pick any edition.
	 */
	/**
	 * A token printing by English name, with power/toughness and colours when given
	 * ("Zombie", 2/2, black). Newest art without rules text first; null when Scryfall has no such token.
	 */
	token(spec: { name: string; power?: string; toughness?: string; colors: string[] }): Promise<ScryfallCard | null> {
		const parts = [`t:token`, `!"${spec.name.replace(/"/g, '')}"`];
		if (spec.power && /^\d+$/.test(spec.power)) parts.push(`pow=${spec.power}`);
		if (spec.toughness && /^\d+$/.test(spec.toughness)) parts.push(`tou=${spec.toughness}`);
		if (spec.colors.length) parts.push(`c=${spec.colors.join('').toLowerCase()}`);
		const q = parts.join(' ');
		let found = this.tokens.get(q);
		if (!found) {
			found = this.get<ScryfallList<ScryfallCard>>(
				'/cards/search',
				{ q, order: 'released', dir: 'desc', unique: 'art', include_extras: 'true' },
				DELAY_SLOW,
			).then(
				// "[Insect 1/1 BG]" means the plain Insect (Grist's), not one with flying: prefer no rules text.
				(list) => list.data.find((c) => !(c.oracle_text ?? c.card_faces?.[0]?.oracle_text)) ?? list.data[0] ?? null,
				(e) => {
					if (e instanceof ScryfallError && e.status === 404) return null;
					throw e;
				},
			);
			this.tokens.set(q, found);
			found.catch(() => this.tokens.delete(q)); // retry next render (e.g. back online)
		}
		return found;
	}

	async prints(oracleId: string): Promise<ScryfallCard[]> {
		try {
			const list = await this.get<ScryfallList<ScryfallCard>>(
				'/cards/search',
				{ q: `oracleid:${oracleId}`, order: 'released', dir: 'desc', unique: 'prints', include_extras: 'true' },
				DELAY_SLOW,
			);
			return list.data;
		} catch (e) {
			if (e instanceof ScryfallError && e.status === 404) return [];
			throw e;
		}
	}

	/**
	 * Set name and icon by set code. Loads the whole set list once per session (one request),
	 * because many sets reuse another set's icon file (tdsc → dsc.svg, sld → star.svg).
	 */
	async setInfo(code: string): Promise<SetInfo | null> {
		this.setsByCode ??= this.get<ScryfallList<ScryfallSet>>('/sets', {}, DELAY_FAST).then(
			(list) => new Map(list.data.map((s) => [s.code, { code: s.code, name: s.name, iconUrl: s.icon_svg_uri }])),
		);
		try {
			return (await this.setsByCode).get(code.toLowerCase()) ?? null;
		} catch (e) {
			this.setsByCode = null; // retry next time (e.g. back online)
			throw e;
		}
	}

	/** SVG text of a set icon (svgs.scryfall.io, a CDN outside the API rate limits), cached per session. */
	setIconSvg(url: string): Promise<string> {
		const cached = this.icons.get(url);
		if (cached) return cached;
		const text = requestUrl({ url, headers: { 'User-Agent': this.headers['User-Agent']! }, throw: false }).then((res) => {
			if (res.status >= 400) throw new ScryfallError(`HTTP ${res.status}`, res.status);
			return res.text;
		});
		this.icons.set(url, text);
		text.catch(() => this.icons.delete(url));
		return text;
	}

	/** A card image's bytes (cards.scryfall.io, a CDN), for drawing it on a canvas without CORS trouble. Not cached. */
	async imageBytes(url: string): Promise<ArrayBuffer> {
		const res = await requestUrl({ url, headers: { 'User-Agent': this.headers['User-Agent']! }, throw: false });
		if (res.status >= 400) throw new ScryfallError(`HTTP ${res.status}`, res.status);
		return res.arrayBuffer;
	}

	/**
	 * Resolves a parsed Moxfield line to a card.
	 * Set + number → exact printing (falls back to the name if that printing is not found).
	 * Otherwise → fuzzy name search (name in any language), limited to the set when one was given.
	 * Always returns an English printing when one exists.
	 */
	async resolve(query: CardQuery): Promise<ScryfallCard> {
		if (query.set && query.collectorNumber) {
			try {
				return await this.englishPrint(await this.cardBySetNumber(query.set, query.collectorNumber));
			} catch (e) {
				if (!(e instanceof ScryfallError && e.status === 404)) throw e;
			}
		}
		return this.englishPrint(await this.cardNamed(query.name, query.set));
	}

	/**
	 * Many cards at once (decklists): one /cards/collection request per 75 cards, in the order given.
	 * Lines Scryfall can't match exactly (typos, names in other languages) fall back to resolve().
	 * null for a card that doesn't exist.
	 */
	cards(queries: CardQuery[]): Promise<(ScryfallCard | null)[]> {
		const pending: { key: string; query: CardQuery }[] = [];
		for (const query of queries) {
			const key = JSON.stringify(identifier(query));
			if (!this.deckCards.has(key) && !pending.some((p) => p.key === key)) pending.push({ key, query });
		}
		for (let i = 0; i < pending.length; i += COLLECTION_BATCH) {
			const batch = pending.slice(i, i + COLLECTION_BATCH);
			const found = this.collection(batch.map((p) => identifier(p.query)));
			batch.forEach(({ key, query }, j) => {
				const card = found
					.then((cards) => cards[j] ?? this.resolveOrNull(query))
					.then((c) => (c ? this.englishPrint(c) : null));
				this.deckCards.set(key, card);
				card.catch(() => this.deckCards.delete(key)); // retry next render (e.g. back online)
			});
		}
		return Promise.all(queries.map((q) => this.deckCards.get(JSON.stringify(identifier(q)))!));
	}

	private async resolveOrNull(query: CardQuery): Promise<ScryfallCard | null> {
		try {
			return await this.resolve(query);
		} catch (e) {
			if (e instanceof ScryfallError && e.status === 404) return null;
			throw e;
		}
	}

	/** Cards for these identifiers, in order; null where Scryfall found nothing. */
	private async collection(identifiers: Identifier[]): Promise<(ScryfallCard | null)[]> {
		const res = await this.enqueue(
			() => this.fetch<ScryfallCollection>(`${API}/cards/collection`, { identifiers }),
			DELAY_SLOW,
		);
		const missing = new Set(res.not_found.map((id) => JSON.stringify(normalized(id))));
		const cards = [...res.data];
		return identifiers.map((id) => (missing.has(JSON.stringify(normalized(id))) ? null : (cards.shift() ?? null)));
	}

	private get<T>(path: string, params: Record<string, string>, delay: number): Promise<T> {
		const qs = new URLSearchParams(params).toString();
		const url = `${API}${path}${qs ? `?${qs}` : ''}`;

		const cached = this.cache.get(url);
		if (cached) return cached as Promise<T>;

		const result = this.enqueue(() => this.fetch<T>(url), delay);
		this.cache.set(url, result);
		// Keep "not found" answers; drop other failures so the next attempt (e.g. back online) retries.
		result.catch((e: unknown) => {
			if (!(e instanceof ScryfallError && e.status === 404)) this.cache.delete(url);
		});
		return result;
	}

	private enqueue<T>(task: () => Promise<T>, delay: number): Promise<T> {
		const run = this.queue.then(async () => {
			const wait = this.nextAllowedAt - Date.now();
			if (wait > 0) await sleep(wait);
			try {
				return await task();
			} finally {
				this.nextAllowedAt = Math.max(this.nextAllowedAt, Date.now() + delay);
			}
		});
		this.queue = run.catch(() => undefined);
		return run;
	}

	private async fetch<T>(url: string, body?: unknown): Promise<T> {
		let res;
		try {
			res = await requestUrl(
				body === undefined
					? { url, method: 'GET', headers: this.headers, throw: false }
					: {
							url,
							method: 'POST',
							headers: this.headers,
							contentType: 'application/json',
							body: JSON.stringify(body),
							throw: false,
						},
			);
		} catch (e) {
			throw new ScryfallError(`Cannot reach Scryfall (${e instanceof Error ? e.message : String(e)}).`, 0);
		}

		if (res.status === 429) {
			this.nextAllowedAt = Date.now() + PAUSE_AFTER_429;
			throw new ScryfallError('Scryfall asked us to slow down (HTTP 429). Pausing for 30 s.', 429);
		}
		if (res.status >= 400) {
			let details = `HTTP ${res.status}`;
			try {
				const body = res.json as { details?: string };
				if (body?.details) details = body.details;
			} catch {
				// non-JSON error body
			}
			throw new ScryfallError(details, res.status);
		}
		return res.json as T;
	}
}

/** Scryfall collection identifier for a decklist line: exact printing when known, else name (and set). */
function identifier(query: CardQuery): Identifier {
	if (query.set && query.collectorNumber) return { set: query.set, collector_number: query.collectorNumber };
	return query.set ? { name: query.name, set: query.set } : { name: query.name };
}

/** not_found echoes identifiers back; compare them case-insensitively with sorted keys. */
function normalized(id: Identifier): Identifier {
	const out: Identifier = {};
	for (const k of Object.keys(id).sort()) out[k] = String(id[k]).toLowerCase();
	return out;
}
