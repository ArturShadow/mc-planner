import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background, Controls, Handle, MiniMap, Position, ReactFlow,
} from "@xyflow/react";
import type { Edge, Node, NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { CatalogItemModel } from "../../models/catalog.model";
import type { RecipeModel, RecipeOutputModel, RecipeProcessorModel } from "../../models/recipe.model";
import { representativeSymbol } from "../../utils/representative-symbol";
import { catalogDisplayName, titleCaseDisplayName } from "../../utils/catalog-display";

const NODE_WIDTH = 220;
const NODE_HEIGHT = 112;
const HORIZONTAL_GAP = 42;
const VERTICAL_GAP = 72;

interface RecipeFlowCanvasProps {
  rootItem: CatalogItemModel;
  targetQuantity: number;
  recipes: RecipeModel[];
  onCreateRecipe: (item: CatalogItemModel) => void;
}

interface RecipeFlowData extends Record<string, unknown> {
  item: CatalogItemModel;
  quantity: number;
  toolUses: number;
  batches: number;
  processors: RecipeProcessorModel[];
  additionalOutputs: RecipeOutputModel[];
  crafted: boolean;
  cycle: boolean;
  collapsed: boolean;
  childCount: number;
  toggle: (id: string) => void;
  createRecipe: (item: CatalogItemModel) => void;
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
  crafted: boolean;
  cycle: boolean;
  collapsed: boolean;
  children: LayoutBranch[];
  width: number;
}

export function RecipeFlowCanvas({ rootItem, targetQuantity, recipes, onCreateRecipe }: RecipeFlowCanvasProps) {
  const flowRef = useRef<HTMLDivElement>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [activeDetailsTab, setActiveDetailsTab] = useState<"materials" | "time">("materials");
  const [areDetailsOpen, setAreDetailsOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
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
  const { nodes, edges } = useMemo(
    () => buildFlow(rootItem, targetQuantity, recipes, collapsedIds, toggle, onCreateRecipe),
    [rootItem.id, targetQuantity, recipes, collapsedIds, onCreateRecipe],
  );
  const summary = useMemo(() => buildSummary(rootItem, targetQuantity, recipes), [rootItem.id, targetQuantity, recipes]);
  const processDetails = useMemo(() => buildProcessDetails(rootItem, targetQuantity, recipes), [rootItem.id, targetQuantity, recipes]);

  async function toggleFullscreen(): Promise<void> {
    if (document.fullscreenElement === flowRef.current) await document.exitFullscreen();
    else await flowRef.current?.requestFullscreen();
  }

  return <div className="recipe-flow-shell">
    <div className="recipe-flow" ref={flowRef} role="application" aria-label={`Interactive production tree for ${catalogDisplayName(rootItem)}`}>
      <button className="recipe-flow__fullscreen" type="button" onClick={() => void toggleFullscreen()}>{isFullscreen ? "Exit full screen" : "Full screen"}</button>
      <ReactFlow<RecipeFlowNode, Edge>
      nodes={nodes}
      edges={edges}
      nodeTypes={{ recipe: RecipeFlowNodeView }}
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
        <SummarySection title="Total cost" items={summary.cost} emptyText="No raw materials" />
        <SummarySection title="Leftovers" items={summary.leftovers} emptyText="No leftovers" />
        <div className="process-details__content process-details__content--embedded"><section><h3>Stack breakdown</h3>{processDetails.materials.length ? <ul>{processDetails.materials.map((entry) => <li key={entry.item.id}><span><i aria-hidden="true">{representativeSymbol(catalogDisplayName(entry.item))}</i><strong>{catalogDisplayName(entry.item)}</strong></span><span><b>×{entry.quantity}</b>{supportsStacks(entry.item) && <small>{formatStacks(entry.quantity)}</small>}</span></li>)}</ul> : <p>No raw materials required.</p>}</section></div>
      </div>}
      {areDetailsOpen && activeDetailsTab === "time" && <div className="recipe-details__panel" role="tabpanel"><div className="process-details__content process-details__content--embedded"><section><h3>Processing time · {catalogDisplayName(rootItem)} ×{targetQuantity}</h3>{processDetails.steps.length ? <ul>{processDetails.steps.map((step) => <li key={step.id}><span><strong>{titleCaseDisplayName(step.outputName)}</strong><small>{step.batches} batch{step.batches === 1 ? "" : "es"}</small></span><span>{step.processorTimes.length ? step.processorTimes.map((processor) => <small key={processor.name}>{titleCaseDisplayName(processor.name)}: <b>{formatDuration(processor.seconds)}</b></small>) : <small>Manual crafting: <b>Instant</b></small>}</span></li>)}</ul> : <p>No processing steps required.</p>}</section></div></div>}
    </section>
  </div>;
}

function SummarySection({ title, items, emptyText }: { title: string; items: SummaryItem[]; emptyText: string }) {
  return <section className="recipe-flow-summary__section" aria-label={title}><strong>{title}</strong><div>{items.length ? items.map((entry) =>
    <span className="recipe-flow-summary__item" key={entry.item.id} title={catalogDisplayName(entry.item)}><i aria-hidden="true">{representativeSymbol(catalogDisplayName(entry.item))}</i><small>{catalogDisplayName(entry.item)}</small><b>×{entry.quantity}</b></span>,
  ) : <em>{emptyText}</em>}</div></section>;
}

function RecipeFlowNodeView({ id, data }: NodeProps<RecipeFlowNode>) {
  return <div className={`recipe-flow-node${data.crafted ? " recipe-flow-node--crafted" : ""}${data.cycle ? " recipe-flow-node--cycle" : ""}`}>
    <Handle type="target" position={Position.Top} isConnectable={false} />
    <div className="recipe-flow-node__main">
      <span className="recipe-flow-node__icon" aria-hidden="true">{representativeSymbol(catalogDisplayName(data.item))}</span>
      <span><strong>{catalogDisplayName(data.item)}</strong><small>{data.item.modName || categoryLabel(data.item.category)}</small></span>
      <b>×{data.quantity}</b>
    </div>
    {data.toolUses > 0 && <div className="recipe-flow-node__processors"><span>Tool · {data.toolUses} uses · {formatRemainingToolUses(calculateToolRemainingUses(data.toolUses, toolCapacity(data.item)))} remaining</span></div>}
    {data.crafted && <div className="recipe-flow-node__processors">{data.processors.length ? data.processors.map((processor) =>
      <span key={processor.id}>⚙ {processorName(processor)} · {formatTime(processor.productionTimeSeconds * data.batches)}</span>,
    ) : <span>Manual crafting · Instant · {data.batches} batch{data.batches === 1 ? "" : "es"}</span>}</div>}
    {data.additionalOutputs.length > 0 && <div className="recipe-flow-node__coproducts"><small>Also produces</small>{data.additionalOutputs.map((output) => <span key={output.id}>{catalogDisplayName(output.item)} ×{output.quantity * data.batches}</span>)}</div>}
    {data.cycle && <small className="recipe-flow-node__warning">Circular recipe</small>}
    {!data.crafted && !data.cycle && <button className="recipe-flow-node__add nodrag" type="button" aria-label={`Add recipe for ${data.item.name}`} onClick={() => data.createRecipe(data.item)}>＋</button>}
    {data.childCount > 0 && <button className="recipe-flow-node__toggle nodrag" type="button" aria-label={`${data.collapsed ? "Expand" : "Collapse"} ${data.item.name} ingredients`} onClick={() => data.toggle(id)}>{data.collapsed ? `＋ ${data.childCount}` : "−"}</button>}
    {data.childCount > 0 && <Handle type="source" position={Position.Bottom} isConnectable={false} />}
  </div>;
}

function buildFlow(rootItem: CatalogItemModel, targetQuantity: number, recipes: RecipeModel[], collapsedIds: Set<string>, toggle: (id: string) => void, createRecipe: (item: CatalogItemModel) => void): { nodes: RecipeFlowNode[]; edges: Edge[] } {
  const recipeByOutput = new Map(recipes.map((recipe) => [recipe.output.id, recipe]));
  const root = createBranch(rootItem, targetQuantity, "root", new Set(), recipeByOutput, collapsedIds);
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
        processors: branch.processors, additionalOutputs: branch.additionalOutputs, crafted: branch.crafted, cycle: branch.cycle,
        collapsed: branch.collapsed, childCount: countRecipeChildren(branch.item, recipeByOutput),
        toggle, createRecipe,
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

function createBranch(item: CatalogItemModel, quantity: number, id: string, path: Set<number>, recipes: Map<number, RecipeModel>, collapsedIds: Set<string>, toolUses = 0): LayoutBranch {
  const recipe = recipes.get(item.id);
  const cycle = path.has(item.id);
  const batches = recipe ? Math.ceil(quantity / recipe.outputQuantity) : 0;
  const producedQuantity = recipe ? batches * recipe.outputQuantity : quantity;
  const collapsed = collapsedIds.has(id);
  const nextPath = new Set(path).add(item.id);
  const children = recipe && !cycle && !collapsed ? recipe.ingredients.map((ingredient, index) => {
    const uses = ingredient.item.category === "tool" ? ingredient.quantity * batches : 0;
    const required = uses ? calculateToolRequirement(uses, toolCapacity(ingredient.item)) : ingredient.quantity * batches;
    return createBranch(ingredient.item, required, `${id}.${index}-${ingredient.item.id}`, nextPath, recipes, collapsedIds, uses);
  }) : [];
  const childrenWidth = children.reduce((total, child) => total + child.width, 0) + Math.max(0, children.length - 1) * HORIZONTAL_GAP;
  return {
    id, item, quantity: producedQuantity, toolUses, batches, processors: recipe?.processors || [], additionalOutputs: recipe?.additionalOutputs || [], crafted: Boolean(recipe),
    cycle, collapsed, children, width: Math.max(NODE_WIDTH, childrenWidth),
  };
}

function countRecipeChildren(item: CatalogItemModel, recipes: Map<number, RecipeModel>): number {
  return recipes.get(item.id)?.ingredients.length || 0;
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

function buildSummary(rootItem: CatalogItemModel, rootQuantity: number, recipes: RecipeModel[]): { cost: SummaryItem[]; leftovers: SummaryItem[] } {
  const recipeByOutput = new Map(recipes.map((recipe) => [recipe.output.id, recipe]));
  const cost = new Map<number, SummaryItem>();
  const leftovers = new Map<number, SummaryItem>();

  function add(target: Map<number, SummaryItem>, item: CatalogItemModel, quantity: number): void {
    if (quantity <= 0) return;
    const current = target.get(item.id);
    target.set(item.id, { item, quantity: (current?.quantity || 0) + quantity });
  }

  function walk(item: CatalogItemModel, required: number, path: Set<number>): void {
    const recipe = recipeByOutput.get(item.id);
    if (!recipe || path.has(item.id)) { add(cost, item, required); return; }
    const batches = Math.ceil(required / recipe.outputQuantity);
    add(leftovers, item, batches * recipe.outputQuantity - required);
    for (const output of recipe.additionalOutputs) add(leftovers, output.item, output.quantity * batches);
    const nextPath = new Set(path).add(item.id);
    for (const ingredient of recipe.ingredients) {
      const uses = ingredient.item.category === "tool" ? ingredient.quantity * batches : 0;
      walk(ingredient.item, uses ? calculateToolRequirement(uses, toolCapacity(ingredient.item)) : ingredient.quantity * batches, nextPath);
    }
  }

  walk(rootItem, rootQuantity, new Set());
  const sort = (left: SummaryItem, right: SummaryItem): number => left.item.name.localeCompare(right.item.name);
  return { cost: [...cost.values()].sort(sort), leftovers: [...leftovers.values()].sort(sort) };
}

function buildProcessDetails(rootItem: CatalogItemModel, rootQuantity: number, recipes: RecipeModel[]): { materials: SummaryItem[]; steps: ProcessStep[] } {
  const materials = buildSummary(rootItem, rootQuantity, recipes).cost;
  const recipeByOutput = new Map(recipes.map((recipe) => [recipe.output.id, recipe]));
  const steps: ProcessStep[] = [];

  function walk(item: CatalogItemModel, required: number, path: Set<number>, id: string): void {
    const recipe = recipeByOutput.get(item.id);
    if (!recipe || path.has(item.id)) return;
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
    const nextPath = new Set(path).add(item.id);
    recipe.ingredients.forEach((ingredient, index) => {
      const uses = ingredient.item.category === "tool" ? ingredient.quantity * batches : 0;
      walk(ingredient.item, uses ? calculateToolRequirement(uses, toolCapacity(ingredient.item)) : ingredient.quantity * batches, nextPath, `${id}.${index}-${ingredient.item.id}`);
    });
  }

  walk(rootItem, rootQuantity, new Set(), "root");
  return { materials, steps };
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
  if (seconds < 1) return `${Number((seconds * 20).toFixed(2))} ticks`;
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const remainingSeconds = rounded % 60;
  if (hours) return [hours ? `${hours}h` : "", minutes ? `${minutes}m` : "", remainingSeconds ? `${remainingSeconds}s` : ""].filter(Boolean).join(" ");
  if (minutes) return [minutes ? `${minutes}m` : "", remainingSeconds ? `${remainingSeconds}s` : ""].filter(Boolean).join(" ");
  return `${remainingSeconds}s`;
}
