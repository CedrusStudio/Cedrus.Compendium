import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Mode } from "@/domain/characters/combat/Mode";

import ModeEffectsInfo from "@/application/compendium/ModeEffectsInfo";

const mode = (overrides: Partial<Mode>): Mode => ({
  id: "1",
  name: "Postawa Defensywna",
  grade: 1,
  description: "",
  price: 0,
  tags: [],
  ...overrides,
} as Mode);

describe("ModeEffectsInfo", () => {
  it("mówi wprost, że tryb czeka na zmapowanie", () => {
    render(<ModeEffectsInfo slot="stance" mode={mode({})} />);

    expect(screen.getByText("do zmapowania")).toBeTruthy();
  });

  it("pokazuje liczbę efektów i opis, gdy tryb jest zmapowany", () => {
    render(<ModeEffectsInfo slot="stance" mode={mode({ effects: [{ type: "stat", mode: "self", duration: 1, protection: 2 }] })} />);

    expect(screen.getByText(/Efekty w Lab · 1/)).toBeTruthy();
    expect(screen.getByText(/\+2 na 1 rundę/)).toBeInTheDocument();
    expect(screen.queryByText(/Standardowa|Postawa Defensywna/)).not.toBeInTheDocument();
  });

  it("niesymulowalny tryb wygrywa z liczbą efektów i pokazuje powód", () => {
    render(<ModeEffectsInfo slot="stance" mode={mode({ simulatable: false, unsupportedReason: "zależy od decyzji MG" })} />);

    expect(screen.getByText("Poza symulacją")).toBeTruthy();
    expect(screen.getByText("zależy od decyzji MG")).toBeTruthy();
  });
});
