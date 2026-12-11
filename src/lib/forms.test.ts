import { describe, expect, it } from "vitest";
import { parseHttpUrl, parseWholeNumber } from "./forms";

describe("parseWholeNumber", () => {
  it("accepts whole numbers in range only", () => {
    expect(parseWholeNumber(" 4 ", 1, 20)).toBe(4);
    expect(parseWholeNumber("0", 1, 20)).toBeNull();
    expect(parseWholeNumber("2.5", 1, 20)).toBeNull();
    expect(parseWholeNumber("1e1", 1, 20)).toBeNull();
    expect(parseWholeNumber("", 1, 20)).toBeNull();
  });
});

describe("parseHttpUrl", () => {
  it("only allows http and https links", () => {
    expect(parseHttpUrl("https://example.com/clip?t=10")).toBe("https://example.com/clip?t=10");
    expect(parseHttpUrl("javascript:alert(1)")).toBeNull();
    expect(parseHttpUrl("data:text/html,hi")).toBeNull();
    expect(parseHttpUrl(`https://example.com/${"a".repeat(600)}`)).toBeNull();
  });
});
