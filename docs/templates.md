# Templates

**New card primer** and **New deck primer** build the note's body from a template. The plugin comes with a default template for each, and you can replace either one with a note of your own.

## Quick start

Run **Create template note** from the command palette and pick a template:

| Template | For | What it has |
|---|---|---|
| [MTG card primer](../templates/card-primer.md) | **New card primer** | The default: Summary, How to play, Synergies, Combos, Pitfalls / interactions, Decks I use it in, and Decklist (while **Decklist in new primers** is on) |
| [MTG card primer (full)](../templates/card-primer-full.md) | **New card primer** | Every feature for a card: the card, a summary callout, how to play, a synergies table, combos, hate with answers, an opening hand, the decks that share it and the cards it replaced |
| [MTG deck primer](../templates/deck-primer.md) | **New deck primer** | The default: Decklist, How the deck wins, Combos, Tutors, an opening hand, What shuts the deck down, Games and Deck changes |
| [MTG deck primer (full)](../templates/deck-primer-full.md) | **New deck primer** | Every feature for a deck: the commander, colours and bracket, the plan, payoffs, value plays, combos, tutors, a hand to keep and one to send back, hate with answers, a sideboard by table, games, changes, candidates and shared cards |

Then it asks where to save it: pick a folder (the folder of a template you already use comes first, then `Templates/`), or type a new folder's name to create it. The template is saved there as a new note and opens. It never overwrites anything: if the note already exists, the new one is numbered (`MTG deck primer (full) 2.md`). If **Template** (card) or **Deck primer template** (deck) is empty, it is pointed at the new note, so from then on new primers use it. Otherwise, pick the note in that setting.

To save both default templates at once, click **Create** next to **Create template notes** in **Settings → MTG Card Primers**. It asks for a folder the same way, makes `MTG card primer.md` and `MTG deck primer.md` there, keeps a note that already exists as it is, and fills the template settings that are empty.

The templates are the files in [`templates/`](../templates) in the plugin's repository; the default ones are what the plugin uses when no template is set. In the full templates, lines between `%%` are Obsidian comments that explain each section: they are not shown and not exported to Moxfield. Lines starting with `//` inside the blocks are comments too. See [opening hands](hands.md), [games](games.md), [deck changes and sideboards](sideboard.md) and [shared cards](shared.md). For a deck primer with every section filled in, see the [example primer](example-primer.md).

The empty `mtg-card` block at the top of the card templates shows the card from the note's frontmatter (see [`mtg-card` block](primers.md#mtg-card-block)).

## Placeholders

Both templates take the same placeholders. In a deck primer, the card is the commander.

| Placeholder | Becomes | Example (Grist, the Hunger Tide) |
|---|---|---|
| `{{name}}` | the card's full name; both faces for a double-faced card | `Grist, the Hunger Tide` (`Delver of Secrets // Insectile Aberration`) |
| `{{front_name}}` | the front face's name, the same as `{{name}}` for most cards | `Grist, the Hunger Tide` (`Delver of Secrets`) |
| `{{oracle_id}}` | the card's Scryfall oracle id, the same for every printing | `a1b2c3d4-…` |
| `{{decklist}}` | an [`mtg-deck`](decklists.md) block that starts with the card | see below |
| `{{combo}}` | an [`mtg-combo`](combos.md) block with the card on the battlefield | see below |

Write them in lowercase. Spaces inside the braces are fine: `{{ name }}`. Each one can be used any number of times, or not at all.

`{{decklist}}` puts the card under `Commander` when it can be your commander (a legendary creature, or a card whose text says so), with an empty `Deck` to paste the rest of the list into. Any other card goes under `Deck`. The card is written as a Moxfield line, so the printing you picked is kept:

````markdown
```mtg-deck
Commander
1 Grist, the Hunger Tide (MH2) 202

Deck
```
````

`{{combo}}` is a combo block ready to fill in:

````markdown
```mtg-combo
title: Grist, the Hunger Tide combo
keyword:
battlefield:
[[Grist, the Hunger Tide]]
how:
weak:
result:
```
````

## What the plugin adds on its own

The plugin writes the note's frontmatter itself, so a template has no frontmatter to fill in. If your template note has frontmatter, it is left out of new primers.

- **Card primers** get the card's data: `mtg_oracle_id`, `mtg_name`, `mtg_scryfall_id`, `mtg_set`, `mtg_collector_number`, `mtg_type_line`, `mtg_mana_cost`, `mtg_color_identity`, `mtg_oracle_text` and the tag `mtg/primer`. See [Card primers](primers.md#card-primers).
- **Deck primers** get `mtg_commander`, `mtg_color_identity` and the tag `mtg/deck-primer`.

Use the frontmatter with Dataview or Bases, for example to list every primer of a colour.

## Using a template of your own

1. Create a note, for example `Templates/My card primer.md`, or start from one made by **Create template note**.
2. Write the sections you want, with the placeholders where the card's data goes. Any Markdown works, including the plugin's blocks, callouts and symbols (`{2}{B}`, `[+1]`, `[BRACKET 3]`).
3. In **Settings → MTG Card Primers**, pick the note in **Template** (card primers) or **Deck primer template** (deck primers).
4. Run **New card primer** or **New deck primer**.

A short card template:

````markdown
# {{front_name}}

```mtg-card
```

> [!summary] Why I play it

## In my decks

{{decklist}}
````

- **Decklist in new primers** only changes the default card template. In your own template, write `{{decklist}}` where you want it, or leave it out.
- Other placeholders, such as `{{date}}` from Obsidian's core Templates plugin, are left as they are.
- If the template note is moved or deleted, creating a primer shows *Template not found*. Pick the note again in the settings, or clear the setting to go back to the default template.

---

[← Back to the README](../README.md)
