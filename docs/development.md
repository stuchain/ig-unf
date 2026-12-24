# Working on the code

You need [Node.js](https://nodejs.org/) 22.12 or newer. Run `npm install` once.

```
npm start           build and open the app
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

GitHub runs all checks on Windows, Mac and Linux for every pull request, then builds the installers.

Never commit exports, spreadsheets or `library.json`. `.gitignore` covers them. Tests use made-up accounts.
