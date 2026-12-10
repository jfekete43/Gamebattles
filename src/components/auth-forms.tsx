"use client";

import { useActionState, useId, type InputHTMLAttributes } from "react";
import { login, signup, type AuthFormState } from "@/lib/auth/actions";
import { PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN } from "@/lib/auth/validation";
import { buttonClass } from "./ui";

function Field({
  label,
  error,
  hint,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; error?: string; hint?: string }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink-200">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`mt-1.5 block h-11 w-full rounded-lg border bg-ink-950 px-3.5 text-white placeholder:text-ink-500 focus:outline-2 focus:outline-offset-0 ${
          error ? "border-loss focus:outline-loss" : "border-ink-600 focus:border-brand-500 focus:outline-brand-500"
        }`}
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-loss">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function FormMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-loss/40 bg-loss/10 px-3.5 py-2.5 text-sm text-loss">
      {message}
    </p>
  );
}

const initialState: AuthFormState = {};

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, initialState);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <FormMessage message={state.message} />
      <Field
        label="Username or email"
        name="identifier"
        autoComplete="username"
        required
        defaultValue={state.values?.identifier}
      />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      <button type="submit" disabled={pending} className={buttonClass("primary", "lg", "w-full")}>
        {pending ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}

export function SignupForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signup, initialState);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <FormMessage message={state.message} />
      <Field
        label="Username"
        name="username"
        autoComplete="username"
        required
        minLength={USERNAME_MIN}
        maxLength={USERNAME_MAX}
        defaultValue={state.values?.username}
        error={state.errors?.username}
        hint={`${USERNAME_MIN}–${USERNAME_MAX} characters: letters, numbers, - and _. This is your gamertag on the ladders.`}
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.errors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        error={state.errors?.password}
        hint={`At least ${PASSWORD_MIN} characters.`}
      />
      <button type="submit" disabled={pending} className={buttonClass("primary", "lg", "w-full")}>
        {pending ? "Creating account…" : "Create free account"}
      </button>
    </form>
  );
}
