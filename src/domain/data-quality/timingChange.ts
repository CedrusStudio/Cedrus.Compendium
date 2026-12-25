import { wristGrabDescription } from "@/domain/characters/combat/m6EditorialWording";
import { shadowSpikesTest, shadowSpikesUnsupportedReason } from "./shadowSpikesReview";

/** Only these two owner-confirmed rank I corrections may modify action context. */
export const timingCorrections = [
  {
    grade: 1, castTime: "Nadnatychmiastowa",
    name: "Błyskawiczny Chwyt Za Nadgarstki",
    original: "b0fb727f3078d677d971666be8c1bd41c44266e3ce69c0754e6edc24d49368eb",
    qualified: "cac851535fd6621963580a30598bf4ac3261f3b54450210c961ccb865d862aed",
    description: wristGrabDescription,
  },
  {
    grade: 1, castTime: "Nadnatychmiastowa",
    name: "Błyskawiczna Dźwignia",
    original: "25e82ee243fe75f49eb0ee543b844b324022e563ac6303a3f36b513496acb672",
    qualified: "12f9df037989e6ab8602e90780b6ff0b39f00e44a301323669e50c554832f8e8",
    description: "Po wygranym o co najmniej 4 punkty teście Fechtunku lub Fortelu wykonaj test Walki Wręcz z karą −4 przeciw Refleksowi, Sile lub Walce Wręcz. Wygrana wytrąca broń przeciwnika.",
  },
] as const;

const previousAreaReason = "Reguła zależy od położenia albo obszaru. Pojedynek nie ustala relacji przestrzennych potrzebnych do tego manewru.";

/** These three manual ranks also require the exact withdrawal of any legacy effect. */
export const fullRoundCorrections = [
  {
    name: "Masowe Cieniste Szpile", grade: 1, castTime: "Pełnorundowa",
    original: "1d2573271289fe285f75d97a6bef9e0adf22c0e79ca871a54202be232c45b035",
    qualified: "a5ed33c575b1c0966790e35815017b5d539fc27ce47d89cfbdfd34b5e0238d16",
    description: "Atak dystansowy +3, 4 cele, zasięg 13 kroków. " + shadowSpikesTest("Każdy trafiony cel", 7),
    unsupportedReason: shadowSpikesUnsupportedReason,
    previous: {
      description: "Atak dystansowy +3, 4 cele w zasięgu 13 kroków. Udany powoduje test wytrwałości o ST = 7+stacki. Udany powoduje obniżenie siły o 1.",
      unsupportedReason: previousAreaReason,
    },
  },
  {
    name: "Masowe Cieniste Szpile", grade: 2, castTime: "Pełnorundowa",
    original: "7c9e72bd16c10241fd784042426f234c2486b47012e85bcae25015ab76a14354",
    qualified: "dafc6a6fa2fb031c543bcf0948a3a8b4cd96ca18e5e43053f322014132cc00c6",
    description: "Atak dystansowy +4, 5 celów, zasięg 15 kroków. " + shadowSpikesTest("Każdy trafiony cel", 8),
    unsupportedReason: shadowSpikesUnsupportedReason,
    previous: {
      description: "Atak dystansowy +4, 5 celów w zasięgu 15 kroków. Udany powoduje test wytrwałości o ST = 8+stacki. Udany powoduje obniżenie siły o 1.",
      unsupportedReason: previousAreaReason,
    },
  },
  {
    name: "Szpon Cienia", grade: 2, castTime: "Pełnorundowa",
    original: "eea4785d1d3b11feaffcbecacee1e45b5134d0d644304aeb220ec9eaef32b8ac",
    qualified: "0748827692816a925ab2a491e7ecfc14be0ecc3094f9bb9f3ee004d16bde1436",
    description: "Atak dystansowy +5 w zasięgu 15 kroków. Trafienie zadaje 2k20w blokowalnych obrażeń.",
    unsupportedReason: "Pojedynek nie uwzględnia zasięgu i testu tego ataku dystansowego.",
  },
] as const;

export function isTimingPatch(
  collection: string, beforeHash: string, patch: Record<string, unknown>, scope: "current" | "archive" = "current",
): boolean
{
  if (collection !== "Maneuver") return false;
  const count = Object.keys(patch).length;
  return [...timingCorrections, ...fullRoundCorrections].some(item =>
  {
    if ((beforeHash !== item.original && beforeHash !== item.qualified) || patch.castTime !== item.castTime) return false;
    if (!("unsupportedReason" in item)) return count === 2 && patch.description === item.description;
    if (count !== 5 || patch.simulatable !== false || !Array.isArray(patch.effects) || patch.effects.length !== 0) return false;

    // Historical receipts still require their matching description and reason.
    return (patch.description === item.description && patch.unsupportedReason === item.unsupportedReason) ||
      (scope === "archive" && "previous" in item && patch.description === item.previous.description &&
        patch.unsupportedReason === item.previous.unsupportedReason);
  });
}
