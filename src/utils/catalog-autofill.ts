import type { CatalogItemModel } from "../models/catalog.model";
import { normalizeFamilyName, titleCaseDisplayName } from "./catalog-display";

export interface ToolNameFields { itemFamily: string; variantName: string }

export function itemIdFromName(value: string): string {
  return value.trimStart().toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/gu, "");
}

export function normalizeItemIdInput(value: string): string {
  return value.toLocaleLowerCase().replace(/\s+/gu, "_")
    .replace(/[^\p{L}\p{N}_-]/gu, "").replace(/_+/gu, "_");
}

export function nameFromItemId(value: string): string {
  return titleCaseDisplayName(value.replace(/^.*:/u, ""));
}

export function inferToolNameFields(name: string, catalog: CatalogItemModel[]): ToolNameFields | null {
  const words = itemIdFromName(name).split("_").filter(Boolean);
  if (words.length < 2) return null;
  const materials = toolMaterials(catalog).sort((left, right) => right.split("_").length - left.split("_").length);
  const material = materials.find((candidate) => {
    const parts = candidate.split("_");
    return parts.every((part, index) => words[index] === part);
  });
  if (!material) return null;
  const familyWords = words.slice(material.split("_").length);
  if (!familyWords.length) return null;
  return { itemFamily: normalizeFamilyName(familyWords.join(" ")), variantName: material };
}

function toolMaterials(catalog: CatalogItemModel[]): string[] {
  const values = new Set<string>();
  for (const item of catalog) {
    if (/^ingots?$/iu.test(item.itemFamily || "") && item.variantName) values.add(item.variantName.split(":")[0]);
    if (/_ingot$/u.test(item.itemIdentifier || "")) values.add((item.itemIdentifier || "").split(":").pop()!.replace(/_ingot$/u, ""));
    if (/\singot$/iu.test(item.name)) values.add(item.name.replace(/\singot$/iu, "").toLocaleLowerCase().replace(/\s+/gu, "_"));
  }
  return [...values];
}
