# Priority warrior maneuvers in Combat Lab

Fresh duel snapshots use the reviewed catalog descriptions for
Nieuchwytność I and Instynktowny Atak I–III. The catalog retains their
existing learning requirements, prices, activation times and cooldowns.
The engine uses the normal [reaction and action budgets](warrior-round.md#shared-rules).

## Nieuchwytność I

React once per fight, [even if this attack bypasses dodge](warrior-rulings.md#m4-defensive-reactions). Add the defender's
current Dexterity value and its statistic bonus to their dodge capacity.
The test-only bonus has no effect on that amount. This reaction preserves
the points already spent from that round's dodge pool.

The bonus applies from the triggering attack until the end of the
defender's third own turn, counting a turn already in progress. The normal
prone and stagger rules still apply. Light armor is a learning requirement.
The replay shows the amount added and the turn in which the bonus expires.

## Instynktowny Atak I–III

Declare this maneuver for one physical hit, which may be an unarmed blow
or a physical shot. After the reaction and immunity, choose one surviving
weapon or damage die, including an extra or phantom die. Set its face to
the die's grade plus 0, 1 or 2 for ranks I, II and III, up to the die's
highest face. The chosen die retains its normal damage bonus and contributes
no critical damage or natural double. It cannot be rerolled. Resolve the
other dice as usual. On a missed shot, damage dice stay unrolled.

The simulator chooses the die that gives the largest expected damage gain
over rolling, including the loss of that die's expected critical damage.
It breaks ties in pool order. A script can declare the maneuver even when
the best available die gives a zero or negative expected gain. The replay
records the selected die and its placed face.

## Saved runs

These rules start with `duel-19`. Archived `duel-18` fights preserve their
previous snapshot markers, including physical shot and reload rules.
Archived snapshots cannot acquire a new maneuver from current catalog text.
