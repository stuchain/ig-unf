import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRunnerStore } from "./useRunnerStore";

describe("workbook import", () => {
  beforeEach(() => {
    useRunnerStore.setState(useRunnerStore.getInitialState(), true);
    vi.stubGlobal("igUnfAPI", undefined);
  });

  it("shows import failures and preserves the previous selection", async () => {
    useRunnerStore.setState({ xlsxPath: "previous.xlsx", headers: ["Username"] });
    vi.stubGlobal("igUnfAPI", { pickXlsx: vi.fn().mockRejectedValue(new Error("Invalid workbook")) });
    await useRunnerStore.getState().pickXlsx();
    expect(useRunnerStore.getState().lastError).toContain("Invalid workbook");
    expect(useRunnerStore.getState().xlsxPath).toBe("previous.xlsx");
    expect(useRunnerStore.getState().loading).toBe(false);
  });

  it("selects the username column and clears previous errors", async () => {
    useRunnerStore.setState({ lastError: "previous error" });
    vi.stubGlobal("igUnfAPI", { pickXlsx: vi.fn().mockResolvedValue({ xlsxPath: "new.xlsx", sheetName: "Following", headers: ["Date", "Username"], warnings: [] }) });
    await useRunnerStore.getState().pickXlsx();
    expect(useRunnerStore.getState().usernameColIndex).toBe(1);
    expect(useRunnerStore.getState().lastError).toBeUndefined();
    expect(useRunnerStore.getState().loading).toBe(false);
  });

  it("leaves the selection intact when the picker is canceled", async () => {
    useRunnerStore.setState({ xlsxPath: "previous.xlsx" });
    vi.stubGlobal("igUnfAPI", { pickXlsx: vi.fn().mockResolvedValue(null) });
    await useRunnerStore.getState().pickXlsx();
    expect(useRunnerStore.getState().xlsxPath).toBe("previous.xlsx");
    expect(useRunnerStore.getState().loading).toBe(false);
  });

  it("explains when the desktop file picker is unavailable", async () => {
    await useRunnerStore.getState().pickXlsx();
    expect(useRunnerStore.getState().lastError).toContain("desktop app");
  });
});
