import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const [dataRoot, outputPath] = process.argv.slice(2);
if (!dataRoot || !outputPath) {
  throw new Error("Usage: node tools/generate-vanilla-families.mjs <data-json> <output.sql>");
}

const minecraftVersion = "1.20.1";
const recipesDirectory = path.join(dataRoot, "data", "minecraft", "recipes");
const itemTagsDirectory = path.join(dataRoot, "data", "minecraft", "tags", "items");

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replaceAll("'", "''")}'`;
}

function resultIdentifier(recipe) {
  if (typeof recipe.result === "string") return recipe.result;
  return recipe.result?.item ?? null;
}

function variantName(identifier, group) {
  const name = identifier.slice(identifier.indexOf(":") + 1);
  const removable = group
    .replace(/^wooden_/u, "")
    .replace(/^dyed_/u, "")
    .replace(/^stained_/u, "");
  const suffixes = [...new Set([group, removable, group.replace(/^wooden_/u, "")])]
    .sort((left, right) => right.length - left.length);
  for (const suffix of suffixes) {
    if (name.endsWith(`_${suffix}`)) return name.slice(0, -(suffix.length + 1));
  }
  return name;
}

const recipes = [];
for (const filename of (await readdir(recipesDirectory)).sort()) {
  if (!filename.endsWith(".json")) continue;
  const recipe = JSON.parse(await readFile(path.join(recipesDirectory, filename), "utf8"));
  const outputIdentifier = resultIdentifier(recipe);
  if (recipe.group && outputIdentifier) {
    recipes.push({ sourceKey: filename.slice(0, -5), group: recipe.group, outputIdentifier });
  }
}

const outputsByGroup = new Map();
for (const recipe of recipes) {
  const outputs = outputsByGroup.get(recipe.group) ?? new Set();
  outputs.add(recipe.outputIdentifier);
  outputsByGroup.set(recipe.group, outputs);
}
const familyRows = recipes
  .filter((recipe) => (outputsByGroup.get(recipe.group)?.size ?? 0) > 1)
  .filter((recipe, index, rows) => rows.findIndex((candidate) => candidate.outputIdentifier === recipe.outputIdentifier) === index)
  .map((recipe) => ({
    ...recipe,
    variant: variantName(recipe.outputIdentifier, recipe.group),
  }));

const tagRows = [];
const seenTagMembers = new Set();
for (const filename of (await readdir(itemTagsDirectory)).sort()) {
  if (!filename.endsWith(".json")) continue;
  const tag = JSON.parse(await readFile(path.join(itemTagsDirectory, filename), "utf8"));
  const tagIdentifier = `minecraft:${filename.slice(0, -5).replaceAll("\\", "/")}`;
  for (const entry of tag.values ?? []) {
    const identifier = typeof entry === "string" ? entry : entry.id;
    const key = `${tagIdentifier}\0${identifier}`;
    if (identifier && !seenTagMembers.has(key)) {
      seenTagMembers.add(key);
      tagRows.push({ tagIdentifier, memberIdentifier: identifier });
    }
  }
}

const directMembersByTag = new Map();
for (const row of tagRows) {
  if (row.memberIdentifier.startsWith("#")) continue;
  const members = directMembersByTag.get(row.tagIdentifier) ?? new Set();
  members.add(row.memberIdentifier);
  directMembersByTag.set(row.tagIdentifier, members);
}
const familyTagByGroup = new Map();
for (const [group, outputs] of outputsByGroup) {
  if (outputs.size < 2) continue;
  const candidates = [...directMembersByTag]
    .filter(([, members]) => [...outputs].every((identifier) => members.has(identifier)))
    .sort((left, right) => left[1].size - right[1].size || left[0].localeCompare(right[0]));
  familyTagByGroup.set(group, candidates[0]?.[0].replace(/^minecraft:/u, "") ?? group);
}
for (const row of familyRows) row.family = familyTagByGroup.get(row.group) ?? row.group;

const lines = [
  "-- Generated from misode/mcmeta tag 1.20.1-data-json.",
  "-- Adds recipe groups, Minecraft item tags, and variant-aware catalog families.",
  "ALTER TABLE vanilla_recipe_templates ADD COLUMN recipe_group TEXT;",
  "ALTER TABLE recipes ADD COLUMN recipe_group TEXT;",
  "",
  "CREATE TABLE vanilla_item_tags (",
  "    minecraft_version TEXT NOT NULL,",
  "    tag_identifier TEXT NOT NULL,",
  "    member_identifier TEXT NOT NULL,",
  "    PRIMARY KEY (minecraft_version, tag_identifier, member_identifier)",
  ");",
  "CREATE INDEX idx_vanilla_item_tags_member ON vanilla_item_tags(minecraft_version, member_identifier);",
  "",
];

for (let offset = 0; offset < tagRows.length; offset += 200) {
  lines.push(
    "INSERT INTO vanilla_item_tags (minecraft_version, tag_identifier, member_identifier) VALUES",
    `    ${tagRows.slice(offset, offset + 200).map((row) =>
      `(${sql(minecraftVersion)}, ${sql(row.tagIdentifier)}, ${sql(row.memberIdentifier)})`).join(",\n    ")};`,
    "",
  );
}

for (let offset = 0; offset < recipes.length; offset += 200) {
  lines.push(
    "WITH recipe_groups(source_key, recipe_group) AS (VALUES",
    `    ${recipes.slice(offset, offset + 200).map((recipe) =>
      `(${sql(recipe.sourceKey)}, ${sql(recipe.group)})`).join(",\n    ")}`,
    ")",
    "UPDATE vanilla_recipe_templates",
    "SET recipe_group = (SELECT recipe_group FROM recipe_groups WHERE recipe_groups.source_key = vanilla_recipe_templates.source_key)",
    `WHERE minecraft_version = ${sql(minecraftVersion)}`,
    "  AND source_key IN (SELECT source_key FROM recipe_groups);",
    "",
  );
}

lines.push(
  "UPDATE recipes",
  "SET recipe_group = (",
  "    SELECT template.recipe_group",
  "    FROM vanilla_recipe_templates template",
  "    WHERE recipes.source_key = 'vanilla:' || template.minecraft_version || ':' || template.source_key",
  ")",
  "WHERE source_type = 'vanilla';",
  "",
);

for (let offset = 0; offset < familyRows.length; offset += 200) {
  lines.push(
    "WITH families(item_identifier, item_family, variant_name) AS (VALUES",
    `    ${familyRows.slice(offset, offset + 200).map((row) =>
      `(${sql(row.outputIdentifier)}, ${sql(row.family)}, ${sql(row.variant)})`).join(",\n    ")}`,
    ")",
    "UPDATE item_catalog",
    "SET item_family = (SELECT item_family FROM families WHERE families.item_identifier = item_catalog.item_identifier),",
    "    variant_name = (SELECT variant_name FROM families WHERE families.item_identifier = item_catalog.item_identifier)",
    "WHERE item_identifier IN (SELECT item_identifier FROM families);",
    "",
  );
}

await writeFile(outputPath, `${lines.join("\n")}\n`);
console.log(`Generated ${recipes.length} grouped recipes, ${familyRows.length} family variants, and ${tagRows.length} tag members.`);
