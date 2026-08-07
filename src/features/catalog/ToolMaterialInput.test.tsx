import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import type { CatalogItemModel } from "../../models/catalog.model";
import { ToolMaterialInput } from "./ToolMaterialInput";

const iron: CatalogItemModel = {
  id: 1, name: "Iron Ingot", modName: "Minecraft", itemIdentifier: "minecraft:iron_ingot",
  category: "item", color: null, minecraftVersion: "1.20.1", sourceType: "vanilla", sourceId: null,
};

describe("ToolMaterialInput", () => {
  it("filters ingots and selects a material from the autocomplete", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function ControlledMaterialInput() {
      const [value, setValue] = useState("");
      return <ToolMaterialInput
        id="tool-material"
        items={[iron, { ...iron, id: 2, name: "Copper Ingot", itemIdentifier: "minecraft:copper_ingot" }]}
        value={value}
        onChange={(next) => { setValue(next); onChange(next); }}
      />;
    }
    render(<ControlledMaterialInput />);

    const input = screen.getByRole("combobox", { name: "Variant / material" });
    await user.type(input, "copper");
    const listbox = screen.getByRole("listbox");
    expect(within(listbox).getByRole("option", { name: /Copper Ingotcopper/i })).toBeInTheDocument();
    expect(within(listbox).queryByRole("option", { name: /Iron Ingotiron/i })).not.toBeInTheDocument();
    await user.click(within(listbox).getByRole("option", { name: /Copper Ingotcopper/i }));

    expect(onChange).toHaveBeenCalledWith("copper");
    expect(input).toHaveValue("Copper Ingot");
  });

  it("supports keyboard selection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function ControlledMaterialInput() {
      const [value, setValue] = useState("");
      return <ToolMaterialInput id="tool-material" items={[iron]} value={value} onChange={(next) => { setValue(next); onChange(next); }} />;
    }
    render(<ControlledMaterialInput />);

    const input = screen.getByRole("combobox", { name: "Variant / material" });
    await user.click(input);
    await user.keyboard("{ArrowDown}{Enter}");

    expect(onChange).toHaveBeenCalledWith("iron");
    expect(input).toHaveValue("Iron Ingot");
  });

  it("creates and selects an ingot that is not in the catalog", async () => {
    const user = userEvent.setup();
    const created = { ...iron, id: 3, name: "Tin Ingot", itemIdentifier: null, itemFamily: "ingot", variantName: "tin", sourceType: "manual" as const };
    const onCreate = vi.fn().mockResolvedValue(created);
    const onChange = vi.fn();
    render(<ToolMaterialInput id="tool-material" items={[iron]} value="" onCreate={onCreate} onChange={onChange} />);
    await user.type(screen.getByRole("combobox", { name: "Variant / material" }), "tin");
    await user.click(screen.getByRole("button", { name: "Add ingot" }));
    expect(onCreate).toHaveBeenCalledWith("Tin Ingot");
    expect(onChange).toHaveBeenCalledWith("tin");
  });
});
