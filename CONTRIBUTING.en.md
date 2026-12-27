# Contributing

English · [简体中文](CONTRIBUTING.md)

Branch from the latest `main` and keep each pull request focused on one issue. Include reproduction steps, expected behavior, verification commands and known limitations. Use synthetic notes. Keep real vaults, conversations, credentials and personal paths out of commits.

## Build locally

Use Node.js 24 and npm. Windows uses PowerShell. Linux and macOS require the zip command.

```sh
npm ci --ignore-scripts
npm run package:plugin
```

This runs linting, type checks, a production build, size checks, smoke tests and unit tests. Extract `dist/study-companion-<version>.zip` into a test vault's `.obsidian/plugins/`. Use `npm run dev` for watch mode.

## Code and verification

- `src/main.ts` integrates with Obsidian. Selection anchors, study records, placement and reviewed writes live in `src/study/`.
- `src/question-routing.ts` detects explicit requests, `src/query-understanding.ts` resolves follow-ups and `src/knowledge-scope.ts` limits retrieval to the selected folder.
- Run `npm run verify` after changes. For UI changes, set `OBSIDIAN_EXE` to the desktop executable, build and run `npm run test:host`. This uses a temporary vault, an isolated profile and a mock server. It cannot evaluate live model quality.

## Maintainer releases

Keep package.json, package-lock.json, manifest.json and versions.json in sync. After local checks, push a tag matching the manifest version exactly, such as `0.1.0` without a v prefix. GitHub Actions verifies the version and creates a draft. Check main.js, manifest.json, styles.css, license notices and the ZIP. Install in a clean vault before publishing manually. Submission to the community directory is separate.

Set `STUDY_FORM=phone` or `STUDY_FORM=tablet` before `npm run test:host` to simulate platform flags, viewport and touch in an isolated desktop Obsidian instance. The harness rejects Node imports and checks drafts and source preservation. Unset it for desktop regression. Check keyboards, safe areas and selection menus separately on hardware.
