import type { CatalogItemModel } from "./catalog.model";
import type { CatalogSourceType } from "./catalog.model";
import type { MultiblockModel } from "./multiblock.model";

export interface RecipeIngredientModel {
  id: number;
  item: CatalogItemModel;
  quantity: number;
  variantName?: string | null;
}

export interface RecipeOutputModel {
  id: number;
  item: CatalogItemModel;
  quantity: number;
}

export interface RecipeModel {
  id: number;
  projectId: number;
  sourceType?: CatalogSourceType;
  recipeType?: string;
  recipeGroup?: string | null;
  output: CatalogItemModel;
  outputQuantity: number;
  additionalOutputs: RecipeOutputModel[];
  ingredients: RecipeIngredientModel[];
  processors: RecipeProcessorModel[];
}

export type RecipeProcessorModel =
  | { id: number; type: "catalog_item"; item: CatalogItemModel; productionTimeSeconds: number }
  | { id: number; type: "multiblock"; multiblock: MultiblockModel; productionTimeSeconds: number };
