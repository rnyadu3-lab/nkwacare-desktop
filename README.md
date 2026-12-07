# NkwaCare desktop (Windows and Mac)

The hospital staff system in its own window. It opens client.nkwacare.app (or a hospital's own address, from
File → NkwaCare address…), so every NkwaCare update shows at once without reinstalling. The app adds:

- its own window, icon, Start menu / desktop shortcut (Windows) and Dock icon (Mac);
- printing straight to the chosen receipt printer (File → Receipt printer…), with or without the print window;
- camera access for ID and document scanning, notifications, and an offline page with Try again;
- updates of the app itself, downloaded quietly from GitHub releases and installed on the next restart.

Links to other sites open in the normal browser; Paystack checkout stays in the window for payments.

## Build

Installers are built by GitHub Actions (`.github/workflows/build.yml`) on Windows and Mac machines:

1. Put this folder in its own GitHub repository named `nkwacare-desktop` (public is simplest: free Mac builds, and
   the update check needs to read its releases). (Already set to rnyadu3-lab.)
2. Bump `version` in package.json, commit, and push a tag: `git tag v1.0.0 && git push --tags`.
3. The release appears under Releases with `NkwaCare-Setup.exe` and `NkwaCare-mac.dmg` (fixed names, so the download links on nkwacare.app always get the newest).

Without code-signing certificates the builds work but Windows shows a SmartScreen warning ("More info → Run anyway")
and Mac needs right-click → Open the first time; Mac automatic updates need a signed app. Add the secrets listed at
the top of the workflow once certificates are bought.

Local try-out: `npm install && npm start`.
