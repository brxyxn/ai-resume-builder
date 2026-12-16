"""Serve a temporary local demo or inspect a private AWS Lambda on loopback."""

import argparse
import base64
import json
import os
import uuid
from datetime import UTC, datetime, timedelta
from urllib.parse import urlsplit

import boto3
import uvicorn
from botocore.config import Config
from fastapi import FastAPI, Request, Response

from news.store.articles import Article
from news.store.editor import Store as Editor
from news.store.stories import NewStory, Store
from news.web.app import ZONE, create_app


def seed(table):
    store = Editor(table)
    now = datetime.now(UTC)
    headlines = [
        (
            "Models",
            "OpenAI launches a smaller, cheaper version of GPT-4o",
            "OpenAI’s GPT-4o mini can read text and images. It costs developers less to run than GPT-3.5 Turbo.",
            "Lower costs could make photo explanations available in more free apps.",
            "OpenAI",
            "https://openai.com/index/gpt-4o-mini-advancing-cost-efficient-intelligence/",
        ),
        (
            "Tools & Products",
            "NotebookLM turns your notes into a podcast",
            "Two AI hosts talk through the documents you upload. They explain key ideas and connect details across documents.",
            "You can review a reading list during your commute.",
            "Google",
            "https://blog.google/technology/ai/notebooklm-audio-overviews/",
        ),
        (
            "Research",
            "AlphaFold 3 predicts how molecules fit together",
            "Researchers use the model to predict how proteins interact with DNA. Earlier versions focused on proteins alone.",
            "Researchers can narrow down which medicines to test.",
            "Nature",
            "https://www.nature.com/articles/s41586-024-07487-w",
        ),
        (
            "Hardware",
            "Apple brings its M4 chip to the iPad Pro",
            "Apple introduced a new chip for the iPad Pro. It accelerates some video editing tasks.",
            "It can save time when editing on a tablet.",
            "Apple",
            "https://www.apple.com/newsroom/2024/05/apple-introduces-m4-chip/",
        ),
    ]
    for i, (topic, title, summary, why, outlet, url) in enumerate(headlines):
        day = (now.astimezone(ZONE).date() - timedelta(days=i)).isoformat()
        source = {"title": title, "outlet": outlet, "link": url}
        story = NewStory(
            f"sample0{i}",
            day,
            1,
            title,
            summary,
            why,
            topic,
            day + "T12:00:00Z",
            [source],
        )
        store.write_results(day, [story], {}, [])
        stamp = (now - timedelta(minutes=12 + i * 23)).isoformat()
        store.put_article_if_new(
            Article(str(i), outlet, "AI lab", title, url, summary, stamp, stamp)
        )


def local():
    endpoint = os.environ["DYNAMODB_ENDPOINT"]
    if urlsplit(endpoint).hostname not in ("127.0.0.1", "localhost"):
        raise ValueError("Local demo requires DynamoDB Local on loopback")
    db = boto3.resource(
        "dynamodb",
        endpoint_url=endpoint,
        region_name="us-east-1",
        aws_access_key_id="local",
        aws_secret_access_key="local",
    )
    table = db.create_table(
        TableName="demo" + uuid.uuid4().hex,
        KeySchema=[
            {"AttributeName": "pk", "KeyType": "HASH"},
            {"AttributeName": "sk", "KeyType": "RANGE"},
        ],
        AttributeDefinitions=[
            {"AttributeName": k, "AttributeType": "S"} for k in ("pk", "sk")
        ],
        ProvisionedThroughput={"ReadCapacityUnits": 10, "WriteCapacityUnits": 10},
    )
    try:
        table.wait_until_exists()
        seed(table)
        app = create_app(Store(table), "demo")

        @app.middleware("http")
        async def inject(request, call_next):
            request.scope["headers"].append((b"x-origin-secret", b"demo"))
            return await call_next(request)

        uvicorn.run(app, host="127.0.0.1", port=8080, access_log=False)
    finally:
        table.delete()


def remote():
    app = FastAPI(docs_url=None, openapi_url=None, redoc_url=None)
    client = boto3.client(
        "lambda",
        region_name="us-east-1",
        config=Config(retries={"total_max_attempts": 1}),
    )
    secret = boto3.client("ssm", region_name="us-east-1").get_parameter(
        Name="/simplifaid/origin_secret", WithDecryption=True
    )["Parameter"]["Value"]

    @app.get("/{path:path}")
    def view(path: str, request: Request):
        if (
            request.headers.get("host") != "127.0.0.1:8080"
            or request.headers.get("sec-fetch-site") == "cross-site"
        ):
            return Response(status_code=403)
        event = {
            "version": "2.0",
            "headers": {"x-origin-secret": secret},
            "rawQueryString": request.url.query,
            "requestContext": {
                "http": {"method": "GET", "path": "/" + path, "sourceIp": "127.0.0.1"}
            },
        }
        response = client.invoke(
            FunctionName="simplifaid-web", Payload=json.dumps(event).encode()
        )
        if "FunctionError" in response:
            return Response("Lambda invocation failed", 502)
        data = json.load(response["Payload"])
        body = data["body"]
        if data.get("isBase64Encoded"):
            body = base64.b64decode(body)
        return Response(
            body,
            status_code=data["statusCode"],
            headers={
                "content-type": data["headers"].get("content-type", "text/plain"),
                "cache-control": "no-store",
            },
        )

    uvicorn.run(app, host="127.0.0.1", port=8080, access_log=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--aws",
        action="store_true",
        help="Invoke the deployed web Lambda with your AWS profile",
    )
    if parser.parse_args().aws:
        remote()
    else:
        local()
