from news.store.articles import Article, Store


def test_storage(table):
    store = Store(table)
    a = Article(
        "a",
        "news",
        "AI desk",
        "Hi",
        "https://example.org",
        "hello",
        "2026-12-01T00:00:00Z",
        "2026-12-01T00:00:00Z",
    )
    assert store.put_article_if_new(a)
    assert not store.put_article_if_new(a)
    assert store.pending() == [a]
    items = table.scan()["Items"]
    assert len(items) == 2
    assert {int(x["ttl"]) for x in items} == {1798675200}


def test_pending_order_and_limit(table):
    store = Store(table)
    for index in range(3):
        stamp = f"2026-12-0{index + 1}T00:00:00Z"
        a = Article(
            str(index),
            "news",
            "AI desk",
            "Title",
            "https://example.org",
            "",
            stamp,
            stamp,
        )
        assert store.put_article_if_new(a)
    assert [a.hash for a in store.pending(2)] == ["2", "1"]
    assert store.pending(0) == []
