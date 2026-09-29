import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FollowerPreviewTable } from "./FollowerPreviewTable";
import { ImportPanel } from "./ImportPanel";
import { RunControls } from "./RunControls";
import { useRunnerStore } from "../state/useRunnerStore";
import type { FollowerRow, RunnerSession } from "../../shared/types";

const rows: FollowerRow[] = Array.from({ length: 433 }, (_, index) => ({ index, sheetRow: index + 2,
  handle: `account${index}`, profileUrl: `https://www.instagram.com/account${index}/`,
  status: index === 432 ? "mute" : "pending", decisionText: index === 432 ? "mute" : "", done: false
}));
const session: RunnerSession = { id: "test", xlsxPath: "current.xlsx", sheetName: "Following", usernameColIndex: 0,
  browser: "embedded", rows, currentIndex: 0, fileSnapshot: { mtimeMs: 0, size: 0 }, rowCountSnapshot: rows.length,
  startedAt: "", updatedAt: "", state: "running" };

beforeEach(() => useRunnerStore.setState(useRunnerStore.getInitialState(), true));
afterEach(cleanup);

describe("review controls", () => {
  it("searches all accounts beyond row 200, opens the match, and records completion", () => {
    const selectAccount = vi.fn();
    const setDone = vi.fn();
    useRunnerStore.setState({ session, selectAccount, setDone });
    render(<FollowerPreviewTable />);
    expect(screen.getByText("Page 1 of 9")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search accounts"), { target: { value: "@ACCOUNT432" } });
    fireEvent.click(screen.getByRole("button", { name: "account432" }));
    expect(selectAccount).toHaveBeenCalledWith(432);
    fireEvent.click(screen.getByLabelText("Done for account432"));
    expect(setDone).toHaveBeenCalledWith(432, true);
    fireEvent.change(screen.getByLabelText("Filter accounts"), { target: { value: "keep" } });
    expect(screen.getByText("No accounts match your filters.")).toBeInTheDocument();
  });

  it("previews account totals and offers a concrete carry-forward action", () => {
    const carryDecisions = vi.fn();
    useRunnerStore.setState({ xlsxPath: "current.xlsx", headers: ["Username"], previewRows: rows, carryDecisions,
      comparison: { added: [rows[0]], absent: [rows[1]], sharedCount: 432, carryCount: 12, conflictCount: 1, duplicateCount: 2, previousPath: "previous.xlsx" } });
    render(<ImportPanel />);
    expect(screen.getByText("433 accounts")).toBeInTheDocument();
    expect(screen.getByText(/1 with decisions/)).toBeInTheDocument();
    expect(screen.getByText(/current values will be kept/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Carry 12 decisions" }));
    expect(carryDecisions).toHaveBeenCalledOnce();
  });

  it("does not run an old session when creating the new session fails", async () => {
    const createSession = vi.fn().mockResolvedValue(false);
    const run = vi.fn();
    useRunnerStore.setState({ xlsxPath: "current.xlsx", previewRows: rows, createSession, run });
    render(<RunControls />);
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(createSession).toHaveBeenCalledOnce());
    expect(run).not.toHaveBeenCalled();
  });

  it("enables undo after the queue has completed", () => {
    const undo = vi.fn();
    useRunnerStore.setState({ session: { ...session, currentIndex: 433, state: "completed" }, undoLabel: "mute for account432", undo });
    render(<RunControls />);
    expect(screen.getByRole("button", { name: "Keep" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Undo last change" }));
    expect(undo).toHaveBeenCalledOnce();
  });
});
