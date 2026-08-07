import { describe, expect, it } from "vitest";
import type { CatalogItemModel } from "../../models/catalog.model";
import { ingotMaterialOptions } from "./ToolMaterialInput";

const base: CatalogItemModel = {
  id: 1, name: "Iron Ingot", modName: "Minecraft", itemIdentifier: "minecraft:iron_ingot",
  category: "item", color: null, minecraftVersion: "1.20.1", sourceType: "vanilla", sourceId: null,
};

describe("tool material options", () => {
  it("uses available ingots as canonical tool materials", () => {
    expect(ingotMaterialOptions([
      base,
      { ...base, id: 2, name: "Copper Ingot", itemIdentifier: "gtceu:copper_ingot", variantName: "copper" },
      { ...base, id: 3, name: "Copper Plate", itemIdentifier: "gtceu:copper_plate" },
    ])).toEqual([
      { material: "copper", label: "Copper Ingot" },
      { material: "iron", label: "Iron Ingot" },
    ]);
  });
});
