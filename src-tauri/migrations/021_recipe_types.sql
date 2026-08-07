ALTER TABLE recipes ADD COLUMN recipe_type TEXT NOT NULL DEFAULT 'minecraft:crafting';

CREATE TABLE vanilla_process_recipe_templates (
    source_key TEXT PRIMARY KEY,
    recipe_type TEXT NOT NULL,
    input_identifier TEXT NOT NULL,
    output_identifier TEXT NOT NULL,
    output_quantity INTEGER NOT NULL DEFAULT 1 CHECK (output_quantity > 0),
    processor_identifier TEXT NOT NULL,
    production_time_seconds REAL NOT NULL CHECK (production_time_seconds >= 0)
);

INSERT OR IGNORE INTO item_catalog
    (name, mod_name, item_identifier, category, color, minecraft_version, source_type)
VALUES
    ('Iron Ore', 'Minecraft', 'minecraft:iron_ore', 'block', '#8d8175', NULL, 'vanilla'),
    ('Raw Iron', 'Minecraft', 'minecraft:raw_iron', 'item', '#d8a887', NULL, 'vanilla'),
    ('Gold Ore', 'Minecraft', 'minecraft:gold_ore', 'block', '#d6bd52', NULL, 'vanilla'),
    ('Raw Gold', 'Minecraft', 'minecraft:raw_gold', 'item', '#e5b93f', NULL, 'vanilla'),
    ('Gold Ingot', 'Minecraft', 'minecraft:gold_ingot', 'item', '#f5d34d', NULL, 'vanilla'),
    ('Copper Ore', 'Minecraft', 'minecraft:copper_ore', 'block', '#b66d4f', NULL, 'vanilla'),
    ('Raw Copper', 'Minecraft', 'minecraft:raw_copper', 'item', '#d47d58', NULL, 'vanilla'),
    ('Copper Ingot', 'Minecraft', 'minecraft:copper_ingot', 'item', '#d87950', NULL, 'vanilla');

INSERT INTO vanilla_process_recipe_templates
    (source_key, recipe_type, input_identifier, output_identifier, processor_identifier, production_time_seconds)
VALUES
    ('iron_ingot_from_smelting_iron_ore', 'minecraft:smelting', 'minecraft:iron_ore', 'minecraft:iron_ingot', 'minecraft:furnace', 10),
    ('iron_ingot_from_blasting_iron_ore', 'minecraft:blasting', 'minecraft:iron_ore', 'minecraft:iron_ingot', 'minecraft:blast_furnace', 5),
    ('iron_ingot_from_smelting_raw_iron', 'minecraft:smelting', 'minecraft:raw_iron', 'minecraft:iron_ingot', 'minecraft:furnace', 10),
    ('iron_ingot_from_blasting_raw_iron', 'minecraft:blasting', 'minecraft:raw_iron', 'minecraft:iron_ingot', 'minecraft:blast_furnace', 5),
    ('gold_ingot_from_smelting_gold_ore', 'minecraft:smelting', 'minecraft:gold_ore', 'minecraft:gold_ingot', 'minecraft:furnace', 10),
    ('gold_ingot_from_blasting_gold_ore', 'minecraft:blasting', 'minecraft:gold_ore', 'minecraft:gold_ingot', 'minecraft:blast_furnace', 5),
    ('gold_ingot_from_smelting_raw_gold', 'minecraft:smelting', 'minecraft:raw_gold', 'minecraft:gold_ingot', 'minecraft:furnace', 10),
    ('gold_ingot_from_blasting_raw_gold', 'minecraft:blasting', 'minecraft:raw_gold', 'minecraft:gold_ingot', 'minecraft:blast_furnace', 5),
    ('copper_ingot_from_smelting_copper_ore', 'minecraft:smelting', 'minecraft:copper_ore', 'minecraft:copper_ingot', 'minecraft:furnace', 10),
    ('copper_ingot_from_blasting_copper_ore', 'minecraft:blasting', 'minecraft:copper_ore', 'minecraft:copper_ingot', 'minecraft:blast_furnace', 5),
    ('copper_ingot_from_smelting_raw_copper', 'minecraft:smelting', 'minecraft:raw_copper', 'minecraft:copper_ingot', 'minecraft:furnace', 10),
    ('copper_ingot_from_blasting_raw_copper', 'minecraft:blasting', 'minecraft:raw_copper', 'minecraft:copper_ingot', 'minecraft:blast_furnace', 5);

INSERT OR IGNORE INTO recipes
    (project_id, output_item_id, output_quantity, source_type, source_key, recipe_type)
SELECT project.id, output.id, template.output_quantity, 'vanilla',
       'vanilla:' || template.source_key, template.recipe_type
FROM projects project
JOIN vanilla_process_recipe_templates template
JOIN item_catalog output ON output.item_identifier = template.output_identifier
WHERE project.include_vanilla = 1;

INSERT OR IGNORE INTO recipe_ingredients (recipe_id, item_id, quantity)
SELECT recipe.id, input.id, 1
FROM recipes recipe
JOIN vanilla_process_recipe_templates template
    ON recipe.source_key = 'vanilla:' || template.source_key
JOIN item_catalog input ON input.item_identifier = template.input_identifier;

INSERT INTO recipe_processors
    (recipe_id, processor_type, item_id, multiblock_id, production_time_seconds)
SELECT recipe.id, 'catalog_item', processor.id, NULL, template.production_time_seconds
FROM recipes recipe
JOIN vanilla_process_recipe_templates template
    ON recipe.source_key = 'vanilla:' || template.source_key
JOIN item_catalog processor ON processor.item_identifier = template.processor_identifier
WHERE NOT EXISTS (
    SELECT 1 FROM recipe_processors existing WHERE existing.recipe_id = recipe.id
);
