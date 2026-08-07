export const COMMON_RECIPE_TYPES = [
  "minecraft:crafting",
  "minecraft:smelting",
  "minecraft:blasting",
  "minecraft:smoking",
  "minecraft:campfire_cooking",
  "minecraft:stonecutting",
  "minecraft:smithing",
] as const;

export function recipeTypeLabel(recipeType?: string): string {
  const value = recipeType || "minecraft:crafting";
  const name = value.includes(":") ? value.slice(value.indexOf(":") + 1) : value;
  return name.replace(/[_-]+/gu, " ").replace(/\b\w/gu, (letter) => letter.toUpperCase());
}
