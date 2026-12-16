import logging
import os
from functools import cache

import boto3
import sentry_sdk
from mangum import Mangum

from news.store.stories import Store

from .app import create_app

logging.getLogger("mangum.http").setLevel(logging.ERROR)

# Send only a fixed failure message. Request events and exceptions may contain headers.
if os.getenv("SENTRY_DSN"):
    sentry_sdk.init(dsn=os.environ["SENTRY_DSN"], default_integrations=False)


@cache
def adapter():
    param = boto3.client("ssm").get_parameter(
        Name=os.environ["ORIGIN_SECRET_PARAM"], WithDecryption=True
    )
    table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])
    return Mangum(create_app(Store(table), param["Parameter"]["Value"]), lifespan="off")


def handler(event, context):
    try:
        result = adapter()(event, context)
        if result["statusCode"] >= 500:
            sentry_sdk.capture_message("Board request failed", level="error")
        return result
    except Exception:
        sentry_sdk.capture_message("Board invocation failed", level="error")
        raise
    finally:
        if os.getenv("SENTRY_DSN"):
            sentry_sdk.flush(timeout=1)
