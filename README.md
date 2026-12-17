# Folio — AI resume builder

Build a résumé once, tailor a copy for each job, and export it as a PDF. Folio runs in your browser. Import, editing, ATS readiness checks and PDF export work without an account, an AI key or a backend.

**[Open Folio](https://resume-builder.xyx.dev/)** · [Run locally](#run) · [Privacy](#storage-and-privacy) · [Contribute](CONTRIBUTING.md) · [Report a security issue](SECURITY.md) · [License](#license)

![Folio showing a sample résumé and the Job Match panel](public/assets/folio-share.png)

## Try it in a minute

1. Choose **Explore the demo** to try the editor with fictional data.
2. Switch templates, edit an achievement and check the preview. Use **Export PDF** to print a copy.
3. Choose **Create my profile** when you're ready to import your own résumé. Save a base version before tailoring it to a role.

By default, reloading the page clears your session. Review [saving and protection options](#storage-and-privacy) before closing the tab. [AI features](#optional-ai) send selected content directly to the provider you configure. Review suggestions for accuracy before applying.

## Run

Install Node.js 26.13.0, pnpm 12.29.0, Python 3 and a POSIX shell to match the development workflow. Run these commands from the repository root, then open [localhost:4173](http://localhost:4173).

```sh
pnpm install --frozen-lockfile --no-optional
pnpm run vendor
python3 -m http.server 4173 --bind localhost --directory public
```

Use the same host, port and browser profile when returning to a saved workspace. A different origin has its own local storage.

## Write and review

- Upload a PDF or DOCX or paste your résumé. Check **View text** before choosing how to build your profile. **Start from scratch** opens a blank form. **Explore the demo** opens a temporary sample that is discarded when you choose **Create my profile**.
- **Use local extraction** fills standard fields on your device. **Build with AI** also recognizes specialized sections such as projects, research and publications. Select a provider and model if prompted. Loading models sends no résumé data. **Send and extract** shares the displayed text, including contact details, with that model and may incur charges. During onboarding, **Back to model selection** reopens the list before sending or after an error. Changing models keeps completed parts and asks you to confirm before sending the remaining text. **Back to options** lets you use local extraction without uploading again.
- Review the highlighted fields against the source. AI extraction checks for matching text but may omit or misclassify information. Choose a career stage for MIT-inspired template recommendations. Populated sections stay available across layouts. The initial extraction sets the ATS baseline before you edit.
- In **Preferences** during setup, choose how to save your workspace, review your AI connection, or change the template and theme. You can skip all three. If you used AI to import your résumé, the provider and model are already selected for this tab.
- **Done** summarizes the storage mode, job history preference, and any unlock method and inactivity timeout. Use **Back** to adjust your choices before entering the workspace.
- **Session only** is the default. Changes disappear on reload or close unless you opt into saving.
- Add achievements one per line. Choose Classic, Modern or Compact. Export PDF opens the browser print dialog. Choose Save as PDF, A4, 100% scale and turn off browser headers and footers. Check page breaks before sending.
- ATS readiness is the percentage of seven content checks passed, rounded to a whole number. The original file layout is excluded. This score cannot predict hiring decisions. Include only skills and results you can substantiate.

## Workspace tour

Choose **Help → Take the workspace tour** to explore the six stops at any time. In the demo and after onboarding, Folio offers the tour once after two actions such as finishing a field edit, adding a position, applying a template or opening Job match. The invitation waits for dialogs to close. Choose **Maybe later** or dismiss it to continue independently.

Use **Back**, **Next**, **Skip tour** or Escape. The tour restores your previous tab and makes no AI requests. The action count and invitation state live only in memory and reset on reload. Unlocking an existing library leaves the tour available through Help.

## My résumés

Onboarding creates a reusable base profile and opens a separate working résumé. Open **My résumés** or click the document title to switch, rename, duplicate, view plain text or delete a working copy. Open **Base profile** to edit information for future applications. **Update base from this résumé** replaces the profile after confirmation and leaves existing copies alone.

**Tailor for a job** starts from the base profile by default. You can select a different source. Give the copy a name and paste the job description in Job match. Copies keep the layout, theme, section order and imported ATS baseline. Without an import, a new tailored copy uses the source content as its baseline. Each copy starts with an empty posting and review.

## Storage and privacy

Choose a storage option directly on the **Preferences** step during setup. After setup, open **Preferences → Storage and privacy**. Both saving options keep your base profile, résumé names and all working copies in this browser profile on this site. Select the separate job option to keep postings, AI reviews and progress across all copies. Otherwise those details disappear on lock or reload. Text you accept into a résumé stays with that résumé. AI credentials stay in memory. AI requests still send the fields you approve to your chosen provider.

| Capability | Session only (default) | Save on this device | Save and protect |
|---|---|---|---|
| Persistent résumés | No | Yes | Yes |
| Application tracking | Temporary | Optional | Optional |
| Job analysis history | Temporary | Optional | Optional |
| Encryption at rest | Nothing saved | No | Yes |
| Device authentication | No | No | Optional, where supported |
| Mandatory passphrase | No | No | Only for passphrase protection |
| Automatic workspace loading | No | Yes | After verification |
| AI API key persistence | Never | Never | Never |

**Save on this device** requires explicit consent. Anyone with access to your browser profile could read the saved data. Choose **Session only** on a shared computer. Both persistent modes keep data in this browser on this site. Clearing site data deletes the saved workspace.

**Save and protect** locks your workspace on reload or after 30 minutes of inactivity by default. In **Storage and privacy**, choose 5, 15, 30 or 60 minutes under **Lock after inactivity**. This preference is encrypted with your workspace. Each tab tracks its own activity. Choose an unlock method when enabling protection, or use **Change protection** in an unlocked workspace.

- **Passphrase** uses a unique passphrase of at least 12 characters.
- **Device verification** uses a compatible passkey. Your device may offer Touch ID, Face ID, Windows Hello or a PIN. Create the passkey and then verify it. Both the browser and the passkey provider must support WebAuthn PRF. If setup fails, your previous saved copy stays unchanged. You can still choose passphrase protection.
- **Add a recovery passphrase** gives you a second way to unlock a device-protected workspace. If you lose the passkey, choose **Use recovery passphrase instead** at unlock. Then choose **Change protection** to set up a replacement. Without recovery, losing access to the passkey can permanently lock you out.

Choose **Preferences → Lock workspace** to lock all open protected tabs for this site in the same browser profile. Locking disconnects AI and discards temporary job information and any unsaved changes. Wait for saves to finish in each tab first.

When you return, choose **Unlock workspace** or **Continue in a temporary session**. The temporary session starts blank and leaves the saved workspace locked. To return to your saved résumés, open **Preferences → Storage and privacy** and unlock. Folio asks before replacing temporary edits.

Switching to unencrypted saving requires verification and explicit consent. Your passkey provider may sync passkeys across devices. The workspace stays in this browser. Deleting local data does not remove a passkey from your password manager.

Wait for **Saved locally** (unencrypted), **Résumé saved** or **Saved securely** (encrypted) before leaving. If saving fails, copy your edits before leaving or locking. Switching to **Session only** deletes the saved copy after confirmation and keeps your work in this tab. **Delete local data** also discards this tab’s edits.

Saving requires Web Locks on HTTPS or localhost. Protected saves use Web Crypto with AES-256-GCM and a fresh random 96-bit IV. PBKDF2-SHA-256 derives a non-exportable key with 600,000 iterations and a random 128-bit salt. Passphrase-only records store the salt, IV and ciphertext. Device-protected records also store a credential ID and wrapped keys with their encryption parameters. A compromised browser, extension or computer can capture your passphrase and unlocked data. There is no cloud backup or passphrase recovery service.

### Storage architecture

The storage adapter routes workspace data according to your choice. AI credentials stay in memory in every mode.

```mermaid
flowchart TD
    App[Folio] --> Adapter[Workspace storage adapter]
    App --> Keys[AI credentials in memory only]
    Adapter --> Mode{Storage mode}
    Mode -->|Session only| Memory[Temporary workspace in memory]
    Mode -->|Save on this device| Plain[Unencrypted workspace]
    Mode -->|Save and protect| Crypto[Web Crypto encryption]
    Plain --> Store[(localStorage)]
    Crypto --> Store
```

### Encryption architecture for device protection

A random key encrypts the workspace. Device verification lets Folio protect that key using the WebAuthn pseudorandom function (PRF) extension. Your device handles biometrics or a PIN. Folio never receives your biometric data.

```mermaid
flowchart TD
    Device[Device verification] --> PRF[WebAuthn PRF]
    PRF --> HKDF[Derive wrapping key with HKDF]
    HKDF --> Wrap[Wrap workspace key]
    Key[Random 256-bit workspace key] --> Wrap
    Key --> Encrypt[Encrypt workspace with AES-GCM and a fresh IV]
    Pass[Optional recovery passphrase] --> KDF[PBKDF2 with a random salt]
    KDF --> Recovery[Wrap a second copy of the workspace key]
    Key --> Recovery
    Wrap --> Store[(localStorage)]
    Encrypt --> Store
    Recovery --> Store
```

Recovery requires the encrypted record to remain in your browser. An Amplify preview and the production site have separate browser storage and passkey scopes. Test with sample data on the preview hostname.

### Returning user flow

If unlocking fails or you cancel, your saved workspace stays locked. You can still start a temporary session without overwriting it.

```mermaid
flowchart TD
    Open[Open Folio] --> Saved{Saved workspace?}
    Saved -->|No| Start[Onboarding]
    Saved -->|Yes| Protected{Encrypted?}
    Protected -->|No| Workspace[Open saved workspace]
    Protected -->|Yes| Locked[Locked workspace]
    Locked -->|Device credential| Verify[Verify with device]
    Locked -->|If configured| Pass[Enter passphrase]
    Locked -->|Continue temporarily| Temp[Separate session in memory]
    Verify --> Unlock{Decryption successful?}
    Pass --> Unlock
    Unlock -->|Yes| Workspace
    Unlock -->|No or cancelled| Locked
```

## Templates and themes

Open **Templates** in the editor to browse Folio and 14 layouts adapted from the MIT samples. Filter by career stage or choose **All stages**. Select a card to see a fictional example, then switch to **My résumé** to check your own content. Choose **Use template** to save the layout and theme. Classic, Modern and Compact remain available in the preview toolbar. Older résumés start in Folio.

Applying a template automatically shows its fields in **Edit resume**, including research, projects, publications or leadership where relevant. Unused template fields disappear when switching layouts. Use **Manage sections** to add other fields or restore a removed section. Rename any added section and enter one item per line. Use `Research assistant | 2024–2025` for a dated heading and start bullets with `- `. Blank sections are omitted. Drag the six-dot handles in **Manage sections** to change the current layout's section order. Use the same handles in **Work experience** and **Education** to move whole entries within each list, including during onboarding. Click or tap a handle to pick a position. With a keyboard, focus the handle, press Space, use the arrow keys, then press Enter. Escape cancels the move. **Use template order** resets only the section order. Switching templates keeps the content and remembers each layout’s order. Replacing the résumé through import clears added sections.

See the composite PDF on [MIT’s sample résumés page](https://capd.mit.edu/resources/sample-resumes/) for the original examples. The site uses HTML and CSS with A4 pagination, so page breaks and fonts can differ from the samples. Only public files ship to Amplify. CI checks for accidental PDF inclusion and tests all 42 combinations in Chrome with `python test/templates.py`.

## Job match

Paste the posting in **Job match**, choose **AI review**, check the outgoing data and select **Send and review**. The left panel shows the role, requirements, supporting experience, potential gaps and ATS wording. A gap means the model could not find evidence. Check its interpretation against the posting. A first review returned as prose is readable without interactive cards.

Open **Recommended improvements** to edit the relevant section, tailor existing writing or draft a responsibility from your notes. Tailoring from a card also sends its recommendation. Review each proposed change before accepting it. Mark items resolved or dismiss them when appropriate. Restore either to reopen it.

The latest review and progress survive a reload only when job saving is enabled. Changes to the reviewed fields flag outdated results. Changing the posting pauses card rewrites until you restore the posting or run a fresh review. A successful structured review replaces the previous one and resets progress. Clear it manually with **Clear review**. Starting over or confirming a replacement import also clears it.

## Import and compare

Use **Import résumé** or drop a PDF or DOCX on that button. You can also paste text. Files are limited to 10 MB, 20 PDF pages and 60,000 extracted characters. PDF.js and Mammoth read the file locally. Tesseract runs English OCR on pages with little selectable text. Use **Retry with OCR** if a scan has a misleading text layer.

Review the extracted text against the fields before replacing your saved résumé. Parsing targets English headings and simple layouts. Tables, columns, unusual job ordering or unsupported sections may need manual corrections. Only mapped fields are saved. Optional AI extraction sends the entire displayed text, including contact information, to the selected provider after confirmation.

For longer résumés, **Send in parts** offers smaller requests in both onboarding and workspace imports. Folio shows the request count before sending. Each part contains up to 2,400 characters and is checked against its own source. Multiple requests can cost more. Local extraction with an AI model allows five minutes per request, hosted models allow 90 seconds. If a part fails, retry from that part or review the completed parts. Closing the dialog clears this progress. Check for missing or split entries before accepting. The standard **Send and extract** option still uses one request.

The confirmed fields become a local baseline alongside the editable copy. The posting has no effect on either ATS score. Score changes are in points. Starting over clears both versions. The original file and raw extraction are never stored by Folio.

## Optional AI

In **Preferences → AI settings**, select OpenAI or Claude and enter your own API key with permission to list models. For an OpenAI-compatible server on this device, choose Local and specify a base URL or full chat completions URL, such as http://127.0.0.1:11434 for Ollama. The local API key is optional. The server must support listing models at the corresponding /models endpoint. Allow the app origin in the model server's CORS configuration. Browser local network permissions may be required.

Choose **Load models**. Type to filter by model ID, then press Enter to select the first match or use the arrow keys to highlight another result. You can also tap a result. Choose **Use provider** to confirm. Editing the key, endpoint or provider clears the list. A listed model may still lack chat support or generation access. If generation fails, try another listed chat model.

A provider is selected for the current tab only. Keys are held in memory, not intentionally persisted by the app. Browser extensions, scripts and developer tools may access them. Use a trusted device, limited keys and HTTPS or localhost. Do not embed shared keys. Direct browser calls require provider CORS support. Usage may cost money.

To add a missing task, open **Work experience** and choose **Improve with AI → Add a responsibility** under the relevant position. Describe what you did in your own words. The optional job description starts with the text from Job match. You can edit or clear it for this request. Only your notes and the optional posting go to the model. Review the proposed bullet and choose **Add to position** to append it. Your rough notes are discarded when you close the dialog.

Review the outgoing text before generating. Job reviews omit the dedicated name, email, website, phone and home location fields and the dedicated References section. Other added sections are included and may contain personal data. Rewrites send the selected section, plus the posting only when tailoring. Check facts before applying any suggestion. Disconnect or reload to clear the key.

## Connecting to Ollama

Run Ollama on the computer where you open Folio. Check that [the model list](http://127.0.0.1:11434/v1/models) opens in that browser. If it fails, start Ollama and check the port. An empty list means you need to install a model.

The browser also needs permission for the Folio site to access Ollama. Allow local network access for that site when prompted. Set `OLLAMA_ORIGINS` to the exact trusted site origin, including the scheme and any non-default port. For production use `https://resume-builder.xyx.dev`. Avoid wildcards and keep Ollama on loopback. If other origins are already configured, keep them in a comma-separated list.

1. Open **Preferences → AI settings → Local → Set up Ollama**. Follow the instructions for your installation and fully restart Ollama. See [Ollama’s configuration guide](https://docs.ollama.com/faq#how-do-i-configure-ollama-server).
2. Choose **Load models**. This checks the server’s model list without sending résumé content. A successful list request does not verify that a model can generate text.
3. Select an installed chat model and choose **Use provider**. Test a short rewrite. Review the outgoing text before sending it.

Local refers to the server endpoint. Choose an on-device model in Ollama if you need offline inference. Third-party servers and cloud-backed models may forward requests.

## GitHub Actions and Amplify

[CI](.github/workflows/ci.yml) runs the **test** check for pull requests, merge queues, pushes to `main` and manual runs. The workflow has read-only repository access and needs no AWS credentials. It checks JavaScript syntax, runs unit tests, packages the site, compares `dist/` with `public/`, and rejects PDFs and common environment and private key filenames in the output.

Amplify Gen 3 builds independently through the GitHub connection. [amplify.jsonc](amplify.jsonc) uses `pnpm install --frozen-lockfile --ignore-scripts --no-optional` and `pnpm run build`. [The build script](scripts/build.sh) prepares the local document readers and copies `public/` into a fresh `dist/`. Only publish `dist/`. Keep secrets out of all frontend files and build output. Font and icon licenses are under `public/assets/`.

### Storage regression tests

Run the following in a clean checkout with Chrome or Chromium installed and a Python virtual environment activated. The build expects `dist/` to be absent so previous files cannot enter the package. On Linux, installing Playwright system dependencies may require administrator permissions.

```sh
pnpm install --frozen-lockfile --no-optional
node --test
pnpm build
python -m pip install playwright==1.62.0
python -m playwright install --with-deps firefox webkit
python test/storage_browsers.py chromium
python test/storage_browsers.py firefox
python test/storage_browsers.py webkit
python test/privacy.py
python test/device.py
```

| Coverage | What the checks verify |
|---|---|
| [Packaged site](test/storage_browsers.py) in Chromium, Firefox and WebKit | Session reset, local consent, passphrase fallback when WebAuthn is unavailable, cross-tab locking, tamper rejection and temporary work without overwriting a damaged record |
| [Privacy](test/privacy.py) in Chrome | Wrong passwords, timeout settings, opt-in job history, stale tabs, quota failures, switching modes and deletion |
| [Virtual passkey](test/device.py) in Chrome | WebAuthn PRF enrollment and unlock, cancellation, recovery, failed enrollment, replacement and verification before removing protection |

The packaged-site tests use a synthetic profile and intercept model discovery locally. They check both the unencrypted record and the decrypted workspace for the fake provider key and excluded job description. No real credentials are needed.

### Real-device checks before release

WebKit coverage alone cannot confirm Safari’s passkey behavior. Use a disposable profile and synthetic résumé on the HTTPS Amplify preview. Test with Touch ID or Face ID, Windows Hello, and Android device verification where available. Record the browser, OS, passkey provider and result for each device.

1. Choose **Save and protect → Device verification** and add a test recovery passphrase. Confirm that creating and verifying the passkey succeeds. If PRF is unavailable, verify that a passphrase is offered and the existing record stays unchanged.
2. Reload, cancel the verification prompt and confirm the workspace stays locked. Retry and unlock. Open and unlock a second tab, then use **Preferences → Lock workspace** and check both tabs.
3. Choose **Use recovery passphrase instead**. Check that a wrong passphrase leaves the workspace locked and the correct one restores the test résumé. Verify that AI credentials must be entered again.
4. Delete the preview workspace and remove the test passkey from the passkey manager. Preview and production use separate origins. Never clear production data as part of this test.

### Self-hosting

Run `pnpm build` in a clean checkout after installing dependencies. Publish the contents of `dist/` at the root of a dedicated HTTPS origin. Serve `.mjs` files as JavaScript. Keep the bundled licenses. Anyone who can change the scripts on that origin can access unlocked data.

For a public fork, replace the production URL in `public/index.html`, `public/robots.txt`, `public/sitemap.xml` and the package homepage. Update the social image and verify the canonical URL. A new domain starts with separate browser storage and may require new device credentials.

For Amplify, connect your own repository and select the intended production branch. Check the build settings against `amplify.jsonc`. Protect the production branch with pull requests and the **test** status check. Amplify can deploy a push before GitHub Actions finishes. Verify the deployed commit in Amplify and test imports with fictional data.

## Community

Read the [contribution guide](CONTRIBUTING.md) for setup, tests and a map of the code. Use [GitHub issues](https://github.com/brxyxn/ai-resume-builder/issues) for bugs and feature requests. Follow the [code of conduct](CODE_OF_CONDUCT.md) and [security reporting instructions](SECURITY.md). Keep real résumés, job histories and credentials out of public reports.

## License

Folio's original code and documentation are available under the [MIT License](LICENSE). You may use, change and distribute them, including commercially, with the copyright and permission notice. Fonts, icons, dependencies and reference materials have [separate terms](THIRD_PARTY_NOTICES.md).
