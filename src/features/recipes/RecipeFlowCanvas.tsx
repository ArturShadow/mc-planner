import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background, Controls, Handle, MiniMap, Position, ReactFlow,
} from "@xyflow/react";
import type { Edge, Node, NodeProps, ReactFlowInstance } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { CatalogItemModel } from "../../models/catalog.model";
import type { RecipeModel, RecipeOutputModel, RecipeProcessorModel } from "../../models/recipe.model";
import { representativeSymbol } from "../../utils/representative-symbol";
import { catalogDisplayName, familyDisplayName, titleCaseDisplayName } from "../../utils/catalog-display";
import { recipeTypeLabel } from "../../utils/recipe-type";

const NODE_WIDTH = 220;
const NODE_HEIGHT = 148;
const HORIZONTAL_GAP = 42;
const VERTICAL_GAP = 72;

interface RecipeFlowCanvasProps {
  rootItem: CatalogItemModel;
  targetQuantity: number;
  recipes: RecipeModel[];
  catalog: CatalogItemModel[];
  onCreateRecipe: (item: CatalogItemModel) => void;
  onRootVariantChange?: (variantName: string) => void;
}

interface RecipeFlowData extends Record<string, unknown> {
  item: CatalogItemModel;
  quantity: number;
  toolUses: number;
  batches: number;
  processors: RecipeProcessorModel[];
  additionalOutputs: RecipeOutputModel[];
  recipeType: string;
  crafted: boolean;
  cycle: boolean;
  collapsed: boolean;
  stopped: boolean;
  childCount: number;
  toggle: (id: string) => void;
  toggleStopped: (itemId: number) => void;
  createRecipe: (item: CatalogItemModel) => void;
  variantOptions: CatalogItemModel[];
  changeVariant: (item: CatalogItemModel, variantName: string, isRoot: boolean) => void;
  variantFlexible: boolean;
}

type RecipeFlowNode = Node<RecipeFlowData, "recipe">;

interface LayoutBranch {
  id: string;
  item: CatalogItemModel;
  quantity: number;
  toolUses: number;
  batches: number;
  processors: RecipeProcessorModel[];
  additionalOutputs: RecipeOutputModel[];
  recipeType: string;
  crafted: boolean;
  cycle: boolean;
  collapsed: boolean;
  stopped: boolean;
  variantFlexible: boolean;
  children: LayoutBranch[];
  width: number;
}

export function RecipeFlowCanvas({ rootItem, targetQuantity, recipes, catalog, onCreateRecipe, onRootVariantChange }: RecipeFlowCanvasProps) {
  const flowRef = useRef<HTMLDivElement>(null);
  const flowInstanceRef = useRef<ReactFlowInstance<RecipeFlowNode, Edge> | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [stoppedItemIds, setStoppedItemIds] = useState<Set<number>>(new Set());
  const [activeDetailsTab, setActiveDetailsTab] = useState<"materials" | "time">("materials");
  const [areDetailsOpen, setAreDetailsOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [renderRevision, setRenderRevision] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeQuery, setNodeQuery] = useState("");
  const [variantOverrides, setVariantOverrides] = useState<Record<string, string>>({});
  useEffect(() => {
    const updateFullscreen = (): void => setIsFullscreen(document.fullscreenElement === flowRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);
  const toggle = (id: string): void => setCollapsedIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleStopped = (itemId: number): void => setStoppedItemIds((current) => {
    const next = new Set(current);
    if (next.has(itemId)) next.delete(itemId); else next.add(itemId);
    return next;
  });
  useEffect(() => { setStoppedItemIds(new Set()); }, [rootItem.id]);
  const changeVariant = useCallback((item: CatalogItemModel, variantName: string, isRoot: boolean): void => {
    if (isRoot && onRootVariantChange) { onRootVariantChange(variantName); return; }
    if (!item.itemFamily) return;
    setVariantOverrides((current) => ({ ...current, [`${item.category}:${item.itemFamily}`]: variantName }));
  }, [onRootVariantChange]);
  const { nodes, edges } = useMemo(
    () => buildFlow(rootItem, targetQuantity, recipes, catalog, variantOverrides, collapsedIds, stoppedItemIds, toggle, toggleStopped, onCreateRecipe, changeVariant),
    [rootItem.id, targetQuantity, recipes, catalog, variantOverrides, collapsedIds, stoppedItemIds, onCreateRecipe, changeVariant],
  );
  const displayedNodes = useMemo(() => nodes.map((node) => ({ ...node, selected: node.id === selectedNodeId })), [nodes, selectedNodeId]);
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const searchResults = useMemo(() => {
    const query = nodeQuery.trim().toLocaleLowerCase();
    if (!query) return [];
    return nodes.filter((node) => `${recipeItemDisplayName(node.data.item)} ${catalogDisplayName(node.data.item)} ${node.data.item.itemIdentifier || ""} ${node.data.item.modName || ""}`.toLocaleLowerCase().includes(query)).slice(0, 8);
  }, [nodeQuery, nodes]);
  const summary = useMemo(() => buildSummary(rootItem, targetQuantity, recipes, stoppedItemIds), [rootItem.id, targetQuantity, recipes, stoppedItemIds]);
  const processDetails = useMemo(() => buildProcessDetails(rootItem, targetQuantity, recipes, stoppedItemIds), [rootItem.id, targetQuantity, recipes, stoppedItemIds]);
  const fitTree = useCallback((): void => {
    const instance = flowInstanceRef.current;
    if (!instance) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      void instance.fitView({ padding: 0.22, maxZoom: 1.15 });
    }));
  }, []);
  useEffect(fitTree, [fitTree, nodes]);

  async function toggleFullscreen(): Promise<void> {
    if (document.fullscreenElement === flowRef.current) await document.exitFullscreen();
    else await flowRef.current?.requestFullscreen();
  }

  function selectAndCenter(node: RecipeFlowNode): void {
    setSelectedNodeId(node.id);
    setNodeQuery("");
    flowInstanceRef.current?.setCenter(node.position.x + NODE_WIDTH / 2, node.position.y + NODE_HEIGHT / 2, { zoom: 1.15, duration: 350 });
  }

  function selectItem(itemId: number): void {
    const node = nodes.find((candidate) => candidate.data.item.id === itemId);
    if (node) selectAndCenter(node);
  }

  return <div className="recipe-flow-shell">
    <div className="recipe-flow" ref={flowRef} role="application" aria-label={`Interactive production tree for ${recipeItemDisplayName(rootItem)}`}>
      <div className="recipe-flow__actions">
        <div className="recipe-flow__search">
          <label><i className="pi pi-search" aria-hidden="true" /><input type="search" aria-label="Search tree nodes" placeholder="Search nodes…" value={nodeQuery} onChange={(event) => setNodeQuery(event.target.value)} /></label>
          {nodeQuery.trim() && <div className="recipe-flow__search-results" role="listbox">{searchResults.map((node) => <button type="button" role="option" aria-selected={node.id === selectedNodeId} key={node.id} onClick={() => selectAndCenter(node)}><strong>{recipeItemDisplayName(node.data.item)}</strong><span>×{node.data.quantity}</span></button>)}{!searchResults.length && <small>No matching nodes</small>}</div>}
        </div>
        {selectedNode && selectedNode.id !== "root" && !selectedNode.data.cycle && <button type="button" className="recipe-flow__exclude" onClick={() => selectedNode.data.toggleStopped(selectedNode.data.item.id)}>{selectedNode.data.stopped ? "Restore branch" : "Exclude branch"}</button>}
        <button type="button" onClick={() => setRenderRevision((current) => current + 1)}><i className="pi pi-refresh" aria-hidden="true" />Re-render tree</button>
        <button type="button" onClick={() => void toggleFullscreen()}>{isFullscreen ? "Exit full screen" : "Full screen"}</button>
      </div>
      <ReactFlow<RecipeFlowNode, Edge>
      key={renderRevision}
      nodes={displayedNodes}
      edges={edges}
      nodeTypes={{ recipe: RecipeFlowNodeView }}
      onInit={(instance) => {
        flowInstanceRef.current = instance;
        fitTree();
      }}
      onNodeClick={(_, node) => setSelectedNodeId(node.id)}
      onPaneClick={() => setSelectedNodeId(null)}
      fitView
      fitViewOptions={{ padding: 0.22, maxZoom: 1.15 }}
      minZoom={0.12}
      maxZoom={2}
      nodesDraggable
      nodesConnectable={false}
      elementsSelectable
      panOnDrag
      zoomOnScroll
      zoomOnPinch
      proOptions={{ hideAttribution: true }}
    >
      <Background color="#354239" gap={22} size={1} />
      <MiniMap pannable zoomable nodeColor={(node) => node.data?.crafted ? "#8fd694" : "#405044"} maskColor="rgba(7, 11, 8, .72)" />
      <Controls showInteractive={false} />
    </ReactFlow></div>
    <section className="recipe-details" aria-label="Production details">
      <div className="recipe-details__header">
        <div className="recipe-details__tabs" role="tablist" aria-label="Production detail views">
          <button type="button" role="tab" aria-selected={activeDetailsTab === "materials"} onClick={() => { setActiveDetailsTab("materials"); setAreDetailsOpen(true); }}>Material cost</button>
          <button type="button" role="tab" aria-selected={activeDetailsTab === "time"} onClick={() => { setActiveDetailsTab("time"); setAreDetailsOpen(true); }}>Process time</button>
        </div>
        <button className="recipe-details__toggle" type="button" aria-expanded={areDetailsOpen} onClick={() => setAreDetailsOpen((current) => !current)}>{areDetailsOpen ? "Hide" : "Show"}</button>
      </div>
      {areDetailsOpen && activeDetailsTab === "materials" && <div className="recipe-details__panel" role="tabpanel">
        <SummarySection title="Total cost" items={summary.cost} emptyText="No raw materials" onSelect={selectItem} />
        <SummarySection title="Leftovers" items={summary.leftovers} emptyText="No leftovers" onSelect={selectItem} />
        <div className="process-details__content process-details__content--embedded"><section><h3>Stack breakdown</h3>{processDetails.materials.length ? <ul>{processDetails.materials.map((entry) => <li key={entry.item.id}><button className="process-details__select-item" type="button" onClick={() => selectItem(entry.item.id)}><span><i aria-hidden="true">{representativeSymbol(recipeItemDisplayName(entry.item))}</i><strong>{recipeItemDisplayName(entry.item)}</strong></span><span><b>×{entry.quantity}</b>{supportsStacks(entry.item) && <small>{formatStacks(entry.quantity)}</small>}</span></button></li>)}</ul> : <p>No raw materials required.</p>}</section></div>
      </div>}
      {areDetailsOpen && activeDetailsTab === "time" && <div className="recipe-details__panel" role="tabpanel"><div className="process-details__content process-details__content--embedded"><section><h3>Processing time · {recipeItemDisplayName(rootItem)} ×{targetQuantity} · <span>Total: {formatDuration(calculateTotalProcessSeconds(processDetails.steps))}</span></h3>{processDetails.steps.length ? <ul>{processDetails.steps.map((step) => <li key={step.id}><span><strong>{titleCaseDisplayName(step.outputName)}</strong><small>{step.batches} batch{step.batches === 1 ? "" : "es"}</small></span><span>{step.processorTimes.length ? step.processorTimes.map((processor) => <small key={processor.name}>{titleCaseDisplayName(processor.name)}: <b>{formatDuration(processor.seconds)}</b></small>) : <small>Manual crafting: <b>Instant</b></small>}</span></li>)}</ul> : <p>No processing steps required.</p>}</section></div></div>}
    </section>
  </div>;
}

function SummarySection({ title, items, emptyText, onSelect }: { title: string; items: SummaryItem[]; emptyText: string; onSelect: (itemId: number) => void }) {
  return <section className="recipe-flow-summary__section" aria-label={title}><strong>{title}</strong><div>{items.length ? items.map((entry) =>
    <button className="recipe-flow-summary__item" type="button" key={entry.item.id} title={`Select ${recipeItemDisplayName(entry.item)} in tree`} onClick={() => onSelect(entry.item.id)}><i aria-hidden="true">{representativeSymbol(recipeItemDisplayName(entry.item))}</i><small>{recipeItemDisplayName(entry.item)}</small><b>×{entry.quantity}</b></button>,
  ) : <em>{emptyText}</em>}</div></section>;
}

function RecipeFlowNodeView({ id, data, selected }: NodeProps<RecipeFlowNode>) {
  return <div className={`recipe-flow-node${id === "root" ? " recipe-flow-node--root" : ""}${data.crafted ? " recipe-flow-node--crafted" : ""}${data.cycle ? " recipe-flow-node--cycle" : ""}${selected ? " recipe-flow-node--selected" : ""}`} data-recipe-root={id === "root" || undefined}>
    <Handle type="target" position={Position.Top} isConnectable={false} />
    <div className="recipe-flow-node__main">
      <span className="recipe-flow-node__icon" aria-hidden="true">{representativeSymbol(recipeNodeDisplayName(data.item, data.variantFlexible))}</span>
      <span><strong>{recipeNodeDisplayName(data.item, data.variantFlexible)}</strong><small>{data.item.modName || categoryLabel(data.item.category)}</small></span>
      <b>×{data.quantity}</b>
    </div>
    {data.toolUses > 0 && <div className="recipe-flow-node__processors"><span>Tool · {data.toolUses} uses · {formatRemainingToolUses(calculateToolRemainingUses(data.toolUses, toolCapacity(data.item)))} remaining</span></div>}
    {data.variantFlexible && data.variantOptions.length > 1 && <label className="recipe-flow-node__variant nodrag"><span>Variant</span><select aria-label={`${recipeItemDisplayName(data.item)} variant`} value={data.item.variantName || ""} onChange={(event) => data.changeVariant(data.item, event.target.value, id === "root")}>{data.variantOptions.map((option) => <option value={option.variantName || ""} key={option.id}>{titleCaseDisplayName(option.variantName || option.name)}</option>)}</select></label>}
    {data.crafted && <div className="recipe-flow-node__type">{recipeTypeLabel(data.recipeType)}</div>}
    {data.crafted && <div className="recipe-flow-node__processors">{data.processors.length ? data.processors.map((processor) =>
      <span key={processor.id}>⚙ {processorName(processor)} · {formatTime(processor.productionTimeSeconds * data.batches)}</span>,
    ) : <span>Manual crafting · Instant · {data.batches} batch{data.batches === 1 ? "" : "es"}</span>}</div>}
    {data.additionalOutputs.length > 0 && <div className="recipe-flow-node__coproducts"><small>Also produces</small>{data.additionalOutputs.map((output) => <span key={output.id}>{recipeItemDisplayName(output.item)} ×{output.quantity * data.batches}</span>)}</div>}
    {data.cycle && <small className="recipe-flow-node__warning">Circular recipe</small>}
    {data.stopped && <small className="recipe-flow-node__warning">Treated as raw material</small>}
    {!data.crafted && !data.cycle && !data.stopped && <button className="recipe-flow-node__add nodrag" type="button" aria-label={`Add recipe for ${data.item.name}`} onClick={() => data.createRecipe(data.item)}>＋</button>}
    {id !== "root" && !data.cycle && <button className="recipe-flow-node__stop nodrag" type="button" aria-label={`${data.stopped ? "Expand recipe for" : "Stop at"} ${data.item.name}`} onClick={() => data.toggleStopped(data.item.id)}>{data.stopped ? "Expand recipe" : "Stop here"}</button>}
    {data.childCount > 0 && <button className="recipe-flow-node__toggle nodrag" type="button" aria-label={`${data.collapsed ? "Expand" : "Collapse"} ${data.item.name} ingredients`} onClick={() => data.toggle(id)}>{data.collapsed ? `＋ ${data.childCount}` : "−"}</button>}
    {data.childCount > 0 && <Handle type="source" position={Position.Bottom} isConnectable={false} />}
  </div>;
}

function buildFlow(rootItem: CatalogItemModel, targetQuantity: number, recipes: RecipeModel[], catalog: CatalogItemModel[], variantOverrides: Record<string, string>, collapsedIds: Set<string>, stoppedItemIds: Set<number>, toggle: (id: string) => void, toggleStopped: (itemId: number) => void, createRecipe: (item: CatalogItemModel) => void, changeVariant: RecipeFlowData["changeVariant"]): { nodes: RecipeFlowNode[]; edges: Edge[] } {
  const recipeByOutput = new Map(recipes.map((recipe) => [recipe.output.id, recipe]));
  const resolveVariant = (item: CatalogItemModel): CatalogItemModel => {
    if (!item.itemFamily) return item;
    const variantName = variantOverrides[`${item.category}:${item.itemFamily}`];
    return variantName ? catalog.find((candidate) => candidate.category === item.category && candidate.itemFamily === item.itemFamily && candidate.variantName === variantName) || item : item;
  };
  const root = createBranch(rootItem, targetQuantity, "root", new Set(), recipeByOutput, collapsedIds, stoppedItemIds, 0, resolveVariant);
  const nodes: RecipeFlowNode[] = [];
  const edges: Edge[] = [];

  function place(branch: LayoutBranch, left: number, depth: number, parentId?: string): void {
    const center = left + branch.width / 2;
    nodes.push({
      id: branch.id,
      type: "recipe",
      position: { x: center - NODE_WIDTH / 2, y: depth * (NODE_HEIGHT + VERTICAL_GAP) },
      data: {
        item: branch.item, quantity: branch.quantity, toolUses: branch.toolUses, batches: branch.batches,
        processors: branch.processors, additionalOutputs: branch.additionalOutputs, recipeType: branch.recipeType, crafted: branch.crafted, cycle: branch.cycle, stopped: branch.stopped,
        collapsed: branch.collapsed, childCount: branch.stopped ? 0 : countRecipeChildren(branch.item, recipeByOutput),
        toggle, toggleStopped, createRecipe, changeVariant, variantFlexible: branch.variantFlexible,
        variantOptions: branch.item.itemFamily ? catalog.filter((item) => item.category === branch.item.category && item.itemFamily === branch.item.itemFamily && item.variantName).filter((item, index, items) => items.findIndex((candidate) => candidate.variantName === item.variantName) === index) : [],
      },
    });
    if (parentId) edges.push({ id: `${parentId}->${branch.id}`, source: parentId, target: branch.id, type: "smoothstep", animated: branch.crafted, style: { stroke: "#718077" } });
    let childLeft = left;
    for (const child of branch.children) {
      place(child, childLeft, depth + 1, branch.id);
      childLeft += child.width + HORIZONTAL_GAP;
    }
  }

  place(root, 0, 0);
  return { nodes, edges };
}

function createBranch(item: CatalogItemModel, quantity: number, id: string, path: Set<string>, recipes: Map<number, RecipeModel>, collapsedIds: Set<string>, stoppedItemIds: Set<number>, toolUses = 0, resolveVariant: (item: CatalogItemModel) => CatalogItemModel = (value) => value, variantFlexible = true): LayoutBranch {
  const originalItem = item;
  if (variantFlexible) item = resolveVariant(item);
  const recipe = recipes.get(item.id) || recipes.get(originalItem.id);
  const stopped = id !== "root" && stoppedItemIds.has(item.id);
  const identity = recipeTreeIdentity(item);
  const cycle = path.has(identity);
  const batches = recipe ? Math.ceil(quantity / recipe.outputQuantity) : 0;
  const producedQuantity = recipe ? batches * recipe.outputQuantity : quantity;
  const collapsed = collapsedIds.has(id);
  const nextPath = new Set(path).add(identity);
  const children = recipe && !cycle && !collapsed && !stopped ? recipe.ingredients.map((ingredient, index) => {
    const uses = ingredient.item.category === "tool" ? ingredient.quantity * batches : 0;
    const required = uses ? calculateToolRequirement(uses, toolCapacity(ingredient.item)) : ingredient.quantity * batches;
    const followsRecipeMaterial = !ingredient.variantName;
    return createBranch(ingredient.item, required, `${id}.${index}-${ingredient.item.id}`, nextPath, recipes, collapsedIds, stoppedItemIds, uses, resolveVariant, followsRecipeMaterial);
  }) : [];
  const childrenWidth = children.reduce((total, child) => total + child.width, 0) + Math.max(0, children.length - 1) * HORIZONTAL_GAP;
  return {
    id, item, quantity: producedQuantity, toolUses, batches, processors: recipe?.processors || [], additionalOutputs: recipe?.additionalOutputs || [],
    recipeType: recipe?.recipeType || "minecraft:crafting", crafted: Boolean(recipe) && !stopped,
    cycle, collapsed, stopped, variantFlexible, children, width: Math.max(NODE_WIDTH, childrenWidth),
  };
}

function countRecipeChildren(item: CatalogItemModel, recipes: Map<number, RecipeModel>): number {
  return recipes.get(item.id)?.ingredients.length || 0;
}

export function recipeTreeIdentity(item: CatalogItemModel): string {
  if (!item.itemFamily) return `item:${item.id}`;
  return `family:${item.itemFamily}:${item.variantName || item.itemIdentifier || item.id}`;
}

function processorName(processor: RecipeProcessorModel): string {
  return processor.type === "catalog_item" ? processor.item.name : processor.multiblock.name;
}

function formatTime(seconds: number): string {
  return seconds < 1 ? `${Number((seconds * 20).toFixed(2))} ticks` : `${Number(seconds.toFixed(2))}s total`;
}

function categoryLabel(category: CatalogItemModel["category"]): string {
  return { block: "Block", functional_block: "Functional block", cable: "Cable", pipe: "Pipe", tool: "Item / tool" }[category]
    || category.replace(/[_-]+/gu, " ").replace(/\b\w/gu, (letter) => letter.toUpperCase());
}

interface SummaryItem { item: CatalogItemModel; quantity: number }

interface ProcessStep {
  id: string;
  outputName: string;
  batches: number;
  processorTimes: Array<{ name: string; seconds: number }>;
}

export function buildSummary(rootItem: CatalogItemModel, rootQuantity: number, recipes: RecipeModel[], stoppedItemIds: Set<number> = new Set()): { cost: SummaryItem[]; leftovers: SummaryItem[] } {
  const recipeByOutput = new Map(recipes.map((recipe) => [recipe.output.id, recipe]));
  const cost = new Map<number, SummaryItem>();
  const leftovers = new Map<number, SummaryItem>();

  function add(target: Map<number, SummaryItem>, item: CatalogItemModel, quantity: number): void {
    if (quantity <= 0) return;
    const current = target.get(item.id);
    target.set(item.id, { item, quantity: (current?.quantity || 0) + quantity });
  }

  function walk(item: CatalogItemModel, required: number, path: Set<string>): void {
    const recipe = recipeByOutput.get(item.id);
    const identity = recipeTreeIdentity(item);
    if ((item.id !== rootItem.id && stoppedItemIds.has(item.id)) || !recipe || path.has(identity)) {
      add(cost, item, required);
      return;
    }
    const batches = Math.ceil(required / recipe.outputQuantity);
    add(leftovers, item, batches * recipe.outputQuantity - required);
    for (const output of recipe.additionalOutputs) add(leftovers, output.item, output.quantity * batches);
    const nextPath = new Set(path).add(identity);
    for (const ingredient of recipe.ingredients) {
      const uses = ingredient.item.category === "tool" ? ingredient.quantity * batches : 0;
      walk(ingredient.item, uses ? calculateToolRequirement(uses, toolCapacity(ingredient.item)) : ingredient.quantity * batches, nextPath);
    }
  }

  walk(rootItem, rootQuantity, new Set());
  const sort = (left: SummaryItem, right: SummaryItem): number => left.item.name.localeCompare(right.item.name);
  return { cost: [...cost.values()].sort(sort), leftovers: [...leftovers.values()].sort(sort) };
}

function buildProcessDetails(rootItem: CatalogItemModel, rootQuantity: number, recipes: RecipeModel[], stoppedItemIds: Set<number>): { materials: SummaryItem[]; steps: ProcessStep[] } {
  const materials = buildSummary(rootItem, rootQuantity, recipes, stoppedItemIds).cost;
  const recipeByOutput = new Map(recipes.map((recipe) => [recipe.output.id, recipe]));
  const steps: ProcessStep[] = [];

  function walk(item: CatalogItemModel, required: number, path: Set<string>, id: string): void {
    const recipe = recipeByOutput.get(item.id);
    const identity = recipeTreeIdentity(item);
    if ((item.id !== rootItem.id && stoppedItemIds.has(item.id)) || !recipe || path.has(identity)) return;
    const batches = Math.ceil(required / recipe.outputQuantity);
    steps.push({
      id,
      outputName: item.name,
      batches,
      processorTimes: recipe.processors.map((processor) => ({
        name: processorName(processor),
        seconds: processor.productionTimeSeconds * batches,
      })),
    });
    const nextPath = new Set(path).add(identity);
    recipe.ingredients.forEach((ingredient, index) => {
      const uses = ingredient.item.category === "tool" ? ingredient.quantity * batches : 0;
      walk(ingredient.item, uses ? calculateToolRequirement(uses, toolCapacity(ingredient.item)) : ingredient.quantity * batches, nextPath, `${id}.${index}-${ingredient.item.id}`);
    });
  }

  walk(rootItem, rootQuantity, new Set(), "root");
  return { materials, steps };
}

export function calculateTotalProcessSeconds(steps: Array<{ processorTimes: Array<{ seconds: number }> }>): number {
  return steps.reduce((total, step) => total + (step.processorTimes[0]?.seconds ?? 0), 0);
}

function supportsStacks(item: CatalogItemModel): boolean {
  return !/(liquid|fluid|gas)/iu.test(item.category);
}

function toolCapacity(item: CatalogItemModel): number {
  return item.craftingUses ?? 1;
}

export function calculateToolRequirement(totalUses: number, craftingUses: number): number {
  if (craftingUses <= 0) return totalUses > 0 ? 1 : 0;
  return Math.ceil(totalUses / Math.max(1, craftingUses));
}

export function calculateToolRemainingUses(totalUses: number, craftingUses: number): number {
  if (craftingUses <= 0) return Number.POSITIVE_INFINITY;
  return calculateToolRequirement(totalUses, craftingUses) * Math.max(1, craftingUses) - totalUses;
}

function recipeItemDisplayName(item: CatalogItemModel): string {
  return item.itemFamily ? familyDisplayName(item.itemFamily) : catalogDisplayName(item);
}

function recipeNodeDisplayName(item: CatalogItemModel, variantFlexible: boolean): string {
  return variantFlexible ? recipeItemDisplayName(item) : catalogDisplayName(item);
}

function formatRemainingToolUses(uses: number): string {
  return Number.isFinite(uses) ? String(uses) : "∞";
}

export function formatStacks(quantity: number): string {
  if (!Number.isInteger(quantity) || quantity < 1) return `${quantity}`;
  const stacks = Math.floor(quantity / 64);
  const remainder = quantity % 64;
  if (!stacks) return `${remainder} loose`;
  return `${stacks} stack${stacks === 1 ? "" : "s"}${remainder ? ` + ${remainder}` : ""}`;
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return "0s";
  if (seconds < 1) return `${Number((seconds * 20).toFixed(2))} ticks`;
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const remainingSeconds = rounded % 60;
  if (hours) return [hours ? `${hours}h` : "", minutes ? `${minutes}m` : "", remainingSeconds ? `${remainingSeconds}s` : ""].filter(Boolean).join(" ");
  if (minutes) return [minutes ? `${minutes}m` : "", remainingSeconds ? `${remainingSeconds}s` : ""].filter(Boolean).join(" ");
  return `${remainingSeconds}s`;
}
