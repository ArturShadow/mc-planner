import { describe, expect, it } from "vitest";
import { contrastColor } from "./contrast-color";

describe("contrastColor", () => {
  it("uses light text on dark backgrounds", () => {
    expect(contrastColor("#050807")).toBe("#f7faf7");
    expect(contrastColor("#123")).toBe("#f7faf7");
  });

  it("uses dark text on light backgrounds", () => {
    expect(contrastColor("#ffffff")).toBe("#101511");
    expect(contrastColor("#8fd694")).toBe("#101511");
  });

  it("falls back safely for missing or invalid colors", () => {
    expect(contrastColor(null)).toBe("#f7faf7");
    expect(contrastColor("invalid")).toBe("#f7faf7");
  });
});
