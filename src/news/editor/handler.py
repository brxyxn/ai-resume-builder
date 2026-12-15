import os
from dataclasses import asdict
from datetime import UTC, datetime
from functools import cache

import boto3
import sentry_sdk
from openai import OpenAI

from news.store.editor import Store

from .llm import call_model
from .run import run

sentry_sdk.init(dsn=os.getenv("SENTRY_DSN"))


@cache
def client() -> OpenAI:
    parameter = boto3.client("ssm").get_parameter(
        Name="/simplifaid/openai_api_key", WithDecryption=True
    )
    return OpenAI(api_key=parameter["Parameter"]["Value"], max_retries=0, timeout=110)


def handler(event, context) -> dict:
    try:
        table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
        record = run(
            datetime.now(UTC),
            Store(table),
            lambda system, user: call_model(client(), system, user),
        )
        if record.status == "failed":
            sentry_sdk.capture_message(
                f"Daily editor failed: {record.error}", level="error"
            )
        return asdict(record)
    except Exception as exc:
        sentry_sdk.capture_exception(exc)
        raise
    finally:
        sentry_sdk.flush(timeout=2)
