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
