"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass } from "./ui";

/** Submit button that disables itself and shows `pendingText` while its form's action runs. */
export function SubmitButton({
  children,
  pendingText,
  className = "",
}: {
  children: ReactNode;
  pendingText: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClass("primary", "md", className)}>
      {pending ? pendingText : children}
    </button>
  );
}
