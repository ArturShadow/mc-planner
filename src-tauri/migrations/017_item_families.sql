ALTER TABLE item_catalog ADD COLUMN item_family TEXT;
ALTER TABLE item_catalog ADD COLUMN variant_name TEXT;

CREATE INDEX idx_item_catalog_family ON item_catalog(item_family);
