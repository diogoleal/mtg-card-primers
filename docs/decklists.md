# Decklists: the `mtg-deck` block

Paste a decklist exported from Moxfield, Arena or MTGO inside an `mtg-deck` block:

````markdown
```mtg-deck
title: Hunger Tide Aristocrats
view: images

Commander
1 Grist, the Hunger Tide (DSC) 220 *F*

Deck
1 Sol Ring (C21) 263
1 Anel Solar
4 Swamp
4 Forest

Sideboard
1 Imperial Seal
```
````

The block has four views, chosen with the **Text | Images | Grid | Hand** buttons in its header:

- **Text:** cards in columns by type (Commander, Creatures, Instants…, Lands, Sideboard), sorted by mana value, with their mana cost. Hovering a name shows the card.
- **Images:** one stack per type; the cards overlap so only their name bars show. Hover a card to see it whole.
- **Grid:** every card whole, one grid per type.
- **Hand:** a sample opening hand drawn from the deck, to test how it plays. See [Sample hand](#sample-hand).

| Images | Grid | Text | Edition picker |
|---|---|---|---|
| ![Images view](images/deck-images.png) | ![Grid view](images/deck-grid.png) | ![Text view](images/deck-text.png) | ![Edition picker](images/picker.png) |

**The commander**

The commander stands out in every view:

- **Header:** the commander's art next to the deck's title, with its mana cost. Click the art to open its primer.
- **Images and Grid:** the commander and the companion come first, larger, side by side, with a gold frame and a *Commander* badge (the companion has a purple frame and a *Companion* badge). Partners and a background are shown together.
- **Text:** a crown next to the commander's name (a paw for the companion), in bold.

They always come first, whatever the sort. A commander is any card in a `Commander` section, the card before the first blank line in the `Commander` / card / blank line format, or a line with Moxfield's `*CMDR*` marker (`1 Grist, the Hunger Tide (MH2) 202 *CMDR*`), wherever it is in the list.

**Sorting**

The **Sort** menu next to the view buttons groups the deck in one of four ways:

| Sort | Groups | Inside each group |
|---|---|---|
| **Type** (default) | Creatures, Planeswalkers, Instants, Sorceries, Artifacts, Enchantments, Lands | by mana value, then name |
| **Name** | one A–Z list | by name |
| **Mana value** | Mana value 0, 1, 2… 7+, then Lands | by name |
| **Color** | White, Blue, Black, Red, Green, Multicolor, Colorless, Lands | by mana value, then name |

The commander (and companion) always comes first. Sideboard and maybeboard stay separate, sorted the same way. Colour means the card's colours, not its colour identity (front face for double-faced cards).

**Opening primers from the deck**

- **Click** a card (its name in Text, the card in Images or Grid): its primer opens in a tab in the right sidebar, so you can edit it and keep looking at the deck. The sidebar opens if it was closed.
- **The panel is reused:** clicking another card shows that card's primer in the same tab. If you close the tab or move it out of the sidebar, the next click makes a new one.
- **No primer yet?** It is created with the card's data (your folder and template), like *New card primer*.
- **Ctrl/Cmd-click** opens the primer in a new tab instead.
- Cards that Scryfall couldn't find behave like a plain `[[link]]`.
- **Mobile:** the primer opens in the right drawer.

The header shows the deck's colour identity and card count; the footer shows the mana curve (lands not counted).

**List format**

- **Options** (optional, before the first card): `title:` (defaults to the commander's name), `view:` (`text`, `images`, `grid` or `hand`) and `sort:` (`type`, `name`, `cmc` or `color`).
- **Sections:** `Commander` (or `*CMDR*` at the end of a card line), `Companion`, `Deck`, `Sideboard`, `Maybeboard`, `Tokens`… also written `// Sideboard`, `SIDEBOARD:` or `Sideboard (15)`. Without headers, every card is in the deck, and cards after a blank line are the sideboard (Arena export). After the commander, a blank line starts the deck, so a `Deck` header is not needed (`Commander` / `1 Grist, the Hunger Tide` / blank line / the 99).
- **Card lines:** the same as the card search: `4 Name`, `4x Name`, `(SET) 123` for an exact edition, names in any language, typos.
- **Repeated lines** for the same card are added together. Lines that Scryfall can't find are listed in a warning.

**Changing the note from the block**

Two actions write into the block's text, so the note opens the same way next time:

- **Choosing a view or a sort** sets the `view:` or `sort:` line.
- **Choosing an edition:** in Images or Grid, hover a card and click its edition button (or right-click the card; long-press on mobile). The edition list is the same as in *Insert full card image*, and it says which editions exist in foil. The choice is written into the card's line as `(SET) 123`; quantity, name and markers are kept.

If the block can't be located safely (for example inside a callout, or the note was edited meanwhile), the view changes only on screen, and a notice shows the line to change by hand.

**Sample hand**

The **Hand** view shuffles the deck and draws 7 cards, like the playtest on Moxfield. The hand is fanned out between the command zone (your commander and companion) and the library with its card count. Only the `Deck` section is shuffled: the commander, the companion and the sideboard stay out, and `8 Forest` is eight cards.

- **New hand:** shuffle and draw 7 again.
- **Mulligan:** a London mulligan. Shuffle, draw 7, then click the cards that go to the bottom of the library (one for the first mulligan, two for the second…) and click **Keep**. Click a picked card again to keep it in hand.
- **Draw:** the top card of the library goes to your hand, marked *Drawn*, and the turn moves on.

The bar shows the turn, the lands and spells in hand, their average mana value and the cards left in the library. Click a card to open its primer in the side panel, as in the other views. The hand isn't saved: reopening the note draws a new one. `view: hand` opens the block in this view.

**Combos**

When the note has [`mtg-combo` blocks](combos.md), the decklist shows which cards belong to a combo:

- **The cards:** a small ∞ icon next to the name in Text, and on the top-left corner of the card in Images and Grid. Hover it to see the combos the card is in.
- **The list:** a *Combos* section under the mana curve, with each combo that has at least one card in the deck: its title (or its pieces), what it does (its `keyword:`, or else its `result:`) with the same icon and colour as in the combo block, and its pieces. A piece the deck doesn't have is struck out, so an incomplete combo stands out.

Cards are matched by name, as Scryfall knows them: `Anel Solar` in a combo matches `Sol Ring` in the deck, and any one of the options in `A or B` is enough. Tokens are not counted. Change a combo and the decklist updates.

**Find combos** looks for more on Commander Spellbook: the deck's combos, the ones a card away and a bracket estimate. See [Find combos](combos.md#find-combos-on-commander-spellbook).

**Game Changers**

Cards on the Commander [Game Changers](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026) list get a **GC** badge in every view, and the fast mana ones (Ancient Tomb, Mana Vault, the Moxes…) also get **FAST**. The header counts them and shows the lowest bracket they allow, like *4 Game Changers (1 fast mana) · bracket 4+*:

| Game Changers | Lowest bracket |
|---|---|
| none | 1 |
| up to 3, none of them fast mana | 3 |
| up to 6, up to 3 of them fast mana | 4 |
| more | 5 |

Hover the count to see why; click it to list them and open their primers. It only looks at the Game Changers: two-card combos, extra turns and mass land denial count too (see [Find combos](combos.md#find-combos-on-commander-spellbook)). Which cards are Game Changers comes from Scryfall, which follows the official list. The fast mana list is the one in the update.

**Export image**

The image button in the decklist's header makes a PNG of the deck to share on Discord, in a group chat or on social media: the commander's art, the title, colour identity and card count, the cards and the mana curve. It is 1600 pixels wide, whatever the width of the note.

- **View:** *Images* (stacks), *Grid* or *Text*, in the decklist's current sort. It starts in the view the block is in (*Images* when it is in *Hand*). *Images* gives the shortest image; *Grid* shows every card whole, so a 100-card deck makes a tall image.
- **Background:** *Dark* or *Light*. It starts with the theme you use in Obsidian. The bars of the curve and the copy badges (×9) take your accent colour.
- **Save to vault:** the image goes where Obsidian keeps new attachments (*Settings → Files and links*), named after the deck (`Teysa Karlov Aristocrats.png`, or `… 1.png` when that name is taken). With *Embed in the note* on, `![[…]]` is added right under the decklist.
- **Copy image** (desktop): copies the PNG to paste anywhere.

Foil and etched cards keep a still shine. Combo marks aren't drawn. The card images are the ones the decklist already shows, from Scryfall; the image is made on your device and nothing else is sent anywhere.

**Foils**

Add Moxfield's markers to the end of a card line: `*F*` for foil, `*E*` for etched foil. Images and Grid show a moving foil sheen on the card (still when the system reduces motion); Text shows a `foil` or `etched` tag. The same card in foil and non-foil stays on two lines.

---

[← Back to the README](../README.md)
