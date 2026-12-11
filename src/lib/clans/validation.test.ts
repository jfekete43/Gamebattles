import { describe, expect, it } from "vitest";
import { clanNameKey, gamertagKey, seriesPositions, validateClan, validateGamertag, validatePosition } from "./validation";

describe("validateClan", () => {
  it("tidies spacing, upper-cases the tag and fills in default colors", () => {
    expect(validateClan({ name: "  Night   Owls ", tag: "nite", description: "", region: " North  America " })).toEqual({
      ok: true,
      data: {
        name: "Night Owls",
        tag: "NITE",
        description: null,
        region: "North America",
        primaryColor: "#f97316",
        secondaryColor: "#1f2937",
      },
    });
  });

  it("rejects bad names, tags and colors", () => {
    const result = validateClan({ name: "<b>", tag: "TOOLONG", description: "", primaryColor: "red" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["name", "primaryColor", "tag"]);
    expect(validateClan({ name: "Okay Name", tag: "A-1", description: "" }).ok).toBe(false);
  });

  it("accepts and lower-cases hex colors", () => {
    const result = validateClan({ name: "Okay Name", tag: "OK", description: "", primaryColor: "#AABBCC", secondaryColor: "#000000" });
    expect(result.ok && result.data.primaryColor).toBe("#aabbcc");
  });
});

describe("clanNameKey", () => {
  it("ignores case and extra spaces", () => {
    expect(clanNameKey(" Void  Runners")).toBe(clanNameKey("void runners"));
  });
});

describe("gamertags and positions", () => {
  it("accepts the names players really use", () => {
    expect(validateGamertag("  xX_Sniper_Xx ")).toEqual({ ok: true, gamertag: "xX_Sniper_Xx" });
    expect(validateGamertag("Ace#1234").ok).toBe(true);
    expect(validateGamertag("Zoë").ok).toBe(true);
    expect(validateGamertag("a").ok).toBe(false);
    expect(validateGamertag("_lead").ok).toBe(false);
    expect(validateGamertag("<script>").ok).toBe(false);
    expect(gamertagKey("Ace  One")).toBe(gamertagKey("ace one"));
  });

  it("allows an optional position", () => {
    expect(validatePosition("")).toEqual({ ok: true, position: null });
    expect(validatePosition(" Slayer ")).toEqual({ ok: true, position: "Slayer" });
    expect(validatePosition("A".repeat(30)).ok).toBe(false);
    expect(seriesPositions("Slayer, Objective,,Flex ")).toEqual(["Slayer", "Objective", "Flex"]);
  });
});
