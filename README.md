# ISBN Crawler

ISBN Crawler is an Obsidian plugin that fetches book metadata from external sources and creates a new note from a template. It supports filename templates, configurable metadata sources, cover downloads, and local cover embeds.

## Documentation

- Technical documentation: [docs/TECHNICAL.md](docs/TECHNICAL.md)
- German user manual: [docs/BENUTZERHANDBUCH.md](docs/BENUTZERHANDBUCH.md)

## Install

### Community plugins (after approval)

1. Open Obsidian settings.
2. Go to Community plugins.
3. Disable restricted mode.
4. Search for ISBN Crawler.
5. Install and enable.

### Manual install from GitHub release

1. Download release assets: main.js, manifest.json, styles.css.
2. Create folder <Vault>/.obsidian/plugins/isbn-crawler/.
3. Copy the files into that folder.
4. Reload Obsidian and enable ISBN Crawler.

## Commands

- **Buchseite aus template und isbn erzeugen** (`isbn-fill`): creates a book note from the active template.
- **Beispiel-template seite erstellen** (`isbn-create-example-template`): creates a template note containing examples and every available placeholder.

## Entwickeln

1. `npm run dev` in diesem Ordner starten und laufen lassen (baut `main.js` bei jeder Änderung neu).
2. Test-Vault in Obsidian öffnen: `C:\Users\leste\ObsidianDev\book-test-PluginTest`
3. Code in `src/main.ts` ändern.
4. Plugin neu laden: Strg+P -> "App ohne Speichern neu laden" (oder automatisch über das Hot-Reload-Plugin).
5. Fehler und `console.log` ansehen: Strg+Umschalt+I.

## Publish as a Community Plugin

### 1. Complete the repository setup

Make sure the GitHub repository is public and contains:

- A descriptive README
- `LICENSE`
- `manifest.json`
- `main.js`
- `package.json`
- Source code and tests
- Working issue and release pages

Keep the plugin ID in `manifest.json` as `isbn-crawler`. Do not rename it after release.

### 2. Test in a clean vault

Before every release:

1. Create a new test vault.
2. Copy `main.js`, `manifest.json`, and `styles.css` into `<Vault>/.obsidian/plugins/isbn-crawler/`.
3. Enable the plugin and verify the settings tab.
4. Create an example template with the plugin command.
5. Test both `isbn-fill` and the template code block.
6. Test 10-digit and 13-digit ISBN values.
7. Test enabled and disabled metadata sources.
8. Test cover download, cover rejection, filename templates, and generated-note naming.
9. Run `npm run lint`, `npm run test`, and `npm run build`.

Do not publish or submit while a validation command fails.

### 3. Prepare the release version

Use the same semantic version in `package.json`, `manifest.json`, `versions.json`, the Git tag, and the GitHub release.

Example for version `0.1.1`:

```powershell
npm version 0.1.1 --no-git-tag-version
npm run build
```

The version lifecycle updates `manifest.json` and adds the version/minimum-App mapping to `versions.json`. Example:

```json
{
  "0.1.0": "1.0.0",
  "0.1.1": "1.0.0"
}
```

Keep `minAppVersion` accurate. Add release notes describing user-visible changes, fixes, and limitations.

### 4. Commit and create the release tag

```powershell
git add -A
git diff --cached
git commit -m "Release 0.1.1"
git push origin main
git tag 0.1.1
git push origin 0.1.1
```

Do not add a leading `v`. The release workflow requires the tag to match `manifest.json` exactly.

GitHub Actions will attach `main.js`, `manifest.json`, and `styles.css` to the release. In **GitHub → Releases**, verify every asset and repeat the clean-vault test.

### 5. Submit to the Community Plugin catalog

1. Open `obsidianmd/obsidian-releases` on GitHub.
2. Read the current submission instructions and issue template.
3. Fork `obsidianmd/obsidian-releases` and create a feature branch.
4. Add ISBN Crawler to `community-plugins.json` using the repository's current schema.
5. Open a pull request against `obsidianmd/obsidian-releases`.
6. Complete every checklist item and disclose external network sources and cover downloading.
7. Resolve automated validation failures and every reviewer comment.

The plugin becomes available in Community Plugins only after the Obsidian team approves the pull request.

### 6. Publish later releases

For each update:

1. Add tests for behavior changes.
2. Run lint, tests, and build.
3. Bump the semantic version.
4. Commit and push the source changes.
5. Create a tag exactly matching `manifest.json`.
6. Verify GitHub release assets.
7. The community catalog reads updated metadata and assets from the tagged release.

## In den echten Vault installieren

`deploy.cmd` doppelklicken (oder `deploy.ps1` ausführen). Ziel: `C:\Users\leste\Documents\book-test\.obsidian\plugins\isbn-crawler`