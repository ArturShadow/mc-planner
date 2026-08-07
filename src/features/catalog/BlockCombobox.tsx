import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogCategory, CatalogItemModel } from "../../models/catalog.model";
import { catalogDisplayName, familyDisplayName } from "../../utils/catalog-display";

const PAGE_SIZE = 40;

interface BlockComboboxProps {
  id?: string;
  label?: string;
  items: CatalogItemModel[];
  value: number;
  excludedIds?: Set<number>;
  disabled?: boolean;
  familyOnly?: boolean;
  onChange: (itemId: number) => void;
  onCreate?: (category: CatalogCategory, name: string) => Promise<CatalogItemModel | null>;
  createOptions?: Array<{ category: CatalogCategory; label: string }>;
}

export function BlockCombobox({ id = "block-combobox", label = "Block", items, value, excludedIds = new Set<number>(), disabled, familyOnly = false, onChange, onCreate, createOptions = [{ category: "item", label: "item" }, { category: "tool", label: "tool" }] }: BlockComboboxProps) {
  const selected = items.find((item) => item.id === value);
  const [query, setQuery] = useState(selected ? labelFor(selected, familyOnly) : "");
  const [isOpen, setIsOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isCreating, setIsCreating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!isOpen) setQuery(selected ? labelFor(selected, familyOnly) : ""); }, [selected?.id, isOpen, familyOnly]);
  useEffect(() => {
    function close(event: MouseEvent): void { if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false); }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    const choices = familyOnly ? collapseFamilies(items, value) : items;
    return choices.filter((item) => item.id === value || !excludedIds.has(item.id)).filter((item) =>
      !normalized || `${item.name} ${item.modName || ""} ${item.itemIdentifier || ""} ${item.itemFamily || ""} ${item.variantName || ""}`.toLocaleLowerCase().includes(normalized),
    ).sort((left, right) => groupFor(left).localeCompare(groupFor(right)) || left.name.localeCompare(right.name));
  }, [items, excludedIds, query, value, familyOnly]);
  const visible = filtered.slice(0, visibleCount);
  const groups = useMemo(() => {
    const result = new Map<string, CatalogItemModel[]>();
    for (const item of visible) {
      const group = groupFor(item);
      result.set(group, [...(result.get(group) || []), item]);
    }
    return [...result.entries()];
  }, [visible]);

  function open(): void { if (!disabled) { setIsOpen(true); setVisibleCount(PAGE_SIZE); } }
  function choose(item: CatalogItemModel): void { onChange(item.id); setQuery(labelFor(item, familyOnly)); setIsOpen(false); }
  async function create(category: CatalogCategory): Promise<void> {
    const name = query.trim();
    if (!onCreate || !name || isCreating) return;
    setIsCreating(true);
    try {
      const created = await onCreate(category, name);
      if (created) choose(created);
    } finally { setIsCreating(false); }
  }

  return <div className="block-combobox" ref={rootRef}>
    <input id={id} className="field__input block-combobox__input" role="combobox" aria-label={label} aria-expanded={isOpen} aria-controls={`${id}-options`} aria-autocomplete="list" placeholder="Search items…" value={query} disabled={disabled} onFocus={open} onClick={open} onChange={(event) => { setQuery(event.target.value); setIsOpen(true); setVisibleCount(PAGE_SIZE); if (value) onChange(0); }} onKeyDown={(event) => { if (event.key === "Escape") setIsOpen(false); if (event.key === "ArrowDown") { event.preventDefault(); open(); } }} />
    {isOpen && <div id={`${id}-options`} className="block-combobox__options" role="listbox" onScroll={(event) => { const target = event.currentTarget; if (target.scrollTop + target.clientHeight >= target.scrollHeight - 32) setVisibleCount((current) => Math.min(current + PAGE_SIZE, filtered.length)); }}>
      {groups.map(([group, groupItems]) => <section className="block-combobox__group" aria-label={group} key={group}><div className="block-combobox__group-label">{group}<span>{groupItems.length}</span></div>{groupItems.map((item) => <button className="block-combobox__option" type="button" role="option" aria-selected={item.id === value} key={item.id} onClick={() => choose(item)}><strong>{labelFor(item, familyOnly)}</strong><span>{familyOnly && item.itemFamily ? "Choose material from the recipe variant" : item.itemIdentifier || "No identifier"}</span></button>)}</section>)}
      {!visible.length && <p className="block-combobox__empty">No matching blocks</p>}
      {visibleCount < filtered.length && <p className="block-combobox__more">Scroll to load more · {filtered.length - visibleCount} remaining</p>}
      {onCreate && query.trim() && !items.some((item) => item.name.toLocaleLowerCase() === query.trim().toLocaleLowerCase()) && <div className="block-combobox__create">
        <small>Create “{query.trim()}”</small><div>{createOptions.map((option) => <button type="button" disabled={isCreating} key={option.category} onClick={() => void create(option.category)}>Add as {option.label}</button>)}</div>
      </div>}
    </div>}
  </div>;
}

function labelFor(item: CatalogItemModel, familyOnly = false): string {
  if (familyOnly && item.itemFamily) return familyDisplayName(item.itemFamily);
  return `${catalogDisplayName(item)}${item.modName ? ` — ${item.modName}` : ""}`;
}
function groupFor(item: CatalogItemModel): string { return item.itemFamily ? `Family · ${familyDisplayName(item.itemFamily)}` : item.modName || (item.sourceType === "vanilla" ? "Minecraft" : "Manual blocks"); }

function collapseFamilies(items: CatalogItemModel[], selectedId: number): CatalogItemModel[] {
  const selected = items.find((item) => item.id === selectedId);
  const choices = new Map<string, CatalogItemModel>();
  for (const item of items) {
    const key = item.itemFamily ? `family:${item.category}:${item.itemFamily}` : `item:${item.id}`;
    const preferred = selected && selected.itemFamily === item.itemFamily && selected.category === item.category ? selected : item;
    if (!choices.has(key) || preferred.id === selectedId) choices.set(key, preferred);
  }
  return [...choices.values()];
}
