CREATE TABLE catalog_namespaces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    namespace TEXT NOT NULL UNIQUE CHECK (length(trim(namespace)) > 0 AND instr(namespace, ':') = 0),
    display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE item_catalog
    ADD COLUMN namespace_id INTEGER REFERENCES catalog_namespaces(id) ON DELETE RESTRICT;

INSERT INTO catalog_namespaces (namespace, display_name)
SELECT namespace, COALESCE(
    MAX(CASE WHEN mod_name IS NOT NULL AND trim(mod_name) <> '' THEN trim(mod_name) END),
    namespace
)
FROM (
    SELECT mod_name,
           substr(item_identifier, 1, instr(item_identifier, ':') - 1) AS namespace
    FROM item_catalog
    WHERE instr(item_identifier, ':') > 1
)
GROUP BY namespace;

UPDATE item_catalog
SET namespace_id = (
    SELECT catalog_namespaces.id
    FROM catalog_namespaces
    WHERE catalog_namespaces.namespace = substr(item_catalog.item_identifier, 1, instr(item_catalog.item_identifier, ':') - 1)
)
WHERE instr(item_identifier, ':') > 1;

UPDATE item_catalog SET mod_name = NULL WHERE namespace_id IS NOT NULL;

CREATE INDEX idx_item_catalog_namespace_id ON item_catalog(namespace_id);

CREATE TRIGGER item_catalog_namespace_after_insert
AFTER INSERT ON item_catalog
WHEN instr(NEW.item_identifier, ':') > 1
BEGIN
    INSERT INTO catalog_namespaces (namespace, display_name)
    VALUES (
        substr(NEW.item_identifier, 1, instr(NEW.item_identifier, ':') - 1),
        COALESCE(NULLIF(trim(NEW.mod_name), ''), substr(NEW.item_identifier, 1, instr(NEW.item_identifier, ':') - 1))
    )
    ON CONFLICT(namespace) DO UPDATE SET
        display_name = CASE
            WHEN excluded.display_name <> excluded.namespace THEN excluded.display_name
            ELSE catalog_namespaces.display_name
        END,
        updated_at = CURRENT_TIMESTAMP;

    UPDATE item_catalog
    SET namespace_id = (
            SELECT id FROM catalog_namespaces
            WHERE namespace = substr(NEW.item_identifier, 1, instr(NEW.item_identifier, ':') - 1)
        ),
        mod_name = NULL
    WHERE id = NEW.id;
END;

CREATE TRIGGER item_catalog_namespace_after_update
AFTER UPDATE OF item_identifier, mod_name ON item_catalog
WHEN instr(NEW.item_identifier, ':') > 1
 AND (NEW.mod_name IS NOT NULL OR NEW.namespace_id IS NULL OR OLD.item_identifier IS NOT NEW.item_identifier)
BEGIN
    INSERT INTO catalog_namespaces (namespace, display_name)
    VALUES (
        substr(NEW.item_identifier, 1, instr(NEW.item_identifier, ':') - 1),
        COALESCE(NULLIF(trim(NEW.mod_name), ''), substr(NEW.item_identifier, 1, instr(NEW.item_identifier, ':') - 1))
    )
    ON CONFLICT(namespace) DO UPDATE SET
        display_name = CASE
            WHEN excluded.display_name <> excluded.namespace THEN excluded.display_name
            ELSE catalog_namespaces.display_name
        END,
        updated_at = CURRENT_TIMESTAMP;

    UPDATE item_catalog
    SET namespace_id = (
            SELECT id FROM catalog_namespaces
            WHERE namespace = substr(NEW.item_identifier, 1, instr(NEW.item_identifier, ':') - 1)
        ),
        mod_name = NULL
    WHERE id = NEW.id;
END;

CREATE TRIGGER item_catalog_namespace_clear_after_update
AFTER UPDATE OF item_identifier ON item_catalog
WHEN NEW.item_identifier IS NULL OR instr(NEW.item_identifier, ':') <= 1
BEGIN
    UPDATE item_catalog SET namespace_id = NULL WHERE id = NEW.id;
END;
