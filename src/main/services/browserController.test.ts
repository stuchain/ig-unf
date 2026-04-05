import { describe, expect, it } from "vitest";
import { buildOpenCommands } from "./browserController";

describe("buildOpenCommands", () => {
  it("builds Windows Chrome command", () => {
    const cmd = buildOpenCommands("chrome", "https://www.instagram.com/u/", "win32");
    expect(cmd).toContain("chrome.exe");
    expect(cmd).toContain("https://www.instagram.com/u/");
  });

  it("builds macOS open command", () => {
    const cmd = buildOpenCommands("firefox", "https://example.com", "darwin");
    expect(cmd).toContain("open");
    expect(cmd).toContain("Firefox");
  });
});
