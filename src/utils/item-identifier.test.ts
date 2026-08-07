import { describe, expect, it } from "vitest";
import { composeItemIdentifier, splitItemIdentifier } from "./item-identifier";

describe("item identifiers", () => {
  it("splits on the first namespace separator", () => {
    expect(splitItemIdentifier("minecraft:oak_log")).toEqual({ namespace: "minecraft", name: "oak_log" });
  });

  it("composes the database identifier from frontend fields", () => {
    expect(composeItemIdentifier(" gregtech ", " macerator ")).toBe("gregtech:macerator");
    expect(composeItemIdentifier("", "")).toBeNull();
  });

  it("rejects incomplete identifiers", () => {
    expect(() => composeItemIdentifier("minecraft", "")).toThrow("provided together");
    expect(() => composeItemIdentifier("", "iron_ingot")).toThrow("provided together");
  });
});
