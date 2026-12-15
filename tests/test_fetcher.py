from datetime import UTC, datetime, timedelta

import httpx

from news.fetcher.feeds import Feed
from news.fetcher.run import run
from news.store.articles import Store

NOW = datetime(2026, 12, 14, tzinfo=UTC)
FEEDS = [
    Feed(x, "AI lab", f"https://{x}.example.org/rss")
    for x in ("good", "html", "missing", "timeout")
]
RSS = """<rss version="2.0"><channel>
<item><title>Good</title><link>https://good.example.org/item</link></item>
<item><title>Repeat</title><link>https://good.example.org/item?x</link></item>
<item><title>Bad</title><link>javascript:alert(1)</link></item>
<item><title>Foreign</title><link>https://other.com/</link></item>
<item><title>Old</title><link>https://good.example.org/old</link><pubDate>Sun, 06 Dec 2026 00:00:00 GMT</pubDate></item>
</channel></rss>"""


def respond(req):
    match req.url.host.split(".")[0]:
        case "html":
            return httpx.Response(200, text="<html>error</html>")
        case "missing":
            return httpx.Response(404)
        case "timeout":
            raise httpx.ReadTimeout("timeout")
    if "if-none-match" in req.headers:
        assert req.headers["if-modified-since"] == "yesterday"
        return httpx.Response(304)
    return httpx.Response(
        200, text=RSS, headers={"ETag": "v1", "Last-Modified": "yesterday"}
    )


class Memory:
    def __init__(self):
        self.states = {}
        self.articles = {}

    def feed_states(self):
        return self.states

    def put_feed_state(self, state):
        self.states[state.url] = state

    def put_article_if_new(self, a):
        if a.hash in self.articles:
            return False
        self.articles[a.hash] = a
        return True


def exercise(store):
    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        result = run(client, store, FEEDS, NOW)
        assert (result.new, result.failed, result.feeds) == (1, 3, 4)
        states = store.feed_states()
        for f in FEEDS[1:]:
            assert states[f.url].last_error
        assert run(client, store, FEEDS[:1], NOW + timedelta(hours=1)).not_modified == 1
    with httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(500))
    ) as client:
        assert run(client, store, FEEDS[:1], NOW + timedelta(hours=2)).failed == 1
    assert store.feed_states()[FEEDS[0].url].last_ok == "2026-12-14T01:00:00Z"


def test_run():
    store = Memory()
    exercise(store)
    assert next(iter(store.articles.values())).published == "2026-12-14T00:00:00Z"


def test_integration(table):
    store = Store(table)
    exercise(store)
    assert [a.title for a in store.pending()] == ["Good"]


def test_handler(monkeypatch, table):
    from unittest.mock import Mock

    from news.fetcher import handler

    client = httpx.Client(transport=httpx.MockTransport(respond))
    db = Mock()
    db.Table.return_value = table
    monkeypatch.setenv("TABLE_NAME", table.name)
    monkeypatch.setattr(handler.boto3, "resource", lambda name: db)
    monkeypatch.setattr(handler.httpx, "Client", lambda: client)
    monkeypatch.setattr(handler, "load", lambda: FEEDS[:1])
    assert handler.handler({}, None)["new"] == 1
