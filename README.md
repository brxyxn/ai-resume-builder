# Folio — AI resume builder

A static, local-first app using the Ghost design guidance in DESIGN.md. No build or backend is required.

## Run

From this folder run `python3 -m http.server 4173 --directory public`. Open http://localhost:4173. Use Node.js 24 to run `node --test`.

## Write and review

- The first visit shows a fictional example. Click the document title to rename it or start fresh. Starting over erases the current resume and job posting.
- One resume and job posting are stored per browser profile and origin, in local storage. There is no sign-in, cloud sync, or user separation on shared browser profiles. Clearing site data removes your work.
- Add achievements one per line. Choose Classic, Modern or Compact. Export PDF opens the browser print dialog. Choose Save as PDF, A4, 100% scale and turn off browser headers and footers. Check page breaks before sending.
- Job match compares up to 25 frequent terms, primarily for English postings. ATS check uses eight local heuristics. Neither predicts hiring decisions. Include only skills and results you can substantiate.

## Optional AI

Choose AI settings and enter a model ID and your own OpenAI or Anthropic API key. For an OpenAI-compatible server on this device, choose Local and specify the full chat completions URL, such as http://localhost:11434/v1/chat/completions for Ollama. Enter the exact installed model name. Allow the app origin in the model server's CORS configuration. Browser local network permissions may be required.

A provider is selected for the current tab only. Keys are held in memory, not intentionally persisted by the app. Browser extensions, scripts and developer tools may access them. Use a trusted device, limited keys and HTTPS or localhost. Do not embed shared keys. Direct browser calls require provider CORS support. Usage may cost money.

Review the outgoing text before generating. Job reviews omit the dedicated name, email, website, phone and home location fields, but other fields can still contain personal data. Rewrites send the selected section, plus the posting only when tailoring. Check facts before applying any suggestion. Disconnect or reload to clear the key.

## AWS Amplify Gen 3

Use the AWS CLI v2 with an authenticated AWS profile. Check the account and app name before deploying. The first preview deployment may create resources and incur charges.

```sh
aws sts get-caller-identity
aws amplifygen3 app list
aws amplifygen3 deploy --prebuilt public --env preview
```

Only public/ should be served. No credentials belong in that directory. The local fonts are Inter and Source Serif 4, and the interface icons are Lucide. Licenses are included under public/assets.

## GitHub Actions

Pull requests run CI with read-only repository access. Pushes to main and manual runs of **Validate and deploy preview** run the same checks on the exact commit before deployment. Only main can publish. Deployment jobs run one at a time, reject outdated commits and compare the deployed HTML, CSS and JavaScript with the checkout. The run summary links to the verified preview. Production is excluded.

Run the browser checks locally with Chrome or Chromium installed. In a Python virtual environment run `python -m pip install playwright==1.62.0` and `python test/browser.py`. AI calls use simulated responses and require no keys.

### Enable preview delivery

1. In the Amplify AWS account, check IAM → Identity providers for `https://token.actions.githubusercontent.com`. Add it as an OpenID Connect provider if missing, with audience `sts.amazonaws.com`.
2. Replace `ACCOUNT_ID` in both JSON templates under [deploy](deploy/) with your AWS account number when pasting into IAM. Create a role using [the custom trust policy](deploy/trust.json) and attach [the inline permissions policy](deploy/permissions.json). The trust policy assumes GitHub's standard branch subject. If your organization uses a customized OIDC subject, match its exact main branch subject. Restrict who can push to main and review workflow changes.
3. In [Actions variables](https://github.com/xyxdotdev/ai-resume-builder/settings/variables/actions), create the repository variable `AWS_PREVIEW_ROLE_ARN` with the IAM role ARN. GitHub exchanges an OIDC token for short-lived AWS credentials. Never upload AWS access keys.
4. From [Actions](https://github.com/xyxdotdev/ai-resume-builder/actions/workflows/preview.yml), run the workflow on main. Without the variable, CI runs and deployment is skipped. Once enabled, every successful main push can incur AWS charges. Remove the variable to pause delivery.
