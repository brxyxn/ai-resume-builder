# simplifAId news board — design

Date: 2026-12-14 · Revised for Python and low-cost AWS hosting

## Intent

The owner is starting a YouTube channel, **simplifAId**, that teaches AI in a simple way. They need
a steady view of the latest AI news to pick topics from, and they want that same view to be a
**public** site their viewers can read: **news.xyx.dev**.

It replaces the n8n workflow "Daily Tech & AI News Report → Discord" (`x6BTkDH7LzFWQs9c`, now
deactivated). Discord delivery is dropped entirely.

## Goals

- Collect the latest AI news from a curated list of feeds, all day (every 30 minutes). New
  articles appear on the board right away in a **"Just in"** list (outlet, title, link).
- Once a day, **one single LLM request** groups the day's articles into **stories** and writes
  them (owner's decision: collection every 30 min, summarisation in one request).
- For each story, show a short **plain-language summary** plus a one-line **"why it matters"**
  aimed at beginners, in the channel's voice.
- Show each story's **sources** (outlet, title, link) in an **expandable** section under it.
- Public, fast, cached behind Cloudflare.
- **Count visitors**: daily unique visitors and page views, from the real client IP Cloudflare
  sends, without storing raw IPs. Visible to the owner only.
- Aim for near-zero AWS hosting costs at normal traffic. Allow small S3 state charges and budget separately for OpenAI tokens.

- Site and summaries in **English** (owner's decision).
- Use Python 3.13 for all three functions and the feed checker.

## Non-goals (v1)

- Discord or any other push delivery.
- Accounts, comments, likes, newsletter sign-up.
- Full-text search.
- Video scripts or episode planning tools (possible later).
- Fetching full article bodies; we work from feed titles and snippets only.

## Anti-goals (failure even if it works)

- Avoid fixed hosting charges, NAT gateways, dedicated public IPv4 addresses, Route 53 zones and Secrets Manager.

- Storing or logging raw visitor IPs.
- Summaries that add facts not present in the sources, or that read like jargon.
- An origin that can be reached without going through Cloudflare (it would let anyone forge
  `CF-Connecting-IP` and inflate the visitor count).

## Constraints

- Check the existing account's [AWS plan and expiry](https://aws.amazon.com/free/free-tier-faqs/) before deploying. The introductory Free Plan ends after six months or when credits run out, whichever comes first. Estimate ongoing costs without credits and confirm service eligibility.
- [Lambda](https://aws.amazon.com/lambda/pricing/) includes 1 million requests and 400,000 GB-seconds monthly. Subtract other workloads. At 48 fetches per day over 31 days, even 120 seconds per fetch at 256 MB plus 31 daily 300-second editor runs at 512 MB totals 49,290 GB-seconds before retries and web traffic. Monitor the uncached visitor beacon separately.
- [Provisioned DynamoDB](https://aws.amazon.com/dynamodb/pricing/provisioned/) includes 25 RCU, 25 WCU and 25 GB per region per payer account. Count existing tables and indexes first.
- [CloudFront pay-as-you-go](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/) includes 10 million HTTP(S) requests and 1 TB outbound monthly. Check Scheduler, CloudWatch logs, standard SSM, KMS and S3 usage too. Review billing after the first week. A $1 monthly budget alert warns of charges without blocking them.

- **OpenAI budget**: $5/month, already set as a limit in the owner's OpenAI account. One request
  per day keeps the expected spend well under it.
- Region **us-east-1** (CloudFront certificates must be there; one region keeps it simple).
- Lambdas on **arm64**, **not** in a VPC. CloudWatch log retention **7 days**.
- Secrets (OpenAI key, Cloudflare origin secret, IP-hash pepper) in SSM Parameter Store
  SecureString with the default `aws/ssm` key.
- Times shown and "days" grouped in **America/Guatemala**.
- DNS for xyx.dev stays at Cloudflare; news.xyx.dev is **proxied** (orange cloud).
- Owner's stack rules (global CLAUDE.md): default branch `master`; self-hosted runners
  `[self-hosted, Linux, X64]`, every job in a container; GitHub environments `dev`/`prod` for
  per-deployment secrets; Sentry for errors. This project is a deliberate exception to the usual
  Docker + GHCR + Dokploy deployment, because the point is low-cost serverless hosting.

## Approaches considered

**Hosting platform**
1. Miniflux (self-hosted RSS reader) + Python digest job on Dokploy. Least code, but a reader for
   one person, not a public, branded board.
2. Cloudflare Worker + Cron + D1. Near-free, but outside the owner's stack and CPU-limited for
   LLM calls.
3. **AWS Lambda with DynamoDB — chosen.** Scheduled Python jobs and a small web function share one data store and require no continuously running server.

**Visitor counting**
1. **Own `/hit` beacon, hashed IP with daily salt — chosen.** Pages stay cacheable; uses the
   real-IP header; bots mostly excluded (they don't run JS); no raw IPs kept.
2. Cloudflare Web Analytics only: one script tag, but doesn't use the IP header and data stays in
   Cloudflare's dashboard. Kept as a free cross-check alongside option 1.
3. Count every request server-side: no caching, counts bots.

**Infrastructure as code**
1. **OpenTofu for AWS and Cloudflare — chosen.** One `tofu apply`; the shared origin secret is
   generated once and given to both sides.
2. AWS SAM + Cloudflare runbook: simpler on AWS, Cloudflare by hand, secret kept in sync by hand.
3. AWS CDK in Python: AWS only, needs the Node CDK CLI.

## Architecture

```
                  every 30 min                         once a day, 06:00 Guatemala
EventBridge ──▶ fetcher (Python λ) ──▶ DynamoDB ◀── editor (Python λ) ──▶ OpenAI gpt-6-luna
Scheduler                              ▲
                                       │ read stories / write visits
Visitor ─▶ Cloudflare (proxy, cache, Access on /stats, adds X-Origin-Secret)
             ─▶ CloudFront (news.xyx.dev cert) ─▶ Lambda function URL ─▶ web (Python λ)
```

### fetcher — Python Lambda

- Reads the feed list from `feeds.yaml` in the repo (packaged in the fetcher ZIP): `source`,
  `category`, `url`, optional `aliases` (extra link hosts that belong to the outlet).
- Fetches up to eight feeds concurrently (HTTPX and feedparser), with conditional requests (stores each feed's ETag /
  Last-Modified) and a short timeout; one broken feed never fails the run.
- Keeps the n8n rules that worked: match each item to its outlet by link host (+ aliases), drop
  links to other domains, normalise links (lowercase, strip scheme, `www.`, query, fragment,
  trailing slash) for dedupe, clean HTML from snippets (≤ 300 chars).
- Writes each **new** article with a conditional put (dedupe across runs and days), records
  `first_seen`, and marks it pending for the editor. Articles expire after **30 days** (TTL).
- Records per-feed health (last success, last error, items seen) for the stats page.

### editor — Python Lambda

- Runs **once a day at 06:00 America/Guatemala** and makes one model request when articles are pending
  (one retry only if the request fails or the JSON is invalid). Sends the newest 250 at most.
- In that one request the model gets the pending articles plus the headlines of the previous
  day's stories, and returns strict JSON (validated in code): which articles join an existing
  story (their sources are appended; its text is not rewritten), and the new stories with their
  articles and text. If both attempts fail, articles stay pending for the next day and the
  failure goes to Sentry.
- **Writing**: for each new story the model writes:
  headline (plain, ≤ 90 chars), summary (2–3 sentences, simple words), "why it matters"
  (1 sentence for beginners), topic tag (Models, Research, Tools & Products, Hardware,
  Policy & Safety, Business). Rules carried from the n8n prompt: only facts from the titles and
  snippets; skip deals, shopping, sponsored posts, podcasts, tutorials-only; skip anything not
  about AI.
- Model `gpt-6-luna` via the official `openai` Python SDK; key from SSM.
- Cost guard: cap of 250 articles per request (newest kept, as in n8n) and a max output token
  limit. On success remove the processed batch and overflow from pending. Preserve both on failure.

### web — Python Lambda (FastAPI, Mangum, Jinja2 + HTMX)

- `GET /` — a **"Just in"** list at the top (articles collected since the last daily run, newest
  first, outlet · title · link), then stories newest first, grouped by day (Guatemala time), paginated by day with HTMX
  "load older days".
- `GET /story/{id}` — one story with its sources expanded; shareable link for video
  descriptions.
- Each story card: headline, summary, "why it matters", topic tag, time, and a native
  `<details>` "Sources (n)" section listing outlet · title · link. Works without JavaScript.
- `GET /hit?p=<path>` — visitor beacon (below). Never cached.
- `GET /stats` — owner-only: unique visitors and page views per day (last 30 days), plus feed
  health. Protected by Cloudflare Access; the Lambda also verifies the Access JWT
  (`Cf-Access-Jwt-Assertion`) so the page is safe even if the Access rule is misconfigured.
- Every request must carry the correct `X-Origin-Secret` header (added by a Cloudflare request
  header transform rule); otherwise 403. The function URL itself is only reachable through
  CloudFront (Origin Access Control, `AWS_IAM` auth).
- Visual design: branded "simplifAId", clean and readable on mobile. **Mockups are shown to the
  owner and approved before the web templates are built.**

### Visitor counting

- Each HTML page includes a tiny script that sends `GET /hit?p=<path>` with the path.
- The web Lambda reads the client IP **only** from `CF-Connecting-IP`, and only after the origin
  secret check passed.
- Visitor id = HMAC-SHA256(daily salt ‖ pepper, IP + User-Agent). The daily salt is random,
  created on first hit of the day (Guatemala time), and expires after 2 days, so hashes can't be
  linked across days or reversed later. The pepper is in SSM.
- Unique count: conditional put of `VISIT#<day> / <hash>` (TTL 2 days); on success, atomic `ADD`
  to the day's `uniques` counter. Every hit also `ADD`s to `pageviews` (total and per path).
- Ignore obvious bots by User-Agent. Cloudflare Web Analytics script also on the pages as a
  cross-check.

### Cloudflare and caching

- Proxied CNAME `news` → the CloudFront distribution (OpenTofu, Cloudflare provider).
- Cache rule: HTML cached at the edge for 5 minutes (`/`, `/story/*`, static assets longer);
  bypass for `/hit` and `/stats`. CloudFront passes through `CF-Connecting-IP`,
  `X-Origin-Secret` and `Cf-Access-Jwt-Assertion` via an origin request policy and does no
  caching of its own beyond static assets.
- Request header transform rule adds `X-Origin-Secret` (value generated by OpenTofu, also
  stored in SSM for the Lambda).
- Cloudflare Access application on `news.xyx.dev/stats`, allowing only the owner's email.
- SSL mode Full (strict).

### Data (DynamoDB, single table, provisioned)

Single table; key layout is the builder's call within these access patterns:
stories by day (newest first) without a GSI if possible; story by id; articles by story; pending
articles, feed state, daily salt, visit markers and counters. Start with 10 RCU and 10 WCU,
no GSIs and auto-scaling off. Reduce each setting to fit available capacity. Retain stories
indefinitely and monitor storage growth. Use TTL for articles and visit markers.

### Feeds (v1 proposal)

Refocused on AI. The builder must check each URL returns a valid, recently updated feed
(`scripts/check_feeds.py`) and drop or replace dead ones; aliases needed for newsletters hosted on
Substack or similar.

- AI labs: OpenAI, Google DeepMind, Google Research, Google AI (blog.google), Hugging Face,
  NVIDIA (AI category if available), Apple ML Research, Microsoft Research, Meta AI (if a feed
  exists), Anthropic (if a feed exists).
- AI desks: MIT Technology Review AI, MIT News AI, IEEE Spectrum AI, The Verge AI, TechCrunch AI,
  Ars Technica AI, VentureBeat AI, WIRED AI.
- Explainers (good raw material for a "teach it simply" channel): Simon Willison's blog,
  The Batch (DeepLearning.AI), Import AI, Ahead of AI, One Useful Thing, Latent Space.
- Dropped from the n8n list: The Verge, TechCrunch and Ars Technica main feeds, WIRED main,
  Engadget, The Register, BleepingComputer, NYT Technology, BBC Technology.

## Repository and delivery

- Local workspace `~/github/simplifaid-news-py`, remote `brxyxn/simplifaid-news`, branch `master`.
- One uv project with `src/news/{fetcher,editor,web,store}`, shared clock, `tests/`,
  `scripts/check_feeds.py`, `web/` for asset tooling and `infra/` for OpenTofu.
- Package separate Linux arm64 ZIPs with shared code and only the dependencies each function uses.

- OpenTofu state in a small S3 bucket with native S3 locking (`use_lockfile`), no DynamoDB lock
  table (keeps capacity for the app). The bucket is bootstrapped once by hand (runbook).
- CI in containers on self-hosted runners runs Ruff, mypy, pytest with DynamoDB Local,
  pnpm asset builds, ZIP checks and OpenTofu format, validation and tests. Feed checks are advisory.

- The owner builds CI/CD. Start with manually approved releases of tested master artifacts
  through GitHub OIDC and OpenTofu. Follow the [deployment guide](../../deploy.md) for
  collector, editor and web stages. Verify duplicate handling before scheduling the editor.
  Only the public site stage needs Cloudflare credentials.
- Sentry (errors) in all three Lambdas.
- Runbook added to `~/github/runbooks`: AWS account setup (budget alert at $1, OIDC role, state
  bucket), Cloudflare API token scopes, first deploy.

## Design decisions (owner can override)

- Fetch every 30 min; the daily editor run at 06:00 Guatemala (so the day's stories are ready
  for the morning); articles kept 30 days, stories forever.
- "Just in" list on the home page so the board stays fresh between daily runs.
- One-line "why it matters" for beginners on every story; topic tags as listed.
- Feed list above.
- `gpt-6-luna` stays the model (owner's preference from n8n).
- Python throughout, with FastAPI, Jinja2 and HTMX for the board. Mangum converts Lambda URL events to ASGI requests.
- us-east-1; arm64; Sentry errors only.
- `/stats` behind Cloudflare Access + JWT check.
- Cloudflare Web Analytics added as a cross-check.
- **A story stays on the day it first appeared.** Sources added later are appended to it; it
  doesn't move to a newer day.
- **Story text never changes once written** (follows from one daily request): later runs only
  append sources, so links already used in video descriptions keep saying the same thing.
- **Each story stores its own source list** (outlet, title, link), copied when an article is
  attached, so archived stories keep their sources after articles expire (30-day TTL).
- **Under-counting during spikes is acceptable.** Drop throttled counter writes without disrupting page loads. Where [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html) allow 100 units to remain unreserved, reserve 20 for web and one each for fetcher and editor. These limits constrain simultaneous work only.

## Left to the builder

- DynamoDB key design within the stated access patterns and capacity cap.
- Exact prompts and JSON schema for the editor, within the rules above.
- Retain CloudFront OAC to sign requests to the IAM-protected Lambda URL.
  Verify distribution-scoped permissions and origin denial before publishing.
- Page styling details after the owner approves mockups.
