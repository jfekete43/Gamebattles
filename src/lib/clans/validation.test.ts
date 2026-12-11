import { describe, expect, it } from "vitest";
import { clanNameKey, validateClan } from "./validation";

describe("validateClan", () => {
  it("tidies spacing and upper-cases the tag", () => {
    expect(validateClan({ name: "  Night   Owls ", tag: "nite", description: "" })).toEqual({
      ok: true,
      data: { name: "Night Owls", tag: "NITE", description: null },
    });
  });

  it("rejects bad names and tags", () => {
    const result = validateClan({ name: "<b>", tag: "TOOLONG", description: "" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["name", "tag"]);
    expect(validateClan({ name: "Okay Name", tag: "A-1", description: "" }).ok).toBe(false);
  });
});

describe("clanNameKey", () => {
  it("ignores case and extra spaces", () => {
    expect(clanNameKey(" Void  Runners")).toBe(clanNameKey("void runners"));
  });
});
