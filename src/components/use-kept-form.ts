"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import type { FormState } from "@/lib/forms";

/**
 * useActionState for forms that carry files or long stat sheets. A plain
 * `<form action>` is cleared after every submit, even one that comes back
 * with an error, which would throw away picked screenshots and typed-in
 * stats. This keeps the form as it is until the action succeeds.
 */
export function useKeptForm<S extends FormState<string>>(action: (state: S, formData: FormData) => Promise<S>) {
  const [awaited, dispatch, pending] = useActionState<S, FormData>(
    action as unknown as (state: Awaited<S>, formData: FormData) => Promise<S>,
    {} as Awaited<S>,
  );
  const state = awaited as S;
  const ref = useRef<HTMLFormElement>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(formData));
  }

  useEffect(() => {
    if (state.success && !state.message) ref.current?.reset();
  }, [state]);

  return { state, pending, form: { ref, onSubmit } };
}
