# Development

Building from source, tests, releases, and how the plugin talks to Scryfall.

## Build from source

```bash
npm install
npm run build
```

Copy these files to `<your vault>/.obsidian/plugins/mtg-card-primers/`:

- `main.js`
- `manifest.json`
- `styles.css`

```bash
VAULT=~/path/to/vault
mkdir -p "$VAULT/.obsidian/plugins/mtg-card-primers"
cp main.js manifest.json styles.css "$VAULT/.obsidian/plugins/mtg-card-primers/"
```

Then, in Obsidian, go to **Settings → Community plugins**, reload the list, and enable **MTG Card Primers**.

For development, `npm run dev` rebuilds on every change. You can pair it with the *Hot Reload* plugin.

## Templates

The note templates live in [`templates/`](../templates) as plain Markdown. esbuild bundles them into `main.js` as text (the `.md` loader in `esbuild.config.mjs`), so there is nothing extra to copy. The default ones are used when no template is set; all of them are offered by **Create template note**. To add one, put the file in `templates/` and list it in `TEMPLATES` in `src/primers.ts`. See [Templates](templates.md).

## How the plugin uses Scryfall

- Every request goes through Obsidian's `requestUrl` with `User-Agent: MtgCardPrimers/<version>` and `Accept: application/json`.
- One request at a time, spaced per endpoint:
  - 500 ms after `/cards/named`, `/cards/search` and `/cards/collection`.
  - 100 ms after all other endpoints.
  - An HTTP 429 pauses all requests for 30 s.
- Results are cached in memory for the session. Failed requests are not cached, except "not found" answers.
- The set list (`/sets`, for set symbols) is fetched at most once per session.
- Decklists are fetched with `/cards/collection`: one request per 75 cards. Only lines it can't match exactly (typos, names in other languages) are looked up one by one.
- Tokens in `mtg-combo` blocks are looked up with `/cards/search` (`t:token`, name, power/toughness, colours), once per token per session.
- Only card lookups are sent to Scryfall: what you type in the search, the names of links you hover, card and token names in `mtg-card`, `mtg-deck`, `mtg-combo`, `mtg-hand`, `mtg-shared`, `mtg-sideboard` and `mtg-changes` blocks, set codes and card ids. Note contents are never sent.

## How the plugin uses Commander Spellbook

- Only for **Find combos** (the button and the two commands), never while a note is drawn. The client is `src/spellbook-client.ts`; reading the answers and writing the block is in `src/spellbook.ts`.
- A deck takes two requests, with the card names and quantities: `/estimate-bracket` (the bracket and the deck's combos) and `/find-my-combos` (the combos a card away). Multi-face cards go with their full name (`Fire // Ice`): the API skips them otherwise.
- A card takes one request to `/variants/`.
- Answers are cached in memory for the session. Failed requests are not.

## Tests

```bash
npm test
```

Unit tests (`node:test`, no dependencies) cover:

- the Moxfield line parser
- the decklist parser and its options
- the `mtg-combo` parser (zones, operators, targets, tokens, fields)
- the `mtg-sideboard` / `mtg-changes` parser (arrows, quantities, lists, groups, reasons)
- the `mtg-hand` parser (cards, keep or mulligan, play or draw, notes)
- the `mtg-shared` parser (cards, decks, where the card is, moving it)
- the `mtg-games` parser and record (results, dates, opponents, streaks, adding a game)
- matching card names in other languages
- file name sanitization
- link path cleanup
- the symbol scanner (mana, loyalty, level, set, bracket, card type and Game Changer symbols)
- the Game Changers of a deck (fast mana, the lowest bracket they allow)
- the card types on a type line and on decklist group headings
- the Markdown built by the insert commands
- the sample hand (shuffle, London mulligan, draws)
- the combos of a decklist (the note's `mtg-combo` blocks matched against its cards)
- the layout of an exported decklist image (stacks, grid, text columns, file name)
- the combos from Commander Spellbook (the block they become, where it goes in the note, the bracket hint)
- the templates in `templates/` (known placeholders, closed comments, blocks that parse)
- the Moxfield export (links, symbols, callouts, tables and each block)
- the code blocks the block commands write (`Insert decklist`, `Insert opening hand`…) and where they put the cursor

## Releasing

1. Bump the version: `npm version patch` (or `minor`). This updates `manifest.json`, `package.json` and `versions.json`.
2. Push the commit and the tag: `git push && git push --tags`. The tag must equal the version, with no `v` prefix (`0.8.1`).
3. The **Release** workflow builds the plugin and creates a draft GitHub release with `main.js`, `manifest.json` and `styles.css`. Review it and publish.

---

[← Back to the README](../README.md)
