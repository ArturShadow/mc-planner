import { describe, expect, it } from "vitest";
import { catalogDisplayName, familyDisplayName, normalizeFamilyInput, normalizeFamilyName } from "./catalog-display";

describe("catalog family display", () => {
  it("normalizes multi-word families to kebab case", () => {
    expect(normalizeFamilyName("Casting Mold")).toBe("casting-mold");
    expect(normalizeFamilyName("casting_mold")).toBe("casting-mold");
    expect(normalizeFamilyInput("Casting ")).toBe("casting-");
  });

  it("combines variants with families in English order", () => {
    expect(familyDisplayName("casting-mold")).toBe("Casting Mold");
    expect(catalogDisplayName({ name: "Plate", itemFamily: "plate", variantName: "steel" } as never)).toBe("Steel Plate");
    expect(catalogDisplayName({ name: "Mold", itemFamily: "casting-mold", variantName: "plate" } as never)).toBe("Plate Casting Mold");
    expect(catalogDisplayName({ name: "sTeEl pLaTe" } as never)).toBe("Steel Plate");
  });
});
