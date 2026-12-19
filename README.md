# MTG Card Primers

<div align="center">

[![CI](https://img.shields.io/github/actions/workflow/status/diogoleal/mtg-card-primers/ci.yml?branch=main&label=CI)](https://github.com/diogoleal/mtg-card-primers/actions/workflows/ci.yml) [![GitHub release](https://img.shields.io/github/v/release/diogoleal/mtg-card-primers)](https://github.com/diogoleal/mtg-card-primers/releases/latest) [![Obsidian Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=%23483699&label=downloads&query=%24%5B%22mtg-card-primers%22%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json)](https://community.obsidian.md/plugins/mtg-card-primers) [![License](https://img.shields.io/github/license/diogoleal/mtg-card-primers)](LICENSE)

</div>

---

Write study notes ("primers") for Magic: The Gathering cards and decks, right in your vault.

MTG Card Primers treats your Magic knowledge the way Obsidian treats everything else: as plain Markdown notes you own. Decklists, combos and sideboard plans are short text blocks inside your notes, so they stay readable without the plugin, and the card data and images come from [Scryfall](https://scryfall.com).

![A card primer with the card, its symbols and a hover preview](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/primer.png)

## Contents

- [Feature Highlights](#feature-highlights)
  - [Card primers](#card-primers) ([docs](docs/primers.md))
  - [Templates](docs/templates.md)
  - [Deck primers](#deck-primers) ([docs](docs/primers.md#deck-primers))
  - [Decklists](#decklists) ([docs](docs/decklists.md))
  - [Sideboard and deck changes](#sideboard-and-deck-changes) ([docs](docs/sideboard.md))
  - [Opening hands](#opening-hands) ([docs](docs/hands.md))
  - [Shared cards](#shared-cards) ([docs](docs/shared.md))
  - [Combos](#combos) ([docs](docs/combos.md))
  - [Games](#games) ([docs](docs/games.md))
  - [Symbols](#symbols) ([docs](docs/symbols.md))
  - [Hover previews](#hover-previews) ([docs](docs/symbols.md#hover-popup))
  - [Insert into notes](#insert-into-notes) ([docs](docs/primers.md#insert-into-the-note-at-the-cursor))
  - [Export to Moxfield](#export-to-moxfield) ([docs](docs/moxfield.md))
  - [Command palette](#command-palette) ([docs](docs/primers.md#commands))
- [Installation](#installation)
  - [Obsidian community directory](#obsidian-community-directory)
  - [Manual](#manual)
- [Getting started](#getting-started)
- [Privacy and permissions](#privacy-and-permissions)
- [License](#license)
- [Development](docs/development.md)

## Feature Highlights

### Card primers

Run **New card primer**, pick a card, and you get a note made from your template, with the card's data saved in the frontmatter. Every printing of a card shares the same primer, so you never end up with duplicates. Find cards by name, by pasting a Moxfield line (`1 Sol Ring (C21) 263`), or by their name in another language (`Anel Solar`). Change what a new primer contains with your own [template](docs/templates.md).

### Deck primers

**New deck primer** asks for a commander and creates a note ready to fill in: the decklist, how the deck wins, combos, tutors, the opening hands to keep or mulligan, what shuts it down and a log of the changes you make.

For every section at once, start from the full deck template (**Create template note**). This is a deck primer made with it, with the commander, the decklist with its combo pieces marked, and the deck's combos:

![A deck primer made with the full template: the summary with the bracket, the commander, and the decklist with its combos](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/deck-primer-full.png)

### Decklists

Paste a list from Moxfield, Arena or MTGO into an `mtg-deck` block and see it as a text list, stacks of cards or a grid of whole cards, sorted by type, name, mana value or colour. Pick the edition of each card, mark your foils, see which cards belong to the combos in the note, draw a sample hand to test it with mulligans and draws, export it as an image to share, and click a card to open its primer in the side panel while the deck stays in view.

![A decklist shown as stacks of cards](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/deck-images.png)

### Sideboard and deck changes

Write `Fabled Passage -> Verdant Catacombs` in an `mtg-sideboard` or `mtg-changes` block and see what comes out of the deck and what goes in, with an arrow between the cards, the totals and the reason for each change. Group the changes by matchup, or keep a dated log of your deck.

![A sideboard guide: the cards that come out, an arrow, and the cards that go in](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/sideboard.png)

### Opening hands

List seven cards in an `mtg-hand` block, write `keep` or `mulligan` and why, and see the hand fanned out with a green Keep or red Mulligan badge and its count of lands and spells. Show which hands your deck keeps and which it sends back.

| Keep | Mulligan |
|---|---|
| ![A hand to keep, with a green Keep badge](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/hand-keep.png) | ![A hand to mulligan, faded, with a red Mulligan badge](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/hand-mulligan.png) |

### Shared cards

Own one Blackblade Reforged for three decks? List the card and the decks that share it in an `mtg-shared` block, and mark the deck that has it now. Each deck shows its commander's art, and **Move here** updates the note when the card changes decks. Switch to the **Compact** view to see every shared card on one line, with a pill per deck.

| Cards | Compact |
|---|---|
| ![Blackblade Reforged shared by three decks, with Arahbo holding it](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/shared.png) | ![The compact view: one line per card and a pill per deck](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/shared-compact.png) |

### Combos

The `mtg-combo` block draws a combo the way it sits on the table: each card in its zone (battlefield, graveyard, stack…), with sacrificed and tapped cards marked, targets and tokens. Add the result, how it works and its weak points, in Markdown.

**Find combos** looks up the combos of a deck on [Commander Spellbook](https://commanderspellbook.com), the ones it is one card away from and a bracket estimate. Add the ones you want to the note with a click.

![A combo with each card in its zone: sacrificed cards marked, a target, results and how it works](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/combo.png)

### Games

Log every game a deck plays in an `mtg-games` block, one line each: `2026-11-28: win vs Atraxa, Yuriko, Krenko — Craterhoof`. See the deck's win rate against the 25% you'd get by chance, its streak, how it does against each commander, and what wins or loses its games. **Log game** adds a game without typing the line.

![A game log: the win rate, the games with each opponent's commander, the record against each commander, and how the deck wins and loses](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/games.png)

### Symbols

Write `{1}{B}`, `{T}`, `[+1]`, `{set:dsc:m}`, `{creature}`, `{gc}` or `[BRACKET 3]` in any note and they turn into mana symbols, loyalty shields, set symbols, card type symbols, Game Changer badges and Commander bracket badges.

![What you write and the symbols you see: mana, loyalty, level, set symbols and Commander brackets](https://raw.githubusercontent.com/diogoleal/mtg-card-primers/main/docs/images/symbols.png)

### Hover previews

Hover a `[[Card name]]` link and the card appears, even if you haven't written a primer for it yet.

### Insert into notes

Insert a card's text, its art, the full card image of any edition, or its set symbol at the cursor, as plain Markdown.

### Export to Moxfield

Copy a primer and paste it in the deck's Primer tab on Moxfield, with nothing to fix: card links, mana symbols, combos, opening hands and sideboard plans come out the way Moxfield shows them. Or save it as a file.

### Command palette

Everything is a command away: open the palette (`Ctrl/Cmd+P`) and type **mtg**.

| Command | What it does |
|---|---|
| **New card primer** · **New deck primer** · **Open card primer** | Create a primer, or open the one you already have |
| **Create template note** | A card or deck template as a note to edit: the default one or a full one with every feature |
| **Insert card block** | A card, in the edition you pick |
| **Insert decklist** | A decklist block. Paste a list from Moxfield, select it and run the command to put it inside |
| **Insert combo** | A combo block with its fields ready to fill in |
| **Find combos in the decklist** / **Find combos with a card** | Combos from Commander Spellbook, to add to the note, and a bracket estimate for the deck |
| **Insert opening hand** | An opening hand with `keep` and `why:` |
| **Insert sideboard guide** · **Insert deck changes log** | A sideboard plan, or a log of changes that starts with today's date |
| **Insert shared card** | A card and the decks that share it |
| **Insert game log** · **Log a game** | A game log, or a game added to the note's log |
| **Insert card text** · **Insert card art** · **Insert full card image** · **Insert set symbol** | The card's text or images, as plain Markdown |
| **Insert symbol** | Pick from every mana symbol, loyalty cost, Commander bracket and card type, drawn |
| **Open primer of the card link at the cursor** | The primer of the `[[Card]]` under the cursor, in the side panel |
| **Export primer to Moxfield** | The note as a Moxfield primer, ready to paste, or saved as a file |
| **Toggle card previews on hover** · **Toggle symbols in notes** | Turn those features on or off |

The block commands put the cursor where you start typing.

> [!TIP]
> Each feature has its own page with every option and many examples:
> [primers and commands](docs/primers.md#commands) ·
> [templates](docs/templates.md) ·
> [decklists](docs/decklists.md) ·
> [sideboard and deck changes](docs/sideboard.md) ·
> [opening hands](docs/hands.md) ·
> [shared cards](docs/shared.md) ·
> [combos](docs/combos.md) ·
> [games](docs/games.md) ·
> [symbols and hover previews](docs/symbols.md) ·
> [export to Moxfield](docs/moxfield.md).

## Installation

### Obsidian community directory

MTG Card Primers is in the Obsidian community plugin directory. Open **Settings → Community plugins → Browse**, search for **MTG Card Primers**, then install and enable it.

You can also see the listing at https://community.obsidian.md/plugins/mtg-card-primers

### Manual

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/diogoleal/mtg-card-primers/releases/latest).
2. Create the folder `<your vault>/.obsidian/plugins/mtg-card-primers/`.
3. Copy the three files into that folder.
4. Reload Obsidian and enable MTG Card Primers in **Settings → Community plugins**.

## Getting started

1. Open the command palette (`Ctrl/Cmd+P`) and run **New card primer**.
2. Type a card name and pick it. The primer is created in `MTG/Primers` and opens.
3. Write about the card. In any note, `[[Card name]]` links show the card on hover, and `{2}{U}` becomes mana symbols.
4. For a deck, run **New deck primer**, pick your commander and paste the rest of the list under `Deck`.

The folders and templates can be changed in **Settings → MTG Card Primers**. To change what a new primer contains, run **Create template note**, pick the default or the full template, and edit the note it makes: see [Templates](docs/templates.md).

Want to see every block in one note? [example-primer.md](docs/example-primer.md) is a complete deck primer for Teysa Karlov aristocrats. Copy it into your vault to see it rendered.

> [!NOTE]
> The plugin only sends card lookups to Scryfall (names, set codes, card ids). Your notes are never sent. Images are links to Scryfall; nothing is downloaded into your vault. Details in [Development](docs/development.md#how-the-plugin-uses-scryfall).

## Privacy and permissions

- **Network:** card data, images and symbols come from [Scryfall](https://scryfall.com) (`api.scryfall.com`, `svgs.scryfall.io`). Only card names, set codes and collector numbers are sent.
- **Find combos:** asks [Commander Spellbook](https://commanderspellbook.com) (`backend.commanderspellbook.com`), only when you click the button or run the command. It sends the names and quantities of the deck's cards and which one is the commander, or the name of the card you picked.
- Nothing else from your notes is uploaded, and there is no telemetry.
- **Vault files:** the plugin only looks through the notes in its two folders, **Primers folder** and **Deck primers folder** (with their subfolders). There it reads the frontmatter (from Obsidian's metadata cache) to find the primer for a card (`mtg_oracle_id`, `mtg_name`) and the deck note for a commander (`mtg_commander`). It does not list or read notes in other folders, and nothing leaves your device. **Create template note** lists the vault's folder names (not their notes) so you can pick where the template goes.
- **Clipboard:** the plugin only writes to it, when you click **Copy** in *Export primer to Moxfield*. It never reads the clipboard.

## License

[MIT](LICENSE). The card type symbols come from the [Mana](https://github.com/andrewgioia/mana) font by Andrew Gioia (SIL Open Font License 1.1).
