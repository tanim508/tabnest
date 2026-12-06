# Tabnest

A desktop browser with separate profiles. Each profile has its own logins, cookies and site data, with any number of tabs. History and logins can be cleared in one click.

## Run it on your computer
1. Install Node.js 20+ from nodejs.org.
2. In this folder: `npm install` then `npm start`.

## Put it on GitHub
1. Create a new repository named `tabnest` on github.com (public is simplest, see below).
2. Edit `package.json`: replace `tanim508` (in `build.publish`) and `tanim508`.
3. In this folder:
   ```
   git init
   git add .
   git commit -m "First version"
   git branch -M main
   git remote add origin https://github.com/tanim508/tabnest.git
   git push -u origin main
   ```

## Publish a downloadable version (first release)
```
git tag v1.0.0
git push origin v1.0.0
```
GitHub Actions builds the Windows installer and attaches it to a Release (Repository > Releases). That Release page link is the download link. Send it on Telegram or anywhere. Anyone on Windows can download `Tabnest-Setup-1.0.0.exe` and install it.

## Update the app later
1. Change the code.
2. Raise `version` in `package.json` (for example 1.0.1).
3. `git add . && git commit -m "Update" && git push`
4. `git tag v1.0.1 && git push origin v1.0.1`

Installed copies check for updates on start and every 4 hours, download the new version quietly, and show a "Restart to update" button. Windows may show a SmartScreen warning because the installer is not code-signed. Choose "More info" then "Run anyway".

## Public or private repository
Auto-update and download links work for anyone only when the repository (or a separate releases-only repository) is public. If you keep the source private, create a second public repo for releases and point `build.publish.repo` at it, then use a personal access token as the `GH_TOKEN` secret instead of the default one.

## Privacy notes
- Everything is stored on your computer. "Erase everything when I close Tabnest" is in Privacy and data.
- Sites you sign in to keep their own records on their servers; no browser can remove that.
- Shortcuts: Ctrl+T new tab, Ctrl+W close tab, Ctrl+L address bar, Ctrl+R reload.

## Files people download
Each Release contains two files:
- `Tabnest-Setup-x.y.z.exe`: installer. Installs the app, adds a shortcut, updates itself.
- `Tabnest-Portable-x.y.z.exe`: one file, no install. Double-click to run. Does not auto-update.

## Crash recovery and old PCs
Tabnest starts with software rendering, which works on old PCs and graphics cards. On a good PC you can switch on graphics acceleration in Privacy and data (restart needed). If the window, a tab or the graphics process crashes or hangs, Tabnest reloads it automatically. If the main window never paints, it restarts itself with safer graphics settings and remembers them (`no-gpu` file in `%APPDATA%\Tabnest`). Errors and start-up events are written to `crash.log` in the same folder.

## New in 1.1.2
- Software rendering by default for old PCs, with an optional graphics-acceleration switch.

## New in 1.1.1
- App logo, plus the blank-window fix for old PCs (automatic GPU fallback).

## New in 1.1.0
- Quick open buttons for Facebook, Instagram, TikTok, X and YouTube (they open inside the active account).
- Player: paste a video link, press Add to save it, press the play button to watch it in the app.
- Extensions: add an unpacked Chrome extension folder. Only extensions that work inside web pages are supported.
- User agent per account: set it when you add an account (or later from the account's ⋯ menu). Every tab of that account runs under it, so a login made there stays in that account. Templates for Chrome, Edge, Firefox, Safari, Android and iPhone are included, or paste your own. Empty means the normal browser user agent.
- Profiles are now called Accounts. Removing an account deletes its login and data.
