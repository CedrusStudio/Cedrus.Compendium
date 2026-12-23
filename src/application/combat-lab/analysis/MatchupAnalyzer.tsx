"use client";

/**
 * Matchup Analyzer UI: assemble a roster of combatants (each with its own attack
 * mode + per-simulation buffs), run every pairing in a worker, and read the
 * win-rate heatmap.
 */

import { DesignerPanel, type DesignerRoster } from "./designer/DesignerPanel";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { CombatantPicker } from "@/application/combat-lab/builder/CombatantPicker";
import { buildSnapshotFromSelection, type CombatantSelection } from "@/application/combat-lab/builder/combatantSelection";
import { useCharactersByIds } from "@/application/combat-lab/hooks/useCharactersByIds";
import { useMatchup } from "@/application/combat-lab/hooks/useMatchup";
import { MatchupHeatmap } from "@/application/combat-lab/analysis/MatchupHeatmap";
import { downloadCsv } from "@/application/combat-lab/export/downloadCsv";
import { matchupToCsv } from "@/domain/combat-lab/export/toCsv";
import type { PolicySpec } from "@/application/combat-lab/worker/simulationMessages";
import { Button } from "@/common/components/ui/button";
import { Input } from "@/common/components/ui/input";
import { Label } from "@/common/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/common/components/ui/card";
import { PolicySelect } from "@/application/combat-lab/builder/PolicySelect";

export function MatchupAnalyzer()
{
  const [designer, setDesigner] = useState<DesignerRoster>();
  const [roster, setRoster] = useState<CombatantSelection[]>([]);
  const [draft, setDraft] = useState<CombatantSelection | null>(null);
  const [count, setCount] = useState(500);
  const [policy, setPolicy] = useState("value");

  const { byId, isLoading } = useCharactersByIds(useMemo(() => roster.map(r => r.characterId), [roster]));
  const { run, isRunning, progress, matrix } = useMatchup();

  const allLoaded = roster.length >= 2 && roster.every(r => byId.has(r.characterId));

  const addDraft = () =>
  {
    if (!draft) return;
    if (roster.some(r => r.characterId === draft.characterId))
    {
      toast.error("Ta postać jest już w macierzy.");
      return;
    }
    setRoster(prev => [...prev, draft]);
    setDraft(null);
  };

  const removeEntry = (characterId: string) => setRoster(prev => prev.filter(r => r.characterId !== characterId));

  const [computed, setComputed] = useState<DesignerRoster>();
  const snapshots = () => roster.map(sel => buildSnapshotFromSelection(byId.get(sel.characterId)!, sel));

  if (designer) return <DesignerPanel roster={designer} onBack={() => setDesigner(undefined)} />;

  const handleRun = async () =>
  {
    if (!allLoaded) return;
    const spec: PolicySpec = { name: policy };
    const frozen = snapshots();
    const entries = frozen.map(snapshot => ({ snapshot, policy: spec }));

    try
    {
      await run({ entries, count, seedStart: 0 });
      setComputed({ source: "matrix", entries: frozen, count, policy });
    }
    catch (error)
    {
      toast.error(error instanceof Error ? error.message : "Obliczenie macierzy nie powiodło się.");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader><CardTitle className="text-base">Roster ({roster.length})</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {roster.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {roster.map(entry => (
                <li key={entry.characterId} className="flex items-center gap-1 rounded border px-2 py-1 text-sm">
                  <span>{entry.characterName}</span>
                  <button type="button" onClick={() => removeEntry(entry.characterId)} aria-label="Usuń z macierzy" className="text-muted-foreground hover:text-destructive">
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-start gap-3">
            <CombatantPicker title="Dodaj postać" value={draft} onChange={setDraft} />
            <Button variant="outline" disabled={!draft} onClick={addDraft} className="mt-8">Dodaj do macierzy</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Parametry</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Walk na parę</Label>
            <Input type="number" className="w-32" value={count} onChange={e => setCount(Math.max(1, Math.trunc(Number(e.target.value) || 0)))} />
          </div>
          <PolicySelect label="Strategia (wszyscy)" value={policy} onChange={setPolicy} />
          <Button onClick={handleRun} disabled={!allLoaded || isLoading || isRunning}>
            {isRunning ? "Liczę…" : "Policz macierz"}
          </Button>
          <Button variant="outline" disabled={!allLoaded || isLoading || isRunning}
            onClick={() => setDesigner({ source: "roster", entries: snapshots(), policy, count: 128 })}>
            Porównaj w Projektancie
          </Button>
          {isRunning && progress && progress.total > 0 && (
            <span className="text-sm text-muted-foreground">{progress.completed} / {progress.total} par</span>
          )}
          {roster.length < 2 && <span className="text-sm text-muted-foreground">Dodaj co najmniej 2 postacie.</span>}
        </CardContent>
      </Card>

      {matrix && computed && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between">
            <CardTitle className="text-base">Macierz Win Rate ({matrix.count} walk / para)</CardTitle>
            <Button variant="outline" size="sm" onClick={() => downloadCsv("matchupy", matchupToCsv(matrix))}>Eksport CSV</Button>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-sm text-muted-foreground">Ostatnia obliczona macierz · otwiera kopie z chwili obliczeń.</p>
            <MatchupHeatmap matrix={matrix} onSelect={(i, j) => {
              const { entries } = computed;
              setDesigner({ ...computed, entries: [entries[i], entries[j], ...entries.filter((_, k) => k !== i && k !== j)] });
            }} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
