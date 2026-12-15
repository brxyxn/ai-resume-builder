from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx

from news.store.articles import Article, FeedState, Store

from .article import Matcher, clean_snippet, link_hash, normalize_link
from .feeds import USER_AGENT, Feed, parse, published


@dataclass
class Summary:
    feeds: int
    new: int = 0
    failed: int = 0
    not_modified: int = 0


def timestamp(value: datetime) -> str:
    return value.astimezone(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def fetch(client: httpx.Client, state: FeedState):
    headers = {"User-Agent": USER_AGENT}
    if state.etag:
        headers["If-None-Match"] = state.etag
    if state.last_modified:
        headers["If-Modified-Since"] = state.last_modified
    response = client.get(state.url, headers=headers, timeout=15, follow_redirects=True)
    if response.status_code == 304:
        return response, None
    response.raise_for_status()
    return response, parse(response.content)


def run(
    client: httpx.Client, store: Store, feeds: list[Feed], now: datetime
) -> Summary:
    states = store.feed_states()
    summary = Summary(len(feeds))
    matcher = Matcher(feeds)
    seen: set[str] = set()
    stamp = timestamp(now)
    with ThreadPoolExecutor(max_workers=8) as pool:
        jobs = []
        for feed in feeds:
            state = states.get(feed.url, FeedState(feed.url, feed.source))
            jobs.append((state, pool.submit(fetch, client, state)))
        for state, job in jobs:
            try:
                response, entries = job.result()
                if entries is None:
                    summary.not_modified += 1
                else:
                    for entry in entries:
                        link = entry.get("link", "")
                        source = matcher.source_for(link)
                        date = published(entry) or now
                        title = entry.get("title", "").strip()
                        if not source or not title or date < now - timedelta(days=7):
                            continue
                        digest = link_hash(normalize_link(link))
                        if digest in seen:
                            continue
                        article = Article(
                            digest,
                            source.source,
                            source.category,
                            title,
                            link,
                            clean_snippet(entry.get("summary", ""), 300),
                            timestamp(date),
                            stamp,
                        )
                        summary.new += int(store.put_article_if_new(article))
                        seen.add(digest)
                    state.items_seen = len(entries)
                    state.etag = response.headers.get("etag", "")
                    state.last_modified = response.headers.get("last-modified", "")
                state.last_ok = stamp
                state.last_error = ""
            except Exception as exc:  # noqa: BLE001 - isolate failures to this feed
                state.last_error = type(exc).__name__
                if isinstance(exc, httpx.HTTPStatusError):
                    state.last_error += f" {exc.response.status_code}"
                state.last_error_at = stamp
                summary.failed += 1
            store.put_feed_state(state)
    return summary
