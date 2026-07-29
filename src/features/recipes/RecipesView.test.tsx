import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectModel } from "../../models/project.model";
import { createCatalogItem, listCompatibleCatalog, listMultiblocks } from "../catalog/catalog.repository";
import { createRecipe, deleteRecipe, listRecipes, updateRecipe } from "./recipes.repository";
import { RecipesView } from "./RecipesView";

vi.mock("../catalog/catalog.repository", () => ({ createCatalogItem: vi.fn(), listCompatibleCatalog: vi.fn(), listMultiblocks: vi.fn() }));
vi.mock("./recipes.repository", () => ({ createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), listRecipes: vi.fn() }));

const project: ProjectModel = { id: 1, name: "Pack", baseWidthChunks: 1, baseHeightChunks: 1, survivalType: "modpack", minecraftVersion: "", includeVanilla: true, createdAt: "now", updatedAt: "now" };
const iron = { id: 1, name: "Iron Ingot", modName: null, itemIdentifier: "minecraft:iron_ingot", category: "item" as const, color: null, minecraftVersion: null, sourceType: "manual" as const, sourceId: null };
const plate = { ...iron, id: 2, name: "Iron Plate", itemIdentifier: "example:iron_plate" };
const coal = { ...iron, id: 3, name: "Coal", itemIdentifier: "minecraft:coal" };
const craftingTable = { ...iron, id: 4, name: "Crafting Table", itemIdentifier: "minecraft:crafting_table", category: "functional_block" as const, sourceType: "vanilla" as const };
const furnace = { id: 8, name: "Blast Furnace", symbol: "B", widthBlocks: 3, depthBlocks: 3, heightBlocks: 4, canShareWalls: false, createdAt: "now", updatedAt: "now", requirements: [] };

describe("RecipesView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate]);
    vi.mocked(listMultiblocks).mockResolvedValue([furnace]);
    vi.mocked(createCatalogItem).mockResolvedValue(99);
    vi.mocked(listRecipes).mockResolvedValue([]);
    vi.mocked(createRecipe).mockResolvedValue();
    vi.mocked(updateRecipe).mockResolvedValue();
    vi.mocked(deleteRecipe).mockResolvedValue();
  });

  it("creates a recipe from manual catalog items", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.click(screen.getByLabelText("Output item")); await user.type(screen.getByLabelText("Output item"), "Plate");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Iron Plate/ }));
    await user.click(screen.getByLabelText("Item or block")); await user.type(screen.getByLabelText("Item or block"), "Ingot");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Iron Ingot/ }));
    await user.selectOptions(screen.getByLabelText("Machine"), "multiblock:8");
    await user.clear(screen.getByLabelText("Time (seconds)")); await user.type(screen.getByLabelText("Time (seconds)"), "5");
    await user.click(screen.getByRole("button", { name: "Create recipe" }));
    expect(createRecipe).toHaveBeenCalledWith(1, { outputItemId: 2, outputQuantity: 1, ingredients: [{ itemId: 1, quantity: 1 }], additionalOutputs: [], processors: [{ type: "multiblock", referenceId: 8, productionTimeSeconds: 5 }] });
  });

  it("creates and selects an item from the ingredient picker", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    const ingredientPicker = screen.getByLabelText("Item or block");
    await user.type(ingredientPicker, "Copper Dust");
    await user.click(screen.getByRole("button", { name: "Add as item" }));
    expect(createCatalogItem).toHaveBeenCalledWith(expect.objectContaining({ name: "Copper Dust", category: "item" }));
    expect(ingredientPicker).toHaveValue("Copper Dust");
  });

  it("creates a recipe without inputs", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.click(screen.getByLabelText("Output item")); await user.type(screen.getByLabelText("Output item"), "Plate");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Iron Plate/ }));
    await user.click(screen.getByRole("button", { name: "Create recipe" }));
    expect(createRecipe).toHaveBeenCalledWith(1, {
      outputItemId: 2, outputQuantity: 1, ingredients: [], additionalOutputs: [], processors: [],
    });
  });

  it("defaults new recipes to an instantaneous Crafting Table process", async () => {
    const user = userEvent.setup();
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate, craftingTable]);
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    expect(screen.getByLabelText("Machine")).toHaveValue("catalog_item:4");
    expect(screen.getByLabelText("Time (seconds)")).toHaveValue(0);
  });

  it("allows another recipe variant for an existing output", async () => {
    const user = userEvent.setup();
    vi.mocked(listRecipes).mockResolvedValue([{ id: 10, projectId: 1, sourceType: "vanilla", output: plate, outputQuantity: 1, ingredients: [], additionalOutputs: [], processors: [] }]);
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.click(screen.getByLabelText("Output item"));
    await user.type(screen.getByLabelText("Output item"), "Plate");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Iron Plate/ }));
    await user.click(screen.getByRole("button", { name: "Create recipe" }));
    expect(createRecipe).toHaveBeenCalledWith(project.id, expect.objectContaining({ outputItemId: plate.id }));
  });

  it("renders nested recipe branches", async () => {
    vi.mocked(listRecipes).mockResolvedValue([{ id: 10, projectId: 1, output: plate, outputQuantity: 1, ingredients: [{ id: 20, item: iron, quantity: 2 }], additionalOutputs: [], processors: [] }]);
    render(<RecipesView project={project} />);
    expect((await screen.findAllByText("Iron Plate")).length).toBeGreaterThan(0);
    expect(screen.getByRole("application", { name: "Interactive production tree for Iron Plate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Zoom In/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Batch size"), { target: { value: "3" } });
    expect(screen.getAllByText("Iron Ingot").length).toBeGreaterThan(0);
    expect(screen.getAllByText("×6").length).toBeGreaterThan(0);
  });

  it("allows editing but not deleting a seeded Vanilla recipe in a Modpack", async () => {
    vi.mocked(listRecipes).mockResolvedValue([{ id: 10, projectId: 1, sourceType: "vanilla", output: plate, outputQuantity: 1, ingredients: [], additionalOutputs: [], processors: [] }]);
    render(<RecipesView project={project} />);
    expect(await screen.findByRole("button", { name: "Edit recipe" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete recipe" })).not.toBeInTheDocument();
  });

  it("filters the saved recipe list", async () => {
    const user = userEvent.setup();
    vi.mocked(listRecipes).mockResolvedValue([
      { id: 10, projectId: 1, output: plate, outputQuantity: 1, ingredients: [], additionalOutputs: [], processors: [] },
      { id: 11, projectId: 1, output: coal, outputQuantity: 1, ingredients: [], additionalOutputs: [], processors: [] },
    ]);
    render(<RecipesView project={project} />);
    const list = await screen.findByRole("complementary", { name: "Saved recipes" });
    await user.type(within(list).getByRole("searchbox", { name: "Search recipes" }), "coal");
    expect(within(list).getByText("Coal")).toBeInTheDocument();
    expect(within(list).queryByText("Iron Plate")).not.toBeInTheDocument();
  });

  it("keeps seeded Vanilla recipes read-only in Technical Vanilla projects", async () => {
    vi.mocked(listRecipes).mockResolvedValue([{ id: 10, projectId: 1, sourceType: "vanilla", output: plate, outputQuantity: 1, ingredients: [], additionalOutputs: [], processors: [] }]);
    render(<RecipesView project={{ ...project, survivalType: "technical_vanilla" }} />);
    expect(await screen.findByText("Vanilla recipe · read only")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit recipe" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete recipe" })).not.toBeInTheDocument();
  });

  it("updates an existing recipe", async () => {
    vi.mocked(listRecipes).mockResolvedValue([{ id: 10, projectId: 1, output: plate, outputQuantity: 1, ingredients: [{ id: 20, item: iron, quantity: 2 }], additionalOutputs: [], processors: [] }]);
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "Edit recipe" }));
    fireEvent.change(screen.getByLabelText("Output quantity"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Ingredient quantity"), { target: { value: "3" } });
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(updateRecipe).toHaveBeenCalledWith(10, { outputItemId: 2, outputQuantity: 2, ingredients: [{ itemId: 1, quantity: 3 }], additionalOutputs: [], processors: [] });
  });

  it("deletes an existing recipe", async () => {
    vi.mocked(listRecipes).mockResolvedValue([{ id: 10, projectId: 1, output: plate, outputQuantity: 1, ingredients: [{ id: 20, item: iron, quantity: 2 }], additionalOutputs: [], processors: [] }]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "Delete recipe" }));
    expect(deleteRecipe).toHaveBeenCalledWith(10);
  });

  it("calculates total output from the selected batch count", async () => {
    vi.mocked(listRecipes).mockResolvedValue([{ id: 10, projectId: 1, output: plate, outputQuantity: 2, ingredients: [{ id: 20, item: iron, quantity: 3 }], additionalOutputs: [], processors: [] }]);
    render(<RecipesView project={project} />);
    await screen.findByRole("application", { name: "Interactive production tree for Iron Plate" });
    fireEvent.change(screen.getByLabelText("Batch size"), { target: { value: "32" } });
    expect(screen.getByLabelText("Total quantity produced")).toHaveValue(64);
    expect(screen.getByText("×64")).toBeInTheDocument();
    expect(screen.getAllByText("×96").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Total quantity produced"), { target: { value: "63" } });
    expect(screen.getByLabelText("Batch size")).toHaveValue(32);
    expect(screen.getByLabelText("Total quantity produced")).toHaveValue(63);
    fireEvent.blur(screen.getByLabelText("Total quantity produced"));
    expect(screen.getByLabelText("Total quantity produced")).toHaveValue(64);
  });

  it("aggregates raw-material cost and batch leftovers", async () => {
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate, coal]);
    vi.mocked(listRecipes).mockResolvedValue([
      { id: 10, projectId: 1, output: plate, outputQuantity: 2, ingredients: [{ id: 20, item: iron, quantity: 3 }], additionalOutputs: [], processors: [] },
      { id: 11, projectId: 1, output: iron, outputQuantity: 2, ingredients: [{ id: 21, item: coal, quantity: 1 }], additionalOutputs: [], processors: [] },
    ]);
    render(<RecipesView project={project} />);
    const cost = await screen.findByRole("region", { name: "Total cost" });
    const leftovers = screen.getByRole("region", { name: "Leftovers" });
    expect(within(cost).getByText("Coal")).toBeInTheDocument();
    expect(within(cost).getByText("×2")).toBeInTheDocument();
    expect(within(leftovers).getByText("Iron Ingot")).toBeInTheDocument();
    expect(within(leftovers).getByText("×1")).toBeInTheDocument();
  });
});
