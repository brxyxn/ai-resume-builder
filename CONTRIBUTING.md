# Contributing to Folio

Small fixes, clearer instructions, accessibility improvements and reproducible bug reports are welcome. Please read the [code of conduct](CODE_OF_CONDUCT.md). For vulnerabilities, use [security reporting](SECURITY.md).

## Make a change

1. Search [existing issues](https://github.com/brxyxn/ai-resume-builder/issues). For a broad change, describe the user problem and proposed approach first.
2. Fork the repository, clone your fork and create a branch from the latest `main`.
3. Follow [Run locally](README.md#run). No AWS account, API keys or real application data are needed. Choose **Explore the demo** for a sample workspace.
4. Keep changes focused. Add a regression test for a bug or new behavior, and update the relevant guide. For interface changes, check narrow screens, keyboard navigation and print output.
5. Open a pull request against `brxyxn/ai-resume-builder:main`. Describe what changed, how you tested it and any checks you skipped. Use fictional content in screenshots and fixtures.

## Find the right file

| Area | Starting points under `public/` |
| --- | --- |
| Setup, editor and tour | `onboarding.js`, `app.js`, `tour.js` |
| Import and profile data | `documents.js`, `import.js`, `resume.js` |
| Layouts and PDF pagination | `layouts.js`, `gallery.js`, `preview.js`, `layouts.css` |
| Providers and job analysis | `ai.js`, `model-picker.js`, `job.js` |
| Saving and unlocking | `library.js`, `storage.js`, `vault.js`, `device.js` |

Everything under `public/` ships. Keep test fixtures under `test/`. Never commit credentials, local storage dumps or private documents. Preserve session-only defaults and explicit consent for sending or saving data. Treat imported text and AI output as untrusted text. Mock provider requests in tests.

## Verify your work

From the repository root after installing dependencies, run the fast checks and build in a checkout without an existing `dist/` directory. The build deliberately refuses to overwrite previous output.

```sh
for file in public/*.js; do node --check "$file" || exit 1; done
node --test
pnpm build
diff -r public dist
```

For browser tests, install Chrome or Chromium, then create a Python environment. On Linux, Playwright's system packages may require administrator access.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install playwright==1.62.0
python test/onboarding.py
python test/browser.py
```

Run the matching suite for your change, such as `python test/templates.py` for pagination or `python test/reorder.py` for drag handles. See the [storage test instructions](README.md#storage-regression-tests) for Firefox and WebKit and the [CI workflow](.github/workflows/ci.yml) for the complete list.

Change dependencies through pnpm and commit the lockfile. For bundled assets, update [third-party notices](THIRD_PARTY_NOTICES.md) and [the vendor script](scripts/vendor.sh). Never edit generated `public/vendor/` or `dist/` files directly.

By contributing, you agree to license your original contributions under the [MIT License](LICENSE). Only submit material you have permission to share.
