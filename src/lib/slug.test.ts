import { describe, expect, it } from "vitest";
import { isSlug, slugify } from "./slug";

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("Call of Duty: Black Ops")).toBe("call-of-duty-black-ops");
    expect(slugify("  Pokémon  Unite! ")).toBe("pokemon-unite");
    expect(slugify("EA SPORTS FC™ 26")).toBe("ea-sports-fc-26");
    expect(isSlug("rocket-league")).toBe(true);
    expect(isSlug("Rocket League")).toBe(false);
    expect(isSlug("-x")).toBe(false);
  });
});
