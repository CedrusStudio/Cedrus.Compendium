# M10 catalog review and closure

The owner closed M10 on December 29, 2026. Two production transactions
retired 40 missing references on 24 cards and changed 19 descriptions.
The postflight compared 2,950 documents across 22 collections and 39
indexes. No other changes were detected. The procedure below records the
original offline proposal. It grants no further write authority.
[Combat Lab after M10](combat-lab-bestiary.md) describes the separate engine work.

M9 closed on December 28, 2026 after the owner accepted the migration.
Its final application export and separate native backup remain sealed.
M10 uses that snapshot as a baseline. No live database check, migration
authority, approval bundle or production rollback is part of this review.

On December 29 the owner accepted all 40 link retirements and 19 texts
in the local review of commit `519312e2`. This decision covers content
only. The subsequent code review did not change the proposed data.

## Reproduce the local proposal

Run in the Compendium worktree with dependencies installed and the W17
historical Git objects available. Use a private, ignored output location.
Do not place exports, IDs, assignment arrays or generated drafts in Git.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-review/m10.ts --source $closingExport --out $newPrivateDirectory
```

The [offline entry point](../scripts/catalog-review/m10.ts) accepts only
an application export and a new output directory. It records source file
hashes, code identity and the expected final digest. The complete logical
input must equal the M9 closing snapshot. Document order may change.
Assignment order, embedded powers, access fields, profile values, catalog
content and unrelated collection edits all matter. Investigate any drift
before rebasing the proposal. Never restore an old snapshot over newer edits.

Read `complete.json` only from a successfully finished run. Check the
ordered arrays and original identities in `links.json`, the before values
and new text in `001-Maneuver.json`, and the reversible field changes in
`journal.json`. Generated decisions remain pending. A new code revision
can change verification metadata. Compare the journal and proposed data
against the accepted local copy. Keep test decisions confined to rehearsal.

## Character decisions

- **M10.1** Retire 18 absent perk assignments on nine cards. Each has one
  historical identity, one matching assigned rank and one reverse link.
  Keep the live rank, list order, parry and damage values intact.
- **M10.2** Keep Mistrzowskie Jeździectwo II and III. Retire the former
  Jeździectwo IV and VI links. The mounted knight has no necromancy.
  Retire the old spell-like maneuver and six perk links on that card.
  No new power is implied.
- **M10.4** Retire the other 13 absent assignments using the pinned
  card, field and target triples. Keep the original sources privately.

| Card | Retired item | Keep |
| --- | --- | --- |
| Dzik | Dzicza Szarża + III | Dzicza Szarża I |
| Zmora, Wendetnik | Zemsta I and II maneuvers | The two perks at their existing ranks |
| Adynowe Skorpiony, Spora Żmija, Wielki Wąż | Zatrucie 1/2k VI | Existing abilities including Jadowity Zryw |
| Mumia, Oredownik Zarazy | Garbiec I, Grobownik I | All existing perks including Czyrakownik I on Mumia |
| Pełzacz | Paraliż I maneuver | Current card without the separate Paraliż perk |
| Żądliszcze | trujące żądło I perk | Żądło Żądliszcza I with its HP-loss condition |
| Północnica | Lodowy Oddech II | Current seven maneuvers. Preserve the historical cone fragment in evidence. |
| Mag Ognia | Unidentified 25th flat spell | All 24 spells and the entire embedded power |
| Salamandra | Unidentified seventh maneuver | All six resolved maneuvers |

## Manual maneuver rulings

The [wording](../src/domain/combat-lab/effects/m10Description.ts) covers the 19 ranks
held since M7. Only the description may change. At M10 closure the 30 assignments on 29
cards still required manual adjudication. No warrior in the cohort uses
these maneuvers. Preserve action, cooldown and all three simulation fields.

| Maneuver | Application and boundary example |
| --- | --- |
| Dzikość I–III | Test Strength at −4/−3/−2 against the defender's choice of Strength or Agility. A win adds half Strength rounded down without a minimum. A value of 5 gives 2. |
| Zaczajenie I | Test Reflex at −1. Before rolling, the defender picks Cunning or one roll with triple Mind. Apply test bonuses once. A win adds half Reflex rounded down. Both maneuvers use the trait with bonuses before test-only modifiers. |
| Zryw Adrenaliny I | Add Endurance to current and maximum HP. After five own turns remove the maximum bonus and cap current HP. With Endurance 5, 7/12 becomes 12/17 and then 12/12 without intervening damage. |
| Roztarcie I | Add 20% of the full melee hit including bonuses and critical damage, rounded down before reduction. At 29 add 5. |
| Antyrozpłatanie I | Subtract 10% of the current incoming damage, rounding the deduction up before normal reduction. At 29 leave 26. |
| Diabelska Kaźń I | Add one die matching the existing damage pool. A d6 with a flat +9 gains a d6. Without a damage die the maneuver is unavailable. |
| Przeszycie I | After defenses and barriers, deduct half the original HP loss directly once, rounded down. A loss of 5 costs another 2 HP. |
| Krzyk Banshiee I | Preserve the source rule. A Will roll of 6 against 8 deals 2d4 lethal damage. Meeting 8 deals none. |
| Plugawy Oddech I–IV | Test Endurance against 12/14/16/18. Take one unavoidable damage per point short. At 9 against 12 take 3. |
| Chwyt:Blokada I | Requires a glove in combat. The user picks Strength or Agility for the general reduction pool from the current attack through round end. |
| Przebłysk I | Raise all currently active stances one rank through round end, capped per family. Leaving ends that stance's bonus. Entering later grants none. |
| Strzał Dysonansu I | On hit, even at zero HP loss, exceed Balance difficulty 3 plus one per full 5 HP lost. On failure exit all stances and block entry through the end of the target's next own turn. |
| Szachowa Podmiana I | Halve each weapon die rank, round down with a d2 minimum, then add a spectral damage die of the new rank per weapon die. A d6 and a d8 yield d2 and d4 plus spectral d2 and d4. |
| Zgromadzenie Siły I | Positive Strength required. From the current hit add one per physical hit for Strength rounds including this one. Strength 3 in round 2 lasts through round 4. |


## M10.5 verification and handoff

The isolated MongoDB rehearsal restored the sealed M9 dump on loopback.
A new application export matched the logical baseline. Applying the link
journal changed 25 lists on 24 cards. Applying the editorial draft with
isolated test decisions then changed only 19 descriptions. Both operations
rejected missing decisions and were idempotent on retry. Rolling back the
links before the descriptions was blocked. Reversing text first and links
second restored the native fingerprint across 22 collections, 2,950
documents and 39 indexes. Keep the physical journals and backups private.

| Local check | Result |
| --- | --- |
| Direct assignments and embedded spells | 27 missing perk links, 12 maneuver links and one global spell link became zero. No new reverse mismatch. |
| All 218 cards | Existing ordered memberships, profile numbers, powers and visibility were preserved except for the exact removals. |
| 54 warrior profiles | 11,448 ordered duels across four seeds, no changed outcomes. 54 standard and 10 unarmed studies replayed. |
| 52 cards touched by links or using revised text | 10,608 ordered duels across four seeds, identical event logs. This cohort overlaps the warrior cohort. |
| Ordinary edits and stale forms | Hidden IDs survived normal saves. After retirement, stale details and combat requests returned HTTP 409, including a flat-only spell change. |
| Catalog deletion | Five DELETE routes check forward and reverse assignments, spell powers and all four modifier lists for mode references. A conflict keeps the item visible without naming a private card. A confirmed removal resets offset pages. Only the explicit missing-entry response confirms absence on retry. |
| Draft imports | Details and combat forms identify imported entries separately from locally created ones. If an import disappears before save, the transaction rejects its recreation with HTTP 409. Discarding an import still allows unrelated new entries. |
| Modifier forms | A save can retain an old reference on the same profile. A new link requires a resolved stance or state on that card. |

Copying a character reconstructs membership from the visible abilities and
embedded spells. It can omit legacy IDs. Copying is refused if a modifier
profile refers to a mode outside the copied card or the global spell list
disagrees with the union of powers. Use the original export and native
dump for recovery. Close old editors before deployment or migration.
Older clients omit import provenance, so their unsaved imports can still
be mistaken for new entries. Membership guards do not verify text freshness.

After edits, run a read-only check on a new export against the intended
zero-missing baseline. Findings produce a nonzero exit. The historical M9
export is expected to report 39 direct ability gaps and one spell gap.
Check each spell list for duplicates separately, including reverse links.
A spell shared across powers is valid. The audit also counts cards with
unresolved modifier targets. It covers five catalogs and does not interpret
free text, balance the game or verify every equipment relation.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-review/m10.ts --audit --source $newExport
```

Before production, verify the reviewed changes against the current data,
agree a new window, suspend other writes, verify fresh native and application
backups and rehearse the exact target.
Stop on drift or a changed proposal. Bind any future approval to the actual
target and direction. Keep production reversal a separate decision.
