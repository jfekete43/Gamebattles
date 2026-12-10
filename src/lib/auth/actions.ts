"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { tags } from "@/lib/data/tags";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "./password";
import { createSession, destroySession } from "./session";
import {
  safeRedirectPath,
  usernameKey,
  validateSignup,
  type FieldErrors,
  type SignupField,
} from "./validation";

export interface AuthFormState {
  errors?: FieldErrors<SignupField>;
  message?: string;
  /** Echoed back so the form keeps what was typed (never the password). */
  values?: { username?: string; email?: string; identifier?: string };
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function signup(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const input = {
    username: text(formData, "username"),
    email: text(formData, "email"),
    password: text(formData, "password"),
  };
  const values = { username: input.username, email: input.email };

  const parsed = validateSignup(input);
  if (!parsed.ok) return { errors: parsed.errors, values };
  const { username, email, password } = parsed.data;

  const taken = await db.user.findFirst({
    where: { OR: [{ usernameKey: usernameKey(username) }, { email }] },
    select: { usernameKey: true, email: true },
  });
  if (taken) {
    return {
      errors: {
        ...(taken.usernameKey === usernameKey(username) && { username: "That username is taken." }),
        ...(taken.email === email && { email: "An account with that email already exists." }),
      },
      values,
    };
  }

  let userId: string;
  try {
    const user = await db.user.create({
      data: { username, usernameKey: usernameKey(username), email, passwordHash: await hashPassword(password) },
      select: { id: true },
    });
    userId = user.id;
  } catch {
    // Most likely someone took the name between our check and the insert.
    return { message: "We couldn't create that account. Try a different username.", values };
  }

  await createSession(userId);
  updateTag(tags.stats);
  redirect(safeRedirectPath(formData.get("next")));
}

// A real hash to compare against when the account doesn't exist, so a wrong
// username takes as long as a wrong password and doesn't reveal which it was.
const decoyHash = hashPassword("decoy-password-for-timing");

export async function login(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const identifier = text(formData, "identifier").trim();
  const password = text(formData, "password");
  const values = { identifier };

  if (!identifier || !password) {
    return { message: "Enter your username or email and your password.", values };
  }

  const user = await db.user.findFirst({
    where: identifier.includes("@")
      ? { email: identifier.toLowerCase() }
      : { usernameKey: usernameKey(identifier) },
    select: { id: true, passwordHash: true },
  });

  const valid = await verifyPassword(password, user?.passwordHash ?? (await decoyHash));
  if (!user || !valid) {
    return { message: "That username/email and password don't match.", values };
  }

  await createSession(user.id);
  redirect(safeRedirectPath(formData.get("next")));
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/");
}
