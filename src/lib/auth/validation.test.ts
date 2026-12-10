import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";
import { safeRedirectPath, validateSignup } from "./validation";

describe("validateSignup", () => {
  it("accepts a valid signup and normalises the email", () => {
    const result = validateSignup({ username: " Sniper_99 ", email: "Me@Example.COM", password: "hunter22!" });
    expect(result).toEqual({
      ok: true,
      data: { username: "Sniper_99", email: "me@example.com", password: "hunter22!" },
    });
  });

  it("rejects bad usernames, emails and short passwords", () => {
    const result = validateSignup({ username: "_x", email: "nope", password: "short" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(["email", "password", "username"]);
    }
    expect(validateSignup({ username: "-leading", email: "a@b.co", password: "longenough" }).ok).toBe(false);
    expect(validateSignup({ username: "has space", email: "a@b.co", password: "longenough" }).ok).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("allows same-site paths only", () => {
    expect(safeRedirectPath("/games/rocket-league")).toBe("/games/rocket-league");
    expect(safeRedirectPath("https://evil.example")).toBe("/");
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
    expect(safeRedirectPath(null)).toBe("/");
  });
});

describe("password hashing", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true);
    expect(await verifyPassword("Correct horse battery staple", hash)).toBe(false);
    expect(await verifyPassword("anything", "not-a-hash")).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });
});
