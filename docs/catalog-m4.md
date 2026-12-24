# M4 local owner review

**December 24, 2026. Local owner review complete for the tested scope.** This is a local comparison of the
December 23 export with a proposed catalog. It grants no production
permission. Keep the [M3 evidence](catalog-m3.md) and each later
candidate separate. A and B in a pair must run the same application build.
Use separate browser origins and separate disposable databases.

## First owner pass

The first pair used revision `3e23967` with `duel-20` and the observed M3
baseline and applied snapshots. In each copy the preview exposed 216
public cards and omitted both restricted cards. It excluded administrative
and private data. Only local duel saves were enabled, using a temporary
test identity per instance. A restart creates new disposable copies.
Export any Designer comparison you want to keep. Preview checks cannot
establish authenticated access to the omitted cards.

| Step | Owner observation | Follow-up |
| --- | --- | --- |
| 1. Bariera Wampiryzmu | Accepted the presentation, requested a shorter description. | Keep 10 pwT, duration, spending order and expiry. Leave lethal damage in its definition. |
| 2. Błyskawiczny Chwyt Za Nadgarstki and Błyskawiczna Dźwignia | Accepted both action labels and triggers. | Keep the [timing corrections](warrior-rulings.md#m2-action-corrections). |
| 3. Wężowy Ruch, Mocne Rozpostarcie Skrzydeł, Diabelska Egida | Requested shorter descriptions and corrected the effect of rolling Initiative again. | Keep the cost and actual effect. Follow the [initiative decision](warrior-rulings.md#m4-initiative). |
| 4. Fifteen once-per-fight ranks | Requested fewer repeated rules and clarified the timing of four reactions. | Keep the target and duration. Verify [bypassed defenses](warrior-rulings.md#m4-defensive-reactions). |
| 5. Bestiary | Confirmed identical Dualista profiles, Czyrakownik I on Mumia in B, Potężne Uderzenie II on Pięściarz and no other unexpected changes on those cards. | The [two-hand proposal](warrior-data.md) remains outside this migration. |
| 6. Combat Lab | Confirmed the difference in round 3 and successful replay after refresh. | Miecznik against Skrytobójca, both Zrównoważona, four fights, seed 3. Check each replay against its own live log. |
| 7. Designer | Confirmed the exported Obrażenia comparison from A reopened with matching variants and results in B. | Retain the old JSON for a compatibility check on the new build. |

The feedback changed both text and behavior. The [second owner pass](#owner-review-of-the-corrected-pair)
covered the corrected build. See the [description standard](warrior-description-standard.md)
for defaults. Duration, positive-stat gates, unusual costs, chosen weapon,
die selection and exceptional scope stay explicit where relevant.

## Corrected pair

Use the [guarded generator](catalog-review.md#rehearse-from-the-verified-exports)
and repeat the [recovery procedure](catalog-migration.md) before exposing
the new observed snapshots. A remains the original export. B uses the new
applied catalog. Check the [four reactions](../src/domain/combat-lab/engine/__tests__/bypassedDefenses.test.ts)
and the [Initiative cases](../src/domain/combat-lab/engine/__tests__/wingSpread.test.ts).
Existing fights retain their stored version and ordered input.

A probe of the first preview compared the order returned by the database
with the direct assignments on the cards. With four seeds, two policies
and two data views, changing only the order changed one winner under the
value policy. Both views had the same join order during the owner check.
[New selections](../src/application/combat-lab/builder/combatantSelection.ts)
now resolve each direct ability once in card order, as in the offline
roster. Missing links remain omitted. The full editor projection and saved
duels keep their original order.

The owner checked the changed descriptions, replayed the paired duel
and imported the first Designer export. See the [owner observations](#owner-review-of-the-corrected-pair)
separately from the automated checks below. The price studies and
historical W6 and W7 scenarios retain their original rules.

## Technical verification of the corrected pair

The clean application and data revision was
`20c10b07aa5bfb3d3cfee3ceba5ba93fa8c6b296`. The SHA-256 of
`final/complete.json` was
`b8b0150e2dcbea36adc9ec4d5ed7f17de7b0e94d4e168819ddc976553231d074`.
The private evidence is in the primary checkout under
`backup/m4-20261224-review/review-20c10b0`. Keep its `final`,
`full-16d2c28fd804441c83818df36d79bad9`, `verified.json` and
`phases.log` together. The paired browser checks are under
`backup/m4-20261224-duel21`. Subsequent changes to examples in
documentation and browser assertions do not change the frozen app.

- The candidate differs from M3 in exactly 44 descriptions across 26
  maneuver families. All other fields matched. The metadata scan found
  no repeated headers, direct repetitions or conflicts in 2,213 records.
  This detector does not establish that every rule reads well.
- The local exercise covered 22 models and 2,950 records. It applied
  77 batches with 1,494 content changes and a separate 486 link changes.
  The journal check covered 161 snapshots, 11 guard cases and 32 visibility
  checks. Logical rollback and a cold restore both matched the baseline.
  Recovery took 3.509 seconds locally. Access fields use run-specific
  pseudonyms, so compare those hashes within a run.
- On 54 warriors the balanced four-seed screen found 132 different
  outcomes including 24 changes of winner in 11,448 A/B comparisons.
  The list of differences matched M3. Five cards gained a supported
  ability and none lost one. There were 594 draws or timeouts in B.
  This screen does not establish balance.
- The first two captured `duel-20` logs replayed without changes. In
  the new pair the seed 3 logs had 95 entries in A and 102 in B.
  In round 3 Skrytobójca uses Błyskawiczny only in B. Miecznik wins in
  A and Skrytobójca in B, both in round 8. Both saved replays matched
  after refresh. Each server returned 404 for the other copy's run.
- Both apps re-exported the archived 128-pair Designer file unchanged.
  The archived damage example retained 99 → 116 wins by elimination.
  A new run under `duel-21` gave 97 → 116 with the revised tie-break.
  Fresh examples now use the [updated walkthrough](warrior-designer.md#technical-walkthrough).
  Comparing the four examples, both seats and the price control across
  versions gave 378 changed logs in 2,304 executions per version. Every
  first difference was an Initiative tie-break.
- The build, type check and changed-source lint passed. Vitest passed
  4,449 tests and skipped 60. All 59 database tests passed separately on
  a disposable loopback replica set. One pre-existing empty-offense case
  remains skipped in the [character sheet](../src/application/characters/combat/__tests__/useCombatRolls.test.ts).
  The focused Playwright suite passed 90 cases in five configurations
  after refreshing handbook and Designer expectations. The separate
  preview passed 84 checks at widths 320 and 1280. All 44 displayed
  revisions matched the generated proposal at both widths.

## Owner review of the corrected pair

The first pair (3411 and 3412) is archived. In the corrected panel
(3421 and 3422), expanding a row displays the previous proposal under
“Wcześniej w B”. Both reported phrases about a single physical attack
and the next round appeared in those expanded prior versions. The current
descriptions omit them. After distinguishing the two versions, the owner
accepted the revised wording in the 44-entry list.

| Local check | Owner observation |
| --- | --- |
| 8–9. Revised descriptions | Accepted on the corrected pair. |
| 10. Combat Lab | The owner confirmed both seed 3 replays worked and the difference was understandable. |
| 11. Designer | The owner confirmed that the step 7 file opened in the corrected B with preserved results and a working replay. |

M4 closes the local application walkthrough for the examples above.
The owner confirmed the corrected descriptions, paired replay and
Designer import. The card and timing checks are observations from the
first pass. Technical checks covered them again on the corrected pair.
The owner did not review all 1,494 content changes or 486 link repairs
individually. Both migration reviews and the production write decision
remain open. The recorded candidate retains its pending status.

## Before M5

Preserve the exact source, code revision, candidate receipt, local recovery
evidence and owner observations together. Confirm both content and application
reviews for that specific version. Obtain separate authorization for a defined
write window and perform a fresh [preflight](catalog-migration.md#preflight).
Any input drift requires reconciliation and a new rehearsal. Do not copy
a preview database or its test runs to the target.
