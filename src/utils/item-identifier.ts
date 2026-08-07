export interface ItemIdentifierParts {
  namespace: string;
  name: string;
}

export function splitItemIdentifier(identifier?: string | null): ItemIdentifierParts {
  const value = identifier?.trim() ?? "";
  const separator = value.indexOf(":");
  if (separator < 0) return { namespace: "", name: value };
  return {
    namespace: value.slice(0, separator),
    name: value.slice(separator + 1),
  };
}

export function composeItemIdentifier(namespace: string, name: string): string | null {
  const normalizedNamespace = namespace.trim();
  const normalizedName = name.trim();
  if (!normalizedNamespace && !normalizedName) return null;
  if (!normalizedNamespace || !normalizedName) throw new Error("Namespace and identifier name must be provided together.");
  return `${normalizedNamespace}:${normalizedName}`;
}
