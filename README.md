# simplifAId news

The Python collector reads curated RSS and Atom feeds, records feed health and
stores new articles in DynamoDB for the daily editor. See the [data model](docs/data-model.md)
and [implementation plan](docs/superpowers/plans/2026-12-14-news-board.md).

## Local development

Use Python 3.13, uv and Docker. Run from the repository root.

```sh
uv sync --locked --all-extras
make lint
eval "$(scripts/dynamo-local.sh)"
make test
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
is every 30 minutes. Deployment and scheduling are separate work.
