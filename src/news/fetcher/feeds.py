import io
from dataclasses import dataclass, field
from datetime import UTC, datetime
from importlib.resources import files
from urllib.parse import urlsplit

import feedparser
import yaml

USER_AGENT = "simplifAId-news/1.0 (+https://news.xyx.dev)"


@dataclass
class Feed:
    source: str
    category: str
    url: str
    aliases: list[str] = field(default_factory=list)


def validate(feeds: list[Feed]) -> None:
    seen: set[str] = set()
    for f in feeds:
        u = urlsplit(f.url)
        if (
            not f.source.strip()
            or f.category not in {"AI lab", "AI desk", "Explainer"}
            or u.scheme != "https"
            or not u.hostname
            or f.url in seen
        ):
            raise ValueError(f"Invalid or duplicate feed: {f}")
        seen.add(f.url)


def load() -> list[Feed]:
    rows = yaml.safe_load(
        files("news.fetcher").joinpath("feeds.yaml").read_text(encoding="utf8")
    )
    feeds = [Feed(**r) for r in rows]
    validate(feeds)
    return feeds


def parse(content: bytes):
    parsed = feedparser.parse(io.BytesIO(content))
    if not parsed.version or not parsed.entries:
        raise ValueError("Empty or invalid feed")
    return parsed.entries


def published(entry) -> datetime | None:
    date = entry.get("published_parsed") or entry.get("updated_parsed")
    return (
        datetime(date[0], date[1], date[2], date[3], date[4], date[5], tzinfo=UTC)
        if date
        else None
    )
