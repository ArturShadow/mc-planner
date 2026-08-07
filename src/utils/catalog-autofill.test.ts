import { describe, expect, it } from "vitest";
import { inferToolNameFields, itemIdFromName, nameFromItemId, normalizeItemIdInput } from "./catalog-autofill";

const iron = { id: 1, name: "Iron Ingot", itemIdentifier: "minecraft:iron_ingot", category: "item", itemFamily: "ingot", variantName: "iron", modName: null, color: null, minecraftVersion: null, sourceType: "manual" as const, sourceId: null };

describe("catalog autofill", () => {
  it("builds a normalized item id from a display name", () => expect(itemIdFromName("Iron File")).toBe("iron_file"));
  it("normalizes spaces while an item id is typed", () => expect(normalizeItemIdInput("Iron  File")).toBe("iron_file"));
  it("builds a display name from an item id", () => expect(nameFromItemId("iron_file")).toBe("Iron File"));
  it("detects a tool material and family", () => expect(inferToolNameFields("Iron File", [iron])).toEqual({ itemFamily: "file", variantName: "iron" }));
});
