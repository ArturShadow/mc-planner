interface NamespaceInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}

export function NamespaceInput({ id, value, onChange, required }: NamespaceInputProps) {
  return <label className="field" htmlFor={id}>
    <span className="field__label">Namespace</span>
    <input
      id={id}
      aria-label="Namespace"
      className="field__input"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="minecraft"
      required={required}
      autoComplete="off"
    />
  </label>;
}
