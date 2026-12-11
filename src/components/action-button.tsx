"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/forms";
import { buttonClass, type Size, type Variant } from "./ui";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

/**
 * A one-button form for small actions (accept, cancel, promote). Shows the
 * action's error or success message next to the button.
 */
export function ActionButton({
  action,
  fields,
  children,
  pendingText,
  variant = "secondary",
  size = "sm",
  confirm,
  className = "",
  align = "end",
}: {
  action: Action;
  fields: Record<string, string>;
  children: ReactNode;
  pendingText?: string;
  variant?: Variant;
  size?: Size;
  /** Ask before submitting, for things that are hard to undo. */
  confirm?: string;
  className?: string;
  align?: "start" | "end";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
      className={`flex flex-col gap-1 ${align === "end" ? "items-end text-right" : "items-start"}`}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={pending} className={buttonClass(variant, size, className)}>
        {pending && pendingText ? pendingText : children}
      </button>
      {state.message && (
        <p role="alert" className="max-w-64 text-xs text-loss">
          {state.message}
        </p>
      )}
      {state.success && (
        <p role="status" className="max-w-64 text-xs text-emerald-300">
          {state.success}
        </p>
      )}
    </form>
  );
}
