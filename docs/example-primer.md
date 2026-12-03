---
mtg_commander: Teysa Karlov
mtg_color_identity:
  - W
  - B
tags:
  - mtg/deck-primer
---

> **Teysa Karlov aristocrats** · {W}{B} · [BRACKET 3]
>
> Make a wide board of creatures and tokens, then sacrifice them. With [[Teysa Karlov]] out, every death triggers twice, so each [[Blood Artist]] drain counts double. The deck wins by draining the table, either slowly over a few sacrifice turns or all at once with one of its two loops.
>
> **Key pieces:** [[Teysa Karlov]], [[Viscera Seer]], [[Ashnod's Altar]], [[Blood Artist]], [[Zulaport Cutthroat]], [[Karmic Guide]], [[Reveillark]], [[Sanguine Bond]].

## Decklist

```mtg-deck
title: Teysa Karlov Aristocrats
view: images
sort: type

Commander
1 Teysa Karlov

Deck
1 Archon of Cruelty
1 Blood Artist
1 Bloodghast
1 Butcher of Malakir
1 Carrion Feeder
1 Cruel Celebrant
1 Doomed Dissenter
1 Elenda, the Dusk Rose
1 Falkenrath Noble
1 Fiend Hunter
1 Grave Titan
1 Grim Haruspec
1 Karmic Guide
1 Kokusho, the Evening Star
1 Mentor of the Meek
1 Midnight Reaper
1 Pawn of Ulamog
1 Pitiless Plunderer
1 Priest of Forgotten Gods
1 Ravenous Chupacabra
1 Reassembling Skeleton
1 Requiem Angel
1 Reveillark
1 Solemn Simulacrum
1 Sun Titan
1 Viscera Seer
1 Yawgmoth, Thran Physician
1 Zulaport Cutthroat
1 Anguished Unmaking
1 Flawless Maneuver
1 Kaya's Guile
1 Path to Exile
1 Swords to Plowshares
1 Teferi's Protection
1 Utter End
1 Village Rites
1 Damn
1 Demonic Tutor
1 Diabolic Intent
1 Living Death
1 Night's Whisper
1 Toxic Deluge
1 Victimize
1 Vindicate
1 Arcane Signet
1 Ashnod's Altar
1 Fellwar Stone
1 Lightning Greaves
1 Mind Stone
1 Orzhov Signet
1 Phyrexian Altar
1 Skullclamp
1 Sol Ring
1 Talisman of Hierarchy
1 Wayfarer's Bauble
1 Animate Dead
1 Bastion of Remembrance
1 Black Market Connections
1 Dictate of Erebos
1 Exquisite Blood
1 Grave Pact
1 Phyrexian Arena
1 Sanguine Bond
1 Bojuka Bog
1 Brightclimb Pathway
1 Cabal Coffers
1 Caves of Koilos
1 Command Tower
1 Concealed Courtyard
1 Exotic Orchard
1 Fetid Heath
1 Godless Shrine
1 Isolated Chapel
1 Marsh Flats
1 Orzhov Basilica
1 Path of Ancestry
1 Scoured Barrens
1 Shattered Sanctum
1 Silent Clearing
1 Urborg, Tomb of Yawgmoth
1 Vault of the Archangel
9 Plains
9 Swamp
```

## How the deck wins

1. **Build the board (turns 1–4).** Ramp with rocks, then cast creatures that bring extra bodies: [[Pawn of Ulamog]], [[Doomed Dissenter]], [[Grave Titan]] and [[Midnight Reaper]]. Cast Teysa when you can protect her or when a sacrifice outlet is already out.
2. **Turn on the engine.** A free sacrifice outlet ([[Viscera Seer]], [[Carrion Feeder]], [[Ashnod's Altar]]) plus a drain ([[Blood Artist]], [[Zulaport Cutthroat]], [[Cruel Celebrant]], [[Falkenrath Noble]]). With Teysa, every death triggers each drain twice.
3. **Finish.** Assemble one of the two [combos](#combos), or sacrifice the whole board in one turn. Ten creatures with [[Zulaport Cutthroat]], [[Cruel Celebrant]] and Teysa out: each opponent loses 40 life.

> [!tip] Teysa doubles more than drains
> She also doubles [[Grave Pact]], [[Dictate of Erebos]], [[Pawn of Ulamog]], [[Midnight Reaper]] and [[Skullclamp]] ({1}: draw 4 instead of 2). And her tokens have vigilance and lifelink.

## Combos

```mtg-combo
title: Karmic Guide + Reveillark loop
keyword: infinite death triggers, infinite drain
battlefield:
Viscera Seer + Teysa Karlov + Zulaport Cutthroat > each opponent
-Karmic Guide - Reveillark
result: infinite death triggers, infinite drain, infinite scry
how:
Each loop sacrifices both creatures and brings both back.

1. Sacrifice [[Karmic Guide]], then [[Reveillark]], to [[Viscera Seer]].
2. Reveillark leaves the battlefield: return Karmic Guide (power 2) from the graveyard.
3. Karmic Guide enters: return Reveillark. Repeat.

Each loop makes two deaths. With Teysa, [[Zulaport Cutthroat]] makes each opponent lose 4 life per loop.
weak:
- Graveyard hate ([[Rest in Peace]], [[Bojuka Bog]], [[Dauthi Voidwalker]]) stops it at once.
- Karmic Guide has echo: pay it, or start the loop in the same turn.
- [[Torpor Orb]] and [[Hushbringer]] stop the ETB triggers. Kill them first with [[Vindicate]] or [[Anguished Unmaking]].
```

```mtg-combo
title: Sanguine Bond + Exquisite Blood
keyword: two cards, win the game
battlefield:
Sanguine Bond > target opponent + Exquisite Blood
result: infinite life loss for the table
how:
When an opponent loses life, [[Exquisite Blood]] gains you that much; when you gain life, [[Sanguine Bond]] makes an opponent lose that much. One drain or one lifelink hit (Teysa's tokens have lifelink) starts the loop, and it ends when every opponent is dead.
weak:
- Enchantment removal in response to the first trigger.
- Players who can't lose life ([[Platinum Angel]]).
```

## Tutors

| Tutor | Finds | Notes |
| --- | --- | --- |
| [[Demonic Tutor]] | any piece | the first missing piece, {1}{B} |
| [[Diabolic Intent]] | any piece | sacrificing a creature is the cost: with Teysa, its death triggers twice |
| [[Victimize]] | Karmic Guide + Reveillark | puts both into play from the graveyard |
| [[Living Death]] | the whole graveyard | after milling or a board wipe, returns all the loop pieces |
| [[Animate Dead]] | Reveillark or Karmic Guide | |

## Mulligan and opening hand

```mtg-hand
title: Engine on turn 3
keep
on the play
Godless Shrine
Swamp
Sol Ring
Viscera Seer
Blood Artist
Pawn of Ulamog
Demonic Tutor — finds Teysa or a combo piece
why:
Three mana sources, a sacrifice outlet, a drain and a body maker. [[Demonic Tutor]] fills in what the hand lacks. Teysa comes down on turn 3 with protection already out.
```

```mtg-hand
title: All top end
mulligan
on the draw
Plains
Grave Titan
Sun Titan
Reveillark
Elenda, the Dusk Rose
Living Death
Requiem Angel
why:
- One land and no ramp: nothing to cast before turn 5.
- Five cards cost {5} or more.
```

## What shuts the deck down

| Card | Effect | Answer |
| --- | --- | --- |
| [[Rest in Peace]] | stops the loops and Living Death | [[Vindicate]], [[Anguished Unmaking]], [[Utter End]] |
| [[Torpor Orb]] | no ETB triggers | same answers; the drains still work |
| [[Grafdigger's Cage]] | nothing returns from the graveyard or enters from a library | [[Vindicate]], [[Anguished Unmaking]] |
| Board wipes | the board is gone | [[Teferi's Protection]]; [[Flawless Maneuver]] against wipes that destroy |

## Sideboard

```mtg-sideboard
vs. graveyard decks:
Bloodghast -> Tormod's Crypt — exile their graveyard at instant speed
vs. control:
Night's Whisper -> Tragic Arrogance — punish them for holding answers
```

## Games

```mtg-games
2026-11-07: win vs Atraxa, Praetors' Voice; Yuriko, the Tiger's Shadow; Krenko, Mob Boss — Karmic Guide loop
2026-11-14: win · turn 8 vs Edgar Markov, Atraxa — Blood Artist + Grave Pact
2026-11-21: loss vs Kinnan, Bonder Prodigy; Tymna the Weaver — Rest in Peace
2026-11-24: loss · 3rd vs Yuriko; Krenko — mana screw
2026-11-28: win vs Atraxa, Edgar Markov — Karmic Guide loop
2026-11-30: win vs Yuriko, Krenko, Kinnan — Sanguine Bond + Exquisite Blood
```

## Deck changes

```mtg-changes
2026-11-22:
Reliquary Tower -> Bojuka Bog — too many graveyard decks in our pod
2026-11-29:
Necropotence -> Phyrexian Arena — Necropotence is a Game Changer: keeps the deck in bracket 3
```

## Shared cards

```mtg-shared
1 Ashnod's Altar — the deck's best sacrifice outlet
- [x] Teysa Karlov
- [ ] Grist, the Hunger Tide
```
