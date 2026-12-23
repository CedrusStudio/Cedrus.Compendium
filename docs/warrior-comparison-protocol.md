# W15 · Warrior comparison protocol

Registered 2026-12-23 before collecting results. The intended user is a designer
testing alternative builds in Combat Lab. A technical walkthrough can verify
the controls and the arithmetic. It cannot measure usability for a human.

## Decisions and stopping rule

Keep the same synthetic opponent, initial equipment declarations, normal
distance and balanced strategies. Use the built-in designer examples in their
listed order. The first is A, the second is B and the third replaces A for
the archetype question. Use seeds 15001–15128 once each and an eight-round
limit. Count all 128 pairs including timeouts and draws. Stop after this
panel. A missing or unrepeatable fight invalidates the run.

1. Does replacing the first archetype with the third change A's elimination
   win rate by at least 10 percentage points in either direction? If so, test
   the weaker matchup with a different opponent before changing equipment.
   This compares whole builds and will not isolate any individual trait.
2. Does +2 flat weapon damage raise A's elimination win rate by at least
   10 percentage points? Flag a possible breakpoint if it does. Inspect
   the first divergence and compare the effect of +2 armor separately.
3. Do the first two eligible equal-price maneuvers differ by at least
   10 percentage points in A's elimination win rate? Use a third configuration
   with neither move. Report each move's gain versus that control, divided
   by its positive listed price. Check a hypothetical increase of one price
   unit for the second move. Review price only if both moves see use.
   Price is a catalog input for this ratio and does not change action slots,
   cooldowns or dice. Never infer a new rule or an automatic fair price.

These thresholds are engineering review triggers for this fixed panel. They
are not significance tests. Reusing seeds pairs starting random streams.
Different choices may consume different numbers of rolls. Report wins by
elimination separately from HP leads at the limit. Check losses of HP and
turns, round distributions, actual uses and unresolved outcomes. Keep the
chosen snapshots, strategies, engine version, counts, per-seed outcomes,
assumptions and the decision note with the exported run. Recalculate from
that file and compare every recorded outcome.

## Additional seat check

After the first fixed-panel run and before the additional check, repeat each
arm with its policy attached to the same character in the other seat. Count
eliminations by that character. Report the two settings separately. The
first two rolls go to different characters after a swap, so these checks
test sensitivity to the assignment of initiative rolls. They do not enlarge
the primary sample. Flag a reversal of the direction for follow-up.

## Technical acceptance

From the browser, complete the three questions above without editing source
cards. Navigate from a duration bar to a matching fight and inspect the
earliest divergence. Check controls on a narrow phone, the matrix handoff,
a canceled run, identical logs, missing options and replay verification of
both an intact and an altered result. Keep local evidence outside Git.
