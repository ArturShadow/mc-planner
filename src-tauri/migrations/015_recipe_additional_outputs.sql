CREATE TABLE recipe_additional_outputs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES item_catalog(id) ON DELETE RESTRICT,
    UNIQUE (recipe_id, item_id)
);

CREATE INDEX idx_recipe_additional_outputs_recipe_id
    ON recipe_additional_outputs(recipe_id);
