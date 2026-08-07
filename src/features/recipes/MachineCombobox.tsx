import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogItemModel } from "../../models/catalog.model";
import type { MultiblockModel } from "../../models/multiblock.model";
import { catalogDisplayName, titleCaseDisplayName } from "../../utils/catalog-display";

type MachineValue = { type: "catalog_item" | "multiblock"; referenceId: number };
interface MachineComboboxProps {
  id: string; items: CatalogItemModel[]; multiblocks: MultiblockModel[]; value: MachineValue;
  onChange: (value: MachineValue) => void;
  onCreateBlock: (name: string) => Promise<CatalogItemModel | null>;
  onCreateMultiblock: (name: string) => Promise<MultiblockModel | null>;
}

export function MachineCombobox({ id, items, multiblocks, value, onChange, onCreateBlock, onCreateMultiblock }: MachineComboboxProps) {
  const functionalBlocks = items.filter((item) => item.category === "functional_block");
  const selectedLabel = value.type === "catalog_item"
    ? functionalBlocks.find((item) => item.id === value.referenceId)?.name || ""
    : multiblocks.find((item) => item.id === value.referenceId)?.name || "";
  const [query, setQuery] = useState(selectedLabel);
  const [isOpen, setIsOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const search = query.trim().toLocaleLowerCase();
  const filteredBlocks = useMemo(() => functionalBlocks.filter((item) => !search || `${item.name} ${item.modName || ""} ${item.itemIdentifier || ""}`.toLocaleLowerCase().includes(search)), [items, search]);
  const filteredMultiblocks = useMemo(() => multiblocks.filter((item) => !search || item.name.toLocaleLowerCase().includes(search)), [multiblocks, search]);
  useEffect(() => { if (!isOpen) setQuery(selectedLabel); }, [isOpen, selectedLabel]);
  useEffect(() => { const close = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false); }; document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close); }, []);
  async function create(kind: "block" | "multiblock"): Promise<void> {
    if (isCreating) return; setIsCreating(true);
    try {
      if (kind === "block") { const item = await onCreateBlock(query.trim()); if (item) onChange({ type: "catalog_item", referenceId: item.id }); }
      else { const item = await onCreateMultiblock(query.trim()); if (item) onChange({ type: "multiblock", referenceId: item.id }); }
      setIsOpen(false);
    } finally { setIsCreating(false); }
  }
  return <div className="field block-combobox" ref={rootRef}><label className="field__label" htmlFor={id}>Machine</label>
    <input id={id} className="field__input block-combobox__input" role="combobox" aria-label="Machine" aria-expanded={isOpen} aria-controls={`${id}-options`} placeholder="Search machines…" autoComplete="off" value={query} onFocus={() => setIsOpen(true)} onClick={() => setIsOpen(true)} onChange={(event) => { setQuery(event.target.value); setIsOpen(true); if (value.referenceId) onChange({ type: "catalog_item", referenceId: 0 }); }} onKeyDown={(event) => { if (event.key === "Escape") setIsOpen(false); }} />
    {isOpen && <div id={`${id}-options`} className="block-combobox__options" role="listbox">
      <MachineGroup label="Functional blocks">{filteredBlocks.map((item) => <button className="block-combobox__option" type="button" role="option" aria-selected={value.type === "catalog_item" && value.referenceId === item.id} key={item.id} onClick={() => { onChange({ type: "catalog_item", referenceId: item.id }); setIsOpen(false); }}><strong>{catalogDisplayName(item)}</strong><span>{item.modName || "Single block"}</span></button>)}</MachineGroup>
      <MachineGroup label="Multiblocks">{filteredMultiblocks.map((item) => <button className="block-combobox__option" type="button" role="option" aria-selected={value.type === "multiblock" && value.referenceId === item.id} key={item.id} onClick={() => { onChange({ type: "multiblock", referenceId: item.id }); setIsOpen(false); }}><strong>{titleCaseDisplayName(item.name)}</strong><span>{item.widthBlocks} × {item.depthBlocks} × {item.heightBlocks}</span></button>)}</MachineGroup>
      {!filteredBlocks.length && !filteredMultiblocks.length && <p className="block-combobox__empty">No matching machines</p>}
      <div className="block-combobox__create"><small>Create “{query.trim() || "new machine"}”</small><div><button type="button" disabled={isCreating} onClick={() => void create("block")}>Add single block</button><button type="button" disabled={isCreating} onClick={() => void create("multiblock")}>Add multiblock</button></div></div>
    </div>}
  </div>;
}

function MachineGroup({ label, children }: { label: string; children: React.ReactNode }) { return <section className="block-combobox__group" aria-label={label}><div className="block-combobox__group-label">{label}</div>{children}</section>; }
