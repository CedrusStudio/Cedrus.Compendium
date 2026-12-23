import { TACTICAL_POLICY_NAMES } from "@/domain/combat-lab/engine/ai/policyNames";
import type { SavedPolicy } from "@/domain/combat-lab/persistence/SavedSimulation";
import { pluginPolicies } from "@/domain/combat-lab/plugins/registry";

type PolicyOption = { name: string; label: string; description?: string };

const legacyLabels = {
  value: "Wartościująca (buffy/kontrola/leczenie)",
  greedyDamage: "Zachłanna (max obrażenia)",
  basicAttack: "Podstawowy atak",
};

const tacticalProfiles: Record<typeof TACTICAL_POLICY_NAMES[number], { label: string; description: string }> = {
  aggressive: { label: "Agresywna", description: "Priorytet dla obrażeń i szybkiego pokonania przeciwnika." },
  tacticalDefense: { label: "Defensywna", description: "Priorytet dla przeżycia, zwłaszcza przy dużym zagrożeniu lub niskim PŻ." },
  balanced: { label: "Zrównoważona", description: "Waży obrażenia, ochronę i koszt reakcji w bieżącej sytuacji." },
  control: { label: "Kontrola przeciwnika", description: "Priorytet dla ograniczenia działań przeciwnika i ochrony własnej tury." },
  conserve: { label: "Oszczędzanie reakcji", description: "Przy słabej groźbie chętniej zachowuje reakcję na później." },
};

const scriptedOption = { name: "scripted", label: "Skryptowana (sekwencja manewrów)" };

export function policyOptions(allowScriptedAndPlugins = false): PolicyOption[]
{
  const profiles = TACTICAL_POLICY_NAMES.map(name => ({ name, ...tacticalProfiles[name] }));
  const legacy = Object.entries(legacyLabels).map(([name, label]) => ({ name, label }));
  const additional = allowScriptedAndPlugins ? [scriptedOption, ...pluginPolicies().map(({ name, label }) => ({ name, label }))] : [];
  return [...profiles, ...legacy, ...additional];
}

export function formatPolicy(policy: SavedPolicy | undefined): string
{
  if (!policy) return "Domyślna";
  const label = policyOptions(true).find(option => option.name === policy.name)?.label ?? policy.name;
  if (policy.name !== "scripted") return label;
  return policy.sequence?.length
    ? label + " · " + policy.sequence.join(" → ")
    : label + " · pusta sekwencja";
}
