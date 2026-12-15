import hashlib

import pytest

from news.fetcher.article import (
    Matcher,
    clean_snippet,
    is_web_link,
    link_hash,
    normalize_link,
)
from news.fetcher.feeds import Feed


def test_link():
    key = normalize_link("https://www.Example.com/a/b/?utm=1#x")
    assert key == "example.com/a/b"
    assert link_hash(key) == hashlib.sha256(key.encode()).hexdigest()[:32]
    f = Feed("BBC", "AI desk", "https://feeds.bbc.com", ["bbc.co.uk"])
    m = Matcher([f])
    assert m.source_for("https://news.bbc.co.uk/x") == f
    assert m.source_for("https://notbbc.co.uk/x") is None


def test_clean():
    assert clean_snippet("<p>Hi&nbsp;&amp; <b>bye</b></p>", 300) == "Hi & bye"
    assert len(clean_snippet("✨" * 500, 300)) == 300


@pytest.mark.parametrize(
    "link",
    [
        "javascript:alert(1)",
        "http:///x",
        "https://[",
        "https://bad host",
        "https://fake@real.com",
    ],
)
def test_invalid(link):
    assert not is_web_link(link)
