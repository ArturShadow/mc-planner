import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectModel } from "../../models/project.model";
import { createCatalogItem, createMultiblock, listCatalogNamespaces, listCompatibleCatalog, listMultiblocks, updateToolMaterialAttributes } from "../catalog/catalog.repository";
import { createRecipe, deleteRecipe, listRecipes, updateRecipe } from "./recipes.repository";
import { RecipesView } from "./RecipesView";

vi.mock("../catalog/catalog.repository", () => ({ createCatalogItem: vi.fn(), createMultiblock: vi.fn(), listCatalogNamespaces: vi.fn(), listCompatibleCatalog: vi.fn(), listMultiblocks: vi.fn(), updateToolMaterialAttributes: vi.fn() }));
vi.mock("./recipes.repository", () => ({ createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), listRecipes: vi.fn() }));

const project: ProjectModel = { id: 1, name: "Pack", baseWidthChunks: 1, baseHeightChunks: 1, survivalType: "modpack", minecraftVersion: "", includeVanilla: true, createdAt: "now", updatedAt: "now" };
const iron = { id: 1, name: "Iron Ingot", modName: null, itemIdentifier: "minecraft:iron_ingot", category: "item" as const, color: null, minecraftVersion: null, sourceType: "manual" as const, sourceId: null };
const plate = { ...iron, id: 2, name: "Iron Plate", itemIdentifier: "example:iron_plate" };
const coal = { ...iron, id: 3, name: "Coal", itemIdentifier: "minecraft:coal" };
const craftingTable = { ...iron, id: 4, name: "Crafting Table", itemIdentifier: "minecraft:crafting_table", category: "functional_block" as const, sourceType: "vanilla" as const };
const furnaceBlock = { ...craftingTable, id: 5, name: "Furnace", itemIdentifier: "minecraft:furnace" };
const blastFurnace = { ...craftingTable, id: 6, name: "Blast Furnace", itemIdentifier: "minecraft:blast_furnace" };
const furnace = { id: 8, name: "Blast Furnace", symbol: "B", widthBlocks: 3, depthBlocks: 3, heightBlocks: 4, canShareWalls: false, createdAt: "now", updatedAt: "now", requirements: [] };

describe("RecipesView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listCatalogNamespaces).mockResolvedValue([{ id: 1, namespace: "gtceu", displayName: "GregTech" }]);
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate]);
    vi.mocked(listMultiblocks).mockResolvedValue([furnace]);
    vi.mocked(createCatalogItem).mockResolvedValue(99);
    vi.mocked(updateToolMaterialAttributes).mockResolvedValue();
    vi.mocked(createMultiblock).mockResolvedValue();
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
    await user.click(screen.getByLabelText("Machine"));
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Blast Furnace/ }));
    await user.clear(screen.getByLabelText("Time (seconds)")); await user.type(screen.getByLabelText("Time (seconds)"), "5");
    await user.click(screen.getByRole("button", { name: "Create recipe" }));
    expect(createRecipe).toHaveBeenCalledWith(1, { recipeType: "minecraft:crafting", outputItemId: 2, outputQuantity: 1, ingredients: [{ itemId: 1, quantity: 1 }], additionalOutputs: [], processors: [{ type: "multiblock", referenceId: 8, productionTimeSeconds: 5 }] });
  });

  it("shows and saves an optional ingredient variant only for family ingredients", async () => {
    const rubberSheet = { ...iron, id: 30, name: "Rubber Sheet", itemIdentifier: "gtceu:rubber_sheet", itemFamily: "sheet", variantName: "rubber" };
    const siliconeSheet = { ...rubberSheet, id: 31, name: "Silicone Rubber Sheet", itemIdentifier: "gtceu:silicone_rubber_sheet", variantName: "silicone_rubber" };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate, rubberSheet, siliconeSheet]);
    const user = userEvent.setup();
    render(<RecipesView project={project} />);

    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    expect(screen.queryByLabelText("Ingredient variant")).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Output item"));
    await user.type(screen.getByLabelText("Output item"), "Plate");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Iron Plate/ }));
    await user.click(screen.getByLabelText("Item or block"));
    await user.type(screen.getByLabelText("Item or block"), "Sheet");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Sheet/ }));

    const variant = screen.getByLabelText("Ingredient variant");
    expect(variant).toBeInTheDocument();
    expect(within(variant).getByRole("option", { name: "Use recipe material" })).toHaveValue("");
    await user.selectOptions(variant, "rubber");
    await user.click(screen.getByRole("button", { name: "Create recipe" }));

    expect(createRecipe).toHaveBeenCalledWith(project.id, expect.objectContaining({
      ingredients: [{ itemId: rubberSheet.id, quantity: 1, variantName: "rubber" }],
    }));
  });

  it("creates and selects an item from the ingredient picker", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    const ingredientPicker = screen.getByLabelText("Item or block");
    await user.type(ingredientPicker, "Copper Dust");
    await user.click(screen.getByRole("button", { name: "Add as item" }));
    expect(screen.getByRole("heading", { name: "New item or block" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Copper Dust");
    expect(screen.getByLabelText("Type")).toHaveValue("item");
    expect(screen.getByLabelText("Type")).toBeEnabled();
    expect(createCatalogItem).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Add to catalog" }));
    expect(createCatalogItem).toHaveBeenCalledWith(expect.objectContaining({ name: "Copper Dust", category: "item" }));
    expect(screen.getByLabelText("Item or block")).toHaveValue("Copper Dust");
  });

  it.each([
    ["block", "Add as block", "block", false],
  ] as const)("opens the editable %s catalog form inside the recipe modal", async (_, buttonName, category, showsDurability) => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.type(screen.getByLabelText("Item or block"), "Resin");
    await user.click(screen.getByRole("button", { name: buttonName }));
    expect(screen.getByLabelText("Type")).toHaveValue(category);
    expect(screen.getByLabelText("Type")).toBeEnabled();
    expect(Boolean(screen.queryByLabelText("Crafting uses"))).toBe(showsDurability);
  });

  it("changes an inline item into a cable with material and density", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.type(screen.getByLabelText("Item or block"), "Tin Cable");
    await user.click(screen.getByRole("button", { name: "Add as item" }));
    await user.selectOptions(screen.getByLabelText("Type"), "cable");
    await user.type(screen.getByLabelText("Variant / material"), "tin");
    await user.selectOptions(screen.getByLabelText("Cable density"), "4x");
    await user.click(screen.getByRole("button", { name: "Add to catalog" }));
    expect(createCatalogItem).toHaveBeenCalledWith(expect.objectContaining({ category: "cable", itemFamily: "cable", variantName: "tin:4x" }));
  });

  it("selects the existing entry when an inline identifier is duplicated", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.type(screen.getByLabelText("Item or block"), "Duplicate Iron");
    await user.click(screen.getByRole("button", { name: "Add as item" }));
    await user.type(screen.getByLabelText("Namespace"), "minecraft");
    await user.type(screen.getByLabelText("Item ID"), "iron_ingot");
    await user.click(screen.getByRole("button", { name: "Add to catalog" }));
    expect(createCatalogItem).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByLabelText("Item or block")).toHaveValue("Iron Ingot"));
  });

  it("creates a recipe without inputs", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.click(screen.getByLabelText("Output item")); await user.type(screen.getByLabelText("Output item"), "Plate");
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Iron Plate/ }));
    await user.click(screen.getByRole("button", { name: "Create recipe" }));
    expect(createRecipe).toHaveBeenCalledWith(1, {
      recipeType: "minecraft:crafting", outputItemId: 2, outputQuantity: 1, ingredients: [], additionalOutputs: [], processors: [],
    });
  });

  it("selects recipe tools by family and then by material variant", async () => {
    const steelCutter = { ...plate, id: 40, name: "Steel Wire Cutter", category: "tool" as const, itemIdentifier: "forge:steel_wire_cutter", itemFamily: "wire-cutter", variantName: "steel" };
    const ironCutter = { ...steelCutter, id: 41, name: "Iron Wire Cutter", itemIdentifier: "forge:iron_wire_cutter", variantName: "iron" };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate, steelCutter, ironCutter]);
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.click(screen.getByRole("button", { name: "Add tool" }));

    await user.selectOptions(screen.getByLabelText("Tool family"), "family:wire-cutter");
    expect(screen.getByLabelText("Tool material variant")).toBeEnabled();
    expect(within(screen.getByLabelText("Tool material variant")).getByRole("option", { name: "Iron" })).toHaveValue("41");
    expect(within(screen.getByLabelText("Tool material variant")).getByRole("option", { name: "Steel" })).toHaveValue("40");
    await user.selectOptions(screen.getByLabelText("Tool material variant"), "41");
    expect(screen.getByLabelText("Tool material variant")).toHaveValue("41");
  });

  it("defaults new recipes to an instantaneous Crafting Table process", async () => {
    const user = userEvent.setup();
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate, craftingTable]);
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    expect(screen.getByLabelText("Machine")).toHaveValue("Crafting Table");
    expect(screen.getByLabelText("Time (seconds)")).toHaveValue(0);
  });

  it("selects the Vanilla processor defaults for a namespaced process type", async () => {
    const user = userEvent.setup();
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, plate, craftingTable, furnaceBlock, blastFurnace]);
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    const processType = screen.getByLabelText("Process type");
    await user.clear(processType);
    await user.type(processType, "minecraft:blasting");
    expect(screen.getByLabelText("Machine")).toHaveValue("Blast Furnace");
    expect(screen.getByLabelText("Time (seconds)")).toHaveValue(5);
  });

  it("creates and selects a functional block from the machine selector in the same modal", async () => {
    const user = userEvent.setup();
    render(<RecipesView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New recipe" }));
    await user.type(screen.getByLabelText("Machine"), "Macerator");
    await user.click(screen.getByRole("button", { name: "Add single block" }));
    expect(screen.getByRole("heading", { name: "New machine" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Type")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Machine structure")).toHaveValue("functional_block");
    expect(screen.getByLabelText("Machine structure")).toBeDisabled();
    expect(screen.getByLabelText("Name")).toHaveValue("Macerator");
    await user.type(screen.getByLabelText("Mod name (optional)"), "GregTech");
    await user.type(screen.getByLabelText("Namespace"), "gtceu");
    await user.type(screen.getByLabelText("Item ID"), "macerator");
    await user.click(screen.getByRole("button", { name: "Create functional block" }));
    expect(createCatalogItem).toHaveBeenCalledWith(expect.objectContaining({
      name: "Macerator", category: "functional_block", modName: "GregTech", itemIdentifier: "gtceu:macerator",
    }));
    expect(screen.getByLabelText("Machine")).toHaveValue("Macerator");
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
    const { container } = render(<RecipesView project={project} />);
    expect((await screen.findAllByText("Iron Plate")).length).toBeGreaterThan(0);
    expect(screen.getByRole("application", { name: "Interactive production tree for Iron Plate" })).toBeInTheDocument();
    expect(container.querySelector('[data-recipe-root="true"]')).toHaveTextContent("Iron Plate");
    expect(screen.getByRole("button", { name: /Zoom In/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Re-render tree" }));
    expect(container.querySelector('[data-recipe-root="true"]')).toHaveTextContent("Iron Plate");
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
    expect(updateRecipe).toHaveBeenCalledWith(10, { recipeType: "minecraft:crafting", outputItemId: 2, outputQuantity: 2, ingredients: [{ itemId: 1, quantity: 3 }], additionalOutputs: [], processors: [] });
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

  it("shows one logical recipe entry for every Vanilla recipe group", async () => {
    const oakButton = { ...plate, id: 30, name: "Oak Button", itemIdentifier: "minecraft:oak_button", itemFamily: "wooden_buttons", variantName: "oak" };
    const spruceButton = { ...plate, id: 31, name: "Spruce Button", itemIdentifier: "minecraft:spruce_button", itemFamily: "wooden_buttons", variantName: "spruce" };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, oakButton, spruceButton]);
    vi.mocked(listRecipes).mockResolvedValue([
      { id: 30, projectId: 1, sourceType: "vanilla", recipeGroup: "wooden_button", output: oakButton, outputQuantity: 1, ingredients: [{ id: 40, item: iron, quantity: 1 }], additionalOutputs: [], processors: [] },
      { id: 31, projectId: 1, sourceType: "vanilla", recipeGroup: "wooden_button", output: spruceButton, outputQuantity: 1, ingredients: [{ id: 41, item: iron, quantity: 1 }], additionalOutputs: [], processors: [] },
    ]);

    render(<RecipesView project={project} />);

    expect((await screen.findAllByText("Wooden Button")).length).toBeGreaterThan(0);
    expect(screen.getByText(/2 variants/)).toBeInTheDocument();
    expect(screen.queryByText("Spruce Button")).not.toBeInTheDocument();
  });

  it("shows one tool recipe and substitutes its material in the output and ingredients", async () => {
    const steelCutter = { ...plate, id: 40, name: "Steel Wire Cutter", category: "tool" as const, itemIdentifier: "forge:steel_wire_cutter", itemFamily: "wire-cutter", variantName: "steel" };
    const ironCutter = { ...steelCutter, id: 41, name: "Iron Wire Cutter", itemIdentifier: "forge:iron_wire_cutter", variantName: "iron" };
    const steelPlate = { ...plate, id: 42, name: "Steel Plate", itemIdentifier: "forge:steel_plate", itemFamily: "plate", variantName: "steel" };
    const ironPlate = { ...steelPlate, id: 43, name: "Iron Plate", itemIdentifier: "forge:iron_plate", variantName: "iron" };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([steelCutter, ironCutter, steelPlate, ironPlate]);
    vi.mocked(listRecipes).mockResolvedValue([
      { id: 50, projectId: 1, output: steelCutter, outputQuantity: 1, ingredients: [{ id: 51, item: steelPlate, quantity: 4 }], additionalOutputs: [], processors: [] },
    ]);
    const user = userEvent.setup();
    render(<RecipesView project={project} />);

    const list = await screen.findByRole("complementary", { name: "Saved recipes" });
    expect(within(list).getByText("Wire Cutter")).toBeInTheDocument();
    expect(within(list).queryByText("Steel Wire Cutter")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Wire Cutter variant")).toHaveValue("steel");

    await user.type(within(list).getByRole("searchbox", { name: "Search recipes" }), "iron wire cutter");
    expect(within(list).getByText("Wire Cutter")).toBeInTheDocument();
    await user.clear(within(list).getByRole("searchbox", { name: "Search recipes" }));

    await user.selectOptions(screen.getByLabelText("Wire Cutter variant"), "iron");
    expect(await screen.findByRole("application", { name: "Interactive production tree for Wire Cutter" })).toBeInTheDocument();
    expect(screen.getAllByText("Plate").length).toBeGreaterThan(0);
    expect(screen.queryByText("Steel Plate")).not.toBeInTheDocument();
    expect(screen.queryByText("Iron Plate")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit recipe" }));
    expect(screen.getByLabelText("Output item")).toHaveValue("Wire Cutter");
    expect(screen.getByLabelText("Item or block")).toHaveValue("Plate");
    await user.click(screen.getByLabelText("Item or block"));
    const ingredientOptions = screen.getByRole("listbox");
    expect(within(ingredientOptions).getAllByRole("option")).toHaveLength(1);
    expect(within(ingredientOptions).getByRole("option", { name: /Plate/ })).toBeInTheDocument();
    expect(within(ingredientOptions).queryByText("Steel Plate")).not.toBeInTheDocument();
    expect(within(ingredientOptions).queryByText("Iron Plate")).not.toBeInTheDocument();
  });
});
