# Templates

**New card primer** and **New deck primer** build the note's body from a template. The plugin comes with a default template for each, and you can replace either one with a note of your own.

## Quick start

Run **Create template notes** from the command palette, or click **Create** next to it in **Settings → MTG Card Primers**. It saves the two default templates as notes you can edit:

- `Templates/MTG card primer.md`, for **New card primer**
- `Templates/MTG deck primer.md`, for **New deck primer**

A template setting that is empty is pointed at its new note, so from then on new primers use the note. Edit it, and the next primer follows your changes. The command never overwrites anything: a note that already exists stays as it is, and a template setting you already filled in is not changed.

## The default card template

Used by **New card primer** when **Template** is empty. The Decklist section at the end is only added while **Decklist in new primers** is on.

````markdown
```mtg-card
```

## Summary

## How to play

## Synergies

## Combos

{{combo}}

## Pitfalls / interactions

## Decks I use it in

## Decklist

{{decklist}}
````

The empty `mtg-card` block shows the card from the note's frontmatter (see [`mtg-card` block](primers.md#mtg-card-block)).

## The default deck template

Used by **New deck primer** when **Deck primer template** is empty.

````markdown
> How the deck wins, in a few lines. Key pieces: …

## Decklist

{{decklist}}

## How the deck wins

## Combos

{{combo}}

## Tutors

## Mulligan and opening hand

```mtg-hand
keep
// The seven cards, one per line, then why: and the reason
```

## What shuts the deck down

| Card | Effect |
| --- | --- |
|  |  |

## Games

```mtg-games
// date: result vs opponents — how it won or lost
```

## Deck changes

```mtg-changes
// Out -> In — why
```
````

Lines starting with `//` inside the blocks are comments: they explain what to write and are not shown. See [opening hands](hands.md), [games](games.md) and [deck changes](sideboard.md). For a deck primer with every section filled in, see the [example primer](example-primer.md).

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

1. Create a note, for example `Templates/My card primer.md`, or start from the notes made by **Create template notes**.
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
