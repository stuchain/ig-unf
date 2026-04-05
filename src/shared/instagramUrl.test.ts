import { describe, expect, it } from "vitest";
import { buildInstagramProfileUrl } from "./instagramUrl";

describe("buildInstagramProfileUrl", () => {
  it("strips @ and builds profile URL", () => {
    expect(buildInstagramProfileUrl("@someone")).toBe("https://www.instagram.com/someone/");
  });

  it("handles bare handle", () => {
    expect(buildInstagramProfileUrl("user.name")).toBe("https://www.instagram.com/user.name/");
  });

  it("normalizes instagram URLs to profile base", () => {
    expect(buildInstagramProfileUrl("https://www.instagram.com/hello/?hl=en")).toBe("https://www.instagram.com/hello/");
  });

  it("uses username after /_u/ segment (export / mobile style links)", () => {
    expect(buildInstagramProfileUrl("https://www.instagram.com/_u/realuser")).toBe("https://www.instagram.com/realuser/");
    expect(buildInstagramProfileUrl("https://instagram.com/_u/another_one/")).toBe("https://www.instagram.com/another_one/");
  });

  it("returns non-instagram URLs unchanged", () => {
    expect(buildInstagramProfileUrl("https://example.com/x")).toBe("https://example.com/x");
  });

  it("handles empty input", () => {
    expect(buildInstagramProfileUrl("   ")).toBe("https://www.instagram.com/");
  });
});
