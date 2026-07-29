import { FormEvent, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { CatalogCategory, CatalogItemModel } from "../../models/catalog.model";
import type { ProjectModel } from "../../models/project.model";
import type { RecipeModel } from "../../models/recipe.model";
import type { MultiblockModel } from "../../models/multiblock.model";
import { representativeSymbol } from "../../utils/representative-symbol";
import { BlockCombobox } from "../catalog/BlockCombobox";
import { createCatalogItem, listCompatibleCatalog, listMultiblocks } from "../catalog/catalog.repository";
import { createRecipe, deleteRecipe, listRecipes, updateRecipe } from "./recipes.repository";
import { useNotifications } from "../notifications/NotificationCenter";
import { RecipeFlowCanvas } from "./RecipeFlowCanvas";
import { catalogDisplayName, titleCaseDisplayName } from "../../utils/catalog-display";

interface RecipesViewProps { project: ProjectModel; navigationRequest?: { recipeId: number; nonce: number } | null }
interface ProcessorDraft {
  type: "catalog_item" | "multiblock";
  referenceId: number;
  productionTimeSeconds: number;
}

export function RecipesView({ project, navigationRequest }: RecipesViewProps) {
  const { notify } = useNotifications();
  const [catalog, setCatalog] = useState<CatalogItemModel[]>([]);
  const [recipes, setRecipes] = useState<RecipeModel[]>([]);
  const [recipeQuery, setRecipeQuery] = useState("");
  const [multiblocks, setMultiblocks] = useState<MultiblockModel[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState<number | null>(null);
  const [batchSize, setBatchSize] = useState(1);
  const [totalProducedInput, setTotalProducedInput] = useState("1");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<number | null>(null);
  const [outputItemId, setOutputItemId] = useState(0);
  const [outputQuantity, setOutputQuantity] = useState(1);
  const [ingredients, setIngredients] = useState([{ itemId: 0, quantity: 1 }]);
  const [additionalOutputs, setAdditionalOutputs] = useState<Array<{ itemId: number; quantity: number }>>([]);
  const [processors, setProcessors] = useState<ProcessorDraft[]>([{ type: "catalog_item", referenceId: 0, productionTimeSeconds: 10 }]);
  const [error, setError] = useState<string | null>(null);

  async function load(): Promise<void> {
    const [items, structures, loadedRecipes] = await Promise.all([listCompatibleCatalog(project), listMultiblocks(), listRecipes(project.id)]);
    setCatalog(items); setMultiblocks(structures); setRecipes(loadedRecipes);
    setSelectedRecipeId((current) => current && loadedRecipes.some((item) => item.id === current) ? current : loadedRecipes[0]?.id ?? null);
  }

  useEffect(() => { void load().catch((cause) => setError(toMessage(cause))); }, [project.id]);
  const selectedRecipe = useMemo(() => recipes.find((item) => item.id === selectedRecipeId) ?? null, [recipes, selectedRecipeId]);
  const treeRecipes = useMemo(() => selectedRecipe
    ? [...recipes.filter((recipe) => recipe.id !== selectedRecipe.id), selectedRecipe]
    : recipes, [recipes, selectedRecipe]);
  const filteredRecipes = useMemo(() => {
    const query = recipeQuery.trim().toLocaleLowerCase();
    if (!query) return recipes;
    return recipes.filter((recipe) => `${catalogDisplayName(recipe.output)} ${recipe.output.itemIdentifier || ""} ${recipe.output.modName || ""}`.toLocaleLowerCase().includes(query));
  }, [recipes, recipeQuery]);
  const selectedRecipeIsVanilla = selectedRecipe?.sourceType === "vanilla";
  const selectedRecipeIsLocked = selectedRecipeIsVanilla && project.survivalType !== "modpack";
  useEffect(() => {
    if (navigationRequest && recipes.some((recipe) => recipe.id === navigationRequest.recipeId)) setSelectedRecipeId(navigationRequest.recipeId);
  }, [navigationRequest?.nonce, recipes]);
  useEffect(() => {
    if (selectedRecipe) { setBatchSize(1); setTotalProducedInput(String(selectedRecipe.outputQuantity)); }
  }, [selectedRecipe?.id]);
  const totalProduced = selectedRecipe ? batchSize * selectedRecipe.outputQuantity : 0;

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const validIngredients = ingredients.filter((item) => item.itemId > 0 && item.quantity > 0);
    const validAdditionalOutputs = additionalOutputs.filter((item) => item.itemId > 0 && item.quantity > 0);
    if (!outputItemId || ingredients.some((item) => item.itemId > 0 && item.quantity <= 0)) return;
    if (validAdditionalOutputs.length !== additionalOutputs.length) return;
    if (validIngredients.some((item) => item.itemId === outputItemId)) {
      const message = "An item cannot directly require itself.";
      setError(message); notify("warning", "Invalid recipe", message); return;
    }
    try {
      const validProcessors = processors.filter((item) => item.referenceId > 0 && item.productionTimeSeconds >= 0);
      const input = { outputItemId, outputQuantity, ingredients: validIngredients, additionalOutputs: validAdditionalOutputs, processors: validProcessors };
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
    setIsFormOpen(false); setEditingRecipeId(null); setOutputItemId(0); setOutputQuantity(1); setIngredients([{ itemId: 0, quantity: 1 }]); setAdditionalOutputs([]);
    setProcessors([{ type: "catalog_item", referenceId: 0, productionTimeSeconds: 10 }]);
  }

  function openNewRecipe(outputId = 0): void {
    const craftingTable = catalog.find((item) => item.itemIdentifier === "minecraft:crafting_table");
    setEditingRecipeId(null); setOutputItemId(outputId); setOutputQuantity(1);
    setIngredients([{ itemId: 0, quantity: 1 }]); setAdditionalOutputs([]);
    setProcessors([{ type: "catalog_item", referenceId: craftingTable?.id ?? 0, productionTimeSeconds: craftingTable ? 0 : 10 }]);
    setError(null); setIsFormOpen(true);
  }

  async function createCatalogEntry(category: CatalogCategory, name: string): Promise<CatalogItemModel> {
    const toolAttributes = category === "tool" ? { craftingUses: 1, totalDurability: 1, durability: 1 } : {};
    const id = await createCatalogItem({ name, category, itemIdentifier: null, modName: null, color: "#8fd694", ...toolAttributes });
    const item: CatalogItemModel = {
      id, name: name.trim(), category, itemIdentifier: null, modName: null, color: "#8fd694",
      minecraftVersion: null, sourceType: "manual", sourceId: null,
      ...toolAttributes,
    };
    setCatalog((current) => [...current, item]);
    notify("success", "Catalog entry created", `${catalogDisplayName(item)} was added as ${category.replace("_", " ")} and selected.`);
    return item;
  }

  async function createMachine(index: number): Promise<void> {
    const name = window.prompt("Machine name");
    if (!name?.trim()) return;
    try {
      const item = await createCatalogEntry("functional_block", name);
      setProcessors((current) => current.map((processor, processorIndex) => processorIndex === index
        ? { ...processor, type: "catalog_item", referenceId: item.id }
        : processor));
    } catch (cause) {
      const message = toMessage(cause);
      setError(message); notify("error", "Could not create machine", message);
    }
  }

  function editRecipe(recipe: RecipeModel): void {
    setEditingRecipeId(recipe.id); setOutputItemId(recipe.output.id); setOutputQuantity(recipe.outputQuantity);
    setIngredients(recipe.ingredients.map((ingredient) => ({ itemId: ingredient.item.id, quantity: ingredient.quantity })));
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
            <span>{representativeSymbol(catalogDisplayName(recipe.output))}</span><span><strong>{catalogDisplayName(recipe.output)}</strong><small>{recipeVariantLabel(recipe)} · {recipe.ingredients.length} ingredients</small></span><b>×{recipe.outputQuantity}</b>
          </button>,
        )}{!filteredRecipes.length && <p className="recipes-view__no-results">No recipes match “{recipeQuery.trim()}”.</p>}</aside>
        <div className="recipes-view__canvas">
          {selectedRecipe && <><div className="recipes-view__canvas-header"><div><small>Production tree</small><h3>{catalogDisplayName(selectedRecipe.output)}</h3></div><div className="recipes-view__target">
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
          <RecipeFlowCanvas rootItem={selectedRecipe.output} targetQuantity={totalProduced} recipes={treeRecipes} onCreateRecipe={(item) => openNewRecipe(item.id)} /></>}
        </div>
      </div>}
    {isFormOpen && createPortal(<div className="dialog-backdrop" role="presentation"><section className="dialog recipe-form" role="dialog" aria-modal="true" aria-labelledby="recipe-form-title">
      <div className="dialog__header"><div><p className="dialog__eyebrow">Recipes</p><h2 id="recipe-form-title">{editingRecipeId === null ? "Create recipe" : "Edit recipe"}</h2></div><button className="dialog__close" type="button" aria-label="Close" onClick={closeForm}>×</button></div>
      <form className="dialog__form" onSubmit={(event) => void save(event)}>
        <div className="recipe-form__output"><BlockCombobox id="recipe-output" label="Output item" items={catalog} value={outputItemId} onCreate={createCatalogEntry} createOptions={[{ category: "item", label: "item" }, { category: "block", label: "block" }, { category: "tool", label: "tool" }]} onChange={setOutputItemId} /><label className="field"><span className="field__label">Output</span><input className="field__input" aria-label="Output quantity" type="number" min="1" value={outputQuantity} onChange={(event) => setOutputQuantity(Number(event.target.value))} /></label></div>
        <fieldset><legend>Ingredients</legend><div className="recipe-form__ingredients">{ingredients.map((ingredient, index) => <div className="recipe-form__ingredient" key={index}>
          <BlockCombobox id={`recipe-ingredient-${index}`} label="Item or block" items={catalog} value={ingredient.itemId} onCreate={createCatalogEntry} createOptions={[{ category: "item", label: "item" }, { category: "block", label: "block" }, { category: "tool", label: "tool" }]} onChange={(itemId) => setIngredients((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, itemId } : item))} />
          <label className="field"><span className="field__label">{catalog.find((item) => item.id === ingredient.itemId)?.category === "tool" ? "Uses per batch" : "Quantity"}</span><input className="field__input" aria-label={catalog.find((item) => item.id === ingredient.itemId)?.category === "tool" ? "Tool uses per batch" : "Ingredient quantity"} type="number" min="1" value={ingredient.quantity} onChange={(event) => setIngredients((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item))} /></label>
          <button className="button button--secondary" type="button" onClick={() => setIngredients((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}</div><button className="button button--secondary" type="button" onClick={() => setIngredients((current) => [...current, { itemId: 0, quantity: 1 }])}>Add ingredient</button></fieldset>
        <fieldset><legend>Additional outputs (optional)</legend><p className="recipe-form__hint">Add coproducts such as Witch Water or secondary dusts produced by the same operation.</p><div className="recipe-form__ingredients">{additionalOutputs.map((output, index) => <div className="recipe-form__ingredient" key={index}>
          <BlockCombobox id={`recipe-output-extra-${index}`} label="Additional output" items={catalog} value={output.itemId} onCreate={createCatalogEntry} createOptions={[{ category: "item", label: "item" }, { category: "block", label: "block" }, { category: "tool", label: "tool" }]} onChange={(itemId) => setAdditionalOutputs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, itemId } : item))} />
          <label className="field"><span className="field__label">Quantity</span><input className="field__input" aria-label="Additional output quantity" type="number" min="1" value={output.quantity} onChange={(event) => setAdditionalOutputs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item))} /></label>
          <button className="button button--secondary" type="button" onClick={() => setAdditionalOutputs((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}</div><button className="button button--secondary" type="button" onClick={() => setAdditionalOutputs((current) => [...current, { itemId: 0, quantity: 1 }])}>Add output</button></fieldset>
        <fieldset><legend>Machines and production time (optional)</legend><p className="recipe-form__hint">Leave this section empty for an instantaneous manual recipe. Machine recipes may have different processing times.</p><div className="recipe-form__ingredients">{processors.map((processor, index) => <div className="recipe-form__processor" key={index}>
          <label className="field"><span className="field__label">Machine</span><select className="field__input" value={`${processor.type}:${processor.referenceId}`} onChange={(event) => {
            if (event.target.value === "__create__") { void createMachine(index); return; }
            const [type, rawId] = event.target.value.split(":") as ["catalog_item" | "multiblock", string];
            setProcessors((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, type, referenceId: Number(rawId) } : item));
          }}><option value="catalog_item:0">Select a machine…</option><optgroup label="Functional blocks">{catalog.filter((item) => item.category === "functional_block").map((item) => <option key={`item-${item.id}`} value={`catalog_item:${item.id}`}>{catalogDisplayName(item)}</option>)}</optgroup><optgroup label="Multiblocks">{multiblocks.map((item) => <option key={`multiblock-${item.id}`} value={`multiblock:${item.id}`}>{titleCaseDisplayName(item.name)}</option>)}</optgroup><option value="__create__">＋ Add new functional block…</option></select></label>
          <label className="field"><span className="field__label">Time (seconds)</span><input className="field__input" type="number" min="0" step="0.05" value={processor.productionTimeSeconds} onChange={(event) => setProcessors((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, productionTimeSeconds: Number(event.target.value) } : item))} /></label>
          <button className="button button--secondary" type="button" onClick={() => setProcessors((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}</div><button className="button button--secondary" type="button" onClick={() => setProcessors((current) => [...current, { type: "catalog_item", referenceId: 0, productionTimeSeconds: 10 }])}>Add machine</button></fieldset>
        <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={closeForm}>Cancel</button><button className="button button--primary" type="submit">{editingRecipeId === null ? "Create recipe" : "Save changes"}</button></div>
      </form>
    </section></div>, document.fullscreenElement ?? document.body)}
  </section>;
}

function toMessage(cause: unknown): string { return cause instanceof Error ? cause.message : String(cause); }
function recipeErrorMessage(cause: unknown): string {
  return toMessage(cause);
}

function recipeVariantLabel(recipe: RecipeModel): string {
  if (recipe.sourceType === "vanilla") return "Vanilla";
  const processor = recipe.processors[0];
  if (!processor) return "Manual";
  return processor.type === "catalog_item" ? catalogDisplayName(processor.item) : titleCaseDisplayName(processor.multiblock.name);
}
