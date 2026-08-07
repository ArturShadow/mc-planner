import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const [dataRoot, summaryRoot, outputPath] = process.argv.slice(2);
if (!dataRoot || !summaryRoot || !outputPath) {
  throw new Error("Usage: node tools/generate-vanilla-seed.mjs <data-json> <summary> <output.sql>");
}

const minecraftVersion = "1.20.1";
const recipesDirectory = path.join(dataRoot, "data", "minecraft", "recipes");
const itemTagsDirectory = path.join(dataRoot, "data", "minecraft", "tags", "items");
const registries = JSON.parse(await readFile(path.join(summaryRoot, "registries", "data.json"), "utf8"));
const itemIdentifiers = registries.item.map((identifier) => `minecraft:${identifier}`);
const blockIdentifiers = new Set(registries.block.map((identifier) => `minecraft:${identifier}`));
const functionalBlocks = new Set([
  "minecraft:blast_furnace",
  "minecraft:brewing_stand",
  "minecraft:campfire",
  "minecraft:cartography_table",
  "minecraft:crafting_table",
  "minecraft:furnace",
  "minecraft:grindstone",
  "minecraft:loom",
  "minecraft:smithing_table",
  "minecraft:smoker",
  "minecraft:stonecutter",
]);

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function displayName(identifier) {
  return identifier
    .slice(identifier.indexOf(":") + 1)
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const tagCache = new Map();
async function resolveTag(identifier, seen = new Set()) {
  if (tagCache.has(identifier)) return tagCache.get(identifier);
  if (seen.has(identifier)) return [];
  seen.add(identifier);
  const [namespace, name] = identifier.split(":");
  if (namespace !== "minecraft") return [];
  try {
    const tag = JSON.parse(await readFile(path.join(itemTagsDirectory, `${name}.json`), "utf8"));
    const resolved = [];
    for (const entry of tag.values ?? []) {
      const value = typeof entry === "string" ? entry : entry.id;
      if (!value) continue;
      if (value.startsWith("#")) resolved.push(...await resolveTag(value.slice(1), new Set(seen)));
      else resolved.push(value);
    }
    const unique = [...new Set(resolved)];
    tagCache.set(identifier, unique);
    return unique;
  } catch {
    return [];
  }
}

async function representativeIngredient(ingredient) {
  const choices = Array.isArray(ingredient) ? ingredient : [ingredient];
  for (const choice of choices) {
    if (choice?.item) return choice.item;
    if (choice?.tag) {
      const resolved = await resolveTag(choice.tag);
      if (resolved[0]) return resolved[0];
    }
  }
  return null;
}

function resultOf(recipe) {
  if (typeof recipe.result === "string") return { identifier: recipe.result, quantity: recipe.count ?? 1 };
  if (recipe.result?.item) return { identifier: recipe.result.item, quantity: recipe.result.count ?? 1 };
  return null;
}

async function normalizeRecipe(filename, recipe) {
  const result = resultOf(recipe);
  if (!result || !itemIdentifiers.includes(result.identifier)) return null;
  const quantities = new Map();
  const add = (identifier, quantity = 1) => {
    if (identifier) quantities.set(identifier, (quantities.get(identifier) ?? 0) + quantity);
  };

  let processor = null;
  let seconds = 0;
  if (recipe.type === "minecraft:crafting_shaped") {
    for (const row of recipe.pattern ?? []) {
      for (const symbol of row) {
        if (symbol !== " ") add(await representativeIngredient(recipe.key?.[symbol]));
      }
    }
  } else if (recipe.type === "minecraft:crafting_shapeless") {
    for (const ingredient of recipe.ingredients ?? []) add(await representativeIngredient(ingredient));
  } else if (["minecraft:smelting", "minecraft:blasting", "minecraft:smoking", "minecraft:campfire_cooking"].includes(recipe.type)) {
    add(await representativeIngredient(recipe.ingredient));
    processor = {
      "minecraft:smelting": "minecraft:furnace",
      "minecraft:blasting": "minecraft:blast_furnace",
      "minecraft:smoking": "minecraft:smoker",
      "minecraft:campfire_cooking": "minecraft:campfire",
    }[recipe.type];
    seconds = (recipe.cookingtime ?? 0) / 20;
  } else if (recipe.type === "minecraft:stonecutting") {
    add(await representativeIngredient(recipe.ingredient));
    processor = "minecraft:stonecutter";
  } else {
    return null;
  }

  if (!quantities.size || [...quantities.keys()].some((identifier) => !itemIdentifiers.includes(identifier))) return null;
  return {
    sourceKey: filename.replace(/\.json$/, ""),
    recipeType: recipe.type,
    outputIdentifier: result.identifier,
    outputQuantity: result.quantity,
    processor,
    seconds,
    ingredients: [...quantities].map(([identifier, quantity]) => ({ identifier, quantity })),
  };
}

const normalizedRecipes = [];
for (const filename of (await readdir(recipesDirectory)).sort()) {
  if (!filename.endsWith(".json")) continue;
  const recipe = JSON.parse(await readFile(path.join(recipesDirectory, filename), "utf8"));
  const normalized = await normalizeRecipe(filename, recipe);
  if (normalized) normalizedRecipes.push(normalized);
}

const lines = [
  "-- Generated from misode/mcmeta tags 1.20.1-data-json and 1.20.1-summary.",
  "-- Do not edit manually; run tools/generate-vanilla-seed.mjs.",
  "DROP TABLE vanilla_recipe_template_ingredients;",
  "DROP TABLE vanilla_recipe_templates;",
  "DROP TABLE vanilla_process_recipe_templates;",
  "",
  "CREATE TABLE vanilla_recipe_templates (",
  "    id INTEGER PRIMARY KEY AUTOINCREMENT,",
  "    minecraft_version TEXT NOT NULL,",
  "    source_key TEXT NOT NULL,",
  "    recipe_type TEXT NOT NULL,",
  "    output_identifier TEXT NOT NULL,",
  "    output_quantity INTEGER NOT NULL DEFAULT 1 CHECK (output_quantity > 0),",
  "    processor_identifier TEXT,",
  "    production_time_seconds REAL NOT NULL DEFAULT 0 CHECK (production_time_seconds >= 0),",
  "    UNIQUE (minecraft_version, source_key)",
  ");",
  "CREATE INDEX idx_vanilla_recipe_templates_version ON vanilla_recipe_templates(minecraft_version);",
  "",
  "CREATE TABLE vanilla_recipe_template_ingredients (",
  "    id INTEGER PRIMARY KEY AUTOINCREMENT,",
  "    template_id INTEGER NOT NULL,",
  "    item_identifier TEXT NOT NULL,",
  "    quantity INTEGER NOT NULL CHECK (quantity > 0),",
  "    FOREIGN KEY (template_id) REFERENCES vanilla_recipe_templates(id) ON DELETE CASCADE,",
  "    UNIQUE (template_id, item_identifier)",
  ");",
  "",
  `UPDATE item_catalog SET minecraft_version = ${sql(minecraftVersion)} WHERE source_type = 'vanilla' AND minecraft_version IS NULL;`,
  "",
];

for (let offset = 0; offset < itemIdentifiers.length; offset += 200) {
  const values = itemIdentifiers.slice(offset, offset + 200).map((identifier) => {
    const category = functionalBlocks.has(identifier) ? "functional_block" : blockIdentifiers.has(identifier) ? "block" : "item";
    return `(${sql(displayName(identifier))}, 'Minecraft', ${sql(identifier)}, ${sql(category)}, '#777777', ${sql(minecraftVersion)}, 'vanilla')`;
  });
  lines.push(
    "INSERT OR IGNORE INTO item_catalog",
    "    (name, mod_name, item_identifier, category, color, minecraft_version, source_type)",
    `VALUES\n    ${values.join(",\n    ")};`,
    "",
  );
}

for (let offset = 0; offset < normalizedRecipes.length; offset += 200) {
  const values = normalizedRecipes.slice(offset, offset + 200).map((recipe) =>
    `(${sql(minecraftVersion)}, ${sql(recipe.sourceKey)}, ${sql(recipe.recipeType)}, ${sql(recipe.outputIdentifier)}, ${recipe.outputQuantity}, ${sql(recipe.processor)}, ${recipe.seconds})`,
  );
  lines.push(
    "INSERT INTO vanilla_recipe_templates",
    "    (minecraft_version, source_key, recipe_type, output_identifier, output_quantity, processor_identifier, production_time_seconds)",
    `VALUES\n    ${values.join(",\n    ")};`,
    "",
  );
}

const ingredientRows = normalizedRecipes.flatMap((recipe) =>
  recipe.ingredients.map((ingredient) =>
    `(${sql(minecraftVersion)}, ${sql(recipe.sourceKey)}, ${sql(ingredient.identifier)}, ${ingredient.quantity})`,
  ),
);
for (let offset = 0; offset < ingredientRows.length; offset += 200) {
  lines.push(
    "INSERT INTO vanilla_recipe_template_ingredients (template_id, item_identifier, quantity)",
    "SELECT template.id, values_table.item_identifier, values_table.quantity",
    "FROM (",
    "    SELECT column1 AS minecraft_version, column2 AS source_key, column3 AS item_identifier, column4 AS quantity",
    `    FROM (VALUES\n        ${ingredientRows.slice(offset, offset + 200).join(",\n        ")})`,
    ") values_table",
    "JOIN vanilla_recipe_templates template",
    "  ON template.minecraft_version = values_table.minecraft_version",
    " AND template.source_key = values_table.source_key;",
    "",
  );
}

lines.push(
  "INSERT OR IGNORE INTO recipes",
  "    (project_id, output_item_id, output_quantity, source_type, source_key, recipe_type)",
  "SELECT project.id, output.id, template.output_quantity, 'vanilla',",
  "       'vanilla:' || template.minecraft_version || ':' || template.source_key, template.recipe_type",
  "FROM projects project",
  "JOIN vanilla_recipe_templates template ON template.minecraft_version = project.minecraft_version",
  "JOIN item_catalog output ON output.item_identifier = template.output_identifier",
  "WHERE project.include_vanilla = 1;",
  "",
  "INSERT OR IGNORE INTO recipe_ingredients (recipe_id, item_id, quantity)",
  "SELECT recipe.id, ingredient.id, template_ingredient.quantity",
  "FROM recipes recipe",
  "JOIN vanilla_recipe_templates template",
  "  ON recipe.source_key = 'vanilla:' || template.minecraft_version || ':' || template.source_key",
  "JOIN vanilla_recipe_template_ingredients template_ingredient ON template_ingredient.template_id = template.id",
  "JOIN item_catalog ingredient ON ingredient.item_identifier = template_ingredient.item_identifier;",
  "",
  "INSERT INTO recipe_processors",
  "    (recipe_id, processor_type, item_id, multiblock_id, production_time_seconds)",
  "SELECT recipe.id, 'catalog_item', processor.id, NULL, template.production_time_seconds",
  "FROM recipes recipe",
  "JOIN vanilla_recipe_templates template",
  "  ON recipe.source_key = 'vanilla:' || template.minecraft_version || ':' || template.source_key",
  "JOIN item_catalog processor ON processor.item_identifier = template.processor_identifier",
  "WHERE template.processor_identifier IS NOT NULL",
  "  AND NOT EXISTS (SELECT 1 FROM recipe_processors existing WHERE existing.recipe_id = recipe.id);",
  "",
);

await writeFile(outputPath, `${lines.join("\n")}\n`);
console.log(`Generated ${itemIdentifiers.length} items and ${normalizedRecipes.length} recipes in ${outputPath}`);
