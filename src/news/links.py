from urllib.parse import urlsplit


def is_web_link(link: str) -> bool:
    try:
        url = urlsplit(link)
        return (
            url.scheme in ("http", "https")
            and bool(url.hostname)
            and url.username is None
            and "\\" not in link
            and not any(c.isspace() or ord(c) < 32 for c in link)
        )
    except ValueError:
        return False
