import ExcelJS from "exceljs";
import { profileUrl } from "../../shared/instagram";
import { followerNow, followingNow, isUnfollowed, localDay, sortAccounts } from "../../shared/lists";
import type { Account, Decision } from "../../shared/types";

const FILL: Record<Decision, string> = { keep: "FFC6EFCE", remove: "FFFFC7CE", mute: "FFFFEB9C" };
const yesNo = (value: boolean | undefined) => (value ? "Yes" : "No");

/** Writes a new workbook with everyone you follow or asked to follow, and everyone you decided on. */
export async function writeWorkbook(filePath: string, accounts: Account[]): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Accounts", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = [
    { header: "Username", key: "username", width: 32 },
    { header: "Link", key: "link", width: 48 },
    { header: "Decision", key: "decision", width: 12 },
    { header: "Done", key: "done", width: 8 },
    { header: "Ask again on", key: "askAgain", width: 14, style: { numFmt: "yyyy-mm-dd" } },
    { header: "You follow", key: "following", width: 12 },
    { header: "Follows you", key: "follower", width: 12 },
    { header: "Pending request", key: "pending", width: 16 },
    { header: "Followed on", key: "date", width: 14, style: { numFmt: "yyyy-mm-dd" } },
    { header: "Note", key: "note", width: 30 }
  ];
  sheet.getRow(1).font = { bold: true };
  for (const account of sortAccounts(accounts.filter((a) => a.following || a.pending || a.decision || a.note), "name")) {
    const row = sheet.addRow({
      username: account.username,
      link: { text: profileUrl(account.username), hyperlink: profileUrl(account.username) },
      decision: account.decision ?? "",
      done: account.decision ? yesNo(account.done) : "",
      // Excel dates have no time zone, so this is the day as you see it in the app.
      askAgain: account.askAgainAt ? new Date(localDay(account.askAgainAt)) : null,
      following: yesNo(followingNow(account)),
      follower: yesNo(followerNow(account)),
      pending: yesNo(account.pending && !isUnfollowed(account)),
      date: account.followedAt ? new Date(account.followedAt) : null,
      note: account.note ?? ""
    });
    if (account.decision) {
      const argb = FILL[account.decision];
      for (let column = 1; column <= sheet.columnCount; column++) {
        row.getCell(column).fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
      }
    }
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
  await workbook.xlsx.writeFile(filePath);
}
