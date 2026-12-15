| Item | pk | sk | Attributes |
|---|---|---|---|
| Article marker (dedupe) | `ART#<hash>` | `A` | `ttl` |
| Pending article | `PENDING` | `<first_seen RFC3339 UTC>#<hash>` | `hash, source, category, title, link, snippet, published, first_seen, ttl` |
| Story | `DAY#<YYYY-MM-DD>` | `STORY#<rank 3 digits>#<id>` | `id, day, rank, headline, summary, why, topic, created, sources` (list of maps `outlet,title,link`) |
| Story pointer | `STORY#<id>` | `S` | `day, story_sk` |
| Day index | `DAYS` | `<YYYY-MM-DD>` | `stories` (N) |
| Feed state | `FEEDS` | `<feed url>` | `source, etag, last_modified, last_ok, last_error, last_error_at, items_seen` |
| Daily salt | `SALT` | `<YYYY-MM-DD>` | `salt` (B, 32 bytes), `ttl` (+2 days) |
| Visit marker | `VISIT#<YYYY-MM-DD>` | `<visitor hash>` | `ttl` (+2 days) |
| Day counters | `STATS` | `<YYYY-MM-DD>` | `uniques` (N), `pageviews` (N) |
| Path counters | `STATS#<YYYY-MM-DD>` | `PATH#<path>` | `views` (N) |
| Editor run | `RUNS` | `<RFC3339 UTC>` | `status, articles, stories, attached, skipped, input_tokens, output_tokens, error` |

`<hash>` = first 32 hex chars of SHA-256 of the normalised link. Story `<id>` = 8 lowercase Crockford base32 chars, random. Day strings are Guatemala dates.
