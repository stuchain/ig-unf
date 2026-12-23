import { describe, expect, it } from "vitest";
import { isAllowedInPane, parseUsername } from "./instagram";

describe("parseUsername", () => {
  it.each([
    ["@Some.One_1", "some.one_1"], ["bare", "bare"], ["https://www.instagram.com/hello/?hl=en", "hello"],
    ["https://www.instagram.com/_u/real", "real"], ["instagram.com/real", "real"], ["http://instagram.com/_u/real/", "real"]
  ])("reads %s", (raw, expected) => expect(parseUsername(raw)).toBe(expected));

  it.each(["", "Display Name", "https://example.com/x", "https://evilinstagram.com/x", "https://www.instagram.com/p/abc", "a$(touch x)", "a".repeat(31), "__proto__"])(
    "rejects %s", (raw) => expect(parseUsername(raw)).toBeNull());
});

describe("isAllowedInPane", () => {
  it("allows Instagram and its login pages only", () => {
    expect(["https://www.instagram.com/a/", "https://accountscenter.instagram.com/x", "https://www.facebook.com/login"].every(isAllowedInPane)).toBe(true);
    expect(["http://www.instagram.com/", "https://instagram.com.evil.com/", "file:///etc/passwd", "javascript:alert(1)", "nonsense"].some(isAllowedInPane)).toBe(false);
  });
});
