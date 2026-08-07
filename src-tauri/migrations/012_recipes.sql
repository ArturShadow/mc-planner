CREATE TABLE recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    output_item_id INTEGER NOT NULL,
    output_quantity INTEGER NOT NULL DEFAULT 1 CHECK (output_quantity > 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (output_item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    UNIQUE (project_id, output_item_id)
);

CREATE TABLE recipe_ingredients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    UNIQUE (recipe_id, item_id)
);

CREATE INDEX idx_recipes_project_id ON recipes(project_id);
CREATE INDEX idx_recipe_ingredients_recipe_id ON recipe_ingredients(recipe_id);
