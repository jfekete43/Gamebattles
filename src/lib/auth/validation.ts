export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const USERNAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SignupField = "username" | "email" | "password";
export type FieldErrors<F extends string> = Partial<Record<F, string>>;

export interface SignupInput {
  username: string;
  email: string;
  password: string;
}

export type ValidationResult<T, F extends string> =
  | { ok: true; data: T }
  | { ok: false; errors: FieldErrors<F> };

export function usernameKey(username: string): string {
  return username.toLowerCase();
}

export function validateSignup(input: SignupInput): ValidationResult<SignupInput, SignupField> {
  const username = input.username.trim();
  const email = input.email.trim().toLowerCase();
  const { password } = input;
  const errors: FieldErrors<SignupField> = {};

  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
    errors.username = `Use ${USERNAME_MIN}–${USERNAME_MAX} characters.`;
  } else if (!USERNAME_PATTERN.test(username)) {
    errors.username = "Use letters, numbers, - and _, starting with a letter or number.";
  }

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (password.length < PASSWORD_MIN) {
    errors.password = `Use at least ${PASSWORD_MIN} characters.`;
  } else if (password.length > PASSWORD_MAX) {
    errors.password = `Use at most ${PASSWORD_MAX} characters.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { username, email, password } };
}

/**
 * Where to send someone after they sign in. Only same-site paths are allowed,
 * so a crafted link can't bounce users to another site.
 */
export function safeRedirectPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
