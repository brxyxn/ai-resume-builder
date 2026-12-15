import httpx
from check_feeds import Feed, check


def result(body):
    with httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, text=body))
    ) as client:
        return check(Feed("Example", "AI desk", "https://example.com"), client)


def test_check_marks_html_as_not_ok():
    assert not result("<html>Oops</html>").ok


def test_check_counts_items():
    assert (
        result(
            '<rss version="2.0"><channel><item><title>Hello</title></item></channel></rss>'
        ).items
        == 1
    )
