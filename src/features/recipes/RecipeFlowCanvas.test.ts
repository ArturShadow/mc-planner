import { describe, expect, it } from "vitest";
import { calculateToolRemainingUses, calculateToolRequirement, formatDuration, formatStacks } from "./RecipeFlowCanvas";

describe("recipe process formatting", () => {
  it("formats material quantities as stacks and loose items", () => {
    expect(formatStacks(66)).toBe("1 stack + 2");
    expect(formatStacks(128)).toBe("2 stacks");
    expect(formatStacks(12)).toBe("12 loose");
  });

  it("uses seconds, minutes, or hours for process durations", () => {
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(125)).toBe("2m 5s");
    expect(formatDuration(7384)).toBe("2h 3m 4s");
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
});
