# Using ig-unf

## Install

Download the file for your computer from the [latest release](https://github.com/stuchain/ig-unf/releases/latest).

- **Windows** (`ig-unf-setup-….exe`): run the setup file. Windows shows a "Windows protected your PC" message because the installer has no paid certificate: choose **More info**, then **Run anyway**.
- **Mac** (`…-mac-arm64.dmg` for M1 and newer, `…-mac-x64.dmg` for older Intel Macs): open the file and drag ig-unf to Applications. The first time, macOS blocks it because it is not checked by Apple: close the message, then choose **Open Anyway** under System Settings > Privacy & Security.

**Updates:** the installed app looks for a new version shortly after it starts and every 4 hours, and downloads it in the background. When it is ready, choose **Restart now**, or it is installed when you close the app. On a Mac this works when the app is in Applications, not when it runs from the disk image.

**From the source code:** install [Node.js](https://nodejs.org/) 22.12 or newer, then double-click `run.bat` (Windows) or `run.command` (Mac). In a terminal, use `npm install` and `npm start`.

## Use

1. **Get your lists.** Press **Get my list from Instagram**. The app opens Instagram's export page and shows what to pick: only *Followers and following*, for *All time*. Instagram can take a while to prepare it.
2. **Import.** Download the zip. The app notices it in your Downloads folder and offers to import it. You can also drop the zip (or the unzipped folder) on the window, or choose it yourself. You see the numbers and any warnings before anything changes.
3. **Review a list.** Each profile opens in the window or in your browser. Skipped accounts come back at the end. **Show list** opens the list of people, where you can search, filter and sort. Close friends and favourites are marked and need a second press to unfollow.
   **Ask later** is for people you're not sure about, such as someone you only just followed. Choose 30 or 90 days, and they count as handled until then. When the time comes, the Lists screen offers to go through them. The app only knows who follows you from your last import, so import a new export first: people who follow you by then are not brought up again.
4. **To do on Instagram.** Go through what you decided, do it on Instagram, and press **Done**. To remove someone from your followers, the app copies their name and opens your followers list, where you paste it and click Remove. Someone you unfollowed and marked Done is gone from your lists straight away.
5. **Pick again.** When a list is finished, **Pick again** goes through the people you kept or muted once more. The people you unfollowed stay out. Whoever is still to do or put off for later stays as it is. Undo brings your earlier choices back, until you import a new export.

Next time, import a new export. Decisions are kept, changes since the last export are listed, and unfollows you have finished are ticked off. If you follow someone again after unfollowing them, the next export brings them back into your lists. If an export made at least a day after you pressed Done still lists someone, they return to the to-do list.

**History** shows your followers and the people you follow over time, one point for each export. Click an export below the charts to see who joined and who left. Point at a chart to see the numbers of that day. If you import two exports made on the same day, only the last one counts. Only imports are recorded, so someone who came and went between two exports doesn't show up.

| Key | Action |
|-----|--------|
| `K` or `1` | Keep |
| `R` or `2` | Unfollow, or cancel a pending request |
| `F` | Unfollow, and also remove them from your followers (only for people who follow you) |
| `M` or `3` | Mute |
| `L` | Ask later. Then `3` for 30 days, `9` for 90 days or `Esc` to go back (only for people who don't follow you) |
| `S` | Skip |
| `A` | Approve what Claude suggests |
| `X` | The profile is not available |
| `D` | Done (in the to-do list) |
| `Ctrl/Cmd+Z` | Undo. Only changes the app, not Instagram |

Keys also work when the Instagram side is focused, except while you type there.

## Suggestions from Claude

If you have the Claude desktop app, press **Connect Claude** at the bottom of the Lists screen and accept the installation in Claude. Then ask Claude something like "Look at who doesn't follow me back in ig-unf and suggest who to unfollow". Its suggestions appear in ig-unf under **Suggested by Claude**, each with a reason, and nothing is decided until you approve it.

Claude can only read your lists and leave suggestions. It can't decide for you or touch Instagram. It sees usernames, dates, your decisions and notes, not the profiles themselves, so its reasons are often guesses from a name. To disconnect, remove ig-unf under Settings > Extensions in Claude. After updating ig-unf, press **Connect Claude** again.

## Coming from version 0.1 (Excel)

Import your Instagram export, then press **Use the file from the previous version**, or **Bring in decisions** to choose an Excel file. The file is only read. Decisions already made in the app win. Text that is not a decision is kept as a note. **Export to Excel** writes a new file whenever you want one.

## Good to know

- "Sorry, this page isn't available" means the account was deleted, deactivated or suspended, or it blocked you. Instagram doesn't say which. The app moves these to **Profile not available** by itself when profiles open in its own window (Instagram in English or Greek). Otherwise press **Not available**. After every three in a row, the app opens Instagram's own profile in the background. If that isn't shown either, Instagram is limiting you, and the app stops.
- Instagram identifies people by username. Someone who renamed their account looks like one person gone and one new.
- Meta may ask for extra login steps inside the app. If that is a problem, choose a browser under **Open profiles in**.
- The app is light or dark like your computer. To choose yourself, use **Appearance** at the bottom of the Lists screen.
- **Animations**, next to it, sets how much the app moves: Little, Medium or A lot. If your computer is set to reduce motion, the app stays on Little.

## Your data

Unless you connect Claude, everything stays on your computer. If you do, what Claude reads (usernames, dates, decisions, notes) is sent to Claude. Suggestions wait in `.ig-unf` in your home folder.

Your data is in the app's data folder (`%APPDATA%\ig-unf` on Windows, `~/Library/Application Support/ig-unf` on a Mac): `library.json` holds your lists and decisions, and `backups` holds a copy from before each of your last 10 imports. The Instagram login of the built-in view is stored there too.
