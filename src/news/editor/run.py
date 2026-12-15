from collections.abc import Callable
from datetime import UTC, datetime

from news.clock import day
from news.store.editor import NewStory, RunRecord, Store, source

from .ids import new_story_id
from .prompt import SYSTEM_PROMPT, build_user_message
from .result import validate_result

MAX_ARTICLES = 250


def run(
    now: datetime, store: Store, model: Callable[[str, str], tuple[dict, int, int]]
) -> RunRecord:
    today = day(now)
    stamp = now.astimezone(UTC).isoformat().replace("+00:00", "Z")
    pending = store.pending()
    record = RunRecord(stamp, "empty", len(pending))
    if not pending:
        store.record_run(record)
        return record

    batch = pending[:MAX_ARTICLES]
    prior = store.latest_day_stories()
    prompt = build_user_message(today, batch, prior)
    ids = {s.id for s in prior}
    for attempt in range(2):
        try:
            raw, inputs, outputs = model(SYSTEM_PROMPT, prompt)
            record.input_tokens += inputs
            record.output_tokens += outputs
            result = validate_result(raw, len(batch), ids)
            break
        except Exception as exc:  # noqa: BLE001 - model transport or invalid response
            if attempt == 1:
                record.status = "failed"
                record.error = type(exc).__name__
                store.record_run(record)
                return record
    new = [
        NewStory(
            new_story_id(),
            today,
            rank,
            s.headline,
            s.summary,
            s.why,
            s.topic,
            stamp,
            [source(batch[i - 1]) for i in s.articles],
        )
        for rank, s in enumerate(result.stories, 1)
    ]
    attach = {
        key: [batch[i - 1] for i in numbers] for key, numbers in result.attach.items()
    }
    store.write_results(today, new, attach, pending)
    record.status = "ok"
    record.stories = len(new)
    record.attached = sum(map(len, attach.values()))
    record.skipped = len(result.skipped) + len(pending) - len(batch)
    store.record_run(record)
    return record
