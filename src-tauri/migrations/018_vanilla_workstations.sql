ALTER TABLE recipes ADD COLUMN source_type TEXT NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('vanilla', 'mod', 'manual'));

CREATE TABLE vanilla_recipe_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    output_identifier TEXT NOT NULL UNIQUE,
    output_quantity INTEGER NOT NULL DEFAULT 1 CHECK (output_quantity > 0)
);

CREATE TABLE vanilla_recipe_template_ingredients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER NOT NULL,
    item_identifier TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    FOREIGN KEY (template_id) REFERENCES vanilla_recipe_templates(id) ON DELETE CASCADE,
    UNIQUE (template_id, item_identifier)
);

INSERT OR IGNORE INTO item_catalog
    (name, mod_name, item_identifier, category, color, minecraft_version, source_type)
VALUES
    ('Oak Planks', 'Minecraft', 'minecraft:oak_planks', 'block', '#a47746', NULL, 'vanilla'),
    ('Oak Log', 'Minecraft', 'minecraft:oak_log', 'block', '#6b4d2e', NULL, 'vanilla'),
    ('Cobblestone', 'Minecraft', 'minecraft:cobblestone', 'block', '#777777', NULL, 'vanilla'),
    ('Stone', 'Minecraft', 'minecraft:stone', 'block', '#808080', NULL, 'vanilla'),
    ('Smooth Stone', 'Minecraft', 'minecraft:smooth_stone', 'block', '#a7a7a7', NULL, 'vanilla'),
    ('Stone Slab', 'Minecraft', 'minecraft:stone_slab', 'block', '#8b8b8b', NULL, 'vanilla'),
    ('Iron Ingot', 'Minecraft', 'minecraft:iron_ingot', 'item', '#d8d8d8', NULL, 'vanilla'),
    ('Iron Block', 'Minecraft', 'minecraft:iron_block', 'block', '#d5d5d5', NULL, 'vanilla'),
    ('Stick', 'Minecraft', 'minecraft:stick', 'item', '#9b7447', NULL, 'vanilla'),
    ('String', 'Minecraft', 'minecraft:string', 'item', '#eeeeee', NULL, 'vanilla'),
    ('Paper', 'Minecraft', 'minecraft:paper', 'item', '#f0f0e8', NULL, 'vanilla'),
    ('Book', 'Minecraft', 'minecraft:book', 'item', '#8b5a2b', NULL, 'vanilla'),
    ('Diamond', 'Minecraft', 'minecraft:diamond', 'item', '#5de0d4', NULL, 'vanilla'),
    ('Obsidian', 'Minecraft', 'minecraft:obsidian', 'block', '#241b35', NULL, 'vanilla'),
    ('Blaze Rod', 'Minecraft', 'minecraft:blaze_rod', 'item', '#e9a52f', NULL, 'vanilla'),
    ('Crafting Table', 'Minecraft', 'minecraft:crafting_table', 'functional_block', '#9a6a3a', NULL, 'vanilla'),
    ('Furnace', 'Minecraft', 'minecraft:furnace', 'functional_block', '#686868', NULL, 'vanilla'),
    ('Blast Furnace', 'Minecraft', 'minecraft:blast_furnace', 'functional_block', '#555b5b', NULL, 'vanilla'),
    ('Smoker', 'Minecraft', 'minecraft:smoker', 'functional_block', '#665747', NULL, 'vanilla'),
    ('Stonecutter', 'Minecraft', 'minecraft:stonecutter', 'functional_block', '#777b78', NULL, 'vanilla'),
    ('Smithing Table', 'Minecraft', 'minecraft:smithing_table', 'functional_block', '#4c5554', NULL, 'vanilla'),
    ('Loom', 'Minecraft', 'minecraft:loom', 'functional_block', '#aa8858', NULL, 'vanilla'),
    ('Cartography Table', 'Minecraft', 'minecraft:cartography_table', 'functional_block', '#806747', NULL, 'vanilla'),
    ('Grindstone', 'Minecraft', 'minecraft:grindstone', 'functional_block', '#77736c', NULL, 'vanilla'),
    ('Brewing Stand', 'Minecraft', 'minecraft:brewing_stand', 'functional_block', '#8f7046', NULL, 'vanilla'),
    ('Anvil', 'Minecraft', 'minecraft:anvil', 'functional_block', '#555555', NULL, 'vanilla'),
    ('Enchanting Table', 'Minecraft', 'minecraft:enchanting_table', 'functional_block', '#5b263c', NULL, 'vanilla');

INSERT INTO vanilla_recipe_templates (output_identifier, output_quantity) VALUES
    ('minecraft:crafting_table', 1),
    ('minecraft:furnace', 1),
    ('minecraft:blast_furnace', 1),
    ('minecraft:smoker', 1),
    ('minecraft:stonecutter', 1),
    ('minecraft:smithing_table', 1),
    ('minecraft:loom', 1),
    ('minecraft:cartography_table', 1),
    ('minecraft:grindstone', 1),
    ('minecraft:brewing_stand', 1),
    ('minecraft:anvil', 1),
    ('minecraft:enchanting_table', 1);

INSERT INTO vanilla_recipe_template_ingredients (template_id, item_identifier, quantity)
SELECT template.id, ingredient.identifier, ingredient.quantity
FROM vanilla_recipe_templates template
JOIN (
    SELECT 'minecraft:crafting_table' output, 'minecraft:oak_planks' identifier, 4 quantity UNION ALL
    SELECT 'minecraft:furnace', 'minecraft:cobblestone', 8 UNION ALL
    SELECT 'minecraft:blast_furnace', 'minecraft:iron_ingot', 5 UNION ALL
    SELECT 'minecraft:blast_furnace', 'minecraft:furnace', 1 UNION ALL
    SELECT 'minecraft:blast_furnace', 'minecraft:smooth_stone', 3 UNION ALL
    SELECT 'minecraft:smoker', 'minecraft:furnace', 1 UNION ALL
    SELECT 'minecraft:smoker', 'minecraft:oak_log', 4 UNION ALL
    SELECT 'minecraft:stonecutter', 'minecraft:iron_ingot', 1 UNION ALL
    SELECT 'minecraft:stonecutter', 'minecraft:stone', 3 UNION ALL
    SELECT 'minecraft:smithing_table', 'minecraft:iron_ingot', 2 UNION ALL
    SELECT 'minecraft:smithing_table', 'minecraft:oak_planks', 4 UNION ALL
    SELECT 'minecraft:loom', 'minecraft:string', 2 UNION ALL
    SELECT 'minecraft:loom', 'minecraft:oak_planks', 2 UNION ALL
    SELECT 'minecraft:cartography_table', 'minecraft:paper', 2 UNION ALL
    SELECT 'minecraft:cartography_table', 'minecraft:oak_planks', 4 UNION ALL
    SELECT 'minecraft:grindstone', 'minecraft:stick', 2 UNION ALL
    SELECT 'minecraft:grindstone', 'minecraft:stone_slab', 1 UNION ALL
    SELECT 'minecraft:grindstone', 'minecraft:oak_planks', 2 UNION ALL
    SELECT 'minecraft:brewing_stand', 'minecraft:blaze_rod', 1 UNION ALL
    SELECT 'minecraft:brewing_stand', 'minecraft:cobblestone', 3 UNION ALL
    SELECT 'minecraft:anvil', 'minecraft:iron_block', 3 UNION ALL
    SELECT 'minecraft:anvil', 'minecraft:iron_ingot', 4 UNION ALL
    SELECT 'minecraft:enchanting_table', 'minecraft:book', 1 UNION ALL
    SELECT 'minecraft:enchanting_table', 'minecraft:diamond', 2 UNION ALL
    SELECT 'minecraft:enchanting_table', 'minecraft:obsidian', 4
) ingredient ON ingredient.output = template.output_identifier;

INSERT OR IGNORE INTO recipes (project_id, output_item_id, output_quantity, source_type)
SELECT project.id, output.id, template.output_quantity, 'vanilla'
FROM projects project
JOIN vanilla_recipe_templates template
JOIN item_catalog output ON output.item_identifier = template.output_identifier
WHERE project.include_vanilla = 1;

INSERT OR IGNORE INTO recipe_ingredients (recipe_id, item_id, quantity)
SELECT recipe.id, ingredient.id, template_ingredient.quantity
FROM recipes recipe
JOIN item_catalog output ON output.id = recipe.output_item_id
JOIN vanilla_recipe_templates template ON template.output_identifier = output.item_identifier
JOIN vanilla_recipe_template_ingredients template_ingredient ON template_ingredient.template_id = template.id
JOIN item_catalog ingredient ON ingredient.item_identifier = template_ingredient.item_identifier
WHERE recipe.source_type = 'vanilla';
