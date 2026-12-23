# Data-quality pilot: owner decisions and acceptance

The original thirteen-row pilot is preserved in the historical section. Use the
[offline review procedure](../scripts/README.md#guarded-content-change-sets) to prepare
a new proposal from a verified export. Rule interpretation, executable tests and
authorization to modify the catalog are separate decisions.

## Rule decisions and open questions

The W2 decisions cover round timing, physical damage, reactions and hooks.
See the [combat rulebook](../public/data/rulebook/system-walki.json) and
[decision index](../docs/warrior-rulings.md) for subsequent rulings.
The builder asks about shield use for a selected state, stance, stance option
or enabled maneuver that requires fighting without a shield. Only an explicit “Nie używa tarczy” enables the
effect. A missing declaration, including one in an old snapshot, does not. This
setting applies to the whole duel. Inventory and the selected defense profile
do not establish shield use. The other requirements of Defensywny Rytm govern
learning. All proposed catalog changes remain unapproved.

| Decision | Current interpretation and example |
| --- | --- |
| D1. Stance/state lifetime | Apply the selected state's ongoing modifiers and both stance declarations at round start, before either turn. Both choices see the pre-change stance of the other participant. Use the established initiative at round start. A character who gets up after [knockdown](../docs/warrior-equipment.md#resolve-the-attack) rolls again at turn end. The new order applies next round. Other participants keep their rolls. A slower defender benefits before the first hit. A selected state is independent and remains selected across rounds. |
| D2. Replacing a stance | Replace the previous stance's ongoing modifiers immediately. Changing from Postawa Defensywna V to neutral removes +8 resistance and −5 physical damage together. Independent timed effects keep their own clocks. |
| D3. Damage modifiers | Apply Ostrość Umysłu +2 and the stance penalty once to each successful physical attack. A two-weapon blow with Postawa Defensywna V and Ostrość Umysłu changes by −3 in total, including any maneuver addition. Spells, magical shots and independent damage effects receive neither modifier. |
| D4. Koci Instynkt | The reaction covers the incoming attack through round end. All ranks remove one non-phantom die and grant resistance equal to rank. Reuse refreshes the group without stacking. Rank II grants +1 immunity and +2 resistance even if the wearer acts later that round. |
| D5. Stadne Wycie | Define the members of the pack, whether the caster is included, duration, refresh/stacking, and who shares the once-per-round limit in relation to the stored cooldown of 5. W5 excludes the stored self-only effect from new duel snapshots. The catalog proposal to set `simulatable: false` still requires separate approval. |

## Warrior review

The separate W2 selection covers twenty ranks. The generator keeps original names,
IDs, wording, context and hashes. The proposal updates effect fields only.

| Family | Ranks | Mechanical check |
| --- | --- | --- |
| Postawa Defensywna | I–VI | +1/+2/+4/+6/+8/+11 resistance and −1/−2/−3/−4/−5/−6 physical damage |
| Defensywny Rytm | I–III | +1/+2/+3 parry and −1/−2/−3 to fencing tests. Base fencing is unchanged. Check only the absence of an equipped shield during combat. No active stance is required. |
| Ostrość Umysłu | I | +2 physical damage regardless of Strength |
| Koci Instynkt | I–III | See D4 |
| Pełniejsza Zasłona and Instynktowny Unik | I each | Roll once at use for +1k2 parry or +1k6 dodge through round end. Neither damages the opponent. A late standard maneuver cannot retroactively protect against an earlier attack. |
| Lewy and Prawy Sierpowy | I each | At declaration apply −1 or −2 parry until round end even if no blow lands. Add 1k2 or 2 to the next melee attack this turn. Unused additions expire. |
| Jager | I–III | W5 omits the stored independent hits in new duel snapshots. The catalog proposal to withdraw them still requires review. The example die and maximum die sizes do not define additional automatic hits. The owner's ruling limits the penalty to the hit test of the chosen shot. Its base damage stays intact. For rank I a k10 costs 3 on the test. For ranks II and III it costs 5. Confirm the rank I range, the phantom property of II and III and the eligible weapon before modeling the choice. |

### Simulation boundaries

- W2 introduced `duel-3`. The [W3 perk review](../docs/warrior-description-standard.md#w3-perk-review)
  introduced `duel-4` because per-die weapon bonuses can change AI choices.
  [W4](../docs/warrior-round.md) introduced `duel-5` for the shared action budget,
  defenses, die choices and the timing of incapacitation.
  [W5](../docs/warrior-round.md#complex-rules-and-coverage) introduced `duel-6`
  for fixed stance variants, double rolls and exclusions of incomplete effects.
  Earlier summaries remain readable. See the [round guide](../docs/warrior-round.md)
  for replay requirements. [W6](../docs/warrior-balance.md) compares the W2
  Defensive III proposal with an experimental Offensive III mapping at two
  protection levels in a fixed matchup. [W7](../docs/warrior-sources.md)
  treats a maneuver bonus as part of the hit unless a separate attack is
  explicit. Its handling of old records is limited to new Lab selections.
  The original W2 catalog proposals still require approval.
- Top-level self stat and profile buffs with duration zero or one and sustained bans
  on a mode are ongoing. Explicit round-end grants, conditional effects, damage and
  independent timed effects fire on the wearer's turn. Reactions are simulated before
  the incoming roll. The engine does not retroactively recalculate a rolled attack.
- Every defender has one reduction budget per round. Positive eligible damage sources
  consume resistance coverage for the first six sources. Spend parry, dodge, block,
  armor and the remaining bonus separately. The rulebook permits either guard first.
  This implementation chooses parry first. Direct and blockable damage skip ineligible
  layers. Unavoidable and lethal damage bypass the budget. A miss consumes nothing.
- Melee has no separate accuracy roll in the current simulator. Tests cover a declared
  hook with an interrupted or suppressed attack. Strategy valuation is heuristic.
  The tests establish behavior for selected effects, not their strength in play.

See [rank fixtures](../src/domain/data-quality/__tests__/warriorReviewEngine.test.ts),
[initiative and switching](../src/domain/data-quality/__tests__/modePilotEngineCharacterization.test.ts),
[mixed conditions](../src/domain/combat-lab/engine/__tests__/warriorModes.test.ts) and
[shared defense](../src/domain/combat-lab/engine/__tests__/roundDefense.test.ts).

## Historical pilot before W2

The original thirteen proposals used the complete local export created at `2026-11-15T18:38:23.881Z`. The guarded change implementation and initial worksheet were integrated in PRs #114 and #116.

- Added a shared synthetic thirteen-record fixture; no export-derived identifiers or
  character relations are versioned.
- Added ten engine characterization tests using the actual generated mode effects:
  six nonlinear stance ranks, repeated turns, independent stance/state slots, Strength,
  stance exit, initial initiative and direct-damage scope. They also verify the input
  snapshot is not mutated. These originally described the behavior before W2.
- Updated generation so all thirteen rows carry explicit unresolved decisions. Generated
  semantic-engine checks remain `NOT_RUN`; characterization results never approve them.
- Added a disposable local MongoDB launcher with receipt/report evidence and scoped
  container cleanup. Its orchestration has seven tests, including failure, skipped-test
  rejection, inherited database-URL replacement and refusal to delete another owner.

Before W2, the simulator refreshed mode modifiers with `duration: 0` on the wearer's
turn without accumulating. Initial stance protection was absent before that first turn.
After switching to a neutral stance, old modifiers persisted until the next own turn.
State damage +2 affected the offense. A direct damage effect of 5 remained 5.

References: [engine characterization](../src/domain/data-quality/__tests__/modePilotEngineCharacterization.test.ts),
[pilot generator](../src/domain/data-quality/pilotReview.ts),
[rulebook](../public/data/rulebook/system-walki.json) (`Postawy`, `Stany`, `Niewrażliwość`, `Odporność`),
[simulator implementation plan](combat-simulator-implementation-plan.md),
[existing stance worksheet](postawy-autorowanie.md).
The older worksheet used `duration: 1`. The initial pilot left the engine and rulebook
unchanged. See the [W2 decisions](#rule-decisions-and-open-questions) for current behavior.

## Remaining technical acceptance

The [10.9 native MongoDB evidence](developer-quality-followup-plan.md#native-mongodb-acceptance)
covers the guarded transaction and recovery paths, character access and MCP
on synthetic data. Use the [script guide](../scripts/README.md#guarded-content-change-sets)
to repeat those checks for a later candidate.

Check every proposed rank against the complete export and review its exact before
and after values. Keep uncertain entries out of any approved subset. Record the
accepted rule, independent application review and engine evidence for each target. Before
any explicit apply, take another fresh backup. Retain the journal and perform
the agreed rollback acceptance on isolated data.

The desktop and 320px browser scenarios passed in PR #127. See [COMP-Q4 and COMP-Q5](developer-quality-followup-plan.md#comp-q4---simulation-lifecycle-and-result-provenance) for the runs and their mocked API boundary.

## Historical environment limits before W2

In the initial local attempt Docker refused access to the `dockerDesktopLinuxEngine` named pipe, so the launcher
stopped before container creation or schema work. The three real MongoDB tests did not
run. A separate browser harness bundled the actual effect editor, sheet, simulation hook
and worker, but Chromium navigation to `127.0.0.1` failed with `ERR_NETWORK_ACCESS_DENIED`.
That local attempt produced no rendered result.

The maintainer's later run on `da8a2a0ffbda1be40eed7879ba5a698fa9b0279f` did reach
MongoDB: two tests passed and nullable-effects rollback failed because the adapter sent
the SQL-only `Prisma.DbNull` sentinel. Its container was cleaned up. The adapter now
preserves literal null and uses a checked Prisma input type. Its updated regression failed
before the fix and passed in the selected unit suite after it. The
[10.9 native MongoDB run](developer-quality-followup-plan.md#native-mongodb-acceptance)
later verified the corrected adapter against a real server. D1–D5 and approval
of each pilot row remain separate.

Selected local verification: 84 tests passed across eleven files; the three real MongoDB
cases were skipped. Full/scoped TypeScript checks, launcher syntax and diff whitespace
checks passed. No full build, coverage run, production apply or deployment ran. The
publication evidence retains these results with the exact candidate revision.
