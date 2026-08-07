PRAGMA foreign_keys = OFF;

CREATE TABLE recipe_processors_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    processor_type TEXT NOT NULL CHECK (processor_type IN ('catalog_item', 'multiblock')),
    item_id INTEGER,
    multiblock_id INTEGER,
    production_time_seconds REAL NOT NULL CHECK (production_time_seconds >= 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    FOREIGN KEY (multiblock_id) REFERENCES multiblocks(id) ON DELETE RESTRICT,
    CHECK (
        (processor_type = 'catalog_item' AND item_id IS NOT NULL AND multiblock_id IS NULL) OR
        (processor_type = 'multiblock' AND multiblock_id IS NOT NULL AND item_id IS NULL)
    )
);

INSERT INTO recipe_processors_new
    (id, recipe_id, processor_type, item_id, multiblock_id, production_time_seconds)
SELECT id, recipe_id, processor_type, item_id, multiblock_id, production_time_seconds
FROM recipe_processors;

DROP TABLE recipe_processors;
ALTER TABLE recipe_processors_new RENAME TO recipe_processors;
CREATE INDEX idx_recipe_processors_recipe_id ON recipe_processors(recipe_id);

PRAGMA foreign_keys = ON;
