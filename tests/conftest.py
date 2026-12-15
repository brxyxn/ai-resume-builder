import os
import uuid

import boto3
import pytest


@pytest.fixture
def table():
    endpoint = os.getenv("DYNAMODB_ENDPOINT")
    if not endpoint:
        pytest.skip("Set DYNAMODB_ENDPOINT for DynamoDB Local tests")
    db = boto3.resource(
        "dynamodb",
        endpoint_url=endpoint,
        region_name="us-east-1",
        aws_access_key_id="local",
        aws_secret_access_key="local",
    )
    table = db.create_table(
        TableName="news" + uuid.uuid4().hex,
        KeySchema=[
            {"AttributeName": "pk", "KeyType": "HASH"},
            {"AttributeName": "sk", "KeyType": "RANGE"},
        ],
        AttributeDefinitions=[
            {"AttributeName": key, "AttributeType": "S"} for key in ("pk", "sk")
        ],
        ProvisionedThroughput={"ReadCapacityUnits": 10, "WriteCapacityUnits": 10},
    )
    try:
        table.wait_until_exists()
        yield table
    finally:
        table.delete()
