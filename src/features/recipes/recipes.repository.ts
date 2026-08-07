import Database from "@tauri-apps/plugin-sql";
import type { CatalogCategory, CatalogSourceType } from "../../models/catalog.model";
import type { RecipeModel } from "../../models/recipe.model";
import { mapCatalogItem, mapMultiblock } from "../catalog/catalog.repository";

const DATABASE_URL = "sqlite:mc-planner.db";
let databasePromise: Promise<Database> | undefined;

interface RecipeRow {
  recipe_id: number; project_id: number; output_quantity: number; recipe_source_type?: CatalogSourceType; recipe_type?: string; recipe_group?: string | null;
  id: number; name: string; mod_name: string | null; item_identifier: string | null;
  category: CatalogCategory; color: string | null; minecraft_version: string | null;
  source_type: CatalogSourceType; source_id: string | null;
  crafting_uses?: number | null; total_durability?: number | null; durability?: number | null;
  item_family?: string | null; variant_name?: string | null;
}

interface IngredientRow extends RecipeRow {
  ingredient_id: number;
  recipe_id: number;
  quantity: number;
  ingredient_variant_name?: string | null;
}

interface AdditionalOutputRow extends RecipeRow {
  additional_output_id: number;
  recipe_id: number;
  quantity: number;
}

interface ProcessorRow extends RecipeRow {
  processor_id: number; processor_type: "catalog_item" | "multiblock";
  production_time_seconds: number; multiblock_id: number | null; multiblock_name: string | null;
  symbol: string | null; width_blocks: number | null; depth_blocks: number | null;
  height_blocks: number | null; can_share_walls: number | null; created_at: string | null; updated_at: string | null;
}

export interface SaveRecipeInput {
  recipeType?: string;
  outputItemId: number;
  outputQuantity: number;
  ingredients: Array<{ itemId: number; quantity: number; variantName?: string | null }>;
  additionalOutputs: Array<{ itemId: number; quantity: number }>;
  processors: Array<{
    type: "catalog_item" | "multiblock";
    referenceId: number;
    productionTimeSeconds: number;
  }>;
}

function getDatabase(): Promise<Database> {
  databasePromise ??= Database.load(DATABASE_URL);
  return databasePromise;
}

async function assertRecipeEditable(database: Database, id: number): Promise<void> {
  const locked = await database.select<Array<{ locked: number }>>(
    `SELECT EXISTS (
       SELECT 1 FROM recipes recipe
       JOIN projects project ON project.id = recipe.project_id
       WHERE recipe.id = $1 AND recipe.source_type = 'vanilla' AND project.survival_type <> 'modpack'
     ) AS locked`,
    [id],
  );
  if (locked[0]?.locked) throw new Error("Vanilla recipes are read-only in Vanilla and Technical Vanilla projects.");
}

async function assertRecipeDeletable(database: Database, id: number): Promise<void> {
  const locked = await database.select<Array<{ locked: number }>>(
    "SELECT EXISTS (SELECT 1 FROM recipes WHERE id = $1 AND source_type = 'vanilla') AS locked",
    [id],
  );
  if (locked[0]?.locked) throw new Error("Seeded Vanilla recipes cannot be deleted.");
}

export async function listRecipes(projectId: number): Promise<RecipeModel[]> {
  const database = await getDatabase();
  const [recipes, ingredients, additionalOutputs, processors] = await Promise.all([
    database.select<RecipeRow[]>(
      `SELECT recipe.id AS recipe_id, recipe.project_id, recipe.output_quantity, recipe.source_type AS recipe_source_type, recipe.recipe_type, recipe.recipe_group,
         item.id, item.name, item.mod_name, item.item_identifier, item.category, item.color,
         item.minecraft_version, item.source_type, item.source_id, item.crafting_uses, item.total_durability, item.durability, item.item_family, item.variant_name
       FROM recipes recipe JOIN item_catalog item ON item.id = recipe.output_item_id
       WHERE recipe.project_id = $1 ORDER BY item.name COLLATE NOCASE`,
      [projectId],
    ),
    database.select<IngredientRow[]>(
      `SELECT ingredient.id AS ingredient_id, ingredient.recipe_id, ingredient.quantity, ingredient.variant_name AS ingredient_variant_name,
         item.id, item.name, item.mod_name, item.item_identifier, item.category, item.color,
         item.minecraft_version, item.source_type, item.source_id, item.crafting_uses, item.total_durability, item.durability, item.item_family, item.variant_name, 0 AS project_id, 0 AS output_quantity
       FROM recipe_ingredients ingredient JOIN item_catalog item ON item.id = ingredient.item_id
       JOIN recipes recipe ON recipe.id = ingredient.recipe_id
       WHERE recipe.project_id = $1 ORDER BY ingredient.id`,
      [projectId],
    ),
    database.select<AdditionalOutputRow[]>(
      `SELECT output.id AS additional_output_id, output.recipe_id, output.quantity,
         item.id, item.name, item.mod_name, item.item_identifier, item.category, item.color,
         item.minecraft_version, item.source_type, item.source_id, item.crafting_uses, item.total_durability, item.durability, item.item_family, item.variant_name, 0 AS project_id, 0 AS output_quantity
       FROM recipe_additional_outputs output
       JOIN item_catalog item ON item.id = output.item_id
       JOIN recipes recipe ON recipe.id = output.recipe_id
       WHERE recipe.project_id = $1 ORDER BY output.id`,
      [projectId],
    ),
    database.select<ProcessorRow[]>(
      `SELECT processor.id AS processor_id, processor.recipe_id, processor.processor_type,
         processor.production_time_seconds, processor.multiblock_id,
         item.id, item.name, item.mod_name, item.item_identifier, item.category, item.color,
         item.minecraft_version, item.source_type, item.source_id, item.crafting_uses, item.total_durability, item.durability, item.item_family, item.variant_name,
         multiblock.name AS multiblock_name, multiblock.symbol, multiblock.width_blocks,
         multiblock.depth_blocks, multiblock.height_blocks, multiblock.can_share_walls,
         multiblock.created_at, multiblock.updated_at, 0 AS project_id, 0 AS output_quantity
       FROM recipe_processors processor
       JOIN recipes recipe ON recipe.id = processor.recipe_id
       LEFT JOIN item_catalog item ON item.id = processor.item_id
       LEFT JOIN multiblocks multiblock ON multiblock.id = processor.multiblock_id
       WHERE recipe.project_id = $1 ORDER BY processor.production_time_seconds, processor.id`,
      [projectId],
    ),
  ]);
  return recipes.map((recipe) => ({
    id: recipe.recipe_id,
    projectId: recipe.project_id,
    sourceType: recipe.recipe_source_type ?? "manual",
    recipeType: recipe.recipe_type ?? "minecraft:crafting",
    recipeGroup: recipe.recipe_group ?? null,
    output: mapCatalogItem(recipe),
    outputQuantity: recipe.output_quantity,
    additionalOutputs: additionalOutputs.filter((item) => item.recipe_id === recipe.recipe_id).map((item) => ({
      id: item.additional_output_id, item: mapCatalogItem(item), quantity: item.quantity,
    })),
    ingredients: ingredients.filter((item) => item.recipe_id === recipe.recipe_id).map((item) => ({
      id: item.ingredient_id, item: mapCatalogItem(item), quantity: item.quantity, variantName: item.ingredient_variant_name ?? null,
    })),
    processors: processors.filter((item) => item.recipe_id === recipe.recipe_id).map((processor) =>
      processor.processor_type === "catalog_item"
        ? { id: processor.processor_id, type: "catalog_item" as const, item: mapCatalogItem(processor), productionTimeSeconds: processor.production_time_seconds }
        : { id: processor.processor_id, type: "multiblock" as const, multiblock: mapMultiblock({
          id: processor.multiblock_id!, name: processor.multiblock_name!, symbol: processor.symbol!,
          width_blocks: processor.width_blocks!, depth_blocks: processor.depth_blocks!,
          height_blocks: processor.height_blocks!, can_share_walls: processor.can_share_walls ?? 0,
          created_at: processor.created_at!, updated_at: processor.updated_at!,
        }), productionTimeSeconds: processor.production_time_seconds },
    ),
  }));
}

export async function createRecipe(projectId: number, input: SaveRecipeInput): Promise<void> {
  const database = await getDatabase();
  const result = await database.execute(
    "INSERT INTO recipes (project_id, output_item_id, output_quantity, recipe_type) VALUES ($1, $2, $3, $4)",
    [projectId, input.outputItemId, input.outputQuantity, input.recipeType?.trim() || "minecraft:crafting"],
  );
  for (const ingredient of input.ingredients) {
    await database.execute(
      "INSERT INTO recipe_ingredients (recipe_id, item_id, quantity, variant_name) VALUES ($1, $2, $3, $4)",
      [result.lastInsertId, ingredient.itemId, ingredient.quantity, ingredient.variantName ?? null],
    );
  }
  for (const output of input.additionalOutputs) {
    await database.execute(
      "INSERT INTO recipe_additional_outputs (recipe_id, item_id, quantity) VALUES ($1, $2, $3)",
      [result.lastInsertId, output.itemId, output.quantity],
    );
  }
  for (const processor of input.processors) {
    await database.execute(
      `INSERT INTO recipe_processors
       (recipe_id, processor_type, item_id, multiblock_id, production_time_seconds)
       VALUES ($1, $2, $3, $4, $5)`,
      [result.lastInsertId, processor.type, processor.type === "catalog_item" ? processor.referenceId : null,
        processor.type === "multiblock" ? processor.referenceId : null, processor.productionTimeSeconds],
    );
  }
}

export async function updateRecipe(id: number, input: SaveRecipeInput): Promise<void> {
  const database = await getDatabase();
  await assertRecipeEditable(database, id);
  await database.execute(
    "UPDATE recipes SET output_item_id = $1, output_quantity = $2, recipe_type = $3 WHERE id = $4",
    [input.outputItemId, input.outputQuantity, input.recipeType?.trim() || "minecraft:crafting", id],
  );
  await database.execute("DELETE FROM recipe_processors WHERE recipe_id = $1", [id]);
  await database.execute("DELETE FROM recipe_additional_outputs WHERE recipe_id = $1", [id]);
  await database.execute("DELETE FROM recipe_ingredients WHERE recipe_id = $1", [id]);
  for (const ingredient of input.ingredients) {
    await database.execute(
      "INSERT INTO recipe_ingredients (recipe_id, item_id, quantity, variant_name) VALUES ($1, $2, $3, $4)",
      [id, ingredient.itemId, ingredient.quantity, ingredient.variantName ?? null],
    );
  }
  for (const output of input.additionalOutputs) {
    await database.execute(
      "INSERT INTO recipe_additional_outputs (recipe_id, item_id, quantity) VALUES ($1, $2, $3)",
      [id, output.itemId, output.quantity],
    );
  }
  for (const processor of input.processors) {
    await database.execute(
      `INSERT INTO recipe_processors
       (recipe_id, processor_type, item_id, multiblock_id, production_time_seconds)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, processor.type, processor.type === "catalog_item" ? processor.referenceId : null,
        processor.type === "multiblock" ? processor.referenceId : null, processor.productionTimeSeconds],
    );
  }
}

export async function deleteRecipe(id: number): Promise<void> {
  const database = await getDatabase();
  await assertRecipeDeletable(database, id);
  await database.execute("DELETE FROM recipes WHERE id = $1", [id]);
}
