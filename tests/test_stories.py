from news.store.editor import NewStory
from news.store.editor import Store as Editor
from news.store.stories import Store


def test_day_pages_and_pointers(table):
    db = Store(table)
    for day, rank, key in [
        ("2026-12-01", 1, "first"),
        ("2026-12-02", 2, "third"),
        ("2026-12-02", 1, "second"),
    ]:
        story = NewStory(
            key, day, rank, "Title", "Summary", "Why", "Models", day + "T12:00:00Z", []
        )
        Editor(table).write_results(day, [story], {}, [])
    assert db.list_days(None, 1) == ["2026-12-02"]
    assert db.list_days("2026-12-02", 3) == ["2026-12-01"]
    assert [s.id for s in db.stories_for_day("2026-12-02")] == ["second", "third"]
    assert db.get_story("second") == story
    assert db.get_story("missing") is None
