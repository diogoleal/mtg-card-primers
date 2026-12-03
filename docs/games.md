# Games: the `mtg-games` block

Keeps a log of the games a deck played, one line per game, and turns it into the deck's record: win rate, wins and losses, streak, how the deck does against each commander, and what wins or loses its games.

````markdown
```mtg-games
2026-11-07: win vs Atraxa, Praetors' Voice; Yuriko, the Tiger's Shadow; Krenko, Mob Boss — Karmic Guide loop
2026-11-14: win · turn 8 vs Edgar Markov, Atraxa — Blood Artist + Grave Pact
2026-11-21: loss vs Kinnan, Bonder Prodigy; Tymna the Weaver — Rest in Peace
2026-11-24: loss · 3rd vs Yuriko; Krenko — mana screw
2026-11-28: win vs Atraxa, Edgar Markov — Karmic Guide loop
2026-11-30: win vs Yuriko, Krenko, Kinnan — Sanguine Bond + Exquisite Blood
```
````

![A game log: 67% win rate, 4 wins and 2 losses, a table of the games with each opponent's commander, a table of the record against each commander, and how the deck wins and loses](images/games.png)

New deck primers have a **Games** section with this block.

## Logging a game

- **Log game**, in the block's header, asks for the result, the date, the opponents and how it went, and adds the line to the block.
- **Log a game** in the command palette does the same from anywhere in the note. It adds the game to the note's `mtg-games` block, or creates a **Games** section at the end of the note when there is none.
- Or write the line yourself, from your phone, right after the game.

## What to write

One game per line: `date: result · details vs opponents — how it went`. Only the result is needed.

| Write | Means |
|---|---|
| `2026-11-28:` | the date, first (also `28/11/2026`, day first). Games are listed and counted in date order. |
| `win`, `loss`, `draw` | the result (also `won`, `W`, `lost`, `L`, `tie`; `vitória`, `V`, `venci`, `derrota`, `perdi`, `empate`) |
| `1st`, `2nd`, `3rd` | the place at the table: 1st is a win, the others a loss, and the place is shown with the game |
| `· turn 9 · bracket 3` | details, after `·`, `\|` or `,`: shown with the game |
| `vs Atraxa, Yuriko, Krenko` | the opponents' commanders (also `versus`, `against`, `contra`, `x`) |
| `— Craterhoof` | how the deck won or why it lost, after ` — `, ` – ` or ` -- `, in Markdown |
| `title:` | the block's name (default *Games*; also `título:`) |
| `// …` | a comment, not shown |

Other lines are shown below the record, as Markdown.

### Opponents

Separate the commanders with commas. Names with a comma of their own work too: `Grist, the Hunger Tide` stays one commander, and `Kinnan, Bonder Prodigy` is put back together when both halves are the same card on Scryfall. When in doubt, separate with `;` or ` + `: `vs Kinnan, Bonder Prodigy; Tymna the Weaver`.

Short names are fine. A name Scryfall finds (`Edgar Markov`, `Kinnan`) shows the card's art, and its primer opens on click. A short name with more than one card (`Atraxa`, `Yuriko`) is matched with the commander written in full in another game of the block, so write it in full once.

## What it shows

- **Win rate**, with wins, losses, draws and the number of games.
- **Expected:** the win rate by chance, one game in the number of players at the table (25% in a 4-player pod), averaged over the games whose opponents are written. Green when the deck does better, red when worse.
- **Streak:** two or more wins (or losses) in a row, from the most recent game.
- The **last ten games**, oldest first, as W, L and D.
- **The games**, in a table, most recent first: date, result, opponents, details and how it went. Past ten, **Show all** lists the rest.
- **Against:** a table with each commander the deck played: games, wins, losses and win rate against it.
- **How it wins** and **Why it loses:** the notes of the games, counted. Write the same words for the same reason (`mana screw`, `Craterhoof`) and they add up.

## Export to Moxfield

In the [Moxfield export](moxfield.md), the block becomes the record and the list of games:

```markdown
**Record: 4 wins, 2 losses** · 67% win rate in 6 games
* **2026-11-30 · Win** vs [[Yuriko, the Tiger's Shadow]], [[Krenko, Mob Boss]], [[Kinnan, Bonder Prodigy]] — Pitiless Plunderer loop
```

---

[← Back to the README](../README.md)
