import pytest

from news.fetcher.feeds import Feed, load, validate


def test_load():
    assert len(load()) >= 15


@pytest.mark.parametrize(
    "source,category,url",
    [
        ("", "AI lab", "https://a.com"),
        ("a", "bogus", "https://a.com"),
        ("a", "AI lab", "http://a.com"),
    ],
)
def test_validation(source, category, url):
    with pytest.raises(ValueError):
        validate([Feed(source, category, url)])


def test_duplicate():
    with pytest.raises(ValueError):
        validate(load() * 2)
