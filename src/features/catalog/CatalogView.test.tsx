import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectModel } from "../../models/project.model";
import { CatalogView } from "./CatalogView";
import { createCatalogItem, createMultiblock, deleteCatalogItem, deleteMultiblock, listCatalogNamespaces, listCompatibleCatalog, listMultiblocks, updateCatalogItem, updateMultiblock, updateToolMaterialAttributes } from "./catalog.repository";
import { listRecipes } from "../recipes/recipes.repository";

vi.mock("./catalog.repository", () => ({
  createCatalogItem: vi.fn(), updateCatalogItem: vi.fn(), deleteCatalogItem: vi.fn(), createMultiblock: vi.fn(), updateMultiblock: vi.fn(), deleteMultiblock: vi.fn(),
  listCatalogNamespaces: vi.fn(), listCompatibleCatalog: vi.fn(), listMultiblocks: vi.fn(),
  updateToolMaterialAttributes: vi.fn(),
}));
vi.mock("../recipes/recipes.repository", () => ({ listRecipes: vi.fn() }));

const project: ProjectModel = { id: 1, name: "Pack", baseWidthChunks: 1, baseHeightChunks: 1, survivalType: "modpack", minecraftVersion: "1.20.1", includeVanilla: true, createdAt: "now", updatedAt: "now" };

describe("CatalogView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listCatalogNamespaces).mockResolvedValue([{ id: 1, namespace: "gtceu", displayName: "GregTech" }]);
    vi.mocked(listCompatibleCatalog).mockResolvedValue([]);
    vi.mocked(listMultiblocks).mockResolvedValue([]);
    vi.mocked(listRecipes).mockResolvedValue([]);
    vi.mocked(createCatalogItem).mockResolvedValue(100);
    vi.mocked(updateCatalogItem).mockResolvedValue();
    vi.mocked(updateToolMaterialAttributes).mockResolvedValue();
    vi.mocked(deleteCatalogItem).mockResolvedValue();
    vi.mocked(createMultiblock).mockResolvedValue();
    vi.mocked(updateMultiblock).mockResolvedValue();
    vi.mocked(deleteMultiblock).mockResolvedValue();
  });

  it("adds catalog items manually", async () => {
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await user.click(screen.getByRole("button", { name: "New machine" }));
    await user.type(screen.getByLabelText("Name"), "Macerator");
    await user.click(screen.getByLabelText("Mod name (optional)"));
    await user.click(screen.getByRole("option", { name: /GregTech/ }));
    expect(screen.getByLabelText("Namespace")).toHaveValue("gtceu");
    expect(screen.getByLabelText("Mod name (optional)")).toHaveValue("GregTech");
    await user.type(screen.getByLabelText("Item ID"), "macerator");
    await user.click(screen.getByRole("button", { name: "Create functional block" }));
    await waitFor(() => expect(createCatalogItem).toHaveBeenCalledWith(expect.objectContaining({
      name: "Macerator", category: "functional_block", itemIdentifier: "gtceu:macerator", modName: "GregTech",
    })));
  });

  it("autofills a tool family, material, and item id from its name", async () => {
    const ironIngot = { id: 20, name: "Iron Ingot", modName: null, itemIdentifier: "minecraft:iron_ingot", category: "item", color: null, minecraftVersion: null, sourceType: "manual" as const, sourceId: null, itemFamily: "ingot", variantName: "iron" };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([ironIngot]);
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New tool" }));
    await user.type(screen.getByLabelText("Name"), "Iron File");

    expect(screen.getByLabelText("Item ID")).toHaveValue("iron_file");
    expect(screen.getByLabelText("Family")).toHaveValue("file");
    expect(screen.getByLabelText("Variant / material")).toHaveValue("Iron Ingot");
  });

  it("autofills a machine name while normalizing spaces typed in its item id", async () => {
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await user.click(screen.getByRole("button", { name: "New machine" }));
    await user.type(screen.getByLabelText("Item ID"), "steam macerator");

    expect(screen.getByLabelText("Item ID")).toHaveValue("steam_macerator");
    expect(screen.getByLabelText("Name")).toHaveValue("Steam Macerator");
  });

  it("creates a custom item type from the type selector", async () => {
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await user.click(screen.getByRole("button", { name: "New item or block" }));
    await user.type(screen.getByLabelText("Name"), "Witch Water");
    await user.selectOptions(screen.getByLabelText("Type"), "__custom__");
    await user.type(screen.getByLabelText("Custom type"), "Fluid");
    await user.click(screen.getByRole("button", { name: "Add to catalog" }));
    await waitFor(() => expect(createCatalogItem).toHaveBeenCalledWith(expect.objectContaining({
      name: "Witch Water", category: "Fluid",
    })));
  });

  it("stores cable material and size as one canonical variant", async () => {
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await user.click(screen.getByRole("button", { name: "New item or block" }));
    await user.type(screen.getByLabelText("Name"), "4x Copper Cable");
    await user.selectOptions(screen.getByLabelText("Type"), "cable");
    expect(screen.getByLabelText("Family")).toHaveValue("cable");
    expect(screen.getByLabelText("Family")).toBeDisabled();
    await user.type(screen.getByLabelText("Variant / material"), "copper");
    await user.selectOptions(screen.getByLabelText("Density"), "4x");
    await user.click(screen.getByRole("button", { name: "Add to catalog" }));
    await waitFor(() => expect(createCatalogItem).toHaveBeenCalledWith(expect.objectContaining({
      category: "cable", itemFamily: "cable", variantName: "copper:4x",
    })));
  });

  it("deletes a manually created catalog item", async () => {
    vi.mocked(listCompatibleCatalog).mockResolvedValue([{ id: 12, name: "Iron Ingot", modName: null, itemIdentifier: null, category: "tool", color: null, minecraftVersion: null, sourceType: "manual", sourceId: null }]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteCatalogItem).toHaveBeenCalledWith(12));
  });

  it("shows tools separately from items and blocks", async () => {
    vi.mocked(listCompatibleCatalog).mockResolvedValue([
      { id: 12, name: "Iron Ingot", modName: null, itemIdentifier: null, category: "item", color: null, minecraftVersion: null, sourceType: "manual", sourceId: null },
      { id: 13, name: "Forge Hammer", modName: null, itemIdentifier: null, category: "tool", color: null, minecraftVersion: null, sourceType: "manual", sourceId: null },
    ]);
    render(<CatalogView project={project} />);
    const itemsSection = (await screen.findByRole("heading", { name: "Items and blocks" })).closest("section");
    const toolsSection = screen.getByRole("heading", { name: "Tools" }).closest("section");
    expect(itemsSection).toHaveTextContent("Iron Ingot");
    expect(itemsSection).not.toHaveTextContent("Forge Hammer");
    expect(toolsSection).toHaveTextContent("Forge Hammer");
    expect(toolsSection).not.toHaveTextContent("Iron Ingot");
  });

  it("searches items, tools, and machines independently", async () => {
    const user = userEvent.setup();
    const iron = { id: 12, name: "Iron Ingot", modName: "Minecraft", itemIdentifier: "minecraft:iron_ingot", category: "item" as const, color: null, minecraftVersion: null, sourceType: "manual" as const, sourceId: null };
    const copper = { ...iron, id: 13, name: "Copper Ingot", itemIdentifier: "minecraft:copper_ingot" };
    const hammer = { ...iron, id: 14, name: "Forge Hammer", itemIdentifier: "gregtech:forge_hammer", category: "tool" as const };
    const wrench = { ...hammer, id: 15, name: "Wrench", itemIdentifier: "create:wrench" };
    const macerator = { ...iron, id: 16, name: "Macerator", modName: "GregTech", itemIdentifier: "gregtech:macerator", category: "functional_block" as const };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([iron, copper, hammer, wrench, macerator]);
    vi.mocked(listMultiblocks).mockResolvedValue([{ id: 20, name: "Blast Furnace", symbol: "B", widthBlocks: 3, depthBlocks: 3, heightBlocks: 4, canShareWalls: false, createdAt: "now", updatedAt: "now", requirements: [] }]);
    render(<CatalogView project={project} />);

    await user.type(await screen.findByRole("searchbox", { name: "Search items and blocks" }), "copper");
    expect(screen.getByRole("heading", { name: "Items and blocks" }).closest("section")).toHaveTextContent("Copper Ingot");
    expect(screen.getByRole("heading", { name: "Items and blocks" }).closest("section")).not.toHaveTextContent("Iron Ingot");

    await user.type(screen.getByRole("searchbox", { name: "Search tools" }), "create");
    expect(screen.getByRole("heading", { name: "Tools" }).closest("section")).toHaveTextContent("Wrench");
    expect(screen.getByRole("heading", { name: "Tools" }).closest("section")).not.toHaveTextContent("Forge Hammer");

    await user.type(screen.getByRole("searchbox", { name: "Search machines" }), "blast");
    expect(screen.getByRole("heading", { name: "Machines" }).closest("section")).toHaveTextContent("Blast Furnace");
    expect(screen.getByRole("heading", { name: "Machines" }).closest("section")).not.toHaveTextContent("Macerator");
  });

  it("updates a manually created catalog item", async () => {
    vi.mocked(listCompatibleCatalog).mockResolvedValue([{ id: 12, name: "Macerator", modName: "GregTech", itemIdentifier: "gtceu:macerator", category: "functional_block", color: "#111111", minecraftVersion: null, sourceType: "manual", sourceId: null }]);
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await screen.findAllByRole("button", { name: "View" }).then((buttons) => user.click(buttons[buttons.length - 1]));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Namespace")).toHaveValue("gtceu");
    expect(screen.getByLabelText("Item ID")).toHaveValue("macerator");
    await user.clear(screen.getByLabelText("Name")); await user.type(screen.getByLabelText("Name"), "Electric Macerator");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateCatalogItem).toHaveBeenCalledWith(12, expect.objectContaining({ name: "Electric Macerator", category: "functional_block" })));
  });

  it("creates a multiblock with manually selected block quantities", async () => {
    vi.mocked(listCompatibleCatalog).mockResolvedValue([
      { id: 10, name: "Primitive Blast Furnace", modName: "GregTech", itemIdentifier: "gtceu:primitive_blast_furnace", category: "block", color: null, minecraftVersion: "1.20.1", sourceType: "mod", sourceId: "gtceu" },
      { id: 11, name: "Firebricks", modName: "GregTech", itemIdentifier: "gtceu:firebricks", category: "block", color: null, minecraftVersion: "1.20.1", sourceType: "mod", sourceId: "gtceu" },
    ]);
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await user.click(await screen.findByRole("button", { name: "New machine" }));
    await user.selectOptions(screen.getByLabelText("Machine structure"), "multiblock");
    await user.type(screen.getByLabelText("Name"), "Primitive Blast Furnace");
    await user.click(screen.getByRole("checkbox", { name: /Allow shared walls/ }));
    await user.click(screen.getByLabelText("Block")); await user.type(screen.getByLabelText("Block"), "Primitive");
    await user.click(screen.getByRole("option", { name: /Primitive Blast Furnace/ }));
    await user.click(screen.getByRole("button", { name: "Add block" }));
    const blockSelectors = screen.getAllByLabelText("Block");
    await user.click(blockSelectors[1]); await user.type(blockSelectors[1], "Firebricks");
    await user.click(screen.getByRole("option", { name: /Firebricks/ }));
    const quantities = screen.getAllByLabelText("Quantity");
    fireEvent.change(quantities[1], { target: { value: "32" } });
    await user.click(screen.getByRole("button", { name: "Create multiblock" }));
    await waitFor(() => expect(createMultiblock).toHaveBeenCalledWith(expect.objectContaining({
      name: "Primitive Blast Furnace", canShareWalls: true, requirements: [{ itemId: 10, quantity: 1 }, { itemId: 11, quantity: 32 }],
    })));
  });

  it("updates and deletes an existing multiblock", async () => {
    const controller = { id: 10, name: "Controller", modName: "GregTech", itemIdentifier: "gtceu:controller", category: "block" as const, color: null, minecraftVersion: "1.20.1", sourceType: "mod" as const, sourceId: "gtceu" };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([controller]);
    vi.mocked(listMultiblocks).mockResolvedValue([{ id: 20, name: "Blast Furnace", symbol: "B", widthBlocks: 3, depthBlocks: 3, heightBlocks: 4, canShareWalls: false, createdAt: "now", updatedAt: "now", requirements: [{ id: 30, item: controller, quantity: 1, role: null, notes: null }] }]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    render(<CatalogView project={project} />);
    await screen.findAllByRole("button", { name: "View" }).then((buttons) => user.click(buttons[buttons.length - 1]));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("heading", { name: "Edit multiblock" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Name")); await user.type(screen.getByLabelText("Name"), "Updated Furnace");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(updateMultiblock).toHaveBeenCalledWith(20, expect.objectContaining({ name: "Updated Furnace" })));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteMultiblock).toHaveBeenCalledWith(20));
  });

  it("groups functional blocks with multiblocks and shows machine inputs and outputs", async () => {
    const cokeOven = { id: 40, name: "Coke Oven", modName: "GregTech", itemIdentifier: "gregtech:coke_oven", category: "functional_block" as const, color: null, minecraftVersion: null, sourceType: "manual" as const, sourceId: null };
    const stoneDust = { ...cokeOven, id: 41, name: "Stone Dust", category: "tool" as const };
    const sulfurDust = { ...stoneDust, id: 42, name: "Sulfur Dust" };
    const witchWater = { ...stoneDust, id: 43, name: "Witch Water" };
    vi.mocked(listCompatibleCatalog).mockResolvedValue([cokeOven, stoneDust, sulfurDust, witchWater]);
    vi.mocked(listRecipes).mockResolvedValue([{
      id: 50, projectId: 1, output: sulfurDust, outputQuantity: 1,
      ingredients: [{ id: 51, item: stoneDust, quantity: 2 }],
      additionalOutputs: [{ id: 52, item: witchWater, quantity: 1 }],
      processors: [{ id: 53, type: "catalog_item", item: cokeOven, productionTimeSeconds: 10 }],
    }]);
    render(<CatalogView project={project} />);
    expect(await screen.findByRole("heading", { name: "Machines" })).toBeInTheDocument();
    expect(screen.getByText("Coke Oven")).toBeInTheDocument();
    expect(screen.getByText("Stone Dust ×2")).toBeInTheDocument();
    expect(screen.getByText("Sulfur Dust ×1 + Witch Water ×1")).toBeInTheDocument();
  });
});
