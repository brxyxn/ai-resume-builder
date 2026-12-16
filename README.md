# simplifAId news

The Python collector reads curated RSS and Atom feeds, records feed health and
stores new articles in DynamoDB for the daily editor. See the [data model](docs/data-model.md)
and [implementation plan](docs/superpowers/plans/2026-12-14-news-board.md).

## Local development

Use Python 3.13, uv, Docker, Node 24+ and pnpm 12. Run from the repository root.

```sh
uv sync --locked --all-extras
pnpm -C web install --frozen-lockfile
make lint
eval "$(scripts/dynamo-local.sh)"
make test
# Optional browser demo on http://127.0.0.1:8080 (Ctrl+C when finished)
uv run --locked --all-extras python scripts/preview.py
# Optional network checks
uv run --all-extras scripts/check_feeds.py
CHECK_LIVE_FEEDS=1 uv run --all-extras pytest -s tests/test_live.py
make dynamo-down
unset DYNAMODB_ENDPOINT
```

The test fixture creates and deletes a table per test with dummy credentials.
Without DYNAMODB_ENDPOINT the database tests skip. The live test downloads
public feeds and stores articles only in the test table. The feed checker
reports stale entries after 30 days and exits nonzero for unreadable feeds.

## Collector

Edit [feeds.yaml](src/news/fetcher/feeds.yaml) to change sources. Add aliases
as bare hostnames if the feed and its articles use different domains.
The Lambda entry point is `news.fetcher.handler.handler`. It expects TABLE_NAME
and optionally SENTRY_DSN. Configure DynamoDB TTL on `ttl`. The intended schedule
is every 30 minutes. The schedule is opt-in in OpenTofu.

## Daily editor

The planned schedule is 06:00 America/Guatemala. The entry point
`news.editor.handler.handler` reads TABLE_NAME and optional SENTRY_DSN.
It retrieves the OpenAI key from the SSM SecureString
`/simplifaid/openai_api_key` only when there are pending articles.
The editor requests structured output from `gpt-6-luna`. Confirm model
access in the deployment account before scheduling it.

The editor sends up to 250 newest articles, retries once on request or
validation failure and keeps the pending queue intact if both attempts fail.
After success it removes the original snapshot, including skipped articles
and overflow. New arrivals wait for the next run. Stories retain their source
details after the article TTL expires. Each publication updates the story,
pointer and day count together. The full run spans multiple writes, so check
for partial publications before replaying a failed database write.

With DynamoDB Local running and DYNAMODB_ENDPOINT set as above:

```sh
uv run --all-extras pytest tests/editor
sh scripts/build-lambdas.sh editor
```

Tests simulate the model and require no API key. The build produces
`dist/editor.zip` for Python 3.13 on Linux ARM64. Use the same script
with `fetcher` to package the collector.

## Web board

The FastAPI application renders the latest articles, three briefing days per
page and shareable stories from DynamoDB. Build assets with `make assets`
before running pytest directly. Use `sh scripts/build-lambdas.sh web` to
compile assets and package the web Lambda. The production handler requires
TABLE_NAME and ORIGIN_SECRET_PARAM. It rejects requests without the matching
origin header, including asset requests.

Follow the [AWS deployment guide](docs/deploy.md) for the collector,
private AWS preview, optional editor, public site and CI/CD handoff.

## Continuous integration

[CI](.github/workflows/ci.yml) checks pull requests and pushes to master on
GitHub-hosted Ubuntu. A successful master run publishes all three Lambda
ZIPs and their checksums for seven days. Follow the
[artifact handoff](docs/deploy.md#7-your-cicd-handoff) for a manual release.
CI does not deploy to AWS.
