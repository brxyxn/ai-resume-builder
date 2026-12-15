from datetime import UTC, datetime
from unittest.mock import Mock

from news.editor.run import run
from news.store.editor import Store

from .test_result import valid
from .test_store import article

NOW = datetime(2026, 12, 15, 5, 30, tzinfo=UTC)


def success():
    payload = valid()
    payload["stories"][0]["articles"] = [1]
    payload["attach"] = []
    payload["skipped"] = []
    return payload, 10, 5


def test_no_pending_no_call(table):
    model = Mock()
    record = run(NOW, Store(table), model)
    model.assert_not_called()
    assert record.status == "empty"


def test_one_call_on_success(table):
    store = Store(table)
    store.put_article_if_new(article(1))

    def reply(*args):
        store.put_article_if_new(article(2))
        return success()

    model = Mock(side_effect=reply)
    record = run(NOW, store, model)
    assert model.call_count == 1
    assert record.status == "ok" and record.stories == 1
    assert store.pending() == [article(2)]
    assert store.latest_day_stories()[0].day == "2026-12-14"


def test_retry_once_then_succeed(table):
    store = Store(table)
    store.put_article_if_new(article(1))
    model = Mock(side_effect=[({}, 2, 3), success()])
    record = run(NOW, store, model)
    assert record.status == "ok" and model.call_count == 2
    assert (record.input_tokens, record.output_tokens) == (12, 8)
    assert not store.pending()


def test_two_failures_leave_pending(table):
    store = Store(table)
    store.put_article_if_new(article(1))
    model = Mock(side_effect=[TimeoutError("secret"), ValueError("secret")])
    record = run(NOW, store, model)
    assert record.status == "failed" and model.call_count == 2
    assert store.pending() == [article(1)]
    row = table.get_item(Key={"pk": "RUNS", "sk": record.at})["Item"]
    assert row["status"] == "failed" and "secret" not in row["error"]


def test_cap_250(table):
    store = Store(table)
    for i in range(300):
        store.put_article_if_new(article(i))
    model = Mock(return_value=success())
    record = run(NOW, store, model)
    text = model.call_args.args[1]
    assert "[1] Lab | Title 299 |" in text and "[250] Lab | Title 50 |" in text
    assert "[251]" not in text and not store.pending()
    assert record.skipped == 299
