# ig-unf — Instagram follower triage

Review people from an Excel list one profile at a time. The app opens each Instagram profile in an embedded Electron webview or your desktop browser. When you choose **Keep**, **Remove**, or **Mute**, the current workbook row is colored and saved in place (green / red / yellow), and a `TriageStatus` column records the decision.

This is a **personal productivity** tool: you perform unfollow or mute actions yourself in Instagram. The app does not automate those clicks.

## Quick start

1. Install [Node.js](https://nodejs.org/) (LTS recommended).
2. From this folder:

```bash
npm install
npm run dev
```

Wait for the **Electron** window (the UI is not meant to be opened in Chrome at `http://localhost:5173` — there is no preload there, so file pickers and IPC will not work).

**Windows:** double-click `run.bat` in the project root (runs `npm install` then `npm run dev`).

**macOS:** double-click `run.command` in Finder (opens Terminal and does the same). The first time, if macOS blocks it, right-click → **Open**, or run `chmod +x run.command` once in Terminal from the project folder.

**Production smoke test (no Vite):** after `npm run build`, run `npx electron .` from the project root so the window loads `dist/index.html`.

## Workflow

1. Click **Select .xlsx** and choose a workbook (first sheet is used). Excel exports with XML namespace prefixes are supported. Headerless lists with Instagram profile links or @handles are detected automatically, so the first account is included. Headers are added when the app first saves the workbook.
2. Check the account count, sample profiles, and existing decisions. The username column is detected automatically; you can change it (`@handle`, bare handle, or an `instagram.com` URL). Previewing and starting a run do not modify the workbook.
3. Choose **Embedded** or an external browser (Chrome, Brave, Firefox, Edge).
4. Click **Run** (or **Restart run** to clear the saved session and start over).
5. For each profile, press **Keep**, **Remove**, or **Mute** to record a decision (or **Skip** to advance). After performing the action in Instagram, check **Done** in the account list. Changing a decision resets its completion flag.
6. The same `.xlsx` file is updated immediately after each decision or completion change. Before the first edit in each app launch, an exact backup is created in `ig-unf-backups` beside the workbook. Its path appears in the app. Saves replace the workbook only after writing a complete temporary file.

## Undo, search, and revisiting accounts

**Undo last change** (or **Ctrl/Cmd+Z**) restores the workbook and review position before your last decision or completion change. This is one-level undo, available until you stop, restart the run, or close the app. It does not undo actions performed on Instagram. Undo refuses to overwrite outside edits; backups remain available after closing the app.

Search the full account list by username or profile URL. Filter by decision, undecided accounts, completed accounts, or actions still to complete. Use pagination to reach every account. Clicking a username opens that profile for review without clearing its existing decision. Repeating the same decision preserves Done; choosing a different one clears Done.

## Compare successive exports

Before starting a run, select your **current** export, then choose **Compare with previous export** and select the older workbook. Verify the username column for each. The comparison lists new accounts, accounts absent from the current export, and accounts in both lists. Absence alone does not confirm an unfollow.

**Carry decisions** copies earlier decisions (including custom notes) only into blank decision cells in the current workbook. Matching uses normalized Instagram profile identity, so row order and username capitalization do not matter. Existing decisions in the current file are preserved, conflicts are counted, and duplicate account identities are excluded from carry-forward. Done is reset for carried decisions so completion can be verified again. The older workbook is never modified. If either workbook changes after comparison, compare again before applying.

## Excel output

| Decision | Row fill (approx.) | `TriageStatus` cell |
|----------|--------------------|---------------------|
| Keep     | Light green        | `keep`              |
| Remove   | Light red          | `remove`            |
| Mute     | Light yellow       | `mute`              |

If `TriageStatus` is missing, it is added on the first decision.

An existing `Action`, `Decision`, `Review`, or `Choice` column is reused. `unfollow` is recognized as `remove`. A separate `Done` column stores completion as a boolean; existing `Done`, `Completed`, or `ActionDone` columns are reused, with `yes`, `true`, `1`, `done`, `completed`, and checkmarks recognized as completed.

## Session / resume

Progress is stored in the app user data folder as JSON. On launch or **Restart run**, the workbook is re-read. **Resume** continues the selected account, including a previously decided account you are revisiting.

**Skip / percent complete** use only the **triage column** text (header can be **TriageStatus**, **Decision**, **Review**, **Choice**, or **Action**): `keep` / `remove` / `mute`, or any other non-empty note (`prior`). Rows with an **empty** triage cell stay **pending** even if the row is colored—progress does **not** infer decisions from fill alone.

The queue jumps to the **first row whose triage cell is empty**.

Row background color is visual only (the whole used width of the sheet is filled when you choose Keep / Remove / Mute).

If the file on disk changes size or modification time since the session started, the app blocks further edits—use **Stop** then **Run** to reload it. Undo also checks the workbook content before restoring.

## Keyboard shortcuts

When focus is not in an input: **1** or **K** = Keep, **2** or **R** = Remove, **3** or **M** = Mute, **S** = Skip, **P** = Pause, **U** = Resume.

## Instagram and embedded browsers

Meta may show warnings, extra login steps, or limited behavior inside embedded WebViews. If that happens, switch to **Chrome** (or another external option) and continue; the app will open each profile URL there.

You are responsible for complying with [Instagram’s Terms of Use](https://help.instagram.com/581066165581870) and applicable laws.

## Security / privacy

- **Follower lists and triage output** stay out of git: `.gitignore` excludes common spreadsheet and export types (`*.xlsx`, `*.xls`, `*.xlsm`, `*.csv`, etc.) and accidental session JSON filenames in the project folder.
- **Cookies / login** for the embedded view live only in Electron’s user-data directory (e.g. `%APPDATA%` on Windows), not in this repository.
- **Before you `git push` (even to a private repo):** run `git status` and confirm you do not see any workbook, CSV, `.env`, or `*history*.json` you care about. If something sensitive appears, remove it from the folder or add a more specific rule to `.gitignore`, then `git rm --cached <file>` if it was already staged.

## Scripts

```bash
npm run dev      # development
npm run build    # typecheck, tests, production bundles
npm run test     # Vitest
```

## License

MIT
