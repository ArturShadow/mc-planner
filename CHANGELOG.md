# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-08-06

### Fixed

- Creating a catalog entry with an identifier already stored outside the current project no longer exposes a SQLite unique-constraint error.
- The catalog loads correctly after joining items with their registered namespaces.

### Added

- Recipe ingredients with a selected family expose an optional persisted variant constraint, allowing fixed requirements such as Rubber Sheet while blank variants follow the recipe material.
- Recipe-tree nodes with family variants provide an inline variant selector directly inside the item card.
- Process-time details show the total accumulated duration beside the requested output, treating instantaneous recipes as zero seconds.
- Catalog and inline recipe forms synchronize Name and Item ID for items, tools, and machines; tool names also infer known material variants and their remaining family name.
- Recipe trees and recipe output/input selectors display family-based materials and tools as logical names such as Plate and Wire Cutter, while material variants are selected separately; tool requirements choose a family first and a concrete variant afterward.
- Machine and tool-material pickers can search existing entries and create ingots, single-block machines, or multiblocks in context.
- Recipe trees can search and center nodes, highlight the selected node, and exclude or restore its branch from the selected-node toolbar.
- Clicking an item in the production details panel selects and centers its corresponding tree node.
- Inline catalog creation keeps the item type editable, supports cable material and density, and reuses existing identifiers instead of attempting duplicates.
- Recipe tree branches can now stop at an intermediate item and treat it as a raw material, removing unnecessary descendant recipes from the tree, cost, and process-time summaries.
- Independent catalog searches for items and blocks, tools, and machines, matching names, identifiers, mods, categories, families, variants, and multiblock requirements.
- Recipe tree canvases provide a re-render action that rebuilds and refits the visual graph on demand.
- Recipes carry extensible namespaced process types such as `minecraft:smelting` and `minecraft:blasting`, with matching default Vanilla machines and processing times.
- Vanilla projects include Furnace and Blast Furnace variants for iron, gold, and copper ores and raw materials.
- New Minecraft 1.20.1 projects seed the complete Vanilla item and block catalog plus all calculable crafting, cooking, and stonecutting recipes.
- Recipe selectors can open the full catalog form in the same modal when creating a missing item, block, tool, or functional machine, then return with the new entry selected.
- Catalog forms edit namespace and item ID separately while persisting one canonical `namespace:item_id` identifier.
- Catalog namespaces store one technical ID and display name shared by all corresponding items, blocks, tools, and machines.
- Namespace fields autocomplete registered mod IDs while showing their display names.
- Mod-name controls show the available namespaces in a searchable menu and fill their technical ID below; newly typed mod/namespace pairs are registered when the catalog item is saved.
- Family controls require selecting an existing canonical family or explicitly creating a new one, preventing accidental duplicate families caused by typos.
- Cable catalog forms lock the `cable` family, capture material and canonical densities (`1x`, `2x`, `4x`, `8x`, `16x`) separately, and align all variant fields in one row.
- Item and cable dialogs use wider responsive layouts so family, material, density, and identifier fields are not compressed.
- Tool material variants are selected from the ingots currently available in the catalog instead of being entered as unrestricted text.
- Minecraft 1.20.1 recipe groups and item tags seed shared item families and variants, collapse equivalent Vanilla recipes into one logical entry, and prevent family-aware recipe-tree cycles.
- The current-project card displays whether the workspace is Vanilla, Technical Vanilla, or a Modpack.
- Project cards display their type and provide an edit action for changing the name, type, Minecraft version, and Vanilla catalog setting.
- Project cards can delete a project and all of its associated planning data after confirmation.

- A separate Recipes workspace for creating persistent input/output recipes, assigning optional alternative machines with individual production times, and exploring nested ingredient trees.
- Recipe trees calculate every ingredient quantity, processing batch, and machine time from an editable target quantity at the root.
- Large recipe trees use an interactive React Flow canvas with pan, zoom, minimap, fit controls, draggable nodes, and collapsible branches.
- A single batch-size multiplier scales recipe output, ingredients, nested recipes, and processing times across the complete tree.
- Total produced is also editable and automatically selects the minimum complete batch count needed for the requested output.
- Recipe canvases aggregate raw-material total cost and batch surplus into EMI-style Total cost and Leftovers summaries.
- Functional blocks and multiblocks share a Machines catalog that presents each assigned recipe as Inputs → Outputs.
- Recipes support multiple outputs for coproduct processes such as Sulfur Dust and Witch Water from a Coke Oven.
- Catalog item types can be created manually from the Type selector and reused by future items.
- Recipes may omit inputs for passive generation, extraction, or other source processes.
- Manual catalog controls for adding the items, blocks, cables, pipes, and tools used by plans and recipes.
- Functional blocks provide a dedicated category for furnaces and processing machines used by recipes.
- Text over user-selected colors automatically switches between light and dark for readable contrast.
- Persistent per-project notification history with immediate toast feedback for catalog and recipe actions.
- Recipe trees provide a process-details modal with total raw materials, stack breakdowns, and per-machine durations in seconds, minutes, or hours.
- Recipes without an assigned machine are treated as instantaneous manual crafting processes.
- Missing ingredient recipes can be created directly from a production-tree node using its hover add button.
- Items and tools can be created inline from an ingredient selector and are selected immediately.
- Catalog-backed selectors can create missing items, blocks, tools, and functional machines without leaving the current form.
- New and existing projects include seeded Minecraft workstations and their Vanilla crafting recipes; those recipes are read-only in Vanilla projects and customizable in other project types.
- Material costs, leftovers, and process times now appear in collapsible tabs below the recipe tree instead of covering the canvas.
- The recipe tree canvas can be expanded independently to full screen while its detail tabs remain outside.
- Recipe forms opened from tree nodes remain visible inside the full-screen canvas.
- Reusable tools define crafting-use and durability attributes; recipe ingredients consume uses per batch and production trees calculate the required tool count.
- Catalog entries can define a shared family/tag and a variant/material, and selectors group related variants such as Forge mortars.
- The Tools catalog section groups reusable tools by family and lists their material variants together.
- Tools with zero or negative crafting uses are treated as infinite, non-consumable requirements such as casting molds.
- Item and tool families appear as expandable groups; family names are normalized to English kebab-case and variants display in names such as Steel Plate.
- Family fields replace spaces with hyphens while typing, and catalog names are presented consistently in English Title Case.
- User-defined project, process, catalog, recipe, machine, and multiblock names are displayed in Title Case throughout the app.
- Every catalog entry offers a read-only detail dialog while keeping its existing list-level Edit action; editable detail dialogs also provide a bottom Edit action.
- Catalog detail dialogs show related recipes as cards and link directly to the selected recipe tree.
- Catalog deletion identifies blocking recipe and multiblock references, shows them in the detail dialog, and links directly to multiblock editing.
- Multiblocks can be created with a manual list of required catalog blocks and quantities.
- Multiblocks can declare that instances of the same type may share walls.
- Multiblocks can be updated or deleted from the catalog.

### Fixed

- The Recipes workspace keeps the recipe list, production tree, and details panel separated at wide sizes, stacks them when the canvas becomes narrow, prevents the minimap from covering the tree, and keeps the production root visible after the canvas is resized.
- Read-only catalog entries no longer display their View icon using the destructive Delete color.
- Seeded Vanilla recipes are read-only in Vanilla and Technical Vanilla projects, editable in Modpacks, and protected from deletion everywhere.
- Long recipe lists scroll independently instead of extending beyond the viewport.
- The Recipes workspace fills the Planner content area, with its recipe list and tree/details panels scrolling inside the available height.
- The application, active-view container, and Recipes child panels now follow an explicit viewport → container → internal-layout height hierarchy.
- Tree View and production-detail tabs are independent right-panel regions: the tree flexes to available space while details use their own bounded scroll area.
- New recipes default to the Vanilla Crafting Table with an instantaneous production time of zero seconds.
- Items can have multiple recipe variants in the same project, so Modpack recipes coexist with protected Vanilla recipes instead of replacing them.
- Recipe lists can be filtered by output name, identifier, or mod from a sticky search field.
- The multiblock block picker now stays within the dialog, supports text filtering, and progressively renders large catalogs.
- The multiblock block picker groups available blocks by mod, with separate Minecraft and manual categories.
- The process editor uses a Photoshop-style tool palette with searchable, grouped, progressively loaded placement elements.

### Changed

- Production-tree quantity controls and recipe actions use larger, more readable text.
- Tool material selectors are searchable autocompletes that filter the ingots available in the catalog and support keyboard selection.
- Catalog items and tools are now distinct types and appear in separate catalog sections.
- Machine creation now uses one adaptive form for choosing a single functional block or a multiblock structure.

- Replace the mod JAR import workspace with a user-managed manual catalog.
- Move the new catalog item action into the Items and blocks panel.
- Manual catalog items and recipes can now be edited as well as created, viewed, and deleted.

### Added

- Repository contribution, branching, testing, code, CSS, changelog, and release guidelines.
- A 2D process editor with rectangular chunk grids, grouped catalog tools, multiblock footprints, and persistent placements.

## [0.1.0]

The project currently reports version `0.1.0`. No historical changelog was maintained before this file was introduced.
