import asyncio
from datetime import UTC, datetime
from unittest.mock import Mock

from fastapi.testclient import TestClient
from mangum import Mangum

from news.store.editor import NewStory
from news.web.app import create_app

SECRET = {"X-Origin-Secret": "local"}


def setup():
    db = Mock()
    db.list_days.return_value = []
    db.pending.return_value = []
    db.get_story.return_value = None
    app = create_app(db, "local", lambda: datetime(2026, 12, 15, 5, tzinfo=UTC))
    return db, TestClient(app, headers=SECRET)


def test_empty_and_missing():
    _, c = setup()
    home = c.get("/")
    assert "No stories yet" in home.text and "December 14, 2026" in home.text
    assert "s-maxage=300" in home.headers["cache-control"]
    assert c.get("/story/missing").status_code == 404
    assert c.get("/docs").status_code == 404
    assert c.get("/days?before=bad").status_code == 422


def test_origin_everywhere():
    db, c = setup()
    c.headers.clear()
    for path in ("/", "/days", "/story/abc", "/static/test", "/unknown"):
        for headers in ({}, {"X-Origin-Secret": "bad"}):
            response = c.get(path, headers=headers)
            assert (
                response.status_code == 403
                and response.headers["cache-control"] == "no-store"
            )
    assert not db.mock_calls


def test_render_and_pagination():
    db, c = setup()
    story = NewStory(
        "xyz",
        "2026-12-09",
        1,
        "<script>alert(1)</script>",
        "Hello",
        "Reason",
        "Models",
        "2026-12-09T12:00:00Z",
        [{"link": "javascript:x", "title": "unsafe", "outlet": "Lab"}] * 3,
    )
    db.get_story.return_value = story
    db.list_days.return_value = [story.day]
    db.stories_for_day.return_value = [story]
    db.pending.return_value = [
        Mock(
            link="https://example.org",
            source="Lab",
            title="Example",
            first_seen=story.created,
        )
    ]
    html = c.get("/").text
    assert "Just in" in html and "Example" in html and "Sources (3)" in html
    assert (
        "<details>" in html and "&lt;script&gt;" in html and "javascript:" not in html
    )
    detail = c.get("/story/xyz").text
    assert (
        "<details open>" in detail
        and "unsafe" in detail
        and "javascript:" not in detail
    )
    fragment = c.get("/days?before=2026-12-10")
    assert "Hello" in fragment.text and "<html" not in fragment.text
    db.list_days.assert_called_with("2026-12-10", 4)


def test_lambda_and_static():
    _, c = setup()
    event = {
        "version": "2.0",
        "headers": SECRET,
        "requestContext": {
            "http": {"method": "GET", "path": "/", "sourceIp": "127.0.0.1"}
        },
    }
    with asyncio.Runner() as runner:
        runner.get_loop()
        response = Mangum(c.app, lifespan="off")(event, None)
    assert response["statusCode"] == 200
    url = response["body"].split('href="/static/')[1].split('"')[0]
    assert "immutable" in c.get("/static/" + url).headers["cache-control"]


def test_deployed_handler(monkeypatch):
    from news.web import handler

    table = Mock()
    table.query.return_value = {"Items": []}
    ssm = Mock()
    ssm.get_parameter.return_value = {"Parameter": {"Value": "local"}}
    db = Mock()
    db.Table.return_value = table
    monkeypatch.setattr(handler.boto3, "client", lambda name: ssm)
    monkeypatch.setattr(handler.boto3, "resource", lambda name: db)
    monkeypatch.setenv("ORIGIN_SECRET_PARAM", "/simplifaid/origin_secret")
    monkeypatch.setenv("TABLE_NAME", "simplifaid")
    event = {
        "version": "2.0",
        "requestContext": {
            "http": {"method": "GET", "path": "/", "sourceIp": "127.0.0.1"}
        },
    }
    handler.adapter.cache_clear()
    try:
        with asyncio.Runner() as runner:
            runner.get_loop()
            assert handler.handler(event, None)["statusCode"] == 403
            assert not table.query.called
            assert (
                handler.handler({**event, "headers": SECRET}, None)["statusCode"] == 200
            )
        ssm.get_parameter.assert_called_once_with(
            Name="/simplifaid/origin_secret", WithDecryption=True
        )
    finally:
        handler.adapter.cache_clear()
