import logging
import os
from dataclasses import asdict
from datetime import UTC, datetime

import boto3
import httpx
import sentry_sdk

from news.store.articles import Store

from .feeds import load
from .run import run

log = logging.getLogger(__name__)
log.setLevel(logging.INFO)
sentry_sdk.init(dsn=os.getenv("SENTRY_DSN"))


def handler(event, context):
    try:
        table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
        with httpx.Client() as client:
            counts = asdict(run(client, Store(table), load(), datetime.now(UTC)))
        log.info("Feed run %s", counts)
        if counts["failed"]:
            sentry_sdk.capture_message(
                f"{counts['failed']} feeds failed", level="warning"
            )
        return counts
    except Exception as exc:
        sentry_sdk.capture_exception(exc)
        raise
    finally:
        sentry_sdk.flush(timeout=2)
