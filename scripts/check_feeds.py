from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx

from news.fetcher.feeds import USER_AGENT, Feed, load, parse, published


@dataclass
class Result:
    url: str
    ok: bool
    status: int | None
    items: int
    newest: datetime | None
    error: str | None


def check(feed: Feed, client: httpx.Client) -> Result:
    status = None
    try:
        response = client.get(feed.url)
        status = response.status_code
        response.raise_for_status()
        entries = parse(response.content)
        newest = max((d for entry in entries if (d := published(entry))), default=None)
        return Result(feed.url, True, status, len(entries), newest, None)
    except (ValueError, httpx.HTTPError) as exc:
        return Result(feed.url, False, status, 0, None, str(exc))


def main() -> int:
    failed = False
    with (
        httpx.Client(
            follow_redirects=True, headers={"User-Agent": USER_AGENT}, timeout=15
        ) as client,
        ThreadPoolExecutor(8) as pool,
    ):
        for r in pool.map(lambda f: check(f, client), load()):
            stale = r.newest and r.newest < datetime.now(UTC) - timedelta(days=30)
            print(
                r.status,
                r.url,
                r.items,
                r.newest,
                r.error or ("STALE" if stale else ""),
            )
            failed |= not r.ok
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
