# simplifAId News Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public AI-news board at news.xyx.dev for the simplifAId YouTube channel: feeds collected every 30 min, one daily LLM request that groups articles into plain-English stories, sources in an expandable section, private visitor counts, all on low-cost AWS infrastructure behind Cloudflare.

**Architecture** — Three Python 3.13 Lambdas share a provisioned DynamoDB table. Every 30 minutes the fetcher stores new articles. At 06:00 America/Guatemala the editor groups them with one OpenAI request. The web function serves HTML, the visitor beacon and private stats via Cloudflare → CloudFront (OAC) → IAM-protected Lambda function URL.

**Stack** — One uv project, FastAPI with Mangum, Jinja2, HTMX, Tailwind v4, pytest with DynamoDB Local, OpenTofu (AWS provider v6 and Cloudflare v5), GitHub Actions.

Read `docs/superpowers/specs/2026-12-14-news-board-design.md` before implementation.

## Global Constraints

- English only: UI copy, summaries, prompts.
- AWS region `us-east-1`; Lambdas `arm64`, never in a VPC; CloudWatch log retention 7 days.
- DynamoDB `simplifaid`, provisioned by default at 10 RCU / 10 WCU, no GSIs, auto-scaling off, TTL field `ttl`. Reduce capacity to fit remaining allowances before deployment (Task 13).
- Target recurring AWS Free Tier allowances at normal traffic. Include S3 state storage and requests in cost estimates. OpenAI is budgeted separately.
- Store aware UTC timestamps and use `zoneinfo.ZoneInfo("America/Guatemala")` for local dates.

- Fetch schedule `rate(30 minutes)`; editor schedule `cron(0 6 * * ? *)` with timezone `America/Guatemala`.
- Editor: one model request per nonempty run, one retry only on request failure or invalid JSON. Model `gpt-6-luna`. Max 250 articles per request (newest kept).
- Articles: TTL 30 days; ignore feed items published more than 7 days before fetch. Stories: kept forever, text never rewritten.
- Never store or log a raw visitor IP. Client IP is read only from `CF-Connecting-IP`, only after the origin-secret check.
- Secrets only in SSM Parameter Store SecureString (`/simplifaid/openai_api_key`, `/simplifaid/origin_secret`, `/simplifaid/ip_pepper`). No Secrets Manager, no Route 53.
- Default branch `master`. Milestone PRs against master of ~1000 changed lines, each green on lint/typecheck/tests. Commit messages end with the attribution line from the session.
- CI: `runs-on: [self-hosted, Linux, X64]`, every job in a container, no fixed host ports.
- JS tooling with pnpm only.

## Review Focus

1. **A broken feed** (timeout, HTML instead of XML, 404, 304 Not Modified, items with no date or a `javascript:` link) must not fail the run; the other feeds still store their items and the feed's health records the error. → Task 4 tests.
2. **Bad model output** (article numbers out of range or used twice, unknown story id, topic outside the list, headline > 90 chars, not JSON) is rejected as a whole; retried once; on second failure articles stay pending and the run is recorded as failed. → Task 6 tests.
3. **Bypassing Cloudflare**: a request with no or wrong `X-Origin-Secret` gets 403 and is never counted; a garbage `CF-Connecting-IP` is not counted. → Task 10 tests.
4. **Counting rules**: the same visitor on ten pages in one day = 1 unique, 10 pageviews; the day boundary is Guatemala midnight, not UTC; known bots don't count. → Task 10 tests.
5. **Untrusted text on a public page**: feed titles, snippets and model output containing HTML are shown escaped, and only `http(s)` links are rendered as links. → Task 3 (drop non-http links at ingest) and Task 9 tests.

---

## Milestone 1 — Repo, feeds and fetcher

### Task 1: Repository scaffold and shared data model

**Files:**
- Create `pyproject.toml`, `uv.lock`, `.gitignore`, `README.md`, `Makefile`, `docs/data-model.md`, `scripts/dynamo-local.sh`, `src/news/__init__.py`, `src/news/store/__init__.py`, `tests/conftest.py` and `tests/test_schema.py`.
- Pin Python 3.13. Core dependencies are boto3 and sentry-sdk. Define extras for `fetcher` (HTTPX, PyYAML, feedparser), `editor` (openai) and `web` (FastAPI, Mangum, Jinja2, PyJWT[crypto]). Add pytest, Ruff, mypy, uvicorn and HTTPX to dev dependencies. Install with `uv sync --locked --all-extras`.
- Copy the following schema into `docs/data-model.md` as the shared contract.

| Item | pk | sk | Attributes |
|---|---|---|---|
| Article marker (dedupe) | `ART#<hash>` | `A` | `ttl` |
| Pending article | `PENDING` | `<first_seen RFC3339 UTC>#<hash>` | `hash, source, category, title, link, snippet, published, first_seen, ttl` |
| Story | `DAY#<YYYY-MM-DD>` | `STORY#<rank 3 digits>#<id>` | `id, day, rank, headline, summary, why, topic, created, sources` (list of maps `outlet,title,link`) |
| Story pointer | `STORY#<id>` | `S` | `day, story_sk` |
| Day index | `DAYS` | `<YYYY-MM-DD>` | `stories` (N) |
| Feed state | `FEEDS` | `<feed url>` | `source, etag, last_modified, last_ok, last_error, last_error_at, items_seen` |
| Daily salt | `SALT` | `<YYYY-MM-DD>` | `salt` (B, 32 bytes), `ttl` (+2 days) |
| Visit marker | `VISIT#<YYYY-MM-DD>` | `<visitor hash>` | `ttl` (+2 days) |
| Day counters | `STATS` | `<YYYY-MM-DD>` | `uniques` (N), `pageviews` (N) |
| Path counters | `STATS#<YYYY-MM-DD>` | `PATH#<path>` | `views` (N) |
| Editor run | `RUNS` | `<RFC3339 UTC>` | `status, articles, stories, attached, skipped, input_tokens, output_tokens, error` |

`<hash>` = first 32 hex chars of SHA-256 of the normalised link. Story `<id>` = 8 lowercase Crockford base32 chars, random. Day strings are Guatemala dates.

- [x] Initialize Git on master and commit the plan and spec.
- [x] Repository created at [brxyxn/simplifaid-news](https://github.com/brxyxn/simplifaid-news) with default branch `master`. Use a branch and PR per milestone.
- [x] **Step 1:** Have `scripts/dynamo-local.sh` start DynamoDB Local on an ephemeral loopback port, print an export for `DYNAMODB_ENDPOINT` and support stop. Provide Make targets for test, lint, dynamo-up and dynamo-down.
- [x] **Step 2:** Write `test_create_table` checking string keys pk (HASH), sk (RANGE) and default 10/10 provisioned throughput.
- [x] **Step 3:** Run `eval "$(scripts/dynamo-local.sh)" && uv run pytest tests/test_schema.py` → FAIL.
- [x] **Step 4:** Implement a shared pytest `table` fixture with boto3 and dummy local credentials. Skip when the endpoint is unset. Create a uniquely named table and delete it during teardown.
- [x] **Step 5:** Run the test → PASS. Without `DYNAMODB_ENDPOINT` it reports SKIP.
- [x] **Step 6: Commit** `chore: scaffold repo and data model`.

### Task 2: Feed list and feed checker (Python)

**Files:**
- Create `src/news/fetcher/feeds.yaml`, `src/news/fetcher/feeds.py`, `tests/test_feeds.py`, `scripts/check_feeds.py` and `scripts/test_check_feeds.py`.

- [x] **Step 1:** Test loading at least 15 HTTPS feeds. Reject duplicate URLs, empty sources, non-HTTPS URLs and categories outside AI lab, AI desk and Explainer.
- [x] **Step 2:** Run `uv run pytest tests/test_feeds.py` → FAIL.
- [x] **Step 3:** Implement `load() -> list[Feed]` and `validate(feeds) -> None` with importlib.resources and yaml.safe_load. Define a Feed dataclass with source, category, url and optional aliases. Package the YAML.
- [x] **Step 4:** Tests PASS.
- [x] **Step 5: Write `check_feeds.py`:** `check(feed: Feed, client: httpx.Client) -> Result` with `Result(url, ok: bool, status: int | None, items: int, newest: datetime | None, error: str | None)`; `main()` prints one line per feed and exits 1 if any feed is not ok; a feed whose newest item is > 30 days old is a warning (printed, exit unaffected). Test `test_check_marks_html_as_not_ok` and `test_check_counts_items` using `httpx.MockTransport`. Run `uv run pytest scripts/test_check_feeds.py` → PASS.
- [x] **Step 6: Fill `feeds.yaml`** from the spec's "Feeds (v1 proposal)" list. For each candidate run the checker; keep feeds that pass, find the real feed URL where the obvious one fails, drop ones with no feed (Meta AI, Anthropic if none). Add `aliases` where article links use another host (Substack newsletters, `blog.google`, etc.). Record dropped candidates and why in a comment at the top of the file. Run `uv run scripts/check_feeds.py` → exit 0.
- [x] **Step 7: Commit** `feat: AI feed list and feed checker`.

### Task 3: Article normalisation and outlet matching

**Files:**
- Create `src/news/fetcher/article.py` and `tests/test_article.py`.

- [x] **Step 1:** Write parametrized pytest cases for these functions.
  - `normalize_link("https://www.Example.com/a/b/?utm=1#x")` returns `example.com/a/b`. Verify `link_hash` against the schema.
  - `Matcher(feeds).source_for(link)` matches exact hosts then parent domains including aliases, first feed wins. Strip www., feeds. and rss. prefixes. Match news.bbc.co.uk to bbc.co.uk and return None for an unrelated host.
  - `clean_snippet("<p>Hi&nbsp;&amp; <b>bye</b></p>", 300)` returns `Hi & bye`. Decode HTML entities, collapse whitespace and truncate to 300 characters.
  - `is_web_link` requires HTTP(S) and a host. Reject javascript: links.
- [x] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [x] **Step 5: Commit** `feat: link normalisation and outlet matching`.

### Task 4: Fetcher Lambda

**Files:**
- Create `src/news/store/articles.py`, `src/news/clock.py`, `src/news/fetcher/run.py`, `src/news/fetcher/handler.py`, `tests/test_articles.py` and `tests/test_fetcher.py`.

- [x] **Step 1:** Test `Store(table).put_article_if_new(article)` with DynamoDB Local. Transact a conditional dedupe marker and pending row together, both with 30-day TTL. Return False only on duplicate. Check `pending(limit=None)` paginates newest first and returns the article once. Share Article and FeedState dataclasses matching the schema, including pending key and feed URL.
- [x] **Step 2:** Test `run(client, store, feeds, now)` using httpx.MockTransport and a fake store. Cover good feeds alongside timeouts, HTML and 404s, duplicate links, foreign hosts, unsafe schemes, items older than seven days and missing dates (use fetch time). Assert ETag and Last-Modified handling, 304 success, preserved last success on error and accurate summary counts.
- [x] **Step 3:** Run pytest and confirm failures.
- [x] **Step 4:** Fetch up to eight feeds concurrently via ThreadPoolExecutor and HTTPX with a 15-second timeout and User-Agent `simplifAId-news/1.0 (+https://news.xyx.dev)`. Parse response bytes with feedparser. Serialize boto3 resource access on the main thread. Save feed health and validators after processing. Share `clock.day(timestamp)` for Guatemala dates.
- [x] **Step 5:** Confirm tests pass.
- [x] **Step 6:** Wire `news.fetcher.handler.handler(event, context)` to TABLE_NAME and SENTRY_DSN. Log summary counts with Python logging and flush Sentry before returning.
- [x] **Step 7: Commit** `feat: fetcher lambda`.
- [x] Collector is already on master at `ea1c7bb`. No separate PR was needed.

## Milestone 2 — Editor (Python)

### Task 5: Editor store module

Create `src/news/store/editor.py` and `tests/editor/test_store.py`. Extend the shared Store using Task 4's Article and pending query.

- Add dataclasses `StoryRef(id, day, headline)`, `NewStory(id, day, rank: int, headline, summary, why, topic, created: str, sources: list[dict])`, `RunRecord(at, status, articles, stories, attached, skipped, input_tokens, output_tokens, error)`; add Store methods `latest_day_stories() -> list[StoryRef]` (stories of the newest `DAYS` entry), `write_results(day: str, new: list[NewStory], attach: dict[str, list[Article]], done: list[Article]) -> None` (puts stories, pointers and `DAYS` item; appends sources to attached stories with `list_append`; deletes `done` pending items via `batch_writer`), `record_run(r: RunRecord) -> None`.
- Key layout exactly as `docs/data-model.md`.

- [x] **Step 1:** Reuse the shared table fixture.
- [x] **Step 2: Failing tests:** `test_pending_newest_first`; `test_write_results_new_story` (story readable by `DAY#` and pointer, `DAYS` count = 1, pending deleted); `test_write_results_attach_appends_sources_and_keeps_text`; `test_latest_day_stories_uses_newest_day`.
- [x] **Step 3:** `uv run pytest tests/editor` → FAIL. **Step 4:** Implement. **Step 5:** PASS; `uv run ruff check && uv run ruff format --check` clean.
- [x] **Step 6: Commit** `feat(editor): dynamodb store`.

### Task 6: Prompt, single request and validation

**Files:**
- Create: `src/news/editor/prompt.py`, `src/news/editor/result.py`, `src/news/editor/llm.py`, `src/news/editor/ids.py`, `tests/editor/test_result.py`, `tests/editor/test_prompt.py`

**Interfaces:**
- Produces: `SYSTEM_PROMPT: str`; `build_user_message(today: str, articles: list[Article], prev: list[StoryRef]) -> str` (articles numbered from 1 as `[n] Source | Title | Snippet`, previous stories as `[id] headline`); `RESULT_SCHEMA: dict` (strict JSON schema); `validate_result(raw: dict, n_articles: int, story_ids: set[str]) -> EditorResult` raising `InvalidResult`; `EditorResult(attach: dict[str, list[int]], stories: list[StoryDraft], skipped: list[int])`; `StoryDraft(headline, summary, why, topic, articles: list[int])` in rank order; `call_model(client: OpenAI, system: str, user: str) -> tuple[dict, int, int]` (parsed JSON, input tokens, output tokens) using the Responses API with `text.format` = `RESULT_SCHEMA`, strict, model `gpt-6-luna`, `max_output_tokens=12000`; `new_story_id() -> str`.
- Topics enum: `Models`, `Research`, `Tools & Products`, `Hardware`, `Policy & Safety`, `Business`.

`SYSTEM_PROMPT` must state, in English: the reader is a beginner and the site belongs to simplifAId, a channel that teaches AI simply; use only facts in the titles and snippets; group articles about the same news into one story; attach an article to a previous story only when it is clearly the same news; headline plain and ≤ 90 characters; summary 2–3 short sentences with simple words; `why` one sentence on why it matters to a beginner; order stories most significant first; skip deals, shopping, sponsored posts, podcasts, tutorial-only posts and anything not about AI (put their numbers in `skipped`).

- [x] **Step 1: Failing tests** for `validate_result` (Review Focus 2): valid result passes and preserves order; article number 0 or > n → `InvalidResult`; number used twice (across stories, attach and skipped) → `InvalidResult`; unknown story id in `attach` → `InvalidResult`; topic not in enum → `InvalidResult`; headline 91 chars → `InvalidResult`; story with no articles → `InvalidResult`; numbers not mentioned anywhere are treated as skipped.
- [x] **Step 2: Failing tests** for `build_user_message`: numbering starts at 1 and follows input order; snippet newlines collapsed; previous stories listed with ids. `new_story_id()` matches `^[0-9a-hjkmnp-tv-z]{8}$`.
- [x] **Step 3:** Run → FAIL. **Step 4:** Implement. **Step 5:** PASS, ruff clean.
- [x] **Step 6: Commit** `feat(editor): prompt, schema and validation`.

### Task 7: Editor run and handler

**Files:**
- Create: `src/news/editor/run.py`, `src/news/editor/handler.py`, `tests/editor/test_run.py`
- Create `scripts/build-lambdas.sh` following Task 14.

**Interfaces:**
- Consumes: Task 5 `Store`, Task 6 functions.
- Produces: `run(now: datetime, store: Store, model: Callable[[str, str], tuple[dict, int, int]]) -> RunRecord`; `handler(event, context) -> dict` (reads `TABLE_NAME`, `SENTRY_DSN`, OpenAI key from SSM `/simplifaid/openai_api_key` with decryption, cached per container).

Behaviour: no pending articles → record run `status="empty"`, **no model call**. Otherwise disable SDK retries with `max_retries=0`, snapshot pending keys and take the newest 250; call the model once; on exception or `InvalidResult` call once more; on second failure record `status="failed"` with the error, report to Sentry, leave everything pending. On success: day = Guatemala date of `now`; stories get ranks 1..n in returned order and `sources` built from their articles; `write_results`; articles over the 250 cap and skipped ones are deleted from pending too; record `status="ok"` with counts and tokens.

- [x] **Step 1: Failing tests** with a fake model callable and the real store fixture: `test_no_pending_no_call` (fake asserts not called); `test_one_call_on_success` (call count 1, stories written, pending empty); `test_retry_once_then_succeed` (first returns invalid, second valid → count 2, ok); `test_two_failures_leave_pending` (count 2, pending unchanged, run `failed`); `test_cap_250` (300 pending → model sees 250 newest, all 300 removed on success); `test_day_is_guatemala` (`now` = 2026-12-15T05:30Z → day `2026-12-14`).
- [x] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS, ruff clean.
- [x] **Step 5:** Check `sh scripts/build-lambdas.sh editor` builds `dist/editor.zip` containing news/editor/handler.py and openai/.
- [x] **Step 6: Commit** `feat(editor): daily run and lambda handler`.
- [x] Editor merged into master via [GitHub PR #1](https://github.com/brxyxn/simplifaid-news/pull/1).

## Milestone 3 — Web board

### Task 8: Mockups for owner approval (gate)

**Files:**
- Create: `docs/mockups/home.html`, `docs/mockups/story.html` (static HTML with local CSS and assets for offline review)

- [x] **Step 1:** Build the home page (brand "simplifAId", "Just in" list, two days of story cards with headline, topic tag, summary, "Why it matters", time, collapsed `<details>` "Sources (n)", "Load older days" button) and a story page. Mobile first. Realistic sample content.
- [x] **Step 2:** Render both pages in Chrome at mobile and desktop widths and save screenshots in `docs/mockups/previews/`.
- [x] **Step 3:** Owner approved the slate and charcoal mockups on 2026-12-15.
- [x] **Step 4: Commit** `docs: approved board mockups`.

### Task 9: Board pages

**Files:**
- Create `src/news/store/stories.py`, `src/news/web/{app,handler}.py`, `tests/test_stories.py` and `tests/test_web.py`.
- Create `src/news/web/templates/{layout,home,story,days,notfound}.html`, `web/package.json`, `web/styles.css` and `src/news/web/static/` for hashed assets and manifest.

- Extend Store with `list_days(before, limit)` (newest first, exclusive), `stories_for_day(day)` (rank order) and `get_story(id)` (pointer lookup, None if missing).
- Build `create_app(store, origin_secret, now) -> FastAPI`. Disable generated docs. Use synchronous boto3 routes, autoescaped Jinja2 templates and validated URLs. Wrap with `Mangum(app, lifespan="off")` for Lambda URL events.
- Serve `GET /` (30 newest pending and three newest days), `GET /days?before=<day>` (next three days, HTMX fragment), `GET /story/{id}` and `GET /static/*`. Cache pages for 60 seconds in browsers and 300 at the edge, hashed assets for one year. Check X-Origin-Secret on every route with hmac.compare_digest on bytes. Reject missing or wrong secrets with 403 and no-store.

- [x] **Step 1:** Test day pagination, rank order, pointer lookup and missing stories.
- [x] **Step 2: Failing web tests** (`FastAPI TestClient` with a fake store): home shows Just in and story cards with `<details>` and "Sources (3)"; empty store → 200 with the empty-state copy "No stories yet — check back after 6:00 AM (Guatemala time)."; `/days?before=2026-12-10` returns only older days; unknown story → 404 page; missing or wrong `X-Origin-Secret` → 403 (Review Focus 3); a story headline `<script>alert(1)</script>` appears escaped and a source link `javascript:x` is rendered as plain text, not `<a>` (Review Focus 5).
- [x] **Step 3–4:** Confirm failures, then implement the approved design. `pnpm -C web build` emits hashed CSS, HTMX, board JS and manifest.
- [x] **Step 5:** Run pytest including a Lambda URL v2 event through Mangum. Compare mobile and desktop layouts locally with uvicorn, seeded DynamoDB Local and a test origin header.
- [x] **Step 6:** Configure the web handler via TABLE_NAME, SENTRY_DSN, ORIGIN_SECRET_PARAM. Defer IP_PEPPER_PARAM and Access settings to milestone 4. Cache SSM values per container. Disable request logging and scrub IPs, secrets and headers from error reports.
- [x] **Step 7: Commit** `feat(web): board pages`. Update [PR #3](https://github.com/brxyxn/simplifaid-news/pull/3) against master.

## Milestone 4 — Visitor counting and stats

### Task 10: `/hit` beacon and counting

**Files:**
- Create `src/news/web/visits.py`, `src/news/store/visits.py`, `tests/test_visits.py` and `tests/test_visit_store.py`. Update web handlers, layout and `web/hit.js`.
- `client_ip` parses only CF-Connecting-IP via ipaddress.ip_address. `visitor_hash` returns hex HMAC-SHA256 with key salt + pepper and UTF-8 message ip + "\n" + ua. `is_bot` matches empty UA or `bot|crawl|spider|slurp|preview|monitor|curl|wget|python-requests|headless` case-insensitively.
- `Store.daily_salt(day)` conditionally creates 32 random bytes or reads the existing salt. `record_hit(day, visitor, path)` conditionally inserts a marker, increments uniques only on insert and adds day and path views for each hit. Drop throttled writes and report aggregate errors only.

- Route: `GET /hit?p=<path>` → `204` after origin verification, `Cache-Control: no-store`. It is a GET because CloudFront OAC to a Lambda URL requires a payload hash for POST bodies. Counts only when the origin secret is valid, the IP parses, the UA is not a bot, and `p` starts with `/` and is ≤ 200 chars (otherwise recorded as `/other`).
- `hit.js`: `fetch('/hit?p=' + encodeURIComponent(location.pathname), {keepalive: true})` once per page load.

- [ ] **Step 1: Failing tests** (Review Focus 3 and 4): `client_ip` rejects missing and `"not-an-ip"`, accepts IPv4 and IPv6; `visitor_hash` differs for different salts and is stable for the same input; `is_bot` table test; store `test_record_hit_unique_once_per_day` (same visitor 10 hits → uniques 1, pageviews 10); `test_daily_salt_stable` (two calls same day → same bytes); web `test_hit_day_is_guatemala` (`Now` = 2026-12-15T05:30Z → counter day `2026-12-14`); `test_hit_without_secret_not_counted`; `test_hit_bot_not_counted`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: visitor beacon with hashed daily ids`.

### Task 11: Owner stats page

**Files:**
- Create `src/news/web/access.py`, `tests/test_access.py` and `src/news/web/templates/stats.html`. Update web handlers and visit storage.
- `Verifier(team_domain, aud).verify(token)` uses PyJWT with RS256, cached JWKS from https://<team_domain>/cdn-cgi/access/certs, expected issuer, audience and required expiry. Fail closed. Add Store methods `stats(start, end)` and `runs(limit)`.

- Route `GET /stats`: valid JWT required, else 403. `Cache-Control: private, no-store`. Shows the last 30 days (uniques, pageviews, top 5 paths per day), feed health (each feed's last OK, last error) and the last 14 editor runs (status, counts, tokens).

- [ ] **Step 1: Failing tests:** verifier accepts a token signed by a test JWKS server with the right audience and rejects wrong audience/expired; `/stats` without the header → 403; with a valid token → 200 containing a day's unique count.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: owner stats page`. Open a PR against master.

## Milestone 5 — Infrastructure and runbook

### Task 12: OpenTofu

Milestone 3 delivered the collector, private web and manual editor options,
an opt-in fetcher schedule and optional CloudFront OAC. See [the deployment guide](../../deploy.md).
Certificate validation, DNS, the origin header and cache rules are manual for now.
Reconcile these resources with the final configuration below before adding analytics,
Access or automated editor runs. Preserve existing state and import owner-managed
resources before changing their ownership.

Follow the [deployment guide](../../deploy.md). Support a collector-only first apply before the web milestone, then opt in to the editor and later the public site. Keep schedules disabled by default. Test each stage independently, including that the collector needs no web ZIP, DNS, Cloudflare token or model key. The list below describes the final configuration.

**Files:**
- Create: `infra/versions.tf` (backend `s3` with `use_lockfile = true`, bucket/key from `-backend-config`), `infra/variables.tf`, `infra/dynamodb.tf`, `infra/lambda.tf`, `infra/scheduler.tf`, `infra/ssm.tf`, `infra/cloudfront.tf`, `infra/cloudflare.tf`, `infra/outputs.tf`, `infra/backend.hcl.example`

**Interfaces:**
- Variables include `cloudflare_zone_id`, `cloudflare_account_id`, `owner_email`, `sentry_dsn_python`, `fetcher_zip`, `editor_zip`, `web_zip`, `read_capacity` and `write_capacity`.
- Outputs: `cloudfront_domain`, `function_url`, `table_name`.

Resources (one line each; the implementer writes the HCL):
- DynamoDB table per Global Constraints, TTL on `ttl`, point-in-time recovery off.
- IAM role per Lambda with least privilege (table actions it needs; `ssm:GetParameter` on its params; `kms:Decrypt` via `aws/ssm`).
- All functions use `python3.13`, arm64 and `news.<function>.handler.handler`. Fetcher 256 MB / 120 s, editor 512 MB / 300 s, web 256 MB / 10 s. Retain logs for seven days.
- Reserve web 20, fetcher 1 and editor 1 only where 100 unreserved units can remain after existing and planned reservations. Otherwise document omitted caps. Concurrency limits cannot cap monthly spend.

- EventBridge Scheduler uses a role scoped to its target. Before enabling the editor schedule, implement and test a daily claim, duplicate delivery and interrupted-run recovery. Configure Scheduler and Lambda retry policies separately.
- SSM: `origin_secret` and `ip_pepper` from `random_password` (length 48); `openai_api_key` is created by hand (runbook) and only referenced by name.
- Lambda function URL for `web` with `AWS_IAM` auth; CloudFront distribution with alias `news.xyx.dev`, ACM cert in us-east-1 (DNS-validated through `cloudflare_dns_record`, not proxied), OAC of type `lambda`, both `lambda:InvokeFunctionUrl` and `lambda:InvokeFunction` for CloudFront scoped to this distribution and the latter restricted to URL invocation, cache policy `CachingDisabled` for `/*` and `CachingOptimized` for `/static/*`, origin request policy forwarding `CF-Connecting-IP`, `X-Origin-Secret`, `Cf-Access-Jwt-Assertion`, `User-Agent` and all query strings; `PriceClass_100`.
- Cloudflare: proxied CNAME `news` → CloudFront domain; `http_request_late_transform` ruleset setting `X-Origin-Secret` for host `news.xyx.dev`; `http_request_cache_settings` ruleset: bypass for `/hit` and `/stats`, eligible for everything else (respect origin headers); Zero Trust Access application for `news.xyx.dev/stats` with an allow policy for `owner_email`; Web Analytics site for `news.xyx.dev` with `auto_install = true`. Pass the Access team domain and AUD to the `web` Lambda env.

- [ ] **Step 1:** Write the files. `tofu fmt -check -recursive infra` and `tofu -chdir=infra init -backend=false && tofu -chdir=infra validate` pass.
- [ ] **Step 2:** Add a `checks` test (`infra/tests/plan.tftest.hcl` with mocked providers) asserting: table billing mode `PROVISIONED` with 10/10 defaults and a reduced-capacity override; all three functions use python3.13 on arm64 with matching handlers; no Lambda has `vpc_config`; every log group retention is 7; the editor schedule expression and timezone match Global Constraints. `tofu -chdir=infra test` → PASS.
- [ ] **Step 3: Commit** `feat(infra): opentofu for aws and cloudflare`.

### Task 13: Runbook and first deploy (owner involved)

**Files:**
- Create: `~/github/runbooks/aws-low-cost-serverless.md` (separate repo; commit there)
- Extend `docs/deploy.md` with the final infrastructure commands and runbook link.

Document commands for a $1 monthly AWS Budgets alert, account plan and credit expiry, regional Lambda quota and reservations, and shared usage across workloads. Sum provisioned table and index capacity in us-east-1 across the payer account. Review Lambda, CloudFront, Scheduler, logging and storage usage. Follow the pricing links in the design. Record the expected monthly cost after credits expire.

Bootstrap a private versioned S3 state bucket and the GitHub OIDC role with the verified immutable subject in the [deployment guide](../../deploy.md). Configure AWS_DEPLOY_ROLE_ARN and TF_STATE_BUCKET in prod. Add SENTRY_DSN_PYTHON for reporting, the owner-entered SSM SecureString for the editor and CLOUDFLARE_API_TOKEN only at the web stage.

- [x] Document staged deployment, CI inputs and GitHub trust in `docs/deploy.md`.
- [ ] **Step 1:** Complete account bootstrap commands and link the runbook.
- [ ] **Step 2: STOP.** Give the owner the commands for the steps only they can do (console access, secrets). Wait for them.
- [ ] **Step 3:** With owner approval, verify remaining allowances. Lower read/write capacity independently if needed. If either has no headroom or the plan blocks required services, document costs and resolve with the owner before deploying.
- [ ] **Step 4: Commit** `docs: deploy runbook`. Open a PR against master.

## Milestone 6 — CI/CD and go-live

### Task 14: GitHub Actions

**Files:**
- The owner creates the CI/CD workflows. Notify them as each artifact becomes available. The collector and editor build today with `scripts/build-lambdas.sh`. Add web packaging when the templates and assets exist.
- For each function export locked dependencies with `uv export --locked --no-dev --no-emit-project --extra <function>`. Install into a fresh staging directory with `uv pip install --target <stage> --python-platform aarch64-manylinux2014 --python-version 3.13 --only-binary :all: -r <requirements>`. Copy shared modules and the selected package under `news/` at ZIP root. Keep function-specific imports lazy. Include feed YAML or built web assets and templates as applicable. Verify handler paths and package data in `dist/{fetcher,editor,web}.zip`.
- Run CI on PRs and master pushes in containers on the specified runners.
  - `python` uses a Python 3.13 uv image and a DynamoDB Local service at `http://dynamodb:8000`. Set DYNAMODB_ENDPOINT, sync all extras from the lockfile, run Ruff check and format check, mypy on src and pytest. Build and inspect all three ZIPs after receiving web assets.
  - `web-assets` installs with frozen pnpm lockfile, runs `pnpm -C web build` and uploads static assets for packaging.
  - `infra`: `ghcr.io/opentofu/opentofu` container; fmt, validate, test.
  - `feeds`: `uv run scripts/check_feeds.py`, `continue-on-error: true`.
- Owner-managed release from tested master artifacts via GitHub OIDC and the protected prod environment. Review and apply the same saved OpenTofu plan. Start with manual releases.

- [ ] **Step 1:** Owner verifies workflow jobs against the deployment guide and runs actionlint.
- [ ] **Step 2:** Owner merges CI/CD through a PR.

### Task 15: Go-live check

- [ ] **Step 1:** After the milestones merge (owner merges), confirm the deploy job applied cleanly.
- [ ] **Step 2:** Invoke the fetcher once by hand (`see docs/deploy.md for the invocation command`); confirm "Just in" fills on https://news.xyx.dev.
- [ ] **Step 3:** Invoke the editor once by hand; confirm stories appear with sources in the expandable section; check the run's tokens on `/stats`.
- [ ] **Step 4:** Confirm the direct CloudFront domain and the function URL return 403; confirm `/stats` asks for Cloudflare Access login; open the site from a phone and see the unique count go up by one.
- [ ] **Step 5:** After a week, check AWS Billing → Free Tier usage and report any service above 0 cost.
