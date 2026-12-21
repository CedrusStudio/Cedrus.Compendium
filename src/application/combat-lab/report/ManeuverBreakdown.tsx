import type { ManeuverUse } from "@/domain/combat-lab/simulation/RawResult";

export function ManeuverBreakdown({ uses }: { uses: ManeuverUse[] | undefined })
{
  if (!uses?.length) return null;
  const sorted = [...uses].sort((a, b) =>
    b.count - a.count || a.side.localeCompare(b.side) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name),
  );

  return (
    <section className="mt-4 text-sm">
      <h4 className="mb-1 font-medium">Użyte manewry i reakcje</h4>
      <ul className="text-muted-foreground">
        {sorted.map(({ side, kind, name, count }) => (
          <li key={JSON.stringify([side, kind, name])}>
            {name} · strona {side} · {kind === "reaction" ? "reakcja" : "manewr"}: {count}
          </li>
        ))}
      </ul>
    </section>
  );
}
