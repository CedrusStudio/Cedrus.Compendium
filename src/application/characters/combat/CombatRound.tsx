"use client";

import { createContext, useContext, type ReactNode } from "react";
import { ChevronRight, RotateCcw, Swords, Undo2 } from "lucide-react";
import { Button } from "@/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/ui/alert-dialog";
import { RoundHistory, LatestEvent } from "./RoundHistory";
import { useRoundHistory, type RoundOptions } from "./useRoundHistory";

const CombatRoundContext = createContext<ReturnType<typeof useRoundHistory> | null>(null);

export function CombatRoundProvider({ children, ...options }: RoundOptions & { children: ReactNode })
{
  const combat = useRoundHistory(options);
  return <CombatRoundContext.Provider value={combat}>{children}</CombatRoundContext.Provider>;
}

export function useCombatRound()
{
  const shared = useContext(CombatRoundContext);
  const local = useRoundHistory({}, true);
  return { ...(shared ?? local), shared: shared !== null };
}

function ConfirmFightChange({ reset, onConfirm, children }: { reset?: boolean; onConfirm: () => void; children: ReactNode })
{
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{reset ? "Zresetować walkę?" : "Rozpocząć nową walkę?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {reset
              ? "Historia rund zostanie wyczyszczona. Zdrowie, bariera i esencja wrócą do stanu z początku walki."
              : "Nowa walka zastąpi historię poprzedniej. Zachowasz bieżące zdrowie, barierę i esencję."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anuluj</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{reset ? "Resetuj" : "Zacznij"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function CombatRoundControls({ children, passives }: { children?: ReactNode; passives?: ReactNode })
{
  const combat = useCombatRound();
  const hasPrevious = combat.entries.some(entry => typeof entry !== "string");
  const start = (
    <Button type="button" className="min-h-11 px-5" onClick={hasPrevious ? undefined : combat.start}>
      <Swords aria-hidden />Zacznij walkę
    </Button>
  );

  return (
    <section aria-label="Historia akcji" className="contents">
      <div className="@container min-w-0">
        <div className={combat.inCombat
          ? "flex flex-wrap items-center justify-between gap-1"
          : "grid grid-cols-1 items-center gap-x-3 gap-y-1.5 @min-[32rem]:grid-cols-[1fr_auto] @min-[45rem]:grid-cols-[1fr_auto_1fr]"}>
          {children}
          {!combat.inCombat && (
            <div className="order-last justify-self-center @min-[32rem]:col-span-full @min-[45rem]:order-none @min-[45rem]:col-span-1">
              {hasPrevious ? <ConfirmFightChange onConfirm={combat.start}>{start}</ConfirmFightChange> : start}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-x-1 empty:hidden @min-[32rem]:justify-end">
            {passives}
            {combat.inCombat ? (
              <Button type="button" variant="ghost" size="sm" className="min-h-10 px-2 text-muted-foreground" onClick={combat.finish}>Zakończ walkę</Button>
            ) : hasPrevious && <RoundHistory entries={combat.entries} archived />}
          </div>
        </div>
      </div>
      {combat.inCombat && (
        <div className="@container sticky top-0 z-20 min-w-0 rounded-xl border bg-card p-2 shadow-sm [@media(max-height:400px)]:static">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 @min-[36rem]:grid-cols-[minmax(0,1fr)_auto_auto]">
            <div className="min-w-0 pl-1" aria-live="polite">
              <div className="text-sm font-semibold tabular-nums">Runda {combat.round}</div>
              <p className="text-xs text-muted-foreground">{combat.turnEnded ? "Po turze · reakcje" : "Twoja tura"}</p>
            </div>
            <div className="flex items-center">
              <Button type="button" size="icon" className="size-11" variant="ghost" aria-label="Cofnij" title="Cofnij ostatni wpis" onClick={combat.undo} disabled={!combat.canUndo}>
                <Undo2 aria-hidden />
              </Button>
              <ConfirmFightChange reset onConfirm={combat.reset}>
                <Button type="button" size="icon" className="size-11 text-muted-foreground" variant="ghost" aria-label="Reset walki" title="Reset walki">
                  <RotateCcw aria-hidden />
                </Button>
              </ConfirmFightChange>
              <RoundHistory entries={combat.entries} />
            </div>
            <div className="col-span-full grid grid-cols-2 gap-3.5 @min-[36rem]:col-span-1 @min-[36rem]:flex">
              <Button type="button" className="h-auto min-h-11 min-w-0 px-1 text-[13px] whitespace-normal @min-[24rem]:px-3 @min-[24rem]:text-sm" variant="outline" onClick={combat.endTurn} disabled={combat.turnEnded}>
                Zakończ turę
              </Button>
              <Button type="button" className="h-auto min-h-11 min-w-0 px-1 text-[13px] whitespace-normal @min-[24rem]:px-3 @min-[24rem]:text-sm" onClick={combat.next}>
                Następna runda<ChevronRight className="hidden @min-[24rem]:block" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      )}
      {combat.inCombat && <LatestEvent entries={combat.entries} />}
    </section>
  );
}
