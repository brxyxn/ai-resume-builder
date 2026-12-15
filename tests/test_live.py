"""Optional end-to-end check against the public feeds and a disposable local table."""

import os
from datetime import UTC, datetime

import httpx
import pytest

from news.fetcher.feeds import load
from news.fetcher.run import run
from news.store.articles import Store


@pytest.mark.skipif(os.getenv("CHECK_LIVE_FEEDS") != "1", reason="live network opt-in")
def test_live_fetch(table):
    store = Store(table)
    feeds = load()
    with httpx.Client() as client:
        summary = run(client, store, feeds, datetime.now(UTC))
    states = store.feed_states()
    articles = store.pending()
    print(summary, sorted({a.source for a in articles}))
    assert len(states) == len(feeds)
    assert summary.new == len(articles) > 0
    assert not {s.source: s.last_error for s in states.values() if s.last_error}
