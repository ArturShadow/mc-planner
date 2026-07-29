PRAGMA foreign_keys = OFF;

CREATE TABLE recipes_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    output_item_id INTEGER NOT NULL,
    output_quantity INTEGER NOT NULL DEFAULT 1 CHECK (output_quantity > 0),
    source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('vanilla', 'mod', 'manual')),
    source_key TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (output_item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    UNIQUE (project_id, source_key)
);

CREATE TABLE recipe_ingredients_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes_new(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    UNIQUE (recipe_id, item_id)
);

CREATE TABLE recipe_additional_outputs_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes_new(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    UNIQUE (recipe_id, item_id)
);

CREATE TABLE recipe_processors_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    processor_type TEXT NOT NULL CHECK (processor_type IN ('catalog_item', 'multiblock')),
    item_id INTEGER,
    multiblock_id INTEGER,
    production_time_seconds REAL NOT NULL CHECK (production_time_seconds >= 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes_new(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    FOREIGN KEY (multiblock_id) REFERENCES multiblocks(id) ON DELETE RESTRICT,
    CHECK (
        (processor_type = 'catalog_item' AND item_id IS NOT NULL AND multiblock_id IS NULL) OR
        (processor_type = 'multiblock' AND multiblock_id IS NOT NULL AND item_id IS NULL)
    )
);

INSERT INTO recipes_new
    (id, project_id, output_item_id, output_quantity, source_type, source_key, created_at)
SELECT recipe.id, recipe.project_id, recipe.output_item_id, recipe.output_quantity, recipe.source_type,
       CASE WHEN recipe.source_type = 'vanilla'
            THEN 'vanilla:' || COALESCE(item.item_identifier, CAST(recipe.output_item_id AS TEXT))
            ELSE NULL END,
       recipe.created_at
FROM recipes recipe
JOIN item_catalog item ON item.id = recipe.output_item_id;

INSERT INTO recipe_ingredients_new SELECT * FROM recipe_ingredients;
INSERT INTO recipe_additional_outputs_new SELECT * FROM recipe_additional_outputs;
INSERT INTO recipe_processors_new SELECT * FROM recipe_processors;

DROP TABLE recipe_processors;
DROP TABLE recipe_additional_outputs;
DROP TABLE recipe_ingredients;
DROP TABLE recipes;
ALTER TABLE recipes_new RENAME TO recipes;
ALTER TABLE recipe_ingredients_new RENAME TO recipe_ingredients;
ALTER TABLE recipe_additional_outputs_new RENAME TO recipe_additional_outputs;
ALTER TABLE recipe_processors_new RENAME TO recipe_processors;
CREATE INDEX idx_recipes_project_id ON recipes(project_id);
CREATE INDEX idx_recipes_project_output ON recipes(project_id, output_item_id);
CREATE INDEX idx_recipe_ingredients_recipe_id ON recipe_ingredients(recipe_id);
CREATE INDEX idx_recipe_additional_outputs_recipe_id ON recipe_additional_outputs(recipe_id);
CREATE INDEX idx_recipe_processors_recipe_id ON recipe_processors(recipe_id);

PRAGMA foreign_keys = ON;
