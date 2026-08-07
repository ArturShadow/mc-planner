import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogItemModel } from "../../models/catalog.model";
import { catalogDisplayName } from "../../utils/catalog-display";

interface ToolMaterialInputProps {
  id: string;
  items: CatalogItemModel[];
  value: string;
  onChange: (value: string) => void;
  onCreate?: (name: string) => Promise<CatalogItemModel | null>;
}

interface MaterialOption { material: string; label: string }

export function ToolMaterialInput({ id, items, value, onChange, onCreate }: ToolMaterialInputProps) {
  const options = useMemo(() => ingotMaterialOptions(items), [items]);
  const selectedLabel = options.find((option) => option.material === value)?.label || value;
  const [query, setQuery] = useState(selectedLabel);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isCreating, setIsCreating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return options.filter((option) => !search
      || `${option.label} ${option.material}`.toLocaleLowerCase().includes(search));
  }, [options, query]);

  useEffect(() => { if (!isOpen) setQuery(selectedLabel); }, [isOpen, selectedLabel]);
  useEffect(() => {
    function close(event: MouseEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function choose(option: MaterialOption): void {
    onChange(option.material);
    setQuery(option.label);
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function open(): void {
    setIsOpen(true);
    setActiveIndex(-1);
  }

  async function createIngot(): Promise<void> {
    if (!onCreate || !query.trim() || isCreating) return;
    setIsCreating(true);
    try {
      const item = await onCreate(ingotName(query));
      const option = item ? ingotMaterialOptions([item])[0] : undefined;
      if (option) choose(option);
    } finally { setIsCreating(false); }
  }

  return <div className="field namespace-input" ref={rootRef}>
    <label className="field__label" htmlFor={id}>Variant / material</label>
    <input
      id={id}
      aria-label="Variant / material"
      className="field__input namespace-input__control"
      role="combobox"
      aria-expanded={isOpen}
      aria-controls={`${id}-options`}
      aria-autocomplete="list"
      aria-activedescendant={activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
      value={query}
      onFocus={open}
      onClick={open}
      onChange={(event) => {
        setQuery(event.target.value);
        setIsOpen(true);
        setActiveIndex(-1);
        if (!event.target.value) onChange("");
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { setIsOpen(false); setQuery(selectedLabel); setActiveIndex(-1); }
        if (event.key === "ArrowDown") { event.preventDefault(); setIsOpen(true); setActiveIndex((current) => Math.min(current + 1, filtered.length - 1)); }
        if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((current) => Math.max(current - 1, 0)); }
        if (event.key === "Enter" && activeIndex >= 0 && filtered[activeIndex]) { event.preventDefault(); choose(filtered[activeIndex]); }
      }}
      placeholder="Search ingots…"
      autoComplete="off"
    />
    {!options.length && <small className="field__hint">Add ingots to the catalog before assigning a tool material.</small>}
    {isOpen && <div id={`${id}-options`} className="namespace-input__options" role="listbox">
      {filtered.map((option, index) => <button
        id={`${id}-option-${index}`}
        className="namespace-input__option"
        type="button"
        role="option"
        aria-selected={option.material === value}
        key={option.material}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => choose(option)}
      ><strong>{option.label}</strong><span>{option.material}</span></button>)}
      {!filtered.length && <p className="namespace-input__empty">No ingots match “{query.trim()}”</p>}
      {onCreate && query.trim() && !options.some((option) => option.label.toLocaleLowerCase() === ingotName(query).toLocaleLowerCase()) && <div className="block-combobox__create">
        <small>Add “{ingotName(query)}” to the catalog</small><div><button type="button" disabled={isCreating} onClick={() => void createIngot()}>{isCreating ? "Adding…" : "Add ingot"}</button></div>
      </div>}
    </div>}
  </div>;
}

export function ingotName(value: string): string {
  const clean = value.trim().replace(/[_-]+/gu, " ").replace(/\s+/gu, " ");
  const titled = clean.replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase());
  return /\singot$/iu.test(titled) ? titled : `${titled} Ingot`;
}

export function ingotMaterialOptions(items: CatalogItemModel[]): MaterialOption[] {
  const found = new Map<string, string>();
  for (const item of items) {
    if (!isIngot(item)) continue;
    const identifierParts = item.itemIdentifier?.split(":") || [];
    const identifierName = identifierParts[identifierParts.length - 1] || "";
    const material = item.variantName?.split(":")[0]
      || identifierName.replace(/_ingot$/u, "")
      || item.name.replace(/\s+ingot$/iu, "").trim().toLocaleLowerCase().replace(/\s+/gu, "_");
    if (material && !found.has(material)) found.set(material, catalogDisplayName(item));
  }
  return [...found].map(([material, label]) => ({ material, label }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

function isIngot(item: CatalogItemModel): boolean {
  return /_ingot$/u.test(item.itemIdentifier || "")
    || /^ingots?$/iu.test(item.itemFamily || "")
    || /\singot$/iu.test(item.name);
}
