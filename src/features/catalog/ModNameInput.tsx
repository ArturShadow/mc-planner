import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogNamespaceModel } from "./catalog.repository";

interface ModNameInputProps {
  id: string;
  namespaces: CatalogNamespaceModel[];
  value: string;
  onChange: (value: string) => void;
  onSelect: (namespace: CatalogNamespaceModel) => void;
}

export function ModNameInput({ id, namespaces, value, onChange, onSelect }: ModNameInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const filtered = useMemo(() => {
    const query = value.trim().toLocaleLowerCase();
    return namespaces.filter((entry) =>
      !query || `${entry.displayName} ${entry.namespace}`.toLocaleLowerCase().includes(query));
  }, [namespaces, value]);

  useEffect(() => {
    function close(event: MouseEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function choose(entry: CatalogNamespaceModel): void {
    onChange(entry.displayName);
    onSelect(entry);
    setIsOpen(false);
  }

  return <div className="field namespace-input" ref={rootRef}>
    <label className="field__label" htmlFor={id}>Mod name (optional)</label>
    <input
      id={id}
      aria-label="Mod name (optional)"
      className="field__input namespace-input__control"
      role="combobox"
      aria-expanded={isOpen}
      aria-controls={`${id}-options`}
      aria-autocomplete="list"
      value={value}
      onFocus={() => setIsOpen(true)}
      onClick={() => setIsOpen(true)}
      onChange={(event) => { onChange(event.target.value); setIsOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setIsOpen(false);
        if (event.key === "ArrowDown") setIsOpen(true);
      }}
      placeholder="Minecraft, Create, GregTech…"
      autoComplete="off"
    />
    {isOpen && <div id={`${id}-options`} className="namespace-input__options" role="listbox">
      {filtered.map((entry) => <button
        className="namespace-input__option"
        type="button"
        role="option"
        aria-selected={entry.displayName === value}
        key={entry.id}
        onClick={() => choose(entry)}
      ><strong>{entry.displayName}</strong><span>{entry.namespace}</span></button>)}
      {!filtered.length && <p className="namespace-input__empty">New mod “{value.trim()}”</p>}
    </div>}
  </div>;
}
