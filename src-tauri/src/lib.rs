mod mod_import;
mod database_commands;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use tauri_plugin_sql::{Migration, MigrationKind};

    let migrations = vec![
        Migration { version: 1, description: "initial", sql: include_str!("../migrations/001_initial.sql"), kind: MigrationKind::Up },
        Migration { version: 2, description: "multiblocks", sql: include_str!("../migrations/002_multiblocks.sql"), kind: MigrationKind::Up },
        Migration { version: 3, description: "base_assignments", sql: include_str!("../migrations/003_base_assignments.sql"), kind: MigrationKind::Up },
        Migration { version: 4, description: "item_catalog", sql: include_str!("../migrations/004_item_catalog.sql"), kind: MigrationKind::Up },
        Migration { version: 5, description: "multiblock_requirements", sql: include_str!("../migrations/005_multiblock_requirements.sql"), kind: MigrationKind::Up },
        Migration { version: 6, description: "indexes", sql: include_str!("../migrations/006_indexes.sql"), kind: MigrationKind::Up },
        Migration { version: 7, description: "seed", sql: include_str!("../migrations/007_seed.sql"), kind: MigrationKind::Up },
        Migration { version: 8, description: "process_editor", sql: include_str!("../migrations/008_process_editor.sql"), kind: MigrationKind::Up },
        Migration { version: 9, description: "base_assignment_groups", sql: include_str!("../migrations/009_base_assignment_groups.sql"), kind: MigrationKind::Up },
        Migration { version: 10, description: "catalog_imports", sql: include_str!("../migrations/010_catalog_imports.sql"), kind: MigrationKind::Up },
        Migration { version: 11, description: "multiblock_shared_walls", sql: include_str!("../migrations/011_multiblock_shared_walls.sql"), kind: MigrationKind::Up },
        Migration { version: 12, description: "recipes", sql: include_str!("../migrations/012_recipes.sql"), kind: MigrationKind::Up },
        Migration { version: 13, description: "recipe_processors", sql: include_str!("../migrations/013_recipe_processors.sql"), kind: MigrationKind::Up },
        Migration { version: 14, description: "notifications", sql: include_str!("../migrations/014_notifications.sql"), kind: MigrationKind::Up },
        Migration { version: 15, description: "recipe_additional_outputs", sql: include_str!("../migrations/015_recipe_additional_outputs.sql"), kind: MigrationKind::Up },
        Migration { version: 16, description: "tool_attributes", sql: include_str!("../migrations/016_tool_attributes.sql"), kind: MigrationKind::Up },
        Migration { version: 17, description: "item_families", sql: include_str!("../migrations/017_item_families.sql"), kind: MigrationKind::Up },
        Migration { version: 18, description: "vanilla_workstations", sql: include_str!("../migrations/018_vanilla_workstations.sql"), kind: MigrationKind::Up },
        Migration { version: 19, description: "instant_recipe_processors", sql: include_str!("../migrations/019_instant_recipe_processors.sql"), kind: MigrationKind::Up },
        Migration { version: 20, description: "recipe_variants", sql: include_str!("../migrations/020_recipe_variants.sql"), kind: MigrationKind::Up },
        Migration { version: 21, description: "recipe_types", sql: include_str!("../migrations/021_recipe_types.sql"), kind: MigrationKind::Up },
        Migration { version: 22, description: "vanilla_1_20_1_seed", sql: include_str!("../migrations/022_vanilla_1_20_1_seed.sql"), kind: MigrationKind::Up },
        Migration { version: 23, description: "catalog_namespaces", sql: include_str!("../migrations/023_catalog_namespaces.sql"), kind: MigrationKind::Up },
        Migration { version: 24, description: "vanilla_recipe_families", sql: include_str!("../migrations/024_vanilla_recipe_families.sql"), kind: MigrationKind::Up },
        Migration { version: 25, description: "recipe_ingredient_variants", sql: include_str!("../migrations/025_recipe_ingredient_variants.sql"), kind: MigrationKind::Up },
    ];

    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations("sqlite:mc-planner.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![greet, mod_import::collect_mod_jar_paths, mod_import::scan_mod_jars,
            database_commands::import_catalog_jars, database_commands::create_multiblock_atomic,
            database_commands::update_multiblock_atomic, database_commands::export_catalog_manifest])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
