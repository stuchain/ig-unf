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

1. Click **Select .xlsx** and choose a workbook (first sheet is used; row 1 = headers).
2. Pick the column that contains usernames (`@handle`, bare handle, or an `instagram.com` URL).
3. Choose **Embedded** or an external browser (Chrome, Brave, Firefox, Edge).
4. Click **Run** (or **Restart run** to clear the saved session and start over).
5. For each profile: act in Instagram as you like, then press **Keep**, **Remove**, or **Mute** (or **Skip** to advance without coloring the row).
6. The same `.xlsx` file is updated immediately after each decision.

## Excel output

| Decision | Row fill (approx.) | `TriageStatus` cell |
|----------|--------------------|---------------------|
| Keep     | Light green        | `keep`              |
| Remove   | Light red          | `remove`            |
| Mute     | Light yellow       | `mute`              |

If `TriageStatus` is missing, it is added on the first decision.

## Session / resume

Progress is stored in the app user data folder as JSON. On each launch (and each time you press **Run** or **Resume**), the workbook is re-read.

**Skip / percent complete** use only the **triage column** text (header can be **TriageStatus**, **Decision**, **Review**, **Choice**, or **Action**): `keep` / `remove` / `mute`, or any other non-empty note (`prior`). Rows with an **empty** triage cell stay **pending** even if the row is colored—progress does **not** infer decisions from fill alone.

The queue jumps to the **first row whose triage cell is empty**.

Row background color is visual only (the whole used width of the sheet is filled when you choose Keep / Remove / Mute).

If the file on disk changes size or modification time since the session started, the UI shows a warning—use **Stop** then **Restart run** if you edited rows.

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
