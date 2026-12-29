# Combat Lab M14 · From a bonus to a loadout decision

The [M13 rules](combat-lab-m13.md) and `duel-27` stay in force. M14 changes
how the application reads existing events. The study uses private local copies
of the verified post-M10 ledger. It changes no cards, prices or stored effects.

## M14.0 · Can the report account for Fortel?

For Zabójca against Tarczownik, seed 140043, open the variant's Podstępny
Zwrot II sample. In round 10 the active +4 takes Finta from a tie at 10 to
a win at 14 against 10, holding both rolls and the selected defense fixed.
Finta adds the four-point margin to the hit. Defense absorbs all 16 points.
Tarczownik loses **0 HP** on that hit. The comparison arm without Podstępny
Zwrot can follow a different sequence. Subtracting four describes only the
recorded test.

The [reader](../src/domain/combat-lab/analysis/trickEvidence.ts) links a
successful grant, the next active window and its observed uses by actor.
Finta and Podstępne Kopnięcie have fixed attacking skills even when old
events omit a pool. Named defensive selections count for the actual
defender. A positive Szczwany Ruch receipt confirms a calculation of
available reduction. The amount spent still requires a defense event.
A turn lost without use can expire the bonus. A queued bonus at the end of
combat may never activate.

A test won by a positive margin no greater than the active attack bonus
gets one decisive-use marker. The [series](../src/domain/combat-lab/analysis/abilitySeries.ts)
counts a fight once and selects its first decisive example ahead of an
ordinary use. Defensive alternatives could choose another die, so the
reader only credits the recorded use. A second calculation in the same
test, such as the critical override in Śmiartelna Precyzja, cannot create
a second effect. Sztuka Zabijania still uses base Fortel for damage.
Generic saves, contests and scaling without a recorded skill choice or
calculation remain unconfirmed. Absence of a receipt is inconclusive.

### Regression evidence

Reproduce the two [M13 candidate panels](warrior-maneuver-study.md#run-the-panel)
at 100 seeds from 130001 and 500 from 140001. Against the pre-change
`f1597106` reports, 264,000 pairs had identical saved configurations, seeds,
fight metrics, first differences, offers and picks. Replaying all 40,000
Podstępny Zwrot variants in the larger panel produced identical full log
digests before and after the reader change. The digest covers JSON logs
in saved case order, A then B, ascending seed, with one LF after each log.
The shared SHA-256 was
`fae0bfbe3d470c006b690fcb00d8ab6cebaf3635a04fb4b6fd68f147803ca685`.

| Value policy, 500 seeds | Fights with an active bonus | Fights with confirmed use before → after | Missed Finta fights where the bonus decided a test |
| --- | ---: | ---: | ---: |
| Szelma | 1,633 | 930 → 1,038 | 27 |
| Skrytobójca | 1,770 | 1,696 → 1,696 | 0 |
| Zabójca | 1,709 | 0 → 1,593 | 20 |
| Assassyn | 0 | 0 → 0 | 0 |

All 1,701 missed fights now have a use marker. The 47 decisive fights
are a subset. Assassyn had 12 fights with a grant and no active window.
Across 22 card/rank assignments the value policy received offers for 19
and declared 13. Confirmed assignments went from 11 to 12 in the larger
panel and from 11 to 13 in the smaller panel. Scripted play confirmed 19
in each. Twenty archived M11–M13 Designer comparisons imported, exported
and replayed locally. Saved results exclude derived evidence.

## M14.1 · Should Skrytobójca keep Cios W Słaby Punkt I?

**Owner decision, 29 December 2026.** Skrytobójca keeps Cios W Słaby Punkt I
at its current learning price of 7. Against Immunity 2 the move alone was
insufficient. The practical criterion was a positive elimination gain
with both interval lower bounds above zero and verified phantom dice in
both seats. Only the original Tarczownik comparison met that criterion.

Both policies use `value` with 20 rounds and seeds 240001–241000 per seat.
The full side retains Zbicie Ciosu. The baseline removes only Cios W Słaby
Punkt. The Designer uses two archetype copies with distinct labels and the
same source identity. The comparison fixes every other combat input.
The normal price control removes both equal-price moves and answers a
different question. The [profile loader](../scripts/warrior-maneuver-study/profiles.ts)
selects default attacks and defenses, the shield for Tarczownik and no
stances, states or powers. The two Tarczownik copies change only Immunity.
Rycerz is a supplementary check chosen after seeing the result at level 2.

| Rival and Immunity | Elimination wins A, without → with | B, without → with | Fights with phantom dice A / B |
| --- | ---: | ---: | ---: |
| Tarczownik 1, original | 797 → 854 | 793 → 861 | 1,000 / 1,000 |
| Tarczownik 0, copy | 999 → 999 | 998 → 998 | 0 / 0 |
| Tarczownik 2, copy | 0 → 0 | 0 → 0 | 1,000 / 1,000 |
| Zabijaka 0 | 922 → 922 | 922 → 922 | 0 / 0 |
| Rycerz: Miecznik 2 | 0 → 0 | 0 → 0 | 984 / 986 |

Against the original Tarczownik the paired gain was **+5.7 percentage
points** in A (150 gains, 93 reversals, approximate 95% interval +1.1 to
+10.3) and **+6.8** in B (157 gains, 89 reversals, +2.2 to +11.4).
The [paired intervals](../scripts/warrior-maneuver-study/pairedScore.ts)
use Wilson bounds for gains and reversals with a Bonferroni adjustment
for these two components within one matchup and seat. There is no adjustment
across matchups or seats. Seats share seeds. A 0 → 0 result describes
the 1,000 observed pairs in that seat. It does not establish zero chance
of winning. A change of action can shift later random draws. These trials
measure a policy with the move available, including opportunity cost.
They do not measure human play or establish a fair price.

At zero Immunity the strategy never declared the move on either profile.
Against the level 2 Tarczownik copy, each use returned two phantom k4.
Mean gross HP lost by the target increased from 0.461 to 1.863 in A and
0.473 to 1.879 in B. Skrytobójca still lost every fight by elimination
or at the round limit. Its elimination losses rose from 266 to 314 in A
and 280 to 297 in B. Against Rycerz all fights ended in elimination losses
even though the target lost more HP on average. These are whole-fight
outcomes. Raw die faces are counted before defense.

## Reproduce locally

Run from the task checkout. Use the private post-M10 ledger directory
containing `evidence-sha256.json` and `operation/post/`. The output directory
must be new and its parent must exist. The [runner](../scripts/warrior-maneuver-study/weakPoint.ts)
verifies input digests, reimports each receipt, replays both seats and checks
the Designer totals. Keep all generated profiles and evidence local.

```powershell
$ledgerRoot = Read-Host "Absolute path to the post-M10 ledger directory"
$parent = New-Item -ItemType Directory -Path "./backup" -Force
$destination = Join-Path $parent.FullName ("m14-" + [guid]::NewGuid().ToString("N"))
node --import ./scripts/ts-alias-hooks.mjs scripts/warrior-maneuver-study/weakPoint.ts "$ledgerRoot" "$destination"
```

Open **Combat Lab → Projektant → Odtwórz z pliku**. Choose a comparison,
expand **Które zdolności zadziałały?**, select **Wariant**, then follow
the seed link for the maneuver. The two examples were selected by outcome.

- `finta-140043.json` opens the round 10 example through Podstępny Zwrot.
- `zysk.json` uses seed 240006. A lead at the limit becomes an elimination win.
- `strata.json` uses seed 240003. An elimination win becomes an elimination loss.
- `tarczownik-1.json`, `tarczownik-0.json`, `tarczownik-2.json`,
  `zabijaka-0.json` and `rycerz-2.json` hold the full series. At zero
  Immunity look for **Brak śladu** instead of a seed link.
- `summary.json` contains both seats, counts of gains and reversals,
  the paired interval, ending reasons, dice and gross HP loss. Read this
  file separately from Designer.

All eight Designer files reproduced byte-for-byte on the repeat. Local
browser checks opened each in desktop Chromium, 320 px Chromium and
mobile WebKit. They followed the evidence links where available and
checked the absence of a link for zero-Immunity opponents. The Finta
sample showed round 10, the 10–10 comparison and zero HP lost.

## Local owner review

On 29 December 2026 the owner accepted M14.0–M14.1 in five guided steps
using the eight Designer files at `0b07cc69`. The review covered the Finta
example, both selected duels, both seats against the original Tarczownik,
and the four series with Immunity 0 or 2. The decision above applies to
this loadout. Independent creation of a comparison remains untested.

The subsequent review checked the labels for critical dice and the HP
display when a second contest or a reroll precedes the same hit. These
additional cases have technical coverage only. Try a second loadout
before adding another comparison mode or extending the catalog.
