import { describe, expect, it } from "vitest";
import { buildSummary, calculateToolRemainingUses, calculateToolRequirement, calculateTotalProcessSeconds, formatDuration, formatStacks, recipeTreeIdentity } from "./RecipeFlowCanvas";

describe("recipe process formatting", () => {
  it("formats material quantities as stacks and loose items", () => {
    expect(formatStacks(66)).toBe("1 stack + 2");
    expect(formatStacks(128)).toBe("2 stacks");
    expect(formatStacks(12)).toBe("12 loose");
  });

  it("uses seconds, minutes, or hours for process durations", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(125)).toBe("2m 5s");
    expect(formatDuration(7384)).toBe("2h 3m 4s");
  });

  it("sums recipe times and treats instantaneous steps as zero", () => {
    expect(calculateTotalProcessSeconds([
      { processorTimes: [{ seconds: 12 }] },
      { processorTimes: [] },
      { processorTimes: [{ seconds: 3 }, { seconds: 8 }] },
    ])).toBe(15);
  });

  it("calculates reusable tools from total crafting uses", () => {
    expect(calculateToolRequirement(511, 512)).toBe(1);
    expect(calculateToolRequirement(512, 512)).toBe(1);
    expect(calculateToolRequirement(513, 512)).toBe(2);
    expect(calculateToolRemainingUses(500, 512)).toBe(12);
    expect(calculateToolRemainingUses(513, 512)).toBe(511);
    expect(calculateToolRequirement(10_000, 0)).toBe(1);
    expect(calculateToolRequirement(10_000, -1)).toBe(1);
    expect(calculateToolRemainingUses(10_000, 0)).toBe(Number.POSITIVE_INFINITY);
  });

  it("tracks recipe cycles by family and variant", () => {
    const item = { id: 1, name: "Oak Button", modName: "Minecraft", itemIdentifier: "minecraft:oak_button",
      category: "item", color: null, minecraftVersion: "1.20.1", sourceType: "vanilla" as const, sourceId: null,
      itemFamily: "wooden_buttons", variantName: "oak" };
    expect(recipeTreeIdentity(item)).toBe("family:wooden_buttons:oak");
    expect(recipeTreeIdentity({ ...item, id: 2 })).toBe("family:wooden_buttons:oak");
    expect(recipeTreeIdentity({ ...item, id: 3, variantName: "spruce" })).toBe("family:wooden_buttons:spruce");
  });

  it("treats a stopped intermediate recipe as a raw material", () => {
    const iron = { id: 1, name: "Iron Ingot", modName: null, itemIdentifier: "minecraft:iron_ingot", category: "item" as const, color: null, minecraftVersion: null, sourceType: "manual" as const, sourceId: null };
    const plate = { ...iron, id: 2, name: "Iron Plate", itemIdentifier: "minecraft:iron_plate" };
    const coal = { ...iron, id: 3, name: "Coal", itemIdentifier: "minecraft:coal" };
    const recipes = [
      { id: 10, projectId: 1, output: plate, outputQuantity: 1, ingredients: [{ id: 20, item: iron, quantity: 2 }], additionalOutputs: [], processors: [] },
      { id: 11, projectId: 1, output: iron, outputQuantity: 1, ingredients: [{ id: 21, item: coal, quantity: 1 }], additionalOutputs: [], processors: [] },
    ];

    expect(buildSummary(plate, 1, recipes).cost).toEqual([{ item: coal, quantity: 2 }]);
    expect(buildSummary(plate, 1, recipes, new Set([iron.id])).cost).toEqual([{ item: iron, quantity: 2 }]);
  });
});
