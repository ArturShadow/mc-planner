ALTER TABLE recipe_ingredients ADD COLUMN variant_name TEXT;

UPDATE recipe_ingredients
SET variant_name = (
  SELECT ingredient_item.variant_name
  FROM item_catalog ingredient_item
  WHERE ingredient_item.id = recipe_ingredients.item_id
)
WHERE EXISTS (
  SELECT 1
  FROM recipes recipe
  JOIN item_catalog output_item ON output_item.id = recipe.output_item_id
  JOIN item_catalog ingredient_item ON ingredient_item.id = recipe_ingredients.item_id
  WHERE recipe.id = recipe_ingredients.recipe_id
    AND ingredient_item.item_family IS NOT NULL
    AND ingredient_item.variant_name IS NOT NULL
    AND (output_item.variant_name IS NULL OR ingredient_item.variant_name <> output_item.variant_name)
);
