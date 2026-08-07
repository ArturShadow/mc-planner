import { useEffect, useMemo, useRef, useState } from "react";
import { familyDisplayName } from "../../utils/catalog-display";
import type { CatalogItemModel } from "../../models/catalog.model";

interface FamilyInputProps {
  id: string;
  families: string[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function FamilyInput({ id, families, value, onChange, disabled }: FamilyInputProps) {
  const [query, setQuery] = useState(value);
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const normalizedQuery = normalizeFamily(query);
  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return families.filter((family) =>
      !search || `${family} ${familyDisplayName(family)}`.toLocaleLowerCase().includes(search));
  }, [families, query]);
  const isKnown = families.includes(normalizedQuery);

  useEffect(() => { if (!isOpen) setQuery(value); }, [value, isOpen]);
  useEffect(() => {
    function close(event: MouseEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery(value);
      }
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [value]);

  function choose(family: string): void {
    onChange(family);
    setQuery(family);
    setIsOpen(false);
  }

  return <div className="field namespace-input" ref={rootRef}>
    <label className="field__label" htmlFor={id}>Family</label>
    <input
      id={id}
      aria-label="Family"
      className="field__input namespace-input__control"
      role="combobox"
      aria-expanded={isOpen}
      aria-controls={`${id}-options`}
      aria-autocomplete="list"
      value={query}
      onFocus={() => { if (!disabled) setIsOpen(true); }}
      onClick={() => { if (!disabled) setIsOpen(true); }}
      onChange={(event) => { setQuery(event.target.value); setIsOpen(true); }}
      onKeyDown={(event) => { if (event.key === "Escape") { setIsOpen(false); setQuery(value); } }}
      placeholder="casting-mold"
      autoComplete="off"
      disabled={disabled}
    />
    <small className="field__hint">Select an existing family, or explicitly create a new one.</small>
    {isOpen && <div id={`${id}-options`} className="namespace-input__options" role="listbox">
      {filtered.map((family) => <button className="namespace-input__option" type="button" role="option" aria-selected={family === value} key={family} onClick={() => choose(family)}>
        <strong>{familyDisplayName(family)}</strong><span>{family}</span>
      </button>)}
      {query.trim() && !isKnown && <div className="block-combobox__create">
        <small>New family “{normalizedQuery}”</small>
        <div><button type="button" onClick={() => choose(normalizedQuery)}>Create family</button></div>
      </div>}
      {!filtered.length && !query.trim() && <p className="namespace-input__empty">No families available</p>}
    </div>}
  </div>;
}

function normalizeFamily(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/gu, "-");
}

export function catalogFamilies(items: CatalogItemModel[]): string[] {
  return [...new Set(items.flatMap((item) => item.itemFamily ? [item.itemFamily] : []))]
    .sort((left, right) => familyDisplayName(left).localeCompare(familyDisplayName(right)));
}
