# ig-unf

Go through the people you follow on Instagram and decide who to keep, unfollow or mute. The app reads the export that Instagram gives you, shows who doesn't follow you back, and remembers your decisions.

It never clicks anything on Instagram. You do the unfollowing yourself, and the app keeps track.

## Install

**With the installer:** open the latest successful run of the [Checks workflow](https://github.com/stuchain/ig-unf/actions/workflows/checks.yml), and download it under Artifacts (you need to be signed in to GitHub). Unzip the download first.

- **Windows** (`ig-unf-Windows`): run the setup file. Windows shows a "Windows protected your PC" message because the installer has no paid certificate: choose **More info**, then **Run anyway**.
- **Mac** (`ig-unf-Mac-Apple-chip` for M1 and newer, `ig-unf-Mac-Intel` for older Macs): open the `.dmg` and drag ig-unf to Applications. The first time, macOS blocks it because it is not checked by Apple: close the message, then choose **Open Anyway** under System Settings > Privacy & Security.

**Updates:** the installed app looks for a new version shortly after it starts and every 4 hours, and downloads it in the background. When it is ready, choose **Restart now**, or it is installed when you close the app. On a Mac this works when the app is in Applications, not when it runs from the disk image.

**From the source code:** install [Node.js](https://nodejs.org/) 22.12 or newer, then double-click `run.bat` (Windows) or `run.command` (Mac). In a terminal, use `npm install` and `npm start`.

## Use

1. **Get your lists.** Press **Get my list from Instagram**. The app opens Instagram's export page and shows what to pick: only *Followers and following*, for *All time*. Instagram can take a while to prepare it.
2. **Import.** Download the zip. The app notices it in your Downloads folder and offers to import it. You can also drop the zip (or the unzipped folder) on the window, or choose it yourself. You see the numbers and any warnings before anything changes.
3. **Review a list.** Each profile opens in the window or in your browser. Skipped accounts come back at the end. **Show list** opens the list of people, where you can search, filter and sort. Close friends and favourites are marked and need a second press to unfollow.
4. **To do on Instagram.** Go through what you decided, do it on Instagram, and press **Done**. To remove someone from your followers, the app copies their name and opens your followers list, where you paste it and click Remove.

Next time, import a new export. Decisions are kept, changes since the last export are listed, and unfollows you have finished are ticked off.

| Key | Action |
|-----|--------|
| `K` or `1` | Keep |
| `R` or `2` | Unfollow, or cancel a pending request |
| `F` | Unfollow, and also remove them from your followers (only for people who follow you) |
| `M` or `3` | Mute |
| `S` | Skip |
| `A` | Approve what Claude suggests |
| `X` | The profile is not available |
| `D` | Done (in the to-do list) |
| `Ctrl/Cmd+Z` | Undo. Only changes the app, not Instagram |

Keys also work when the Instagram side is focused, except while you type there.

### Suggestions from Claude

If you have the Claude desktop app, press **Connect Claude** at the bottom of the Lists screen and accept the installation in Claude. Then ask Claude something like "Look at who doesn't follow me back in ig-unf and suggest who to unfollow". Its suggestions appear in ig-unf under **Suggested by Claude**, each with a reason, and nothing is decided until you approve it.

Claude can only read your lists and leave suggestions. It can't decide for you or touch Instagram. It sees usernames, dates, your decisions and notes, not the profiles themselves, so its reasons are often guesses from a name. To disconnect, remove ig-unf under Settings > Extensions in Claude. After updating ig-unf, press **Connect Claude** again.

### Coming from version 0.1 (Excel)

Import your Instagram export, then press **Use the file from the previous version**, or **Bring in decisions** to choose an Excel file. The file is only read. Decisions already made in the app win. Text that is not a decision is kept as a note. **Export to Excel** writes a new file whenever you want one.

### Good to know

- "Sorry, this page isn't available" means the account was deleted, deactivated or suspended, or it blocked you. Instagram doesn't say which. The app moves these to **Profile not available** by itself when profiles open in its own window (Instagram in English or Greek). Otherwise press **Not available**. After every three in a row, the app opens Instagram's own profile in the background. If that isn't shown either, Instagram is limiting you, and the app stops.
- Instagram identifies people by username. Someone who renamed their account looks like one person gone and one new.
- Meta may ask for extra login steps inside the app. If that is a problem, choose a browser under **Open profiles in**.

## Your data

Unless you connect Claude, everything stays on your computer. If you do, what Claude reads (usernames, dates, decisions, notes) is sent to Claude. Suggestions wait in `.ig-unf` in your home folder.

Your data is in the app's data folder (`%APPDATA%\ig-unf` on Windows, `~/Library/Application Support/ig-unf` on a Mac): `library.json` holds your lists and decisions, and `backups` holds a copy from before each of your last 10 imports. The Instagram login of the built-in view is stored there too.

Never commit exports, spreadsheets or `library.json`. `.gitignore` covers them. Tests use made-up accounts.

## Work on the code

```
npm run dev         start with live reload for the screens
npm test            fast tests
npm run test:app    build the app, open it, and click through it
npm run check       type check and all tests
npm run installer   build an installer for this computer into release/
```

| Folder | What is in it |
|--------|---------------|
| `src/shared` | Rules without files or screens: types, lists, choosing the next account, merging an export. Start here. |
| `src/shared/api.ts` | The one definition of what the window can ask the main process. |
| `src/main` | `appService.ts` carries out those requests. `export/` reads Instagram exports, `excel/` reads and writes workbooks, `library/` saves data. No Electron here, so all of it can be tested directly. |
| `src/mcp` | The Claude connection: a small program that Claude runs. It reads the library and writes suggestions, nothing else. |
| `electron` | The window, the safety limits of the Instagram view, and the bridge between the two sides. |
| `src/renderer` | The screens. `state/useStore.ts` holds what they show. |

To add a request: add it to `api.ts`, implement it in `appService.ts`, and list it in `dispatch.ts`. The type check points out anything missing.

**To release a version:** raise the version with `npm version <new> --no-git-tag-version`, describe it in `CHANGELOG.md`, and merge to `master`. When the checks pass, GitHub publishes the release and installed apps download it. Without a new version number, nothing is published.

`src/main/updates` finds and installs new versions. Windows uses electron-updater. On a Mac, Apple's updater refuses apps without a paid certificate, so `macInstaller.ts` downloads and checks the new app, and a small script swaps it in after the app closes.

GitHub runs all checks on Windows and Linux for every pull request, then builds the installers.

## License

MIT
