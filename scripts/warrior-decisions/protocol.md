# W14 warrior decision study protocol

Recorded on 2026-12-23 before outcome collection.

The study measures how replacing the focal combatant's policy changes a
fixed synthetic matchup. It uses no character records or catalog claims.
The same scripted opponent, snapshots, and RNG seeds are used for each
policy in a cell. A matched seed supplies the same initial random stream.
Different choices can consume different portions of that stream.

## Design

- Compare aggressive, defensive, balanced, control, conserve and scripted.
  Evaluate each in each seat and with each participant going first. Initiative
  values 30 and 0 with d6 rolls give disjoint ranges. Seeds are 14001–14064.
- Short fights last one round. The scripted opponent opens with an independent
  standard ordinary damage maneuver, then attacks with an ordinary weapon.
  In weak-then-strong, the damage pools are 1d4+1 and 2d6+12. In strong-then-weak,
  the pools are reversed. The opening maneuver applies a one-turn stun with
  35% probability after damage, which may deny the focal reaction to the
  weapon and cost the next focal turn.
- The focal combatant has 22 HP, 2 armor and a 1d6+2 weapon. The opponent
  has 40 HP. The focal options share one immediate slot per round: Osłona
  adds 8 parry capacity for the round, Kontra has a 45% chance to stun for
  one turn, and passing preserves the slot. The scripted focal combatant
  holds at the opener and requests Osłona at the weapon window.
- In the six-round matchup both combatants have 40 HP. The opponent again uses
  the weak opener and has a 1d6+5 weapon. The focal combatant also chooses
  between standard Natarcie (1d6+4 ordinary damage), Zakłócenie (45% chance to
  stun for one turn), and Przygotowanie (+5 parry capacity for the round).
  Focal stance options add either 3 damage or 3 parry. The fixed focal sequence
  alternates the standard maneuver cycle with Osłona.

## Evaluation

- Short primary outcomes are focal survival and final HP. The multi-round
  primary outcome is the focal decisive win rate. Report timeout outcomes,
  HP, lost turns, action costs, reactions by threat and denials, and
  proactive maneuver and stance frequencies.
- Estimate paired differences against Balanced at each matched
  seed/seat/order. Pool cells equally within a scenario. Treat absolute
  differences of 10 percentage points in survival or decisive win rate and
  2 HP as descriptive thresholds.
- Require exact replay after serialization. Swapping seats at the same
  initiative order must preserve the fight after normalizing the seating
  order in the start event and the initiative pips assigned to each seat.
  Require the designed initiative on every logged initiative event, no ties
  and at most one reaction per focal round.
- Require observed two-threat resolution, a reaction denial by opening
  control, and spend and hold behavior in each short scenario. Require
  distinct proactive actions in the multi-round scenario. Trace the first
  fixed seed for every cell and the first opening-control denial found per
  short scenario.

## Execution correction

Trace review invalidated the first run. Its fixture applied the weapon bonus to
each die. The corrected fixture assigns the bonus once to the damage pool as
specified above. Normal combat modifiers still apply, including the additional
weapon die against a stunned defender. A fresh run uses the corrected fixture
and the current policy identifier for the defensive tactical profile.

## Additional timing contrast

Planned on 2026-12-23 after the main pilot, before collecting this comparison.
A different response and a different time of spending it can both affect the
six-policy comparison. Compare the same Osłona action at the first opportunity
versus holding it for the second opportunity. Use both short scenarios, both
orders and both seats. Reuse the 64 seeds and equipment from the main study,
including the chance of stun. Change only the focal sequence. Include every
fight, including those ending before the second opportunity. Predict that
delaying costs survival against a strong opener. Flag a drop of 10 percentage
points or 2 mean HP as practically important on this fixed panel. Compare
pairwise gains and losses and report any failure of seat invariance. The
mirrored seats are verification duplicates, never extra independent trials.
No inference about real builds or a population of players follows.
