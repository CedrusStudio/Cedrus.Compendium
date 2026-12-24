# M4 local owner review

**December 24, 2026. In review.** This is a local comparison of the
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

The feedback changed both text and behavior. The first pass does not
approve the corrected build. See the [description standard](warrior-description-standard.md)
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

Repeat the changed descriptions in B, check the paired duel, then import
the first Designer export on the new version. Record owner observations
separately from automated checks. The price studies and historical W6 and
W7 scenarios retain their original rules.

## Before M5

Preserve the exact source, code revision, candidate receipt, local recovery
evidence and owner observations together. Confirm both content and application
reviews for that specific version. Obtain separate authorization for a defined
write window and perform a fresh [preflight](catalog-migration.md#preflight).
Any input drift requires reconciliation and a new rehearsal. Do not copy
a preview database or its test runs to the target.
