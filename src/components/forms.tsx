import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

// Form controls shared by the client-side forms. Plain components, no state.

export function controlClass(error?: string, extra = "") {
  return `mt-1.5 block w-full rounded-lg border bg-ink-950 px-3 text-sm text-white placeholder:text-ink-500 focus:outline-2 focus:outline-offset-0 ${
    error ? "border-loss focus:outline-loss" : "border-ink-600 focus:border-brand-500 focus:outline-brand-500"
  } ${extra}`;
}

function Described({
  id,
  error,
  hint,
}: {
  id: string;
  error?: string;
  hint?: ReactNode;
}) {
  if (error) {
    return (
      <p id={`${id}-error`} className="mt-1.5 text-sm text-loss">
        {error}
      </p>
    );
  }
  return hint ? (
    <p id={`${id}-hint`} className="mt-1.5 text-xs leading-5 text-ink-500">
      {hint}
    </p>
  ) : null;
}

type FieldProps = { label: string; error?: string; hint?: ReactNode };

export function TextField({ label, error, hint, className = "", ...input }: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-ink-200">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={controlClass(error, "h-10")}
        {...input}
      />
      <Described id={id} error={error} hint={hint} />
    </div>
  );
}

export function TextArea({ label, error, hint, className = "", ...input }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-ink-200">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={controlClass(error, "min-h-20 py-2 leading-6")}
        {...input}
      />
      <Described id={id} error={error} hint={hint} />
    </div>
  );
}

export function SelectField({
  label,
  error,
  hint,
  className = "",
  children,
  ...select
}: SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-ink-200">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={controlClass(error, "h-10")}
        {...select}
      >
        {children}
      </select>
      <Described id={id} error={error} hint={hint} />
    </div>
  );
}

export function Checkbox({
  label,
  description,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; description?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex gap-3">
      <input
        id={id}
        type="checkbox"
        aria-describedby={description ? `${id}-description` : undefined}
        className="mt-0.5 size-4 shrink-0 accent-brand-500"
        {...input}
      />
      <div>
        <label htmlFor={id} className="text-sm font-medium text-ink-100">
          {label}
        </label>
        {description && (
          <p id={`${id}-description`} className="mt-0.5 text-xs leading-5 text-ink-400">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

/** Radio buttons laid out as a segmented row of choices. */
export function ChoiceGroup({
  legend,
  name,
  options,
  defaultValue,
  error,
  onValueChange,
}: {
  legend: string;
  name: string;
  options: { value: string; label: string; description?: string }[];
  defaultValue?: string;
  error?: string;
  onValueChange?: (value: string) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="text-sm font-medium text-ink-200">{legend}</legend>
      <div className="mt-1.5 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 3)}, minmax(0, 1fr))` }}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer flex-col rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-sm text-ink-200 transition-colors hover:border-ink-500 has-checked:border-brand-500 has-checked:bg-brand-500/10 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-brand-400"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={option.value === defaultValue}
              onChange={(event) => onValueChange?.(event.target.value)}
              className="sr-only"
            />
            <span className="font-semibold">{option.label}</span>
            {option.description && <span className="text-xs text-ink-400">{option.description}</span>}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-loss">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** The result of a form's last submit: an error or a success line. */
export function FormStatus({ message, success }: { message?: string; success?: string }) {
  if (message) {
    return (
      <p role="alert" className="rounded-lg border border-loss/40 bg-loss/10 px-3.5 py-2.5 text-sm text-loss">
        {message}
      </p>
    );
  }
  if (success) {
    return (
      <p role="status" className="rounded-lg border border-win/30 bg-win/10 px-3.5 py-2.5 text-sm text-emerald-200">
        {success}
      </p>
    );
  }
  return null;
}
