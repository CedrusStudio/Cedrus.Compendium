import { Badge } from "@/common/components/ui/badge";

type Props = {
  source: string;
  detail: string;
  count: number;
  rule?: boolean;
  excluded?: boolean;
  needsProfile?: boolean;
  reason?: string;
};

/** Keep the authored rule in SummaryView. Expose a distinct Lab interpretation on demand. */
export function LabEffectSummary({ source, detail, count, rule, excluded, needsProfile, reason }: Props)
{
  const normalized = (text: string) => text.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (excluded)
    return (
      <div className="w-full px-2 text-sm">
        <Badge variant="outline" className="border-amber-500 text-amber-600">{needsProfile ? "Wymaga profilu" : "Poza symulacją"}</Badge>
        {reason && normalized(reason) !== normalized(source) && <div className="mt-1 text-muted-foreground">{reason}</div>}
      </div>
    );

  if (!rule && !count)
    return <div className="w-full px-2 text-sm text-muted-foreground">Efekty: <span className="text-foreground">do zmapowania</span></div>;

  return (
    <div className="w-full min-w-0 px-2 text-sm">
      <Badge variant="outline" className="border-emerald-500 text-emerald-600">
        {rule ? "Reguła Combat Lab" : `Efekty w Lab · ${count}`}
      </Badge>
      {detail && normalized(detail) !== normalized(source) && (
        <details className="mt-1 text-muted-foreground">
          <summary className="cursor-pointer">Działanie w Lab</summary>
          <div className="mt-1 break-words">{detail}</div>
        </details>
      )}
    </div>
  );
}
