/** Shared shapes for form validation and the state server actions return to forms. */

export type FieldErrors<F extends string> = Partial<Record<F, string>>;

export type ValidationResult<T, F extends string> =
  | { ok: true; data: T }
  | { ok: false; errors: FieldErrors<F> };

/** What a form's server action hands back to the form. */
export interface FormState<F extends string = string> {
  errors?: FieldErrors<F>;
  /** An error about the form as a whole. */
  message?: string;
  /** Shown when the action succeeded and the page stays where it is. */
  success?: string;
  /** Echoed back so the form keeps what was typed. */
  values?: Record<string, string>;
}

export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function formFlag(formData: FormData, name: string): boolean {
  const value = formData.get(name);
  return value === "on" || value === "true" || value === "1";
}

/** Parses a whole number in [min, max], or returns null. */
export function parseWholeNumber(value: string, min: number, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= min && n <= max ? n : null;
}

/** An http(s) link, or null if the value isn't one. */
export function parseHttpUrl(value: string, maxLength = 500): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}
