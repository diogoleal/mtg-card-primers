import { requestUrl } from 'obsidian';
import { byPopularity, deckRequest, type SpellbookDeckCard, type SpellbookEstimate, type SpellbookVariant } from './spellbook';

const API = 'https://backend.commanderspellbook.com';

/** Combos of a card listed at most: the most played ones. */
export const CARD_COMBO_LIMIT = 100;

export interface DeckCombos {
	estimate: SpellbookEstimate;
	/** Every piece is in the deck. */
	complete: SpellbookVariant[];
	/** One piece short, in the commander's colours. */
	almost: SpellbookVariant[];
}

/**
 * Commander Spellbook client. Used only when the user asks for combos, never while a note is drawn.
 * Answers are kept for the session; failures are not.
 */
export class SpellbookClient {
	private cache = new Map<string, Promise<unknown>>();

	constructor(private version: string) {}

	async deckCombos(cards: SpellbookDeckCard[]): Promise<DeckCombos> {
		const body = deckRequest(cards);
		// The estimate has the deck's combos; the other answer adds the ones a card away.
		const [estimate, found] = await Promise.all([
			this.request<SpellbookEstimate>('/estimate-bracket', body),
			this.request<{ results: { almostIncluded: SpellbookVariant[] } }>('/find-my-combos', body),
		]);
		return {
			estimate,
			complete: byPopularity(estimate.combos.map((c) => c.combo)),
			almost: byPopularity(found.results.almostIncluded),
		};
	}

	/** The most played combos with a card, by its full name ("Fire // Ice"). */
	async cardCombos(name: string): Promise<{ combos: SpellbookVariant[]; total: number }> {
		const params = new URLSearchParams({
			q: `card="${name.replace(/"/g, '')}"`,
			ordering: '-popularity',
			limit: String(CARD_COMBO_LIMIT),
			count: 'true',
		});
		const list = await this.request<{ count: number | null; results: SpellbookVariant[] }>(`/variants/?${params.toString()}`);
		return { combos: list.results, total: list.count ?? list.results.length };
	}

	private request<T>(path: string, body?: unknown): Promise<T> {
		const key = `${path} ${body === undefined ? '' : JSON.stringify(body)}`;
		const cached = this.cache.get(key);
		if (cached) return cached as Promise<T>;
		const result = this.fetch<T>(path, body);
		this.cache.set(key, result);
		result.catch(() => this.cache.delete(key));
		return result;
	}

	private async fetch<T>(path: string, body?: unknown): Promise<T> {
		const headers = { 'User-Agent': `MtgCardPrimers/${this.version}`, Accept: 'application/json' };
		const url = `${API}${path}`;
		let res;
		try {
			res = await requestUrl(
				body === undefined
					? { url, headers, throw: false }
					: { url, headers, method: 'POST', contentType: 'application/json', body: JSON.stringify(body), throw: false },
			);
		} catch (e) {
			throw new Error(`Cannot reach Commander Spellbook (${e instanceof Error ? e.message : String(e)}).`);
		}
		if (res.status === 429) throw new Error('Commander Spellbook asked us to slow down (HTTP 429). Try again in a minute.');
		if (res.status >= 400) throw new Error(`Commander Spellbook answered with an error (HTTP ${res.status}).`);
		return res.json as T;
	}
}
