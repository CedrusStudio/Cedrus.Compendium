import { useState } from "react";
import { snapshotAbilities } from "@/domain/combat-lab/analysis/abilityEvidence";
import { abilityLabel } from "../report/abilityLabels";
import { membershipKinds, type DuelMembership, type MembershipKind } from "@/domain/characters/characterMembership";
import {
  selectDefaultDefense, selectDefaultOffense, type CombatantSnapshot, type SnapshotMode,
} from "@/domain/combat-lab/engine/CombatantSnapshot";
import { ruleNotes } from "@/domain/combat-lab/engine/ruleCoverage";
import { CoverageList } from "../report/RuleCoverage";
import { CombatantDeclarations, ProfileReviewNotes } from "./CombatantProfilePanel";
import type { CombatantProfileReview } from "./combatantProfileReview";

const labels: Record<MembershipKind, string> = {
  maneuvers: "Manewry", perks: "Atuty", stances: "Postawy", states: "Stany",
};

export function DuelMembershipSummary({ membership }: { membership?: DuelMembership })
{
  return (
    <div className="space-y-1">
      <h5 className="font-medium">Przypisania na karcie</h5>
      {!membership ? (
        <p className="text-muted-foreground">Brak danych o powiązaniach na karcie.</p>
      ) : (
        <dl className="space-y-1">
          {membershipKinds.map(kind => {
            const counts = membership[kind];
            return (
              <div key={kind} className="flex flex-wrap gap-x-1">
                <dt className="font-medium">{labels[kind]}</dt>
                <dd className="min-w-0">
                  {counts ? (
                    <>
                      <span className="text-muted-foreground">rozpoznane {counts.resolved}</span>
                      {counts.unresolved > 0 && <span> · nierozpoznane {counts.unresolved}</span>}
                      {counts.duplicates > 0 && <span> · powtórzone odwołania {counts.duplicates}</span>}
                      {counts.directWithoutReverse > 0 && <span> · brak powiązania zwrotnego {counts.directWithoutReverse}</span>}
                      {counts.outsideDirect > 0 && <span> · poza przypisaniami karty {counts.outsideDirect}</span>}
                      {counts.reverseChecked < counts.resolved && (
                        <span className="text-muted-foreground"> · sprawdzone powiązania zwrotne {counts.reverseChecked}/{counts.resolved}</span>
                      )}
                    </>
                  ) : <span className="text-muted-foreground">brak danych o powiązaniach</span>}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

function modeLabel(mode: SnapshotMode)
{
  const variant = mode.warlordChoice === "attack" ? ", atak" : mode.warlordChoice === "defense" ? ", obrona" : "";
  return `${mode.name} · ranga ${mode.baseGrade}${variant}`;
}

export function CombatantPreflight({ snapshot, opponent, membership, profileReview, pendingPerfectionVariant }: {
  snapshot: CombatantSnapshot;
  opponent?: CombatantSnapshot;
  membership?: DuelMembership;
  profileReview?: CombatantProfileReview;
  pendingPerfectionVariant?: boolean;
})
{
  const [showRules, setShowRules] = useState(false);
  const [showAbilities, setShowAbilities] = useState(false);
  const abilities = snapshotAbilities(snapshot).filter(row => row.kind === "maneuver" || row.kind === "perk");
  const notes = ruleNotes(snapshot, opponent);
  const omissions = notes.filter(note => note.support === "manual").length;
  const partial = notes.filter(note => note.support === "partial").length;
  const offense = selectDefaultOffense(snapshot);
  const defense = selectDefaultDefense(snapshot);

  return (
    <section aria-label={`Przed walką · ${snapshot.name}`}
      className="min-w-0 space-y-3 rounded-md border p-3 text-xs [overflow-wrap:anywhere]">
      <h4 className="text-sm font-semibold">Przed walką</h4>
      <DuelMembershipSummary membership={membership} />
      <div className="space-y-1">
        <h5 className="font-medium">Wybrane do tej walki</h5>
        {opponent && <CombatantDeclarations snapshot={snapshot} />}
        <dl className="grid gap-x-3 gap-y-1 min-[400px]:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Ofensywa</dt><dd>{offense ? offense.name || "Profil bez nazwy" : "Brak"}</dd>
          <dt className="text-muted-foreground">Obrona</dt><dd>{defense ? defense.name || "Profil bez nazwy" : "Brak"}</dd>
          <dt className="text-muted-foreground">Postawa na start</dt><dd>{snapshot.stance ? modeLabel(snapshot.stance) : "Brak"}</dd>
          {snapshot.perfectionStance && <>
            <dt className="text-muted-foreground">Postawa przy Perfekcji</dt><dd>{modeLabel(snapshot.perfectionStance)}</dd>
          </>}
          {pendingPerfectionVariant && <>
            <dt className="text-muted-foreground">Postawa przy Perfekcji</dt><dd>Wybierz wariant Postawy Wojmistrza.</dd>
          </>}
          <dt className="text-muted-foreground">Stan na start</dt><dd>{snapshot.state ? modeLabel(snapshot.state) : "Brak"}</dd>
          <dt className="text-muted-foreground">Repertuar</dt><dd>{snapshot.stanceOptions?.map(modeLabel).join(", ") || "Brak"}</dd>
        </dl>
      </div>
      {profileReview && <ProfileReviewNotes review={profileReview} />}
      <div>
        <button type="button" className="min-h-8 text-left font-medium underline underline-offset-2"
          aria-expanded={showAbilities} onClick={() => setShowAbilities(!showAbilities)}>
          Manewry i atuty widoczne w profilu · {abilities.length}
        </button>
        {showAbilities && <>
          <p>Ta lista obejmuje też wpisy do ręcznej oceny. Niektóre premie mogą być już wliczone w statystyki.</p>
          <ul className="mt-1 list-inside list-disc">
            {abilities.map((row, i) => <li key={i}>{abilityLabel(row)}</li>)}
          </ul>
        </>}
      </div>
      {notes.length > 0 ? (
        <div className="space-y-2">
          <button type="button" className="min-h-8 text-left font-medium underline underline-offset-2"
            aria-expanded={showRules} onClick={() => setShowRules(!showRules)}>
            Zakres reguł · pominięte {omissions} · częściowe {partial}
          </button>
          {showRules && <CoverageList notes={notes} title="Reguły wybranego profilu" />}
        </div>
      ) : (
        <p className="text-muted-foreground">Lab nie zgłosił pominięć reguł dla tego profilu.</p>
      )}
    </section>
  );
}
