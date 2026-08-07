import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CatalogCategory, CatalogItemModel } from "../../models/catalog.model";
import type { ProjectModel } from "../../models/project.model";
import type { RecipeModel } from "../../models/recipe.model";
import type { MultiblockModel } from "../../models/multiblock.model";
import { representativeSymbol } from "../../utils/representative-symbol";
import { BlockCombobox } from "../catalog/BlockCombobox";
import { createCatalogItem, createMultiblock, listCatalogNamespaces, listCompatibleCatalog, listMultiblocks, updateToolMaterialAttributes } from "../catalog/catalog.repository";
import type { CatalogNamespaceModel } from "../catalog/catalog.repository";
import { NamespaceInput } from "../catalog/NamespaceInput";
import { ModNameInput } from "../catalog/ModNameInput";
import { FamilyInput, catalogFamilies } from "../catalog/FamilyInput";
import { ToolMaterialInput } from "../catalog/ToolMaterialInput";
import { createRecipe, deleteRecipe, listRecipes, updateRecipe } from "./recipes.repository";
import { useNotifications } from "../notifications/NotificationCenter";
import { RecipeFlowCanvas } from "./RecipeFlowCanvas";
import { catalogDisplayName, familyDisplayName, titleCaseDisplayName } from "../../utils/catalog-display";
import { COMMON_RECIPE_TYPES, recipeTypeLabel } from "../../utils/recipe-type";
import { composeItemIdentifier } from "../../utils/item-identifier";
import { MachineCombobox } from "./MachineCombobox";
import { inferToolNameFields, itemIdFromName, nameFromItemId, normalizeItemIdInput } from "../../utils/catalog-autofill";

interface RecipesViewProps { project: ProjectModel; navigationRequest?: { recipeId: number; nonce: number } | null }
interface ProcessorDraft {
  type: "catalog_item" | "multiblock";
  referenceId: number;
  productionTimeSeconds: number;
}
interface ToolIngredientDraft { family: string; itemId: number; quantity: number }
interface IngredientDraft { itemId: number; quantity: number; variantName?: string }

interface CatalogCreationDraft {
  category: CatalogCategory;
  name: string;
  identifierNamespace: string;
  identifierName: string;
  modName: string;
  color: string;
  itemFamily: string;
  variantName: string;
  variantSize: string;
  craftingUses: number;
  totalDurability: number;
  durability: number;
}

export function RecipesView({ project, navigationRequest }: RecipesViewProps) {
  const { notify } = useNotifications();
  const [catalog, setCatalog] = useState<CatalogItemModel[]>([]);
  const [namespaces, setNamespaces] = useState<CatalogNamespaceModel[]>([]);
  const [recipes, setRecipes] = useState<RecipeModel[]>([]);
  const [recipeQuery, setRecipeQuery] = useState("");
  const [multiblocks, setMultiblocks] = useState<MultiblockModel[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState<number | null>(null);
  const [selectedToolMaterial, setSelectedToolMaterial] = useState("");
  const [batchSize, setBatchSize] = useState(1);
  const [totalProducedInput, setTotalProducedInput] = useState("1");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<number | null>(null);
  const [outputItemId, setOutputItemId] = useState(0);
  const [outputQuantity, setOutputQuantity] = useState(1);
  const [recipeType, setRecipeType] = useState("minecraft:crafting");
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([{ itemId: 0, quantity: 1 }]);
  const [toolIngredients, setToolIngredients] = useState<ToolIngredientDraft[]>([]);
  const [additionalOutputs, setAdditionalOutputs] = useState<Array<{ itemId: number; quantity: number }>>([]);
  const [processors, setProcessors] = useState<ProcessorDraft[]>([{ type: "catalog_item", referenceId: 0, productionTimeSeconds: 10 }]);
  const [catalogCreation, setCatalogCreation] = useState<CatalogCreationDraft | null>(null);
  const catalogCreationResolver = useRef<((item: CatalogItemModel | null) => void) | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(): Promise<void> {
    const [items, structures, loadedRecipes, loadedNamespaces] = await Promise.all([listCompatibleCatalog(project), listMultiblocks(), listRecipes(project.id), listCatalogNamespaces()]);
    setCatalog(items); setMultiblocks(structures); setRecipes(loadedRecipes); setNamespaces(loadedNamespaces);
    const logicalRecipes = uniqueRecipeGroups(loadedRecipes);
    setSelectedRecipeId((current) => current && logicalRecipes.some((item) => item.id === current) ? current : logicalRecipes[0]?.id ?? null);
  }

  useEffect(() => { void load().catch((cause) => setError(toMessage(cause))); }, [project.id]);
  const storedSelectedRecipe = useMemo(() => recipes.find((item) => item.id === selectedRecipeId) ?? null, [recipes, selectedRecipeId]);
  const selectedRecipe = useMemo(() => storedSelectedRecipe
    ? materializeToolRecipe(storedSelectedRecipe, selectedToolMaterial || storedSelectedRecipe.output.variantName || "", catalog)
    : null, [storedSelectedRecipe, selectedToolMaterial, catalog]);
  const treeRecipes = useMemo(() => selectedRecipe
    ? [...recipes.filter((recipe) => recipe.id !== selectedRecipe.id), selectedRecipe]
    : recipes, [recipes, selectedRecipe]);
  const filteredRecipes = useMemo(() => {
    const query = recipeQuery.trim().toLocaleLowerCase();
    const logicalRecipes = uniqueRecipeGroups(recipes);
    if (!query) return logicalRecipes;
    const terms = query.split(/\s+/u).filter(Boolean);
    return logicalRecipes.filter((recipe) => {
      const searchable = recipeSearchText(recipe, catalog);
      return terms.every((term) => searchable.includes(term));
    });
  }, [recipes, catalog, recipeQuery]);
  const selectedRecipeIsVanilla = selectedRecipe?.sourceType === "vanilla";
  const selectedRecipeIsLocked = selectedRecipeIsVanilla && project.survivalType !== "modpack";
  useEffect(() => {
    if (navigationRequest && recipes.some((recipe) => recipe.id === navigationRequest.recipeId)) setSelectedRecipeId(navigationRequest.recipeId);
  }, [navigationRequest?.nonce, recipes]);
  useEffect(() => {
    if (selectedRecipe) { setBatchSize(1); setTotalProducedInput(String(selectedRecipe.outputQuantity)); }
  }, [selectedRecipe?.id]);
  useEffect(() => {
    setSelectedToolMaterial(storedSelectedRecipe?.output.category === "tool" ? storedSelectedRecipe.output.variantName || "" : "");
  }, [storedSelectedRecipe?.id]);
  const totalProduced = selectedRecipe ? batchSize * selectedRecipe.outputQuantity : 0;

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const allIngredients = [...ingredients, ...toolIngredients];
    const validIngredients = allIngredients.filter((item) => item.itemId > 0 && item.quantity > 0).map((item) => ({
      itemId: item.itemId,
      quantity: item.quantity,
      ...( "variantName" in item && item.variantName ? { variantName: item.variantName } : {}),
    }));
    const validAdditionalOutputs = additionalOutputs.filter((item) => item.itemId > 0 && item.quantity > 0);
    if (!outputItemId || allIngredients.some((item) => item.itemId > 0 && item.quantity <= 0)) return;
    if (validAdditionalOutputs.length !== additionalOutputs.length) return;
    if (validIngredients.some((item) => item.itemId === outputItemId)) {
      const message = "An item cannot directly require itself.";
      setError(message); notify("warning", "Invalid recipe", message); return;
    }
    try {
      const validProcessors = processors.filter((item) => item.referenceId > 0 && item.productionTimeSeconds >= 0);
      const input = { recipeType, outputItemId, outputQuantity, ingredients: validIngredients, additionalOutputs: validAdditionalOutputs, processors: validProcessors };
      if (editingRecipeId === null) await createRecipe(project.id, input); else await updateRecipe(editingRecipeId, input);
      const outputItem = catalog.find((item) => item.id === outputItemId);
      const outputName = outputItem ? catalogDisplayName(outputItem) : "Recipe";
      const action = editingRecipeId === null ? "created" : "updated";
      closeForm(); await load(); setError(null);
      notify("success", `Recipe ${action}`, `${outputName} was ${action} and is available in the production tree.`);
    } catch (cause) {
      const message = recipeErrorMessage(cause);
      setError(message); notify("error", "Could not create recipe", message);
    }
  }

  function closeForm(): void {
    catalogCreationResolver.current?.(null);
    catalogCreationResolver.current = null;
    setCatalogCreation(null);
    setIsFormOpen(false); setEditingRecipeId(null); setOutputItemId(0); setOutputQuantity(1); setRecipeType("minecraft:crafting"); setIngredients([{ itemId: 0, quantity: 1 }]); setToolIngredients([]); setAdditionalOutputs([]);
    setProcessors([{ type: "catalog_item", referenceId: 0, productionTimeSeconds: 10 }]);
  }

  function openNewRecipe(outputId = 0): void {
    const craftingTable = catalog.find((item) => item.itemIdentifier === "minecraft:crafting_table");
    setEditingRecipeId(null); setOutputItemId(outputId); setOutputQuantity(1); setRecipeType("minecraft:crafting");
    setIngredients([{ itemId: 0, quantity: 1 }]); setToolIngredients([]); setAdditionalOutputs([]);
    setProcessors([{ type: "catalog_item", referenceId: craftingTable?.id ?? 0, productionTimeSeconds: craftingTable ? 0 : 10 }]);
    setError(null); setIsFormOpen(true);
  }

  function changeRecipeType(nextType: string): void {
    setRecipeType(nextType);
    const defaults: Record<string, { identifier: string; seconds: number }> = {
      "minecraft:crafting": { identifier: "minecraft:crafting_table", seconds: 0 },
      "minecraft:smelting": { identifier: "minecraft:furnace", seconds: 10 },
      "minecraft:blasting": { identifier: "minecraft:blast_furnace", seconds: 5 },
      "minecraft:smoking": { identifier: "minecraft:smoker", seconds: 5 },
    };
    const suggested = defaults[nextType];
    if (!suggested) return;
    const processor = catalog.find((item) => item.itemIdentifier === suggested.identifier);
    setProcessors([{ type: "catalog_item", referenceId: processor?.id ?? 0, productionTimeSeconds: suggested.seconds }]);
  }

  function createCatalogEntry(category: CatalogCategory, name: string, defaults?: Partial<CatalogCreationDraft>): Promise<CatalogItemModel | null> {
    setCatalogCreation({
      category, name, identifierNamespace: "", identifierName: "", modName: "", color: "#8fd694", itemFamily: "", variantName: "",
      variantSize: "",
      craftingUses: 1, totalDurability: 1, durability: 1,
      ...defaults,
    });
    return new Promise((resolve) => { catalogCreationResolver.current = resolve; });
  }

  function cancelCatalogEntry(): void {
    catalogCreationResolver.current?.(null);
    catalogCreationResolver.current = null;
    setCatalogCreation(null);
  }

  function changeCatalogCreationName(value: string): void {
    setCatalogCreation((current) => {
      if (!current) return current;
      const inferred = current.category === "tool" ? inferToolNameFields(value, catalog) : null;
      return {
        ...current,
        name: value,
        identifierName: itemIdFromName(value),
        itemFamily: inferred?.itemFamily ?? current.itemFamily,
        variantName: inferred?.variantName ?? current.variantName,
      };
    });
  }

  function changeCatalogCreationIdentifier(value: string): void {
    const identifierName = normalizeItemIdInput(value);
    const name = nameFromItemId(identifierName);
    setCatalogCreation((current) => {
      if (!current) return current;
      const inferred = current.category === "tool" ? inferToolNameFields(name, catalog) : null;
      return {
        ...current,
        name,
        identifierName,
        itemFamily: inferred?.itemFamily ?? current.itemFamily,
        variantName: inferred?.variantName ?? current.variantName,
      };
    });
  }

  async function saveCatalogEntry(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!catalogCreation) return;
    try {
      const itemIdentifier = catalogCreation.identifierNamespace.trim()
        ? composeItemIdentifier(catalogCreation.identifierNamespace, catalogCreation.identifierName)
        : null;
      const existing = itemIdentifier ? catalog.find((item) => item.itemIdentifier?.toLocaleLowerCase() === itemIdentifier.toLocaleLowerCase()) : undefined;
      if (existing) {
        catalogCreationResolver.current?.(existing);
        catalogCreationResolver.current = null;
        setCatalogCreation(null);
        setError(null);
        notify("info", "Existing catalog item selected", `${catalogDisplayName(existing)} already uses ${itemIdentifier}, so it was selected instead of creating a duplicate.`);
        return;
      }
      const toolAttributes = catalogCreation.category === "tool"
        ? { craftingUses: catalogCreation.craftingUses, totalDurability: catalogCreation.totalDurability, durability: catalogCreation.durability }
        : {};
      const id = await createCatalogItem({
        name: catalogCreation.name,
        category: catalogCreation.category,
        itemIdentifier,
        modName: catalogCreation.modName || null,
        color: catalogCreation.color,
        itemFamily: catalogCreation.category === "cable" ? "cable" : catalogCreation.itemFamily || null,
        variantName: catalogCreation.category === "cable" ? [catalogCreation.variantName.trim(), catalogCreation.variantSize].filter(Boolean).join(":") || null : catalogCreation.variantName || null,
        ...toolAttributes,
      });
      if (catalogCreation.category === "tool" && catalogCreation.variantName.trim()) {
        await updateToolMaterialAttributes(catalogCreation.variantName, {
          craftingUses: catalogCreation.craftingUses,
          totalDurability: catalogCreation.totalDurability,
          durability: catalogCreation.durability,
        });
      }
      const item: CatalogItemModel = {
        id, name: catalogCreation.name.trim(), category: catalogCreation.category,
        itemIdentifier,
        modName: catalogCreation.modName.trim() || null, color: catalogCreation.color,
        minecraftVersion: null, sourceType: "manual", sourceId: null,
        itemFamily: catalogCreation.category === "cable" ? "cable" : catalogCreation.itemFamily.trim() || null,
        variantName: catalogCreation.category === "cable" ? [catalogCreation.variantName.trim(), catalogCreation.variantSize].filter(Boolean).join(":") || null : catalogCreation.variantName.trim() || null,
        ...toolAttributes,
      };
      setCatalog((current) => [...current, item]);
      if (catalogCreation.identifierNamespace.trim()) {
        const namespace = catalogCreation.identifierNamespace.trim();
        const displayName = catalogCreation.modName.trim() || namespace;
        setNamespaces((current) => current.some((entry) => entry.namespace === namespace)
          ? current.map((entry) => entry.namespace === namespace ? { ...entry, displayName } : entry)
          : [...current, { id: -Date.now(), namespace, displayName }]);
      }
      catalogCreationResolver.current?.(item);
      catalogCreationResolver.current = null;
      setCatalogCreation(null);
      setError(null);
      notify("success", "Catalog entry created", `${catalogDisplayName(item)} was added as ${catalogCreation.category.replace("_", " ")} and selected.`);
    } catch (cause) {
      const message = toMessage(cause);
      setError(message);
      notify("error", "Could not create catalog entry", message);
    }
  }

  function createIngot(name: string): Promise<CatalogItemModel | null> {
    const material = name.replace(/\s+ingot$/iu, "").trim().toLocaleLowerCase().replace(/\s+/gu, "_");
    return createCatalogEntry("item", name, { itemFamily: "ingot", variantName: material });
  }

  function changeToolMaterial(value: string): void {
    const matchingTool = catalog.find((item) => item.category === "tool" && item.variantName === value);
    setCatalogCreation((current) => current ? {
      ...current,
      variantName: value,
      craftingUses: matchingTool?.craftingUses ?? current.craftingUses,
      totalDurability: matchingTool?.totalDurability ?? current.totalDurability,
      durability: matchingTool?.durability ?? current.durability,
    } : current);
  }

  async function createRecipeMultiblock(name: string): Promise<MultiblockModel | null> {
    const savedName = name.trim() || "New Multiblock";
    try {
      await createMultiblock({ name: savedName, widthBlocks: 1, depthBlocks: 1, heightBlocks: 1, canShareWalls: false, requirements: [] });
      const loaded = await listMultiblocks();
      setMultiblocks(loaded);
      const created = [...loaded].reverse().find((item) => item.name.toLocaleLowerCase() === savedName.toLocaleLowerCase()) || null;
      if (created) notify("success", "Multiblock created", `${titleCaseDisplayName(created.name)} was added and selected. You can define its dimensions and required blocks in Catalog.`);
      return created;
    } catch (cause) { const message = toMessage(cause); setError(message); notify("error", "Could not create multiblock", message); return null; }
  }

  function editRecipe(recipe: RecipeModel): void {
    setEditingRecipeId(recipe.id); setOutputItemId(recipe.output.id); setOutputQuantity(recipe.outputQuantity); setRecipeType(recipe.recipeType || "minecraft:crafting");
    setIngredients(recipe.ingredients.filter((ingredient) => ingredient.item.category !== "tool").map((ingredient) => ({ itemId: ingredient.item.id, quantity: ingredient.quantity, variantName: ingredient.variantName || "" })));
    setToolIngredients(recipe.ingredients.filter((ingredient) => ingredient.item.category === "tool").map((ingredient) => ({ family: toolFamilyKey(ingredient.item), itemId: ingredient.item.id, quantity: ingredient.quantity })));
    setAdditionalOutputs(recipe.additionalOutputs.map((output) => ({ itemId: output.item.id, quantity: output.quantity })));
    setProcessors(recipe.processors.map((processor) => ({
      type: processor.type,
      referenceId: processor.type === "catalog_item" ? processor.item.id : processor.multiblock.id,
      productionTimeSeconds: processor.productionTimeSeconds,
    })));
    setError(null); setIsFormOpen(true);
  }

  async function remove(): Promise<void> {
    if (!selectedRecipe || !window.confirm(`Delete the recipe for ${catalogDisplayName(selectedRecipe.output)}?`)) return;
    try { const name = catalogDisplayName(selectedRecipe.output); await deleteRecipe(selectedRecipe.id); await load(); notify("success", "Recipe deleted", `${name} was removed.`); }
    catch (cause) { const message = toMessage(cause); setError(message); notify("error", "Could not delete recipe", message); }
  }

  return <section className="recipes-view" aria-labelledby="recipes-title">
    <div className="recipes-view__header">
      <div><h2 id="recipes-title">Recipe trees</h2><p>Trace every crafted item back to its raw ingredients.</p></div>
      <button className="button button--primary" type="button" disabled={!catalog.length} onClick={() => openNewRecipe()}>New recipe</button>
    </div>
    {error && <p className="catalog-view__notice catalog-view__notice--error" role="alert">{error}</p>}
    {!catalog.length ? <div className="recipes-view__empty"><span>♢</span><h3>Add catalog items first</h3><p>Recipes are built from the items and blocks you create in Catalog.</p></div>
      : !recipes.length ? <div className="recipes-view__empty"><span>⌘</span><h3>No recipes yet</h3><p>Create a recipe to see its production tree.</p></div>
      : <div className="recipes-view__workspace">
        <aside className="recipes-view__list" aria-label="Saved recipes">
          <label className="recipes-view__search"><i className="pi pi-search" aria-hidden="true" /><input type="search" aria-label="Search recipes" placeholder="Search recipes…" value={recipeQuery} onChange={(event) => setRecipeQuery(event.target.value)} />{recipeQuery && <button type="button" aria-label="Clear recipe search" onClick={() => setRecipeQuery("")}>×</button>}</label>
          {filteredRecipes.map((recipe) =>
          <button key={recipe.id} type="button" className={recipe.id === selectedRecipeId ? "recipes-view__recipe recipes-view__recipe--active" : "recipes-view__recipe"} onClick={() => setSelectedRecipeId(recipe.id)}>
            <span>{representativeSymbol(catalogDisplayName(recipe.output))}</span><span><strong>{recipeLogicalName(recipe)}</strong><small>{recipeLogicalVariantLabel(recipes, catalog, recipe)} · {recipe.ingredients.length} ingredients</small></span><b>×{recipe.outputQuantity}</b>
          </button>,
        )}{!filteredRecipes.length && <p className="recipes-view__no-results">No recipes match “{recipeQuery.trim()}”.</p>}</aside>
        <div className="recipes-view__canvas">
          {selectedRecipe && <><div className="recipes-view__canvas-header"><div><small>Production tree</small><h3>{recipeLogicalName(selectedRecipe)}</h3></div><div className="recipes-view__target">
            {selectedRecipe.recipeGroup && recipeGroupVariants(recipes, selectedRecipe.recipeGroup).length > 1 && <label htmlFor="recipe-material-variant">Variant<select id="recipe-material-variant" aria-label="Recipe variant" value={selectedRecipe.id} onChange={(event) => setSelectedRecipeId(Number(event.target.value))}>{recipeGroupVariants(recipes, selectedRecipe.recipeGroup).map((recipe) => <option value={recipe.id} key={recipe.id}>{titleCaseDisplayName(recipe.output.variantName || catalogDisplayName(recipe.output))}</option>)}</select></label>}
            <label htmlFor="recipe-batch-size">Batch size<input id="recipe-batch-size" aria-label="Batch size" type="number" min="1" value={batchSize} onChange={(event) => {
              const nextBatchSize = Math.max(1, Number(event.target.value) || 1);
              setBatchSize(nextBatchSize); setTotalProducedInput(String(nextBatchSize * selectedRecipe.outputQuantity));
            }} /></label>
            <label htmlFor="recipe-total-produced">Total produced<input id="recipe-total-produced" aria-label="Total quantity produced" type="number" min="1" value={totalProducedInput} onChange={(event) => {
              const rawValue = event.target.value;
              setTotalProducedInput(rawValue);
              const requested = Number(rawValue);
              if (requested > 0) setBatchSize(Math.max(1, Math.ceil(requested / selectedRecipe.outputQuantity)));
            }} onBlur={() => setTotalProducedInput(String(totalProduced))} onKeyDown={(event) => {
              if (event.key === "Enter") { event.preventDefault(); setTotalProducedInput(String(totalProduced)); event.currentTarget.blur(); }
            }} /></label>
            {selectedRecipeIsLocked
              ? <small title="Vanilla recipes are read-only in Vanilla and Technical Vanilla projects.">Vanilla recipe · read only</small>
              : <><button type="button" onClick={() => editRecipe(selectedRecipe)}>Edit recipe</button>{!selectedRecipeIsVanilla && <button type="button" onClick={() => void remove()}>Delete recipe</button>}</>}
          </div></div>
          <RecipeFlowCanvas rootItem={selectedRecipe.output} targetQuantity={totalProduced} recipes={treeRecipes} catalog={catalog} onRootVariantChange={setSelectedToolMaterial} onCreateRecipe={(item) => openNewRecipe(item.id)} /></>}
        </div>
      </div>}
    {isFormOpen && createPortal(<div className="dialog-backdrop" role="presentation"><section className="dialog recipe-form" role="dialog" aria-modal="true" aria-labelledby="recipe-form-title">
      <div className="dialog__header"><div><p className="dialog__eyebrow">{catalogCreation ? "Catalog" : "Recipes"}</p><h2 id="recipe-form-title">{catalogCreation ? catalogCreation.category === "tool" ? "New tool" : catalogCreation.category === "functional_block" ? "New machine" : "New item or block" : editingRecipeId === null ? "Create recipe" : "Edit recipe"}</h2></div><button className="dialog__close" type="button" aria-label="Close" onClick={catalogCreation ? cancelCatalogEntry : closeForm}>×</button></div>
      {catalogCreation ? <form className="dialog__form catalog-item-form" onSubmit={(event) => void saveCatalogEntry(event)}>
        <label className="field"><span className="field__label">Name</span><input className="field__input" value={catalogCreation.name} onChange={(event) => changeCatalogCreationName(event.target.value)} autoFocus required /></label>
        {catalogCreation.category === "functional_block"
          ? <label className="field"><span className="field__label">Machine structure</span><select className="field__input" aria-label="Machine structure" value="functional_block" disabled aria-readonly="true"><option value="functional_block">Single functional block</option></select><small className="field__hint">The structure was selected from the machine picker.</small></label>
          : <label className="field"><span className="field__label">Type</span><select className="field__input" aria-label="Type" value={catalogCreation.category} onChange={(event) => setCatalogCreation((current) => current ? { ...current, category: event.target.value, itemFamily: event.target.value === "cable" ? "cable" : current.itemFamily } : current)}><option value="item">Item</option><option value="block">Block</option><option value="cable">Cable</option><option value="pipe">Pipe</option><option value="tool">Tool</option></select><small className="field__hint">Choose the final catalog type before saving.</small></label>}
        {catalogCreation.category !== "functional_block" && <fieldset className="item-family-fields"><legend>Variant family (optional)</legend>
          {catalogCreation.category === "cable"
            ? <label className="field"><span className="field__label">Family</span><input className="field__input" aria-label="Family" value="Cable" disabled /></label>
            : <FamilyInput id="recipe-catalog-family" families={catalogFamilies(catalog)} value={catalogCreation.itemFamily} onChange={(value) => setCatalogCreation((current) => current ? { ...current, itemFamily: value } : current)} />}
          {catalogCreation.category === "tool"
            ? <ToolMaterialInput id="recipe-tool-material" items={catalog} value={catalogCreation.variantName} onCreate={createIngot} onChange={changeToolMaterial} />
            : <><label className="field"><span className="field__label">Variant / material</span><input className="field__input" value={catalogCreation.variantName} onChange={(event) => setCatalogCreation((current) => current ? { ...current, variantName: event.target.value } : current)} placeholder="Damascus Steel" /></label>{catalogCreation.category === "cable" && <label className="field"><span className="field__label">Cable density</span><select className="field__input" aria-label="Cable density" value={catalogCreation.variantSize} onChange={(event) => setCatalogCreation((current) => current ? { ...current, variantSize: event.target.value } : current)}><option value="">Select density…</option>{["1x", "2x", "4x", "8x", "16x"].map((size) => <option value={size} key={size}>{size}</option>)}</select></label>}</>}
        </fieldset>}
        {catalogCreation.category === "tool" && <fieldset className="tool-attributes"><legend>Tool durability</legend>
          <label className="field"><span className="field__label">Crafting uses</span><input className="field__input" aria-label="Crafting uses" type="number" min="-1" value={catalogCreation.craftingUses} onChange={(event) => setCatalogCreation((current) => current ? { ...current, craftingUses: Number(event.target.value) } : current)} required /><small className="field__hint">Use 0 or -1 for an infinite, non-consumable tool.</small></label>
          <label className="field"><span className="field__label">Total durability</span><input className="field__input" type="number" min="1" value={catalogCreation.totalDurability} onChange={(event) => setCatalogCreation((current) => current ? { ...current, totalDurability: Number(event.target.value) } : current)} required /></label>
          <label className="field"><span className="field__label">Durability</span><input className="field__input" type="number" min="1" value={catalogCreation.durability} onChange={(event) => setCatalogCreation((current) => current ? { ...current, durability: Number(event.target.value) } : current)} required /></label>
        </fieldset>}
        <ModNameInput id="recipe-catalog-mod" namespaces={namespaces} value={catalogCreation.modName} onChange={(value) => setCatalogCreation((current) => current ? { ...current, modName: value } : current)} onSelect={(entry) => setCatalogCreation((current) => current ? { ...current, identifierNamespace: entry.namespace, modName: entry.displayName } : current)} />
        <fieldset className="item-family-fields"><legend>Identifier (optional)</legend>
          <NamespaceInput id="recipe-catalog-namespace" value={catalogCreation.identifierNamespace} onChange={(value) => setCatalogCreation((current) => current ? { ...current, identifierNamespace: value } : current)} />
          <label className="field"><span className="field__label">Item ID</span><input className="field__input" value={catalogCreation.identifierName} onFocus={(event) => event.currentTarget.select()} onChange={(event) => changeCatalogCreationIdentifier(event.target.value)} placeholder="iron_ingot" required={Boolean(catalogCreation.identifierNamespace)} /></label>
        </fieldset>
        <label className="field"><span className="field__label">Color</span><input className="field__input catalog-item-form__color" type="color" value={catalogCreation.color} onChange={(event) => setCatalogCreation((current) => current ? { ...current, color: event.target.value } : current)} /></label>
        <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={cancelCatalogEntry}>Back to recipe</button><button className="button button--primary" type="submit">{catalogCreation.category === "functional_block" ? "Create functional block" : "Add to catalog"}</button></div>
      </form> : <form className="dialog__form" onSubmit={(event) => void save(event)}>
        <div className="recipe-form__output"><BlockCombobox id="recipe-output" label="Output item" items={catalog} value={outputItemId} familyOnly onCreate={createCatalogEntry} createOptions={[{ category: "item", label: "item" }, { category: "block", label: "block" }, { category: "tool", label: "tool" }]} onChange={setOutputItemId} /><label className="field"><span className="field__label">Output</span><input className="field__input" aria-label="Output quantity" type="number" min="1" value={outputQuantity} onChange={(event) => setOutputQuantity(Number(event.target.value))} /></label></div>
        <label className="field"><span className="field__label">Process type</span><input className="field__input" aria-label="Process type" list="recipe-process-types" value={recipeType} onChange={(event) => changeRecipeType(event.target.value)} placeholder="namespace:process_type" required /><small className="field__hint">Use a namespaced type such as minecraft:smelting or create:crushing.</small></label>
        <datalist id="recipe-process-types">{COMMON_RECIPE_TYPES.map((type) => <option value={type} key={type}>{recipeTypeLabel(type)}</option>)}</datalist>
        <fieldset><legend>Ingredients</legend><div className="recipe-form__ingredients">{ingredients.map((ingredient, index) => <div className="recipe-form__ingredient" key={index}>
          <BlockCombobox id={`recipe-ingredient-${index}`} label="Item or block" items={catalog.filter((item) => item.category !== "tool")} value={ingredient.itemId} familyOnly onCreate={createCatalogEntry} createOptions={[{ category: "item", label: "item" }, { category: "block", label: "block" }]} onChange={(itemId) => setIngredients((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, itemId } : item))} />
          {catalog.find((item) => item.id === ingredient.itemId)?.itemFamily && <label className="field"><span className="field__label">Variant (optional)</span><select className="field__input" aria-label="Ingredient variant" value={ingredient.variantName || ""} onChange={(event) => setIngredients((current) => current.map((item, itemIndex) => {
            if (itemIndex !== index) return item;
            const selected = catalog.find((candidate) => candidate.id === item.itemId);
            const variantName = event.target.value;
            const variant = variantName && selected?.itemFamily ? catalog.find((candidate) => candidate.category === selected.category && candidate.itemFamily === selected.itemFamily && candidate.variantName === variantName) : null;
            return { ...item, itemId: variant?.id ?? item.itemId, variantName };
          }))}><option value="">Use recipe material</option>{ingredientVariants(catalog, ingredient.itemId).map((variant) => <option value={variant.variantName || ""} key={variant.id}>{titleCaseDisplayName(variant.variantName || variant.name)}</option>)}</select></label>}
          <label className="field"><span className="field__label">Quantity</span><input className="field__input" aria-label="Ingredient quantity" type="number" min="1" value={ingredient.quantity} onChange={(event) => setIngredients((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item))} /></label>
          <button className="button button--secondary" type="button" onClick={() => setIngredients((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}</div><button className="button button--secondary" type="button" onClick={() => setIngredients((current) => [...current, { itemId: 0, quantity: 1 }])}>Add ingredient</button></fieldset>
        <fieldset><legend>Tools (optional)</legend><p className="recipe-form__hint">Choose the tool family first, then select the required material variant manually.</p><div className="recipe-form__ingredients">{toolIngredients.map((tool, index) => <div className="recipe-form__ingredient" key={index}>
          <label className="field"><span className="field__label">Tool family</span><select className="field__input" aria-label="Tool family" value={tool.family} onChange={(event) => setToolIngredients((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, family: event.target.value, itemId: 0 } : item))}><option value="">Select a family…</option>{toolFamilies(catalog).map((family) => <option value={family.key} key={family.key}>{family.label}</option>)}</select></label>
          <label className="field"><span className="field__label">Material variant</span><select className="field__input" aria-label="Tool material variant" value={tool.itemId} onChange={(event) => setToolIngredients((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, itemId: Number(event.target.value) } : item))} disabled={!tool.family}><option value={0}>Select a material…</option>{catalog.filter((item) => item.category === "tool" && toolFamilyKey(item) === tool.family).map((item) => <option value={item.id} key={item.id}>{item.variantName ? titleCaseDisplayName(item.variantName) : catalogDisplayName(item)}</option>)}</select></label>
          <label className="field"><span className="field__label">Uses per batch</span><input className="field__input" aria-label="Tool uses per batch" type="number" min="1" value={tool.quantity} onChange={(event) => setToolIngredients((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item))} /></label>
          <button className="button button--secondary" type="button" onClick={() => setToolIngredients((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}</div><button className="button button--secondary" type="button" onClick={() => setToolIngredients((current) => [...current, { family: "", itemId: 0, quantity: 1 }])}>Add tool</button></fieldset>
        <fieldset><legend>Additional outputs (optional)</legend><p className="recipe-form__hint">Add coproducts such as Witch Water or secondary dusts produced by the same operation.</p><div className="recipe-form__ingredients">{additionalOutputs.map((output, index) => <div className="recipe-form__ingredient" key={index}>
          <BlockCombobox id={`recipe-output-extra-${index}`} label="Additional output" items={catalog} value={output.itemId} onCreate={createCatalogEntry} createOptions={[{ category: "item", label: "item" }, { category: "block", label: "block" }, { category: "tool", label: "tool" }]} onChange={(itemId) => setAdditionalOutputs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, itemId } : item))} />
          <label className="field"><span className="field__label">Quantity</span><input className="field__input" aria-label="Additional output quantity" type="number" min="1" value={output.quantity} onChange={(event) => setAdditionalOutputs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item))} /></label>
          <button className="button button--secondary" type="button" onClick={() => setAdditionalOutputs((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}</div><button className="button button--secondary" type="button" onClick={() => setAdditionalOutputs((current) => [...current, { itemId: 0, quantity: 1 }])}>Add output</button></fieldset>
        <fieldset><legend>Machines and production time (optional)</legend><p className="recipe-form__hint">Leave this section empty for an instantaneous manual recipe. Machine recipes may have different processing times.</p><div className="recipe-form__ingredients">{processors.map((processor, index) => <div className="recipe-form__processor" key={index}>
          <MachineCombobox id={`recipe-machine-${index}`} items={catalog} multiblocks={multiblocks} value={processor} onCreateBlock={(name) => createCatalogEntry("functional_block", name)} onCreateMultiblock={createRecipeMultiblock} onChange={(machine) => setProcessors((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...machine } : item))} />
          <label className="field"><span className="field__label">Time (seconds)</span><input className="field__input" type="number" min="0" step="0.05" value={processor.productionTimeSeconds} onChange={(event) => setProcessors((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, productionTimeSeconds: Number(event.target.value) } : item))} /></label>
          <button className="button button--secondary" type="button" onClick={() => setProcessors((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}</div><button className="button button--secondary" type="button" onClick={() => setProcessors((current) => [...current, { type: "catalog_item", referenceId: 0, productionTimeSeconds: 10 }])}>Add machine</button></fieldset>
        <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={closeForm}>Cancel</button><button className="button button--primary" type="submit">{editingRecipeId === null ? "Create recipe" : "Save changes"}</button></div>
      </form>}
    </section></div>, document.fullscreenElement ?? document.body)}
  </section>;
}

function toMessage(cause: unknown): string { return cause instanceof Error ? cause.message : String(cause); }
function recipeErrorMessage(cause: unknown): string {
  return toMessage(cause);
}

function recipeVariantLabel(recipe: RecipeModel): string {
  const process = recipeTypeLabel(recipe.recipeType);
  if (recipe.sourceType === "vanilla") return `Vanilla · ${process}`;
  const processor = recipe.processors[0];
  if (!processor) return `Manual · ${process}`;
  const machine = processor.type === "catalog_item" ? catalogDisplayName(processor.item) : titleCaseDisplayName(processor.multiblock.name);
  return `${process} · ${machine}`;
}

function uniqueRecipeGroups(recipes: RecipeModel[]): RecipeModel[] {
  const seenGroups = new Set<string>();
  return recipes.filter((recipe) => {
    const group = recipeLogicalGroup(recipe);
    if (!group) return true;
    if (seenGroups.has(group)) return false;
    seenGroups.add(group);
    return true;
  });
}

function recipeLogicalGroup(recipe: RecipeModel): string | null {
  if (recipe.recipeGroup) return `recipe:${recipe.recipeGroup}`;
  if (recipe.output.category === "tool" && recipe.output.itemFamily && recipe.output.variantName) return `tool:${recipe.output.itemFamily}`;
  return null;
}

function recipeLogicalName(recipe: RecipeModel): string {
  if (recipe.output.category === "tool" && recipe.output.itemFamily) return familyDisplayName(recipe.output.itemFamily);
  return recipe.recipeGroup ? titleCaseDisplayName(recipe.recipeGroup) : catalogDisplayName(recipe.output);
}

function recipeSearchText(recipe: RecipeModel, catalog: CatalogItemModel[]): string {
  const family = recipe.output.itemFamily ? familyDisplayName(recipe.output.itemFamily) : "";
  const materials = recipe.output.category === "tool"
    ? toolMaterialVariants(catalog, recipe.output).map((item) => item.variantName || "").join(" ")
    : recipe.output.variantName || "";
  return `${recipeLogicalName(recipe)} ${catalogDisplayName(recipe.output)} ${family} ${materials} ${recipe.output.itemIdentifier || ""} ${recipe.output.modName || ""} ${recipe.recipeGroup || ""} ${recipe.recipeType || ""} ${recipeTypeLabel(recipe.recipeType)}`.toLocaleLowerCase();
}

function recipeLogicalVariantCount(recipes: RecipeModel[], catalog: CatalogItemModel[], recipe: RecipeModel): number {
  if (recipe.output.category === "tool" && recipe.output.itemFamily) return toolMaterialVariants(catalog, recipe.output).length;
  return recipe.recipeGroup ? recipeVariantCount(recipes, recipe.recipeGroup) : 1;
}

function recipeLogicalVariantLabel(recipes: RecipeModel[], catalog: CatalogItemModel[], recipe: RecipeModel): string {
  const count = recipeLogicalVariantCount(recipes, catalog, recipe);
  if (count <= 1) return recipeVariantLabel(recipe);
  return `${count} ${recipe.output.category === "tool" ? "materials" : "variants"}`;
}

function toolMaterialVariants(catalog: CatalogItemModel[], output: CatalogItemModel): CatalogItemModel[] {
  if (!output.itemFamily) return [output];
  return catalog.filter((item) => item.category === "tool" && item.itemFamily === output.itemFamily && item.variantName)
    .filter((item, index, items) => items.findIndex((candidate) => candidate.variantName === item.variantName) === index)
    .sort((left, right) => (left.variantName || "").localeCompare(right.variantName || ""));
}

function toolFamilyKey(item: CatalogItemModel): string {
  return item.itemFamily ? `family:${item.itemFamily}` : `item:${item.id}`;
}

function toolFamilies(catalog: CatalogItemModel[]): Array<{ key: string; label: string }> {
  const families = new Map<string, string>();
  for (const item of catalog.filter((candidate) => candidate.category === "tool")) {
    const key = toolFamilyKey(item);
    if (!families.has(key)) families.set(key, item.itemFamily ? familyDisplayName(item.itemFamily) : catalogDisplayName(item));
  }
  return [...families.entries()].map(([key, label]) => ({ key, label })).sort((left, right) => left.label.localeCompare(right.label));
}

function ingredientVariants(catalog: CatalogItemModel[], itemId: number): CatalogItemModel[] {
  const selected = catalog.find((item) => item.id === itemId);
  if (!selected?.itemFamily) return [];
  return catalog.filter((item) => item.category === selected.category && item.itemFamily === selected.itemFamily && item.variantName)
    .filter((item, index, items) => items.findIndex((candidate) => candidate.variantName === item.variantName) === index)
    .sort((left, right) => (left.variantName || "").localeCompare(right.variantName || ""));
}

function materializeToolRecipe(recipe: RecipeModel, material: string, catalog: CatalogItemModel[]): RecipeModel {
  const sourceMaterial = recipe.output.variantName;
  if (recipe.output.category !== "tool" || !recipe.output.itemFamily || !sourceMaterial || !material || material === sourceMaterial) return recipe;
  const replace = (item: CatalogItemModel): CatalogItemModel => {
    if (!item.itemFamily || item.variantName !== sourceMaterial) return item;
    return catalog.find((candidate) => candidate.itemFamily === item.itemFamily && candidate.variantName === material && candidate.category === item.category) || item;
  };
  const output = replace(recipe.output);
  return {
    ...recipe,
    output,
    ingredients: recipe.ingredients.map((ingredient) => ({ ...ingredient, item: replace(ingredient.item) })),
    additionalOutputs: recipe.additionalOutputs.map((additionalOutput) => ({ ...additionalOutput, item: replace(additionalOutput.item) })),
  };
}

function recipeVariantCount(recipes: RecipeModel[], group: string): number {
  return new Set(recipes.filter((recipe) => recipe.recipeGroup === group).map((recipe) =>
    recipe.output.variantName || recipe.output.itemIdentifier || String(recipe.output.id))).size;
}

function recipeGroupVariants(recipes: RecipeModel[], group: string): RecipeModel[] {
  return recipes.filter((recipe) => recipe.recipeGroup === group);
}
