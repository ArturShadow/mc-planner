import type { CatalogItemModel } from "../models/catalog.model";

export function normalizeFamilyName(value: string): string {
  return normalizeFamilyInput(value).replace(/-+$/gu, "");
}

export function normalizeFamilyInput(value: string): string {
  return value.replace(/([a-z\d])([A-Z])/gu, "$1-$2").toLocaleLowerCase()
    .replace(/[^a-z\d]+/gu, "-").replace(/^-+/gu, "");
}

export function familyDisplayName(family: string): string {
  return normalizeFamilyName(family).split("-").filter(Boolean)
    .map((word) => `${word.charAt(0).toLocaleUpperCase()}${word.slice(1)}`).join(" ");
}

export function catalogDisplayName(item: CatalogItemModel): string {
  if (!item.itemFamily || !item.variantName) return titleCaseDisplayName(item.name);
  return `${titleCaseDisplayName(item.variantName)} ${familyDisplayName(item.itemFamily)}`;
}

export function titleCaseDisplayName(value: string): string {
  return value.trim().split(/[\s_-]+/u).filter(Boolean)
    .map((word) => `${word.charAt(0).toLocaleUpperCase()}${word.slice(1).toLocaleLowerCase()}`).join(" ");
}
