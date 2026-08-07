import { FormEvent, useEffect, useState } from "react";
import type { CatalogCategory, CatalogItemModel } from "../../models/catalog.model";
import type { MultiblockModel } from "../../models/multiblock.model";
import type { ProjectModel } from "../../models/project.model";
import type { RecipeModel } from "../../models/recipe.model";
import { representativeSymbol } from "../../utils/representative-symbol";
import { contrastColor } from "../../utils/contrast-color";
import { catalogDisplayName, familyDisplayName, normalizeFamilyName, titleCaseDisplayName } from "../../utils/catalog-display";
import { BlockCombobox } from "./BlockCombobox";
import { createCatalogItem, createMultiblock, deleteCatalogItem, deleteMultiblock, listCatalogNamespaces, listCompatibleCatalog, listMultiblocks, updateCatalogItem, updateMultiblock, updateToolMaterialAttributes } from "./catalog.repository";
import type { CatalogNamespaceModel } from "./catalog.repository";
import { NamespaceInput } from "./NamespaceInput";
import { ModNameInput } from "./ModNameInput";
import { FamilyInput, catalogFamilies } from "./FamilyInput";
import { ingotName, ToolMaterialInput } from "./ToolMaterialInput";
import { useNotifications } from "../notifications/NotificationCenter";
import { listRecipes } from "../recipes/recipes.repository";
import { recipeTypeLabel } from "../../utils/recipe-type";
import { composeItemIdentifier, splitItemIdentifier } from "../../utils/item-identifier";
import { inferToolNameFields, itemIdFromName, nameFromItemId, normalizeItemIdInput } from "../../utils/catalog-autofill";

interface CatalogViewProps { project: ProjectModel; onOpenRecipe?: (recipeId: number) => void }
const BUILT_IN_CATEGORIES = ["item", "block", "functional_block", "cable", "pipe", "tool"];

export function CatalogView({ project, onOpenRecipe }: CatalogViewProps) {
  const { notify } = useNotifications();
  const [catalog, setCatalog] = useState<CatalogItemModel[]>([]);
  const [namespaces, setNamespaces] = useState<CatalogNamespaceModel[]>([]);
  const [multiblocks, setMultiblocks] = useState<MultiblockModel[]>([]);
  const [recipes, setRecipes] = useState<RecipeModel[]>([]);
  const [itemQuery, setItemQuery] = useState("");
  const [toolQuery, setToolQuery] = useState("");
  const [machineQuery, setMachineQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isItemFormOpen, setIsItemFormOpen] = useState(false);
  const [viewingItem, setViewingItem] = useState<CatalogItemModel | null>(null);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [itemName, setItemName] = useState("");
  const [identifierNamespace, setIdentifierNamespace] = useState("");
  const [identifierName, setIdentifierName] = useState("");
  const [modName, setModName] = useState("");
  const [category, setCategory] = useState<CatalogCategory>("block");
  const [customCategory, setCustomCategory] = useState("");
  const [color, setColor] = useState("#8fd694");
  const [craftingUses, setCraftingUses] = useState(1);
  const [totalDurability, setTotalDurability] = useState(1);
  const [durability, setDurability] = useState(1);
  const [itemFamily, setItemFamily] = useState("");
  const [variantName, setVariantName] = useState("");
  const [variantSize, setVariantSize] = useState("");
  const [isMultiblockFormOpen, setIsMultiblockFormOpen] = useState(false);
  const [viewingMultiblock, setViewingMultiblock] = useState<MultiblockModel | null>(null);
  const [machineKind, setMachineKind] = useState<"functional_block" | "multiblock">("functional_block");
  const [editingMultiblockId, setEditingMultiblockId] = useState<number | null>(null);
  const [multiblockName, setMultiblockName] = useState("");
  const [dimensions, setDimensions] = useState({ width: 1, depth: 1, height: 1 });
  const [canShareWalls, setCanShareWalls] = useState(false);
  const [requirements, setRequirements] = useState([{ itemId: 0, quantity: 1 }]);

  async function load(): Promise<void> {
    const [items, structures, loadedRecipes, loadedNamespaces] = await Promise.all([listCompatibleCatalog(project), listMultiblocks(), listRecipes(project.id), listCatalogNamespaces()]);
    setCatalog(items); setMultiblocks(structures); setRecipes(loadedRecipes); setNamespaces(loadedNamespaces);
  }
  useEffect(() => { void load().catch((cause) => setError(toMessage(cause))); }, [project.id]);

  async function createRequirementBlock(_: CatalogCategory, name: string): Promise<CatalogItemModel> {
    const trimmedName = name.trim();
    const id = await createCatalogItem({ name: trimmedName, category: "block", itemIdentifier: null, modName: null, color: "#8fd694" });
    const item: CatalogItemModel = {
      id, name: trimmedName, category: "block", itemIdentifier: null, modName: null, color: "#8fd694",
      minecraftVersion: null, sourceType: "manual", sourceId: null,
    };
    setCatalog((current) => [...current, item]);
    notify("success", "Block created", `${catalogDisplayName(item)} was added to the catalog and selected.`);
    return item;
  }

  async function createToolIngot(name: string): Promise<CatalogItemModel | null> {
    const savedName = ingotName(name);
    const material = savedName.replace(/\s+ingot$/iu, "").trim().toLocaleLowerCase().replace(/\s+/gu, "_");
    try {
      const id = await createCatalogItem({ name: savedName, category: "item", itemIdentifier: null, modName: null, color: "#d8a887", itemFamily: "ingot", variantName: material });
      const item: CatalogItemModel = { id, name: savedName, category: "item", itemIdentifier: null, modName: null, color: "#d8a887", minecraftVersion: null, sourceType: "manual", sourceId: null, itemFamily: "ingot", variantName: material };
      setCatalog((current) => [...current, item]);
      notify("success", "Ingot created", `${catalogDisplayName(item)} was added to the catalog and selected.`);
      return item;
    } catch (cause) { const text = toMessage(cause); setError(text); notify("error", "Could not create ingot", text); return null; }
  }

  async function saveItem(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!itemName.trim()) return;
    const savedCategory = category === "__custom__" ? customCategory.trim() : category;
    if (!savedCategory) return;
    const savedName = itemName.trim();
    try {
      const input = {
        name: itemName, itemIdentifier: identifierNamespace.trim() ? composeItemIdentifier(identifierNamespace, identifierName) : null, modName: modName || null, category: savedCategory, color,
        craftingUses: savedCategory === "tool" ? craftingUses : null,
        totalDurability: savedCategory === "tool" ? totalDurability : null,
        durability: savedCategory === "tool" ? durability : null,
        itemFamily: savedCategory === "cable" ? "cable" : itemFamily ? normalizeFamilyName(itemFamily) : null,
        variantName: savedCategory === "cable" ? [variantName.trim(), variantSize].filter(Boolean).join(":") || null : variantName || null,
      };
      if (editingItemId === null) await createCatalogItem(input); else await updateCatalogItem(editingItemId, input);
      if (savedCategory === "tool" && variantName.trim()) {
        await updateToolMaterialAttributes(variantName, { craftingUses, totalDurability, durability });
      }
      const action = editingItemId === null ? "created" : "updated";
      closeItemForm(); setIsMultiblockFormOpen(false);
      await load(); setMessage(`Catalog item ${action}.`); setError(null);
      notify("success", `Catalog item ${action}`, `${savedName} was ${action}.`);
    } catch (cause) { const text = toMessage(cause); setError(text); notify("error", "Could not create catalog item", text); }
  }

  function editItem(item: CatalogItemModel): void {
    const identifier = splitItemIdentifier(item.itemIdentifier);
    setEditingItemId(item.id); setItemName(item.name); setIdentifierNamespace(identifier.namespace); setIdentifierName(identifier.name);
    setModName(item.modName || ""); setCategory(item.category); setColor(item.color || "#8fd694");
    setCraftingUses(item.craftingUses ?? 1); setTotalDurability(item.totalDurability || 1); setDurability(item.durability || 1);
    const cableVariant = item.category === "cable" ? splitCableVariant(item.variantName, item.name) : null;
    setItemFamily(item.category === "cable" ? "cable" : item.itemFamily || "");
    setVariantName(cableVariant?.material ?? item.variantName ?? ""); setVariantSize(cableVariant?.size ?? "");
    if (item.category === "functional_block") {
      setMachineKind("functional_block"); setIsMultiblockFormOpen(true);
    } else {
      setIsItemFormOpen(true);
    }
  }

  function changeToolMaterial(value: string): void {
    const matchingTool = catalog.find((item) => item.category === "tool" && item.variantName === value);
    setVariantName(value);
    if (!matchingTool) return;
    setCraftingUses(matchingTool.craftingUses ?? 1);
    setTotalDurability(matchingTool.totalDurability ?? 1);
    setDurability(matchingTool.durability ?? 1);
  }

  function closeItemForm(): void {
    setIsItemFormOpen(false); setEditingItemId(null); setItemName(""); setIdentifierNamespace(""); setIdentifierName("");
    setModName(""); setCategory("block"); setCustomCategory(""); setColor("#8fd694");
    setCraftingUses(1); setTotalDurability(1); setDurability(1);
    setItemFamily(""); setVariantName(""); setVariantSize("");
  }

  function changeItemName(value: string): void {
    setItemName(value);
    setIdentifierName(itemIdFromName(value));
    if (category !== "tool") return;
    const inferred = inferToolNameFields(value, catalog);
    if (inferred) { setItemFamily(inferred.itemFamily); changeToolMaterial(inferred.variantName); }
  }

  function changeIdentifierName(value: string): void {
    const normalized = normalizeItemIdInput(value);
    setIdentifierName(normalized);
    const inferredName = nameFromItemId(normalized);
    setItemName(inferredName);
    if (category !== "tool") return;
    const inferred = inferToolNameFields(inferredName, catalog);
    if (inferred) { setItemFamily(inferred.itemFamily); changeToolMaterial(inferred.variantName); }
  }

  async function removeItem(item: CatalogItemModel): Promise<void> {
    const linkedMultiblocks = multiblocks.filter((multiblock) => multiblock.requirements.some((requirement) => requirement.item.id === item.id));
    const linkedRecipes = recipes.filter((recipe) => recipe.output.id === item.id || recipe.ingredients.some((ingredient) => ingredient.item.id === item.id) || recipe.additionalOutputs.some((output) => output.item.id === item.id) || recipe.processors.some((processor) => processor.type === "catalog_item" && processor.item.id === item.id));
    if (linkedMultiblocks.length || linkedRecipes.length) {
      const dependencies = [
        linkedMultiblocks.length ? `${linkedMultiblocks.length} multiblock${linkedMultiblocks.length === 1 ? "" : "s"}` : "",
        linkedRecipes.length ? `${linkedRecipes.length} recipe${linkedRecipes.length === 1 ? "" : "s"}` : "",
      ].filter(Boolean).join(" and ");
      setViewingItem(item);
      const text = `${catalogDisplayName(item)} is still referenced by ${dependencies}. Replace those references before deleting it.`;
      setError(text); notify("warning", "Catalog item is still in use", text); return;
    }
    if (!window.confirm(`Delete ${item.name}?`)) return;
    try { await deleteCatalogItem(item.id); await load(); setMessage(`${item.name} deleted.`); notify("success", "Catalog item deleted", `${item.name} was removed.`); }
    catch (cause) { const text = `It may be used by a recipe or multiblock. ${toMessage(cause)}`; setError(`Could not delete ${item.name}. ${text}`); notify("error", `Could not delete ${item.name}`, text); }
  }

  async function saveMultiblock(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const valid = requirements.filter((item) => item.itemId > 0 && item.quantity > 0);
    if (!multiblockName.trim() || valid.length !== requirements.length) return;
    const savedName = multiblockName.trim();
    const input = { name: multiblockName, widthBlocks: dimensions.width, depthBlocks: dimensions.depth, heightBlocks: dimensions.height, canShareWalls, requirements: valid };
    try {
      if (editingMultiblockId === null) await createMultiblock(input); else await updateMultiblock(editingMultiblockId, input);
      const action = editingMultiblockId === null ? "created" : "updated";
      closeMultiblockForm(); await load(); setMessage("Multiblock saved."); setError(null);
      notify("success", `Multiblock ${action}`, `${savedName} was ${action}.`);
    } catch (cause) { const text = toMessage(cause); setError(text); notify("error", "Could not save multiblock", text); }
  }

  function editMultiblock(item: MultiblockModel): void {
    setEditingMultiblockId(item.id); setMultiblockName(item.name);
    setDimensions({ width: item.widthBlocks, depth: item.depthBlocks, height: item.heightBlocks });
    setCanShareWalls(item.canShareWalls);
    setRequirements(item.requirements.map((requirement) => ({ itemId: requirement.item.id, quantity: requirement.quantity })));
    setIsMultiblockFormOpen(true);
  }
  function closeMultiblockForm(): void {
    setIsMultiblockFormOpen(false); setEditingItemId(null); setEditingMultiblockId(null); setMultiblockName("");
    setItemName(""); setIdentifierNamespace(""); setIdentifierName(""); setModName(""); setCategory("block"); setCustomCategory(""); setColor("#8fd694");
    setCraftingUses(1); setTotalDurability(1); setDurability(1);
    setItemFamily(""); setVariantName(""); setVariantSize("");
    setMachineKind("functional_block"); setDimensions({ width: 1, depth: 1, height: 1 }); setCanShareWalls(false); setRequirements([{ itemId: 0, quantity: 1 }]);
  }
  async function removeMultiblock(item: MultiblockModel): Promise<void> {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    try { await deleteMultiblock(item.id); await load(); notify("success", "Multiblock deleted", `${item.name} was removed.`); }
    catch (cause) { const text = toMessage(cause); setError(text); notify("error", "Could not delete multiblock", text); }
  }

  const catalogItems = catalog.filter((item) => item.category !== "functional_block" && item.category !== "tool");
  const tools = catalog.filter((item) => item.category === "tool");
  const functionalBlocks = catalog.filter((item) => item.category === "functional_block");
  const filteredCatalogItems = catalogItems.filter((item) => matchesCatalogQuery(item, itemQuery));
  const filteredTools = tools.filter((item) => matchesCatalogQuery(item, toolQuery));
  const filteredFunctionalBlocks = functionalBlocks.filter((item) => matchesCatalogQuery(item, machineQuery));
  const filteredMultiblocks = multiblocks.filter((item) => matchesMultiblockQuery(item, machineQuery));

  return <section className="catalog-view" aria-labelledby="catalog-view-title">
    <div className="catalog-view__summary"><div><h2 id="catalog-view-title">Item catalog</h2><p>Add the items, blocks, machines, cables, pipes, and tools used by this planner.</p></div>
      <div className="catalog-view__counts"><span><strong>{catalogItems.length}</strong> items</span><span><strong>{tools.length}</strong> tools</span><span><strong>{functionalBlocks.length + multiblocks.length}</strong> machines</span></div>
    </div>
    {message && <p className="catalog-view__notice" role="status">{message}</p>}
    {error && <p className="catalog-view__notice catalog-view__notice--error" role="alert">{error}</p>}
    <div className="catalog-view__lists">
      <section><div className="multiblock-list__header"><div><h3>Items and blocks</h3><span>{catalogItems.length} total</span></div><button className="button button--secondary" type="button" onClick={() => { setCategory("item"); setIsItemFormOpen(true); }}>New item or block</button></div>
        <CatalogSearch label="Search items and blocks" value={itemQuery} onChange={setItemQuery} />
        <FamilyCatalog items={filteredCatalogItems} emptyMessage={itemQuery.trim() ? "No items or blocks match this search." : "No items or blocks yet."} onView={setViewingItem} onEdit={editItem} onRemove={removeItem} />
      </section>
      <section><div className="multiblock-list__header"><div><h3>Tools</h3><span>{tools.length} total</span></div><button className="button button--secondary" type="button" onClick={() => { setCategory("tool"); setIsItemFormOpen(true); }}>New tool</button></div>
        <CatalogSearch label="Search tools" value={toolQuery} onChange={setToolQuery} />
        <FamilyCatalog items={filteredTools} emptyMessage={toolQuery.trim() ? "No tools match this search." : "No tools yet."} onView={setViewingItem} onEdit={editItem} onRemove={removeItem} />
      </section>
      <section className="machine-list"><div className="multiblock-list__header"><div><h3>Machines</h3><span>Functional blocks and multiblocks</span></div><button className="button button--secondary" type="button" onClick={() => { setMachineKind("functional_block"); setCategory("functional_block"); setIsMultiblockFormOpen(true); }}>New machine</button></div>
        <CatalogSearch label="Search machines" value={machineQuery} onChange={setMachineQuery} />
        {filteredFunctionalBlocks.length || filteredMultiblocks.length ? <ul>
          {filteredFunctionalBlocks.map((item) => <li className="machine-list__item" key={`item-${item.id}`}><div className="machine-list__heading"><div><strong>{catalogDisplayName(item)}</strong><span>{item.modName || "Manual"} · Functional block</span></div><div className="catalog-item__actions"><IconAction icon="pi-eye" label="View" onClick={() => setViewingItem(item)} />{item.sourceType === "manual" && <><IconAction icon="pi-pencil" label="Edit" onClick={() => editItem(item)} /><IconAction icon="pi-trash" label="Delete" onClick={() => void removeItem(item)} /></>}</div></div><MachineCapabilities recipes={recipes.filter((recipe) => recipe.processors.some((processor) => processor.type === "catalog_item" && processor.item.id === item.id))} /></li>)}
          {filteredMultiblocks.map((item) => <li className="machine-list__item" key={`multiblock-${item.id}`}><div className="machine-list__heading"><div><strong>{titleCaseDisplayName(item.name)}</strong><span>{item.widthBlocks} × {item.depthBlocks} × {item.heightBlocks} · Multiblock</span></div><div className="multiblock-list__actions catalog-item__actions"><IconAction icon="pi-eye" label="View" onClick={() => setViewingMultiblock(item)} /><IconAction icon="pi-pencil" label="Edit" onClick={() => editMultiblock(item)} /><IconAction icon="pi-trash" label="Delete" onClick={() => void removeMultiblock(item)} /></div></div><MachineCapabilities recipes={recipes.filter((recipe) => recipe.processors.some((processor) => processor.type === "multiblock" && processor.multiblock.id === item.id))} /></li>)}
        </ul> : <p>{machineQuery.trim() ? "No machines match this search." : "No machines yet. Add a functional block or multiblock."}</p>}
      </section>
    </div>
    {isItemFormOpen && <div className="dialog-backdrop" role="presentation"><section className={`dialog dialog--catalog-item${category === "cable" ? " dialog--catalog-cable" : ""}`} role="dialog" aria-modal="true" aria-labelledby="item-form-title"><div className="dialog__header"><div><p className="dialog__eyebrow">Catalog</p><h2 id="item-form-title">{editingItemId === null ? "New item or block" : "Edit item or block"}</h2></div><button className="dialog__close" type="button" aria-label="Close" onClick={closeItemForm}>×</button></div><form className="dialog__form catalog-item-form" onSubmit={(event) => void saveItem(event)}>
      <label className="field"><span className="field__label">Name</span><input className="field__input" value={itemName} onChange={(event) => changeItemName(event.target.value)} autoFocus required /></label>
      <label className="field"><span className="field__label">Type</span><select className="field__input" value={category} onChange={(event) => { const next = event.target.value; setCategory(next); if (next === "cable") setItemFamily("cable"); }}><option value="item">Item</option><option value="block">Block</option><option value="tool">Tool</option><option value="cable">Cable</option><option value="pipe">Pipe</option>{[...new Set(catalog.map((item) => item.category))].filter((item) => !BUILT_IN_CATEGORIES.includes(item)).map((item) => <option value={item} key={item}>{categoryLabel(item)}</option>)}<option value="__custom__">＋ Add custom type…</option></select></label>
      {category === "__custom__" && <label className="field"><span className="field__label">Custom type</span><input className="field__input" value={customCategory} onChange={(event) => setCustomCategory(event.target.value)} placeholder="Fluid, dust, circuit…" required autoFocus /></label>}
      <fieldset className={`item-family-fields${category === "cable" ? " item-family-fields--cable" : ""}`}><legend>Variant family (optional)</legend>
        <FamilyInput id="catalog-item-family" families={catalogFamilies(catalog)} value={category === "cable" ? "cable" : itemFamily} onChange={setItemFamily} disabled={category === "cable"} />
        {category === "tool"
          ? <ToolMaterialInput id="catalog-tool-material" items={catalog} value={variantName} onCreate={createToolIngot} onChange={changeToolMaterial} />
          : <label className="field"><span className="field__label">Variant / material</span><input className="field__input" value={variantName} onChange={(event) => setVariantName(event.target.value)} placeholder="Damascus Steel" /></label>}
        {category === "cable" && <label className="field"><span className="field__label">Density</span><select className="field__input" value={variantSize} onChange={(event) => setVariantSize(event.target.value)}><option value="">Select density…</option>{["1x", "2x", "4x", "8x", "16x"].map((density) => <option value={density} key={density}>{density}</option>)}</select></label>}
      </fieldset>
      {category === "tool" && <fieldset className="tool-attributes"><legend>Tool durability</legend>
        <label className="field"><span className="field__label">Crafting uses</span><input className="field__input" type="number" min="-1" value={craftingUses} onChange={(event) => setCraftingUses(Number(event.target.value))} required /><small className="field__hint">Use 0 or -1 for an infinite, non-consumable tool.</small></label>
        <label className="field"><span className="field__label">Total durability</span><input className="field__input" type="number" min="1" value={totalDurability} onChange={(event) => setTotalDurability(Number(event.target.value))} required /></label>
        <label className="field"><span className="field__label">Durability</span><input className="field__input" type="number" min="1" value={durability} onChange={(event) => setDurability(Number(event.target.value))} required /></label>
      </fieldset>}
      <ModNameInput id="catalog-item-mod" namespaces={namespaces} value={modName} onChange={setModName} onSelect={(entry) => { setModName(entry.displayName); setIdentifierNamespace(entry.namespace); }} />
      <fieldset className="item-family-fields"><legend>Identifier (optional)</legend>
          <NamespaceInput id="catalog-item-namespace" value={identifierNamespace} onChange={setIdentifierNamespace} />
        <label className="field"><span className="field__label">Item ID</span><input className="field__input" value={identifierName} onFocus={(event) => event.currentTarget.select()} onChange={(event) => changeIdentifierName(event.target.value)} placeholder="iron_ingot" required={Boolean(identifierNamespace)} /></label>
      </fieldset>
      <label className="field"><span className="field__label">Color</span><input className="field__input catalog-item-form__color" type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
      <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={closeItemForm}>Cancel</button><button className="button button--primary" type="submit">{editingItemId === null ? "Add to catalog" : "Save changes"}</button></div>
    </form></section></div>}
    {isMultiblockFormOpen && <div className="dialog-backdrop" role="presentation"><section className="dialog multiblock-form" role="dialog" aria-modal="true" aria-labelledby="multiblock-form-title"><div className="dialog__header"><div><p className="dialog__eyebrow">Catalog</p><h2 id="multiblock-form-title">{editingItemId !== null ? "Edit functional block" : editingMultiblockId !== null ? "Edit multiblock" : "New machine"}</h2></div><button className="dialog__close" type="button" aria-label="Close" onClick={closeMultiblockForm}>×</button></div>
      {editingMultiblockId === null && editingItemId === null && <label className="field machine-form__kind"><span className="field__label">Machine structure</span><select className="field__input" value={machineKind} onChange={(event) => { const kind = event.target.value as "functional_block" | "multiblock"; setMachineKind(kind); if (kind === "functional_block") setCategory("functional_block"); }}><option value="functional_block">Single functional block</option><option value="multiblock">Multiblock structure</option></select></label>}
      {machineKind === "functional_block" && editingMultiblockId === null ? <form className="dialog__form catalog-item-form" onSubmit={(event) => void saveItem(event)}>
        <label className="field"><span className="field__label">Name</span><input className="field__input" value={itemName} onChange={(event) => changeItemName(event.target.value)} autoFocus required /></label>
        <ModNameInput id="catalog-machine-mod" namespaces={namespaces} value={modName} onChange={setModName} onSelect={(entry) => { setModName(entry.displayName); setIdentifierNamespace(entry.namespace); }} />
        <fieldset className="item-family-fields"><legend>Identifier (optional)</legend>
          <NamespaceInput id="catalog-machine-namespace" value={identifierNamespace} onChange={setIdentifierNamespace} />
          <label className="field"><span className="field__label">Item ID</span><input className="field__input" value={identifierName} onFocus={(event) => event.currentTarget.select()} onChange={(event) => changeIdentifierName(event.target.value)} placeholder="macerator" required={Boolean(identifierNamespace)} /></label>
        </fieldset>
        <label className="field"><span className="field__label">Color</span><input className="field__input catalog-item-form__color" type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
        <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={closeMultiblockForm}>Cancel</button><button className="button button--primary" type="submit">{editingItemId === null ? "Create functional block" : "Save changes"}</button></div>
      </form> : <form className="dialog__form" onSubmit={(event) => void saveMultiblock(event)}>
      <label className="field"><span className="field__label">Name</span><input className="field__input" value={multiblockName} onChange={(event) => setMultiblockName(event.target.value)} required /></label>
      <fieldset className="multiblock-form__dimensions"><legend>Dimensions in blocks</legend>{(["width", "depth", "height"] as const).map((key) => <label className="field" key={key}><span className="field__label">{key}</span><input className="field__input" type="number" min="1" value={dimensions[key]} onChange={(event) => setDimensions((current) => ({ ...current, [key]: Number(event.target.value) }))} /></label>)}</fieldset>
      <label className="multiblock-form__sharing"><input type="checkbox" checked={canShareWalls} onChange={(event) => setCanShareWalls(event.target.checked)} /><span>Allow shared walls<small>Adjacent instances may reuse wall blocks.</small></span></label>
      <fieldset><legend>Required blocks</legend><div className="multiblock-form__requirements">{requirements.map((requirement, index) => <div className="multiblock-form__requirement" key={index}><BlockCombobox id={`requirement-${index}`} label="Block" items={catalog} value={requirement.itemId} onCreate={createRequirementBlock} createOptions={[{ category: "block", label: "block" }]} onChange={(itemId) => setRequirements((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, itemId } : item))} /><label className="field"><span className="field__label">Quantity</span><input className="field__input" aria-label="Quantity" type="number" min="1" value={requirement.quantity} onChange={(event) => setRequirements((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item))} /></label><button className="button button--secondary" type="button" disabled={requirements.length === 1} onClick={() => setRequirements((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></div>)}</div><button className="button button--secondary" type="button" onClick={() => setRequirements((current) => [...current, { itemId: 0, quantity: 1 }])}>Add block</button></fieldset>
      <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={closeMultiblockForm}>Cancel</button><button className="button button--primary" type="submit">{editingMultiblockId === null ? "Create multiblock" : "Save changes"}</button></div>
    </form>}</section></div>}
    {viewingItem && <div className="dialog-backdrop" role="presentation"><section className="dialog catalog-details" role="dialog" aria-modal="true" aria-labelledby="catalog-details-title">
      <div className="dialog__header"><div><p className="dialog__eyebrow">Catalog details</p><h2 id="catalog-details-title">{catalogDisplayName(viewingItem)}</h2></div><button className="dialog__close" type="button" aria-label="Close" onClick={() => setViewingItem(null)}>×</button></div>
      <dl className="catalog-details__list"><div><dt>Type</dt><dd>{categoryLabel(viewingItem.category)}</dd></div><div><dt>Mod / namespace</dt><dd>{viewingItem.modName || "Manual"}</dd></div><div><dt>Identifier</dt><dd>{viewingItem.itemIdentifier || "Not assigned"}</dd></div><div><dt>Color</dt><dd><i style={{ background: viewingItem.color || "#405044" }} />{viewingItem.color || "Default"}</dd></div>
        {viewingItem.itemFamily && <div><dt>Family</dt><dd>{viewingItem.itemFamily}</dd></div>}{viewingItem.variantName && <div><dt>Variant</dt><dd>{titleCaseDisplayName(viewingItem.variantName)}</dd></div>}
        {viewingItem.category === "tool" && <><div><dt>Crafting uses</dt><dd>{viewingItem.craftingUses !== null && viewingItem.craftingUses !== undefined && viewingItem.craftingUses <= 0 ? "Infinite" : viewingItem.craftingUses || 1}</dd></div><div><dt>Total durability</dt><dd>{viewingItem.totalDurability || 1}</dd></div><div><dt>Durability</dt><dd>{viewingItem.durability || 1}</dd></div></>}
      </dl>
      <RelatedRecipeCards recipes={recipes.filter((recipe) => recipe.output.id === viewingItem.id || recipe.ingredients.some((ingredient) => ingredient.item.id === viewingItem.id) || recipe.additionalOutputs.some((output) => output.item.id === viewingItem.id) || recipe.processors.some((processor) => processor.type === "catalog_item" && processor.item.id === viewingItem.id))} item={viewingItem} onOpenRecipe={onOpenRecipe} />
      <RelatedMultiblockCards multiblocks={multiblocks.filter((multiblock) => multiblock.requirements.some((requirement) => requirement.item.id === viewingItem.id))} onEdit={(multiblock) => { setViewingItem(null); editMultiblock(multiblock); }} />
      <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={() => setViewingItem(null)}>Close</button>{viewingItem.sourceType === "manual" && <button className="button button--primary" type="button" onClick={() => { const item = viewingItem; setViewingItem(null); editItem(item); }}>Edit</button>}</div>
    </section></div>}
    {viewingMultiblock && <div className="dialog-backdrop" role="presentation"><section className="dialog catalog-details" role="dialog" aria-modal="true" aria-labelledby="multiblock-details-title">
      <div className="dialog__header"><div><p className="dialog__eyebrow">Multiblock details</p><h2 id="multiblock-details-title">{titleCaseDisplayName(viewingMultiblock.name)}</h2></div><button className="dialog__close" type="button" aria-label="Close" onClick={() => setViewingMultiblock(null)}>×</button></div>
      <dl className="catalog-details__list"><div><dt>Dimensions</dt><dd>{viewingMultiblock.widthBlocks} × {viewingMultiblock.depthBlocks} × {viewingMultiblock.heightBlocks}</dd></div><div><dt>Shared walls</dt><dd>{viewingMultiblock.canShareWalls ? "Allowed" : "Not allowed"}</dd></div><div><dt>Required blocks</dt><dd>{viewingMultiblock.requirements.length || "None"}</dd></div></dl>
      {viewingMultiblock.requirements.length > 0 && <ul className="catalog-details__requirements">{viewingMultiblock.requirements.map((requirement) => <li key={requirement.id}><span>{catalogDisplayName(requirement.item)}</span><b>×{requirement.quantity}</b></li>)}</ul>}
      <RelatedRecipeCards recipes={recipes.filter((recipe) => recipe.processors.some((processor) => processor.type === "multiblock" && processor.multiblock.id === viewingMultiblock.id))} onOpenRecipe={onOpenRecipe} />
      <div className="dialog__actions"><button className="button button--secondary" type="button" onClick={() => setViewingMultiblock(null)}>Close</button><button className="button button--primary" type="button" onClick={() => { const item = viewingMultiblock; setViewingMultiblock(null); editMultiblock(item); }}>Edit</button></div>
    </section></div>}
  </section>;
}

function toMessage(cause: unknown): string { return cause instanceof Error ? cause.message : String(cause); }
function categoryLabel(category: CatalogCategory): string {
  return { item: "item", block: "block", functional_block: "functional block", cable: "cable", pipe: "pipe", tool: "tool" }[category]
    || category.replace(/[_-]+/gu, " ").replace(/\b\w/gu, (letter) => letter.toUpperCase());
}

interface CatalogItemsProps {
  items: CatalogItemModel[];
  emptyMessage: string;
  onView: (item: CatalogItemModel) => void;
  onEdit: (item: CatalogItemModel) => void;
  onRemove: (item: CatalogItemModel) => Promise<void>;
}

function CatalogItems({ items, emptyMessage, onView, onEdit, onRemove }: CatalogItemsProps) {
  if (!items.length) return <p>{emptyMessage}</p>;
  return <ul>{items.map((item) => {
    const background = item.color || "#405044";
    return <li className="catalog-item" key={item.id}>
      <span className="catalog-item__symbol" style={{ background, color: contrastColor(background) }}>{representativeSymbol(catalogDisplayName(item))}</span>
      <div><strong>{catalogDisplayName(item)}</strong><small>{item.modName || "Manual"} · {categoryLabel(item.category)}{item.itemIdentifier ? ` · ${item.itemIdentifier}` : ""}{item.itemFamily ? ` · ${item.itemFamily}` : ""}{item.category === "tool" ? ` · ${item.craftingUses !== null && item.craftingUses !== undefined && item.craftingUses <= 0 ? "∞" : item.craftingUses || 1} crafting uses · ${item.totalDurability || 1} total durability · ${item.durability || 1} durability` : ""}</small></div>
      <div className="catalog-item__actions"><IconAction icon="pi-eye" label="View" onClick={() => onView(item)} />{item.sourceType === "manual" && <><IconAction icon="pi-pencil" label="Edit" onClick={() => onEdit(item)} /><IconAction icon="pi-trash" label="Delete" onClick={() => void onRemove(item)} /></>}</div>
    </li>;
  })}</ul>;
}

function FamilyCatalog({ items, emptyMessage, onView, onEdit, onRemove }: CatalogItemsProps) {
  if (!items.length) return <p>{emptyMessage}</p>;
  const grouped = new Map<string, CatalogItemModel[]>();
  for (const item of items) {
    const family = item.itemFamily || "__standalone__";
    grouped.set(family, [...(grouped.get(family) || []), item]);
  }
  return <div className="tool-catalog">{[...grouped.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([family, variants]) =>
    <details className="tool-catalog__family" key={family} open>
      <summary><span><strong>{family === "__standalone__" ? "Standalone" : familyDisplayName(family)}</strong><small>{variants.length} variant{variants.length === 1 ? "" : "s"}</small></span></summary>
      <CatalogItems items={variants} emptyMessage="" onView={onView} onEdit={onEdit} onRemove={onRemove} />
    </details>,
  )}</div>;
}

function CatalogSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="catalog-search">
    <i className="pi pi-search" aria-hidden="true" />
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
    {value && <button type="button" aria-label={`Clear ${label.toLocaleLowerCase()}`} onClick={() => onChange("")}>×</button>}
  </label>;
}

function matchesCatalogQuery(item: CatalogItemModel, query: string): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return true;
  return [
    catalogDisplayName(item), item.name, item.itemIdentifier, item.modName, item.category,
    item.itemFamily, item.variantName,
  ].filter(Boolean).some((value) => String(value).toLocaleLowerCase().includes(normalizedQuery));
}

function matchesMultiblockQuery(item: MultiblockModel, query: string): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return true;
  return [
    item.name, "multiblock",
    ...item.requirements.flatMap((requirement) => [
      requirement.item.name, requirement.item.itemIdentifier, requirement.item.modName,
    ]),
  ].filter(Boolean).some((value) => String(value).toLocaleLowerCase().includes(normalizedQuery));
}

function IconAction({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return <button className={`catalog-item__action catalog-item__action--${icon.replace("pi-", "")}`} type="button" aria-label={label} title={label} onClick={onClick}><i className={`pi ${icon}`} aria-hidden="true" /></button>;
}

function RelatedRecipeCards({ recipes, item, onOpenRecipe }: { recipes: RecipeModel[]; item?: CatalogItemModel; onOpenRecipe?: (recipeId: number) => void }) {
  return <section className="catalog-recipes"><div className="catalog-recipes__header"><h3>Related recipes</h3><span>{recipes.length}</span></div>{recipes.length ? <div className="catalog-recipes__grid">{recipes.map((recipe) => {
    const roles = item ? [
      recipe.output.id === item.id ? "Primary output" : "",
      recipe.ingredients.some((ingredient) => ingredient.item.id === item.id) ? "Ingredient" : "",
      recipe.additionalOutputs.some((output) => output.item.id === item.id) ? "Coproduct" : "",
      recipe.processors.some((processor) => processor.type === "catalog_item" && processor.item.id === item.id) ? "Machine" : "",
    ].filter(Boolean) : ["Machine"];
    return <button type="button" className="catalog-recipe-card" key={recipe.id} onClick={() => onOpenRecipe?.(recipe.id)} disabled={!onOpenRecipe}>
      <span className="catalog-recipe-card__icon">{representativeSymbol(catalogDisplayName(recipe.output))}</span><span><strong>{catalogDisplayName(recipe.output)}</strong><small>{roles.join(" · ")}</small><em>{recipe.ingredients.length} input{recipe.ingredients.length === 1 ? "" : "s"} → ×{recipe.outputQuantity}</em></span><i className="pi pi-arrow-right" aria-hidden="true" />
    </button>;
  })}</div> : <p>No related recipes.</p>}</section>;
}

function RelatedMultiblockCards({ multiblocks, onEdit }: { multiblocks: MultiblockModel[]; onEdit: (multiblock: MultiblockModel) => void }) {
  if (!multiblocks.length) return null;
  return <section className="catalog-recipes"><div className="catalog-recipes__header"><h3>Used by structures</h3><span>{multiblocks.length}</span></div><div className="catalog-recipes__grid">{multiblocks.map((multiblock) =>
    <button type="button" className="catalog-recipe-card" key={multiblock.id} onClick={() => onEdit(multiblock)}>
      <span className="catalog-recipe-card__icon">⬡</span><span><strong>{titleCaseDisplayName(multiblock.name)}</strong><small>Multiblock requirement</small><em>{multiblock.widthBlocks} × {multiblock.depthBlocks} × {multiblock.heightBlocks}</em></span><i className="pi pi-pencil" aria-hidden="true" />
    </button>,
  )}</div></section>;
}

function MachineCapabilities({ recipes }: { recipes: RecipeModel[] }) {
  if (!recipes.length) return <small className="machine-list__empty">No input/output recipes assigned.</small>;
  return <div className="machine-list__recipes">{recipes.map((recipe) => <div className="machine-list__recipe" key={recipe.id}><span><small>Input · {recipeTypeLabel(recipe.recipeType)}</small>{recipe.ingredients.length ? recipe.ingredients.map((ingredient) => `${catalogDisplayName(ingredient.item)} ×${ingredient.quantity}`).join(" + ") : "No inputs"}</span><b aria-hidden="true">→</b><span><small>Output</small>{[
    `${catalogDisplayName(recipe.output)} ×${recipe.outputQuantity}`,
    ...recipe.additionalOutputs.map((output) => `${catalogDisplayName(output.item)} ×${output.quantity}`),
  ].join(" + ")}</span></div>)}</div>;
}

function splitCableVariant(value: string | null | undefined, itemName: string): { material: string; size: string } {
  const [material, encodedSize] = (value || "").split(":");
  const inferredSize = itemName.match(/\b(1x|2x|4x|8x|16x)\b/iu)?.[1]?.toLocaleLowerCase() || "";
  return { material: material || "", size: encodedSize || inferredSize };
}
