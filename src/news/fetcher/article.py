from hashlib import sha256
from html.parser import HTMLParser
from urllib.parse import urlsplit

from .feeds import Feed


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


def normalize_link(link: str) -> str:
    url = urlsplit(link)
    return url.netloc.lower().removeprefix("www.") + url.path.lower().rstrip("/")


def link_hash(normalized: str) -> str:
    return sha256(normalized.encode()).hexdigest()[:32]


def host(link: str) -> str:
    name = urlsplit(link).hostname or ""
    for prefix in ("www.", "feeds.", "rss."):
        name = name.removeprefix(prefix)
    return name


class Matcher:
    def __init__(self, feeds: list[Feed]):
        self.hosts: dict[str, Feed] = {}
        for feed in feeds:
            for domain in [host(feed.url), *feed.aliases]:
                self.hosts.setdefault(domain.lower(), feed)

    def source_for(self, link: str) -> Feed | None:
        if not is_web_link(link):
            return None
        name = host(link)
        while name:
            if name in self.hosts:
                return self.hosts[name]
            name = name.partition(".")[2]
        return None


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        self.parts.append(data)


def clean_snippet(text: str, limit: int) -> str:
    parser = Text()
    parser.feed(text)
    parser.close()
    return " ".join(" ".join(parser.parts).split())[:limit]
