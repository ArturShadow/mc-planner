import Database from "@tauri-apps/plugin-sql";
import { invoke } from "@tauri-apps/api/core";
import type { CatalogCategory, CatalogItemModel, CatalogSourceModel, CatalogSourceType, JarAnalysis } from "../../models/catalog.model";
import type { MultiblockModel } from "../../models/multiblock.model";
import type { ProjectModel } from "../../models/project.model";
import { representativeSymbol } from "../../utils/representative-symbol";

const DATABASE_URL = "sqlite:mc-planner.db";

interface CatalogItemRow {
  id: number; name: string; mod_name: string | null; item_identifier: string | null;
  category: CatalogCategory; color: string | null; minecraft_version: string | null;
  source_type: CatalogSourceType; source_id: string | null;
  crafting_uses?: number | null; total_durability?: number | null; durability?: number | null;
  item_family?: string | null; variant_name?: string | null;
}

interface MultiblockRow {
  id: number; name: string; symbol: string; width_blocks: number;
  depth_blocks: number; height_blocks: number; can_share_walls?: number; created_at: string; updated_at: string;
}

interface MultiblockRequirementRow extends CatalogItemRow {
  requirement_id: number; multiblock_id: number; quantity: number; role: string | null; notes: string | null;
}

export interface CreateMultiblockInput {
  name: string;
  widthBlocks: number;
  depthBlocks: number;
  heightBlocks: number;
  canShareWalls: boolean;
  requirements: Array<{ itemId: number; quantity: number }>;
}

export interface CreateCatalogItemInput {
  name: string;
  itemIdentifier: string | null;
  category: CatalogCategory;
  modName: string | null;
  color: string | null;
  craftingUses?: number | null;
  totalDurability?: number | null;
  durability?: number | null;
  itemFamily?: string | null;
  variantName?: string | null;
}

interface CatalogSourceRow {
  id: number; source_identifier: string; display_name: string; minecraft_version: string | null;
  content_hash: string | null; mod_version: string | null; source_path: string | null; created_at: string;
}

export interface CatalogNamespaceModel {
  id: number;
  namespace: string;
  displayName: string;
}

let databasePromise: Promise<Database> | undefined;
function getDatabase(): Promise<Database> {
  databasePromise ??= Database.load(DATABASE_URL);
  return databasePromise;
}

export function mapCatalogItem(row: CatalogItemRow): CatalogItemModel {
  return {
    id: row.id, name: row.name, modName: row.mod_name, itemIdentifier: row.item_identifier,
    category: row.category, color: row.color, minecraftVersion: row.minecraft_version,
    sourceType: row.source_type, sourceId: row.source_id,
    craftingUses: row.crafting_uses ?? null, totalDurability: row.total_durability ?? null, durability: row.durability ?? null,
    itemFamily: row.item_family ?? null, variantName: row.variant_name ?? null,
  };
}

export function mapMultiblock(row: MultiblockRow): MultiblockModel {
  return {
    id: row.id, name: row.name, symbol: representativeSymbol(row.name), widthBlocks: row.width_blocks,
    depthBlocks: row.depth_blocks, heightBlocks: row.height_blocks, canShareWalls: row.can_share_walls === 1,
    createdAt: row.created_at, updatedAt: row.updated_at, requirements: [],
  };
}

export async function listCompatibleCatalog(project: ProjectModel): Promise<CatalogItemModel[]> {
  const database = await getDatabase();
  const rows = await database.select<CatalogItemRow[]>(
    `SELECT item.id, item.name, COALESCE(namespace.display_name, item.mod_name) AS mod_name,
            item.item_identifier, item.category, item.color, item.minecraft_version, item.source_type, item.source_id,
            crafting_uses, total_durability, durability, item_family, variant_name
     FROM item_catalog item
     LEFT JOIN catalog_namespaces namespace ON namespace.id = item.namespace_id
     WHERE item.category IS NOT NULL AND (
       (item.source_type = 'vanilla' AND $1 = 1 AND (item.minecraft_version IS NULL OR item.minecraft_version = $2)) OR
       (item.source_type = 'mod' AND EXISTS (
         SELECT 1 FROM catalog_sources source
         WHERE source.project_id = $3 AND source.source_type = 'mod'
           AND source.source_identifier = item.source_id AND source.adds_catalog_content = 1
       )) OR item.source_type = 'manual'
     ) ORDER BY item.category, item.name COLLATE NOCASE, item.id`,
    [project.includeVanilla ? 1 : 0, project.minecraftVersion, project.id],
  );
  return rows.map(mapCatalogItem);
}

export async function listCatalogNamespaces(): Promise<CatalogNamespaceModel[]> {
  const database = await getDatabase();
  const rows = await database.select<Array<{ id: number; namespace: string; display_name: string }>>(
    "SELECT id, namespace, display_name FROM catalog_namespaces ORDER BY display_name COLLATE NOCASE, namespace",
  );
  return rows.map((row) => ({ id: row.id, namespace: row.namespace, displayName: row.display_name }));
}

export async function createCatalogItem(input: CreateCatalogItemInput): Promise<number> {
  const database = await getDatabase();
  const identifier = input.itemIdentifier?.trim() || null;
  if (identifier) {
    const existing = await database.select<Array<{ id: number }>>(
      "SELECT id FROM item_catalog WHERE item_identifier = $1 LIMIT 1",
      [identifier],
    );
    if (existing[0]) return existing[0].id;
  }
  const result = await database.execute(
    `INSERT INTO item_catalog (name, mod_name, item_identifier, category, color, source_type, crafting_uses, total_durability, durability, item_family, variant_name)
     VALUES ($1, $2, $3, $4, $5, 'manual', $6, $7, $8, $9, $10)
     ON CONFLICT(item_identifier) DO NOTHING`,
    [input.name.trim(), input.modName?.trim() || null, identifier, input.category, input.color,
      input.craftingUses ?? null, input.totalDurability ?? null, input.durability ?? null,
      input.itemFamily?.trim() || null, input.variantName?.trim() || null],
  );
  if (result.rowsAffected > 0) return Number(result.lastInsertId);
  const existing = await database.select<Array<{ id: number }>>(
    "SELECT id FROM item_catalog WHERE item_identifier = $1 LIMIT 1",
    [identifier],
  );
  if (existing[0]) return existing[0].id;
  throw new Error("The catalog item could not be created.");
}

export async function updateCatalogItem(id: number, input: CreateCatalogItemInput): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `UPDATE item_catalog
     SET name = $1, mod_name = $2, item_identifier = $3, category = $4, color = $5,
         crafting_uses = $6, total_durability = $7, durability = $8, item_family = $9, variant_name = $10,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $11 AND source_type = 'manual'`,
    [input.name.trim(), input.modName?.trim() || null, input.itemIdentifier?.trim() || null, input.category, input.color,
      input.craftingUses ?? null, input.totalDurability ?? null, input.durability ?? null,
      input.itemFamily?.trim() || null, input.variantName?.trim() || null, id],
  );
}

export async function updateToolMaterialAttributes(
  variantName: string,
  attributes: { craftingUses: number; totalDurability: number; durability: number },
): Promise<void> {
  const database = await getDatabase();
  await database.execute(
    `UPDATE item_catalog
     SET crafting_uses = $1, total_durability = $2, durability = $3, updated_at = CURRENT_TIMESTAMP
     WHERE category = 'tool' AND source_type = 'manual' AND variant_name = $4`,
    [attributes.craftingUses, attributes.totalDurability, attributes.durability, variantName.trim()],
  );
}

export async function deleteCatalogItem(id: number): Promise<void> {
  const database = await getDatabase();
  await database.execute("DELETE FROM item_catalog WHERE id = $1 AND source_type = 'manual'", [id]);
}

export async function listMultiblocks(): Promise<MultiblockModel[]> {
  const database = await getDatabase();
  const [rows, requirements] = await Promise.all([database.select<MultiblockRow[]>(
    `SELECT id, name, symbol, width_blocks, depth_blocks, height_blocks, can_share_walls, created_at, updated_at
     FROM multiblocks ORDER BY name COLLATE NOCASE, id`,
  ), database.select<MultiblockRequirementRow[]>(
    `SELECT requirement.id AS requirement_id, requirement.multiblock_id, requirement.quantity, requirement.role, requirement.notes,
        item.id, item.name, COALESCE(namespace.display_name, item.mod_name) AS mod_name,
        item.item_identifier, item.category, item.color,
       item.minecraft_version, item.source_type, item.source_id, item.crafting_uses, item.total_durability, item.durability,
       item.item_family, item.variant_name
     FROM multiblock_requirements requirement
     JOIN item_catalog item ON item.id = requirement.item_id
     LEFT JOIN catalog_namespaces namespace ON namespace.id = item.namespace_id
     ORDER BY item.name COLLATE NOCASE`,
  )]);
  return rows.map((row) => ({ ...mapMultiblock(row), requirements: requirements
    .filter((requirement) => requirement.multiblock_id === row.id)
    .map((requirement) => ({
      id: requirement.requirement_id, item: mapCatalogItem(requirement), quantity: requirement.quantity,
      role: requirement.role, notes: requirement.notes,
    })) }));
}

export async function createMultiblock(input: CreateMultiblockInput): Promise<void> {
  await invoke("create_multiblock_atomic", { input });
}

export async function updateMultiblock(id: number, input: CreateMultiblockInput): Promise<void> {
  await invoke("update_multiblock_atomic", { id, input });
}

export async function deleteMultiblock(id: number): Promise<void> {
  const database = await getDatabase();
  await database.execute("DELETE FROM multiblocks WHERE id = $1", [id]);
}

export async function listCatalogSources(projectId: number): Promise<CatalogSourceModel[]> {
  const database = await getDatabase();
  const rows = await database.select<CatalogSourceRow[]>(
    `SELECT id, source_identifier, display_name, minecraft_version, content_hash, mod_version, source_path, created_at
     FROM catalog_sources WHERE project_id = $1 AND source_type = 'mod'
     ORDER BY display_name COLLATE NOCASE`, [projectId],
  );
  return rows.map((row) => ({
    id: row.id, sourceIdentifier: row.source_identifier, displayName: row.display_name,
    minecraftVersion: row.minecraft_version, contentHash: row.content_hash, modVersion: row.mod_version,
    sourcePath: row.source_path, createdAt: row.created_at,
  }));
}

export async function listCatalogIdentifiers(): Promise<string[]> {
  const database = await getDatabase();
  const rows = await database.select<Array<{ item_identifier: string }>>(
    "SELECT item_identifier FROM item_catalog WHERE item_identifier IS NOT NULL",
  );
  return rows.map((row) => row.item_identifier);
}

export async function importJarAnalyses(project: ProjectModel, analyses: JarAnalysis[]): Promise<number> {
  return invoke<number>("import_catalog_jars", {
    projectId: project.id, minecraftVersion: project.minecraftVersion, analyses,
  });
}
