# Withdrawn maneuver mappings

The [December 23 rehearsal](catalog-rehearsal.md#results-on-december-23-2026)
withdrew 58 previously enabled maneuver ranks. This follow-up compares each
original legacy effect with the rule in its own rank. The review matches the
immutable record ID between the exports and checks the original content and
catalog context against the earlier receipt. A change to the wording, old
effect, requirements, tags or activation rules requires another review.
The script produces a proposal for a local copy. [Offline qualifier](../scripts/catalog-local/withdrawals.ts).

The [M1 review](catalog-m1.md) supersedes four decisions for fresh duels.
This page preserves the original rehearsal and its verification procedure.

## Results

| Outcome | Ranks |
| --- | ---: |
| Full effect supported by the current duel engine | 13 |
| Missing behavior in the duel effect model | 19 |
| Group, positioning, range or other excluded subsystem | 26 |

The four supported families have complete proposals. An offensive addition is
queued for one melee attack. Declare the cost immediately and subtract it
from the user's remaining total reduction until the end of the round. The
cost still applies if the attack fails or the defender interrupts the
addition. Reduction cannot fall below zero. A spell or a ranged profile
cannot receive the queued bonus. [Shared action and defense rules](warrior-round.md#shared-rules).

| Family | Ranks | Restored mapping |
| --- | --- | --- |
| Dzika Furia | I–III | Melee damage +2, +3, +4. Own total reduction −1, −1, −2. |
| Raptowna Napaść | I–V | Melee damage +2 through +6. Own total reduction −2 through −6. |
| Raptowny Głód | I–IV | Melee damage +2 through +5. Own total reduction −2 at each rank. |
| Wampirzy Instynkt | I | Roll k8 once at the reaction and add it to the user's dodge pool. Also add 1 immunity. Both bonuses apply from the triggering attack until the end of the round. |

Jager remains manual at every rank. Choose one die and attach it to the
same shot. Its penalty applies only to the shot's hit test and the example
k10 establishes no default. Rank I subtracts die rank minus 2 for the
selected phantom die. Ranks II and III subtract half the chosen die's
maximum, with maximum die sizes k20 and k30 respectively. [Rulebook](../public/data/rulebook/system-walki.json).

This withdrawal records the earlier wording. See the [M4 ruling](warrior-rulings.md#m4-initiative) for a new roll.

Mocne Rozpostarcie Skrzydeł I gains 2 resistance through the end of the
current round. Subtract 1 from the established initiative for the rest
of the fight and use the new order starting next round. The former effect
model could not apply that change to the established order.

Wężowy Ruch I adds 1 critical power and 1 critical chance to dice from both
weapons in one attached physical attack. The original effect modified the
leading weapon and lasted for the buff duration. Both ranks receive the
owner-approved descriptions while remaining manual. The receipt records
each manual rank's legacy mismatch and the condition for future
qualification. A manual entry keeps an empty effect list and a specific reason.

## Verification

Run the offline verifier with the original export, the rehearsal and the
earlier maneuver receipt. Choose a new private report filename outside
both exports. The report contains source IDs, texts, original effects and
proposed changes, so keep it with the private backup artifacts.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/withdrawals-report.ts --from-backup "<complete original export>" --rehearsal "<complete final rehearsal>" --receipt "<original maneuver review JSON>" --out "<new private withdrawals report JSON>"
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/catalogWithdrawals.test.ts
```

The verifier matches the 58 transitions against the previous receipt,
checks their content hashes and compares the authored effects with the
current duel projection. The duel tests check every restored rank, the
shared reduction of armor, cancellation by a reaction, expiration, ranged
eligibility and whether the effect stays with the melee hit when a spell
comes first. The reactive test checks both initiative orders, the die roll,
and immunity and dodge on the triggering hit. [Focused tests](../src/__tests__/scripts/catalogWithdrawals.test.ts).
