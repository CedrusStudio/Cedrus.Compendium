# W14 · Comparing warrior decisions

Use **Combat Lab** to ask whether a build succeeds because of its equipment,
its strategy or the opportunity to act first. Keep both profiles, equipment
declarations, initial modes, seed range, distance and round limit fixed while
changing one strategy. These estimates are simulation choices. The
[owner rulings](warrior-rulings.md) still govern action costs and resolution.

## Review a decision in the application

1. Select the same two combatants and attack profiles for each comparison.
   Choose strategies under **Strategia A** and **Strategia B**. For a first
   comparison try **Zrównoważona** and **Oszczędzanie reakcji** on the
   defender against the same attacker. Previous defaults are unchanged.
2. Run one fight. In **Dziennik walki** choose **Tylko decyzje**. Find the
   first reaction window, read the offered alternative, HP and physical
   immediate and over-immediate slots. A free slot does not guarantee that a
   learned maneuver satisfies its equipment, cooldown and targeting checks.
   **Rezygnacja** is deliberate. **Brak dostępnej reakcji** means the engine
   offered no legal response. Clear the filter to see what happened next.
3. For a controlled trial choose **Skryptowana (sekwencja manewrów)**.
   Add a learned response by name. Compare it with **Wstrzymaj reakcję**
   followed by that same response. The hold command declines the next
   offered reaction window. It does not consume an action. A hit can prevent
   the next opportunity. An ordinary maneuver added to a hit shares its
   single window. Two windows require two separate attacks.
4. Save the run, reopen it under **Zapisane biegi** and compare the same
   seed. The report shows the selected strategies and examples from the
   first seed when available. New results separate wins by elimination and
   wins on points for each side. The combined win rate includes both.
   Historical summaries without the split retain their original totals.
   Change sides together with their strategies.
   To test initiative separately, change only initiative in temporary
   fixtures or use the [study runner](../scripts/README.md#warrior-decisions).

## How the choices work

The [strategy selector](../src/application/combat-lab/builder/policyPresentation.ts)
and the [resolver](../src/domain/combat-lab/engine/ai/resolvePolicy.ts)
share [stable identifiers](../src/domain/combat-lab/engine/ai/policyNames.ts).
The five [tactical profiles](../src/domain/combat-lab/engine/ai/tacticalPolicy.ts)
score the same legal options. Ties keep the earlier option, including a pass
when offered first. The weights express preferences and are not calibrated
probabilities. The original **Defensywna (plugin)** retains its separate ID.

| Display name | Preference |
| --- | --- |
| Agresywna | Damage, finishing an opponent and preserving the attack |
| Defensywna | Protection and survival as health falls |
| Zrównoważona | Damage, defense, control and the cost of spending a reaction |
| Kontrola przeciwnika | Preventing the opponent from acting |
| Oszczędzanie reakcji | Keeping a shared slot when later harm is plausible |
| Skryptowana | A repeating ordered list of maneuver names and explicit holds |

[The sequence](../src/domain/combat-lab/engine/ai/sequencePolicy.ts) starts
afresh for each side and seed, including across worker chunks. Stance
declarations and ordinary attacks leave its cursor alone. A named step waits
for its type of action. An unavailable step in an evaluated window is skipped.
An unoffered hold waits. A missing opportunity for a specialized action such
as a reroll can leave the sequence waiting. Check the names and eligible
profiles before interpreting a low usage count. Scripted play keeps the
initial stance and falls back to a normal attack when legal.

The [threat estimate](../src/domain/combat-lab/engine/ai/declaredThreat.ts)
uses the current public profiles, declared action and remaining resources.
The largest still-affordable weapon or spell opportunity is a possibility,
discounted by public ranged accuracy. The opponent's planned sequence, later
choices and future dice are unavailable. [Reaction scoring](../src/domain/combat-lab/engine/ai/tacticalReaction.ts)
projects defense spending on a copy. It considers HP, barrier, ordinary
layers, physical immunity, shot chances, penalties and the value of losing
an action. It discounts the value of waiting if the first threat can remove
that opportunity. Turn-loss risk for possible control uses a heuristic half
weight. The actual roll uses the authored rule.

The model is deliberately local. It does not solve a complete game tree,
predict all pending opposed bonuses, enumerate outcomes of critical hits or
model every way a custom effect might affect later actions. For magic, a
current damaging spell is conservatively evaluated as landing. Users can
compare a scripted choice against a heuristic. A decision authorizes an
attempt. A later interruption can still prevent resolution or make a reroll
unnecessary. Only actual action events count as uses.

## Controlled comparison

The [protocol](../scripts/warrior-decisions/protocol.md) specifies synthetic
maneuvers, including an explicit independent damaging opener. None are new
catalog entries. The study pairs seeds 14001–14064, both seats and both
initiative orders. Seat swaps repeat the same experiment as a symmetry
check. The figures below use one seat and both orders with equal weights.
There are 128 paired seed and initiative combinations per strategy and scenario after removing those
mirrors. Different choices can consume different dice from the same stream.

**When should the same defense be spent?** Osłona adds 8 to the round's
parry capacity. The opener can stun with probability 35% after damage.
The subject has 22 HP, 2 armor and a shared physical immediate action.
An incapacitated defender can also face an extra weapon die. Both arms have
the same base damage pools, with the flat bonus applied once.

| Opener then weapon | Survive with immediate Osłona | Survive with delayed Osłona | Lost opportunities from stun | Lost survivors |
| --- | ---: | ---: | ---: | ---: |
| 1d4 + 1 then 2d6 + 12 | 114/128 | 95/128 | 44/128 | 19 |
| 2d6 + 12 then 1d4 + 1 | 127/128 | 96/128 | 46/128 | 31 |

No pair gained survival by waiting. Against the strong opener two additional
delayed fights ended before the weapon window. The five automatic profiles
all chose Kontra for the weak opener and Osłona for the strong opener in
these short trials. Kontra can interrupt both attacks but can also fail.
It yielded 89/128 survivors against the weak opener. A profile that saves
reactions can still choose an immediate counter. For a survival objective,
test a known round-long defense before changing its price.

**How much does the objective matter?** The six-round trial uses different
synthetic profiles at 40 HP and a weaker follow-up. Compare actual knockouts
with leads at the limit. The final column counts fights in which the subject
led on HP when time ran out, excluding ties and knockouts.

| Subject strategy | KO wins going first / 64 | KO wins going second / 64 | KO wins / 128 | Timeout leads / 128 |
| --- | ---: | ---: | ---: | ---: |
| Aggressive | 61 | 54 | 115 | 0 |
| Defensive | 2 | 0 | 2 | 85 |
| Balanced | 57 | 48 | 105 | 4 |
| Control | 52 | 38 | 90 | 21 |
| Conserve | 52 | 49 | 101 | 3 |
| Scripted | 36 | 19 | 55 | 7 |

The aggressive profile led balanced by 7.8 percentage points in KO wins,
below the protocol's 10-point descriptive threshold. The defensive profile
frequently led at timeout but rarely ended the fight. The scripted sequence
kept its initial stance, while automatic profiles could choose from the
repertoire. These differences concern the complete strategy, including
stance selection. They do not establish an optimal policy, a change to the
rules, or balance across real warrior cards.

## Replay boundary

[New runs](warrior-profile-study.md#storage-and-replay) use the current rules. The [replay adapter](../src/domain/combat-lab/persistence/reproduceFight.ts)
retains the historical single-fight paths for compatible `duel-6` through
`duel-23` inputs. Scripted batches through `duel-12` could carry a cursor across
seeds. The old saved configuration has no per-fight cursor. A historical
summary alone cannot guarantee a matching reconstruction of a later scripted
fight in that batch. Keep the original result and create a fresh run for
a seed-by-seed comparison. New profiles cannot be backdated. Existing
legacy strategies and plugins do not acquire tactical explanations.

Check the [decision boundaries](../src/domain/combat-lab/engine/__tests__/warriorW14.test.ts),
[heuristics](../src/domain/combat-lab/engine/__tests__/tacticalPolicy.test.ts),
[worker and saved replay](../e2e/warrior-w14.spec.ts) and
[paired comparisons in Designer](warrior-designer.md).
