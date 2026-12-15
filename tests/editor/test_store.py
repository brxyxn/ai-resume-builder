from news.store.articles import Article
from news.store.editor import NewStory, Store, StoryRef, source


def article(i):
    stamp = f"2026-12-14T00:{i // 60:02}:{i % 60:02}Z"
    return Article(
        str(i),
        "Lab",
        "AI lab",
        f"Title {i}",
        f"https://example.org/{i}",
        "first\nsecond",
        stamp,
        stamp,
    )


def story(i):
    a = article(i)
    return NewStory(
        str(i),
        f"2026-12-{i:02}",
        1,
        "News",
        "Summary",
        "Why",
        "Models",
        a.first_seen,
        [source(a)],
    )


def test_pending_newest_first(table):
    store = Store(table)
    for i in (1, 2):
        store.put_article_if_new(article(i))
    assert store.pending() == [article(2), article(1)]


def test_write_results_new_story(table):
    store = Store(table)
    store.put_article_if_new(article(1))
    s = story(1)
    store.write_results(s.day, [s], {}, [article(1)])
    assert not store.pending()
    pointer = table.get_item(Key={"pk": "STORY#1", "sk": "S"})["Item"]
    assert pointer["story_sk"] == "STORY#001#1"
    assert table.get_item(Key={"pk": "DAYS", "sk": s.day})["Item"]["stories"] == 1


def test_write_results_attach_appends_sources_and_keeps_text(table):
    store = Store(table)
    s = story(1)
    store.write_results(s.day, [s], {}, [])
    store.write_results("2026-12-02", [], {"1": [article(2)]}, [])
    row = table.get_item(Key={"pk": "DAY#" + s.day, "sk": "STORY#001#1"})["Item"]
    assert row["sources"] == s.sources + [source(article(2))]
    assert row["summary"] == s.summary
    assert store.latest_day_stories() == [StoryRef("1", s.day, s.headline)]


def test_latest_day_stories_uses_newest_day(table):
    store = Store(table)
    assert store.latest_day_stories() == []
    for i in (1, 2):
        s = story(i)
        store.write_results(s.day, [s], {}, [])
    assert store.latest_day_stories() == [StoryRef("2", s.day, s.headline)]
