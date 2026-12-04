import { useEffect, useId, useState, type ReactNode } from 'react';

/** Text input that commits on Enter or blur, and reverts on Escape. */
export function TextField({
  label,
  value,
  onCommit,
  mono,
  testId,
  placeholder,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  mono?: boolean;
  testId?: string;
  placeholder?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (draft.trim() && draft !== value) onCommit(draft.trim());
    else setDraft(value);
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={mono ? 'mono' : undefined}
        value={draft}
        placeholder={placeholder}
        data-testid={testId}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setDraft(value);
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
    </div>
  );
}

/** Number input that commits on Enter or blur. */
export function NumberField({
  label,
  value,
  onCommit,
  step = 1,
  min,
  max,
  suffix,
  testId,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  testId?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    let n = Number(draft);
    if (!Number.isFinite(n)) return setDraft(String(value));
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    if (n !== value) onCommit(n);
    else setDraft(String(value));
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-affix">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={draft}
          data-testid={testId}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        {suffix && <span>{suffix}</span>}
      </div>
    </div>
  );
}

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(v),
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="field slider">
      <label htmlFor={id}>
        {label} <output htmlFor={id}>{format(value)}</output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={testId}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} data-testid={testId} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  mixed,
  hint,
  icon,
  testId,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  mixed?: boolean;
  hint?: string;
  icon?: ReactNode;
  testId?: string;
}) {
  return (
    <label className={`toggle${mixed ? ' is-mixed' : ''}`} title={hint}>
      <input
        type="checkbox"
        checked={checked}
        data-testid={testId}
        ref={(el) => {
          if (el) el.indeterminate = !!mixed;
        }}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="toggle-box" aria-hidden="true" />
      {icon && <span className="toggle-icon">{icon}</span>}
      <span>{label}</span>
    </label>
  );
}

export function Card({ title, children, action, testId }: { title: ReactNode; children: ReactNode; action?: ReactNode; testId?: string }) {
  return (
    <section className="card" data-testid={testId}>
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      <div className="card-body">{children}</div>
    </section>
  );
}
