import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseCombo } from '../src/combo.ts';
import { parseDecklist } from '../src/decklist.ts';
import { parseGames } from '../src/games.ts';
import { parseHand } from '../src/hand.ts';
import { parseShared } from '../src/shared.ts';
import { parseSwaps } from '../src/swap.ts';

const dir = new URL('../templates/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
const read = (f: string) => readFileSync(new URL(f, dir), 'utf8');

const PARSERS: Record<string, (source: string) => unknown> = {
	'mtg-card': () => null,
	'mtg-deck': parseDecklist,
	'mtg-combo': parseCombo,
	'mtg-hand': parseHand,
	'mtg-games': parseGames,
	'mtg-shared': parseShared,
	'mtg-changes': parseSwaps,
	'mtg-sideboard': parseSwaps,
};

test('the plugin ships the default and full templates', () => {
	assert.deepEqual(files.sort(), ['card-primer-full.md', 'card-primer.md', 'deck-primer-full.md', 'deck-primer.md']);
});

for (const file of files) {
	const text = read(file);

	test(`${file}: only known placeholders`, () => {
		const unknown = [...text.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)]
			.map((m) => m[1])
			.filter((p) => !['name', 'front_name', 'oracle_id', 'decklist', 'combo'].includes(p ?? ''));
		assert.deepEqual(unknown, []);
	});

	test(`${file}: no frontmatter, closed blocks the plugin knows and that parse`, () => {
		assert.ok(!text.startsWith('---'));
		const fences = [...text.matchAll(/^```(.*)$/gm)];
		assert.equal(fences.length % 2, 0);
		for (const [, lang, body] of text.matchAll(/^```(\S+)\n([\s\S]*?)^```$/gm)) {
			const parse = PARSERS[lang ?? ''];
			assert.ok(parse, `unknown block ${lang}`);
			assert.doesNotThrow(() => parse(body ?? ''));
		}
	});

	test(`${file}: %% comments are closed`, () => {
		assert.equal((text.match(/%%/g) ?? []).length % 2, 0);
	});
}
