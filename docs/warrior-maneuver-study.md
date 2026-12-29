# M13 warrior maneuver study

[M14](combat-lab-m14.md) corrects the attribution of Fortel in these
panels and tests Cios W Słaby Punkt on new seeds. The original
elimination outcomes below are unchanged.

## Run the panel

From the checkout under review, run the local engine against the verified
post-M10 ledger. The command reads the ledger and writes study reports to the
supplied local directory. It does not need a database, credentials, or network.
Use a fresh folder under the ignored `backup/` tree for each execution.
The runner refuses to overwrite either existing report.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/warrior-maneuver-study/run.ts <ledger-root> <output> candidate
node --import ./scripts/ts-alias-hooks.mjs scripts/warrior-maneuver-study/run.ts <ledger-root> <output> baseline 500 140001
```

The first panel uses 100 seeds beginning at 130001. For the M13.0 baseline,
run the same harness with `baseline` against source from
`92ef20dab2eb2239d8ca999c672bb6eab3018ad9` (`duel-26`). An extracted Git
archive under the checkout's ignored `backup/` directory can resolve the
already-installed Node dependencies from its ancestor checkout. Copy just
`scripts/warrior-maneuver-study/` into the archived source. The 500-seed
follow-up starts at 140001 and uses a separate output directory. Running
`baseline` under a later engine instead answers whether the earlier abilities
show the same behavior in that engine.

After the seed arguments, optional exact card, maneuver and opponent names
limit a repeat to selected matchups. Quote names containing spaces and use
`"*"` to keep all entries at that position.

`summary.json` records the runtime, engine version, five checked ledger
digests, selected profiles, omitted rules, per-assignment evidence status and
aggregate results. `paired-runs.json` holds both saved configurations, the
per-seed pairs, first differences, and witnesses for the first divergence,
first effect and first declaration without an observed effect, when present.
Each witness is replayed through the persisted configuration on the same
engine. Compare its SHA-256 if the saved file is rerun. Raw reports remain local.

For example, from the same engine checkout, the snippet below replays the
first focal-slot-A variant for the supplied seed. Supply the path and seed
from an existing study run as `REPORT` and `SEED` environment variables.

```powershell
@'
import { readFileSync } from 'node:fs';
import { reproduceFight } from './src/domain/combat-lab/persistence/reproduceFight.ts';
const [{ slots: { A } }] = JSON.parse(readFileSync(process.env.REPORT, 'utf8'));
const log = reproduceFight(A.configuration.variant, Number(process.env.SEED));
console.log(JSON.stringify(log, null, 2));
'@ | node --import ./scripts/ts-alias-hooks.mjs --input-type=module
```

## Comparison design

The study takes ranks and card assignments from the hash-checked Character
and Maneuver collections. The baseline uses Sztuka Zabijania I on
Skrytobójca, Zabójca and Assassyn, and Przełamanie Gardy I on Niszczyciel.
Szelma has neither baseline ability. The candidate panel includes Szelma and
measures all 22 assignments of the 14 M13 ranks on four cards.

Each paired replay uses the same seed, 20-round limit, default physical-shot
distance, selected profiles, and policies. The two arms differ only in the availability of the selected maneuver
on the focal copy. The control removes it, except for the two-step script
described below. The order swaps are
separate panels with the same seeds and the policy attached to the person.
The opponent uses the value policy throughout. The focal script requests the
selected maneuver at each eligible step and otherwise takes the basic attack
or passes. For Podstępny Zwrot, the script alternates the tested move with
Sztuka Zabijania or, on Szelma, Krwawiący Cios, to exercise the next-turn
Fortel window. Both arms use this same sequence. The control keeps a disabled
opening with the same name and action type. That prevents a reaction before
the first turn from consuming the missing step and moving the follow-up to
turn one. The runner rejects an offer of the disabled move or a first-turn
follow-up. The value policy
evaluates the available choices on the retained repertoire, including other
maneuvers after a use or on cooldown. Comparing
those two policies measures strategy-dependent behavior. Differences in random
draw counts after the first divergence can affect subsequent outcomes.

The opponents include a melee profile with armor and resistance (Zabijaka),
an explicit unarmed profile (Pięściarz), a physical shot with reload (Kusznik),
and a shield defense with authored Block and Immunity (Tarczownik). Niszczyciel
also uses the unarmed profile. The study retains the card's stored martial
totals for the unarmed configurations. It does not add skill modifiers that
the card may already include. Tarczownik's authored defense gives Block 11
and the description includes a shield attack, so the shield is declared on
that profile. Dualista has a single weapon pool in the ledger. The ledger has
one other card with a real secondary weapon pool. It supplies the anonymized
two-weapon opponent when the pool is identified. That high-powered opponent
is a sensitivity case and keeps its authored numbers. Local profile records
expose non-modeled text for review, including conditional dodge, flank damage,
and initiative or Immunity conditions. Stances, states and powers are left out
of this panel. Active equipment buffs remain on the snapshot.

Offers count actual appearances in a decision's legal choices, picks count
policy selections, and declarations count maneuver or reaction events. Test
wins, ties, capacity, confirmed effects and interruptions are separate.
In the local study output, `associatedCriticalHits` replaces `criticalHits`
and includes physical shots. It counts critical events on the whole
associated hit. `attacksWithCriticalDamageLoss` replaces
`lostCriticalDamageOnModifiedAttacks` and counts attacks with a loss of
critical damage. Earlier local reports keep their original keys.
HP loss at an attributed attack or tick establishes a wound associated with
that use. It does not identify how much of the loss the ability caused. The
fight reports count actual turns started, control-related lost turns, final
HP, gross HP loss and ending reasons. Compare ending reasons before drawing
conclusions from win rates, especially after timeouts. First differences
retain the original event index. Mechanical first differences exclude
decision text and the positions of elimination references that move with it.

The primary estimate is the change in focal elimination win share in each
matchup, strategy and seat. The report computes an approximate paired 95%
score interval by subtracting the loss and gain Wilson bounds in the
conservative direction. Each component uses a 97.5% interval to cover their
joint uncertainty. The intervals describe inference over seeds within a
fixed cell and lack adjustment for comparing many cells. The seat delta is
descriptive. Swapping seats changes who receives the early random draws.
Repeated seeds across cells and orders do not enlarge their sample sizes.
The fixed opponent list cannot establish average metagame strength or price.

## M13.0 baseline results

The clean `duel-26` source and hash-checked post-M10 ledger ran on Node
26.15.0. The first run completed 16,000 fights and the disjoint follow-up
completed 80,000. All four assigned baseline maneuvers produced at least one
confirmed hit with HP loss. The following table uses the 500-seed follow-up.
Values are differences in elimination win share in percentage points, with
the same fighter in slots A and B respectively.

| Maneuver and matchup | Scripted A / B | Value A / B |
| --- | ---: | ---: |
| Sztuka Zabijania, Skrytobójca vs Zabijaka | +5.0 / +4.4 | +14.0 / +15.6 |
| Sztuka Zabijania, Skrytobójca vs Tarczownik | +18.6 / +18.8 | +29.6 / +29.8 |
| Sztuka Zabijania, Zabójca vs Kusznik | +12.4 / +11.2 | +1.8 / +0.8 |
| Przełamanie Gardy, Niszczyciel vs Zabijaka | +1.8 / +2.0 | +22.2 / +25.8 |
| Przełamanie Gardy, Niszczyciel vs Tarczownik | +0.6 / +1.4 | +40.8 / +41.4 |

The value-policy Przełamanie Gardy contrast against Tarczownik in slot A
has a paired score interval of +33.2 to +47.6 points. The slot A script
interval is −0.8 to +2.0 points. At seed 140001 the enabled slot A runs both
win the opening contest and deal 20 HP through a 25-point direct hit. The
value policy follows with Ciężki Cios for 13 HP and Cios Zawodowca, then wins
in round 4. The script follows with basic attacks and loses in round 6.
The omitted slot A runs both lose. The omitted value run opens with Ciężki
Cios for 4 HP after Block and Parry. Across the 500 pairs, the value control
wins 103 and the enabled run wins 307. The scripted control wins zero and
the enabled run wins three.

Assassyn's win share is unchanged in the follow-up despite shorter fights or
lower remaining opponent HP in some matchups. Some offered maneuvers go
unused under the value policy. Against Kusznik, Niszczyciel declares
Przełamanie Gardy 500 times in the slot A script and zero times under value.
That separates a selection effect from a lack of a legal profile. None of the
four baseline assignments records an attributed wound against the anonymized
two-weapon opponent in the follow-up. Some tests win there, but the fights
and defensive profile leave no observed effective hit for these maneuvers.

The evaluation checks that Przełamanie can bypass the authored conventional
Block and Parry in a logged hit. Armor and Block spend totals sum actual
defense traces from both fighters. In the 100-seed variants facing Kusznik,
the logs contain 995 physical shots and 279 skipped reload turns. In the
variants facing Tarczownik, the logs contain 109,202 points of Block spent
across the same 1,600 fights. The M13 candidate panel checks rule coverage for
each assignment. Counts of authored assignments, policy offers and observed
effects answer different questions. The study makes no card or price edits.

## M13.3 candidate results

The `duel-27` 100-seed panel completed 88,000 fights. It witnessed effects
for 19 assignments. For Podrzynanie I on Skrytobójca, Zabójca and Assassyn,
the selected profiles have a weapon die and lack a phantom damage die.
Those three assignments had zero offers, declarations and mechanical
differences. They establish the negative profile check. The separate
synthetic Designer example exercises an attack with the required die.

Repeating the four M12 assignments under `duel-27` covered another 16,000
fights at 100 seeds and 80,000 at 500 seeds. Both panels found effects for
all four assignments. New maneuvers change what the
value policy can choose on eligible profiles. For example, in the slot A
100-seed comparison against Tarczownik, Skrytobójca with Sztuka Zabijania
gains 17 points under value in `duel-27`, compared with 31 in `duel-26`.
The scripted result is +24 points in both runs. In the 500-seed value
comparisons, the same matchup gains +17.6/+17.4 points with `duel-27`,
compared with +29.6/+29.8 under `duel-26`. Niszczyciel's Przełamanie Gardy
results against Tarczownik and Zabijaka remain stable on both panels.
Independently, the
`duel-27` replay reader reproduces all 732 recorded `duel-26` witness logs
from the two baseline panels byte-for-byte after JSON serialization.

Witnesses are available for the other abilities in their actual profiles.
The output distinguishes a Fortel bonus used by a contest from a queued
bonus, a bleeding wound from applying the status, and defense consumed
by a hit from available reduction. Changing a critical parameter records
capacity. A benefit requires a net gain in critical damage on the affected
dice at their final faces, before defensive reduction. A loss on any of
those dice records a cost. A critical on an unchanged weapon does not
establish an effect. For
Cios W Słaby Punkt, Tarczownik's authored Immunity provides the first
slot A scripted witnesses at seed 130001 for both assignments. Against
Zabijaka at the same seed, the slot A script confirms use of Fałszywy
Zwód on both linked cards and Szósty Zmysł on Assassyn.

The value policy leaves some legal skills unused. In the 100-seed panel,
the three assignments of Wszystko na Jedną Kartę and Assassyn's Szósty Zmysł,
Fałszywy Zwód and Śmiartelna Precyzja have offers but no declarations under
value. The scripted variants yield confirmed effects for each assignment.
The scripts for Wszystko na Jedną Kartę record 3,339 changes to critical
parameters. Of these attacks, 1,039 show a net gain and 2,352 lose at least
some critical damage. The counts can overlap on a multi-die attack.
The offense estimate for this move is negative in all 8,384 legal offers. The greater critical power fails
to offset the reduced frequency of criticals on these profiles. In the
Szósty Zmysł reaction windows, value chooses other defensive moves, most
often Instynkt Przetrwania. Some offers have a positive immediate estimate
but lose to higher-scoring or earlier tied alternatives. In the 500-seed
Szósty Zmysł repeat, the scripted variant removes 3,026 additional dice
and rolls the increased damage die 26 times. The elimination win share is
unchanged in both roles.

The disjoint 500-seed candidate follow-up completes 440,000 fights and
again witnesses all 19 assignments with suitable profiles. The following
comparisons show how the initial results vary by action policy and opponent.

| Assignment and matchup | Policy | 100 seeds A / B | 500 seeds A / B |
| --- | --- | ---: | ---: |
| Cios W Słaby Punkt, Skrytobójca vs Tarczownik | Scripted | +14.0 / +12.0 | +13.0 / +12.8 |
| Cios W Słaby Punkt, Skrytobójca vs Tarczownik | Value | +1.0 / +11.0 | +7.6 / +6.2 |
| Podstępny Zwrot, Skrytobójca vs Tarczownik | Scripted | 0.0 / 0.0 | +8.8 / +9.8 |
| Podstępny Zwrot, Skrytobójca vs Tarczownik | Value | −1.0 / +5.0 | +0.4 / +0.8 |
| Krwawiący Cios, Szelma vs Pięściarz | Value | +7.0 / +16.0 | +4.0 / +4.8 |

The 500-seed slot A intervals are +5.2 to +20.5 points for the scripted
Cios W Słaby Punkt result, and −3.1 to +11.0 points for the value
Krwawiący Cios result. The second contrast remains uncertain at this sample
size, even though bleeding ticks establish that the rule ran. For Podstępny
Zwrot against Tarczownik, the scripted sequence and the value policy lead
to different estimates. The 500-seed result for this sequence does not
predict how often a player would choose it or how much the maneuver
should cost.
