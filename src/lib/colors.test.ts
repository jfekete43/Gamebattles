import { describe, expect, it } from "vitest";
import { luminance, textOn } from "./colors";

describe("luminance", () => {
  it("is 0 for black and 1 for white", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBeCloseTo(1);
  });

  it("rejects anything that isn't #rrggbb", () => {
    expect(luminance("red")).toBeNull();
    expect(luminance("#fff")).toBeNull();
  });
});

describe("textOn", () => {
  it("puts white text on dark and saturated colors", () => {
    expect(textOn("#1f2937")).toBe("#ffffff");
    expect(textOn("#b91c1c")).toBe("#ffffff");
    expect(textOn("#2563eb")).toBe("#ffffff");
  });

  it("puts dark text on light colors", () => {
    expect(textOn("#facc15")).toBe("#07090e");
    expect(textOn("#f8fafc")).toBe("#07090e");
    expect(textOn("#22d3ee")).toBe("#07090e");
  });

  it("falls back to white for bad input", () => {
    expect(textOn("nope")).toBe("#ffffff");
  });
});
