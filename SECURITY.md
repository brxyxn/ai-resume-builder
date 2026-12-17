# Reporting a security vulnerability

Please keep vulnerabilities out of public issues, pull requests and screenshots. Test only with fictional data in a workspace you control.

1. Check the [Security tab](https://github.com/brxyxn/ai-resume-builder/security) for **Report a vulnerability**. Use it to send a private report when available.
2. If the button is missing, open a public issue titled **Request for a private security contact** with only a request for a confidential channel. Wait for the repository owner to provide one before sending details.
3. In private, include the affected commit or deployment, browser and OS, steps using synthetic data, expected behavior and potential impact. Never send keys, passphrases, recovery secrets, real résumés or browser storage exports.

The current `main` branch is the starting point for fixes. If you run a fork, include any changes that may affect the report. Please coordinate disclosure with the maintainer.

## Protecting your workspace

- Use a trusted HTTPS deployment or localhost. Keep AI keys out of build settings, source code and URLs. Verify the provider endpoint before sending content.
- Session-only work disappears on reload. Plain local saves are readable by anyone with access to that browser profile. Encryption protects locked data at rest. A compromised browser, extension or script can still read an unlocked workspace.
- If a key leaks, revoke it with the provider immediately and review usage. Removing it from a screenshot or commit cannot invalidate existing copies.
- Before clearing site data, export any documents you need. The project cannot restore deleted local data or recover a lost unlock secret.

See [Storage and privacy](README.md#storage-and-privacy) for the protection options and limitations.
