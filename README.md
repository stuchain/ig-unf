<img src="assets/icon.png" width="72" alt="">

# ig-unf

A desktop app for cleaning up who you follow on Instagram. It shows who doesn't follow you back, opens their profiles one by one, and remembers whether you want to keep, mute or unfollow them, or decide later.

It works from the export Instagram gives you, so there is no scraping. It never clicks anything on Instagram either. You unfollow people yourself.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/review-dark.gif">
  <img src="docs/review-light.gif" alt="Going through the people who don't follow back and choosing keep or unfollow">
</picture>

## Download

Get it from the [latest release](https://github.com/stuchain/ig-unf/releases/latest):

- **Windows:** the `.exe` file
- **Mac with an M1 chip or newer:** the file ending in `mac-arm64.dmg`
- **Older Intel Mac:** the file ending in `mac-x64.dmg`

The app isn't signed with a paid certificate, so your computer warns you the first time. On Windows, choose **More info**, then **Run anyway**. On a Mac, choose **Open Anyway** under System Settings > Privacy & Security.

On a Mac, drag the app to Applications first. After that it updates itself.

## How it works

**1. Import your lists.** The app takes you to Instagram's export page and tells you what to pick. When you download the zip, it finds it in your Downloads folder.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/import-dark.gif">
  <img src="docs/import-light.gif" alt="Importing an Instagram export">
</picture>

**2. Go through people.** Press `K` to keep, `R` to unfollow, `M` to mute or `S` to skip. Not sure yet? Press `L` and the app asks you again in 30 or 90 days, if they still don't follow you. `Ctrl+Z` (`Cmd+Z` on a Mac) takes back the last one.

**3. Unfollow them on Instagram.** The app opens each profile you decided to unfollow. Unfollow there, then press `D` for the next one. They are gone from your lists from then on, also when you go through a list again with **Pick again**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/todo-dark.gif">
  <img src="docs/todo-light.gif" alt="Working through the to-do list">
</picture>

Import a new export whenever you like. Your decisions stay, and **History** shows who joined and who left each time.

The app has a light and a dark look and follows your computer. You can change that, and how much things move, at the bottom of the Lists screen.

The [guide](docs/guide.md) covers the rest: all the shortcuts, Excel, and getting suggestions from Claude.

## Privacy

Your lists and decisions stay on your computer. The one exception is the Claude connection, which is off unless you set it up. It sends the usernames, dates, decisions and notes that Claude reads to Claude.

## Run it from source

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```
npm install
npm start
```

More in [docs/development.md](docs/development.md).

## License

[MIT](LICENSE). Not affiliated with Instagram or Meta. The accounts in the pictures are made up, and grey boxes stand in for their profiles.
