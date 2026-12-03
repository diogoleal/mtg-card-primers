# Export to Moxfield

Run **Export primer to Moxfield (copy or save)** from the command palette, or right-click a note and choose **Export primer to Moxfield**. A window shows the primer written the way Moxfield's Primer tab reads it:

- **Copy** puts it in the clipboard. Paste it in the deck's **Primer** tab on Moxfield as it is.
- **Save file** writes it next to the note, as `<note> (Moxfield).md`. Saving again replaces that file.

## What changes

| In the note | On Moxfield |
|---|---|
| Frontmatter, `%% comments %%` | left out |
| `[[Sol Ring]]`, `[[Sol Ring\|the ring]]` | `[[Sol Ring]]`: the card with its preview on Moxfield |
| `[[Other note\|text]]`, `[text](Other note.md)` | the text |
| `![[image.png]]` (a file in the vault) | left out: Moxfield can't see your vault |
| `{1}{B}`, `{T}` | kept: Moxfield draws them |
| `[+1]`, `[LEVEL 1-4]`, `[BRACKET 3]` | `+1`, `LEVEL 1-4`, `Bracket 3 (Upgraded)` |
| `{set:dsc:m}` | left out |
| `- item`, `- [ ] task` | `* item` |
| `> quote` | *italic text* |
| `> [!tip]- Title` (a callout that folds) | an accordion panel you open by clicking *Title* |
| `> [!note] Title` | **Title** and the text below it |
| A table | a list: `* **first cell**: the other cells`; empty rows are left out |
| `==highlight==`, `` `code` `` | **bold**, plain text |
| `---` | left out |
| A heading with nothing under it | left out |

The plugin's blocks:

| Block | On Moxfield |
|---|---|
| `mtg-combo` | the title, the keywords, one line per zone with the cards and what happens to them, the result, the steps, how it works and the weak points. The empty combo of a new primer is left out |
| `mtg-hand` | **Opening hand: Keep** (or Mulligan), on the play or draw, the cards with their notes, and why |
| `mtg-sideboard`, `mtg-changes` | one line per change: **Out:** … · **In:** … — why, under each matchup or date |
| `mtg-games` | the record (**Record: 4 wins, 2 losses** · 67% win rate in 6 games), then one line per game, the most recent first: date, result, opponents and how it went |
| `mtg-card` | `[[Card name]]` |
| `mtg-deck` | left out: the deck on Moxfield has its own list |
| `mtg-shared` | left out: which of your decks has a card is yours only |
| Other code blocks | their text |

## Card names

Moxfield shows a card only with its exact name. The export looks up every card on Scryfall: `[[sol ring]]` becomes `[[Sol Ring]]`, and a link to one of your card primers becomes the primer's card. A link that isn't exactly a card name (`[[Combos]]`) stays plain text. Without a connection, the names are kept as you wrote them.

---

[← Back to the README](../README.md)
