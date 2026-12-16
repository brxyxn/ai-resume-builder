from dataclasses import asdict, dataclass
from datetime import datetime, timedelta

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError


@dataclass(frozen=True)
class Article:
    hash: str
    source: str
    category: str
    title: str
    link: str
    snippet: str
    published: str
    first_seen: str

    @property
    def sk(self) -> str:
        return f"{self.first_seen}#{self.hash}"


@dataclass
class FeedState:
    url: str
    source: str
    etag: str = ""
    last_modified: str = ""
    last_ok: str = ""
    last_error: str = ""
    last_error_at: str = ""
    items_seen: int = 0


class Store:
    def __init__(self, table):
        self.table = table

    def put_article_if_new(self, article: Article) -> bool:
        ttl = int(
            (
                datetime.fromisoformat(article.first_seen) + timedelta(days=30)
            ).timestamp()
        )
        marker = {"pk": "ART#" + article.hash, "sk": "A", "ttl": ttl}
        pending = {"pk": "PENDING", "sk": article.sk, "ttl": ttl, **asdict(article)}
        try:
            self.table.meta.client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.table.name,
                            "Item": marker,
                            "ConditionExpression": "attribute_not_exists(pk)",
                        }
                    },
                    {"Put": {"TableName": self.table.name, "Item": pending}},
                ]
            )
        except ClientError as exc:
            reasons = exc.response.get("CancellationReasons", [])
            if (
                exc.response["Error"]["Code"] == "TransactionCanceledException"
                and reasons
                and reasons[0]["Code"] == "ConditionalCheckFailed"
                and all(r["Code"] == "None" for r in reasons[1:])
            ):
                return False
            raise
        return True

    def _rows(self, pk: str, limit: int | None = None, *, before: str | None = None):
        condition = Key("pk").eq(pk)
        if before:
            condition &= Key("sk").lt(before)
        options = {}
        while limit is None or limit > 0:
            if limit is not None:
                options["Limit"] = limit
            result = self.table.query(
                KeyConditionExpression=condition,
                ScanIndexForward=False,
                **options,
            )
            yield from result["Items"]
            if not result.get("LastEvaluatedKey"):
                break
            options["ExclusiveStartKey"] = result["LastEvaluatedKey"]
            if limit is not None:
                limit -= len(result["Items"])

    def pending(self, limit: int | None = None) -> list[Article]:
        return [
            Article(**{k: r[k] for k in Article.__dataclass_fields__})
            for r in self._rows("PENDING", limit)
        ]

    def feed_states(self) -> dict[str, FeedState]:
        return {
            r["sk"]: FeedState(
                url=r["sk"], **{k: v for k, v in r.items() if k not in ("pk", "sk")}
            )
            for r in self._rows("FEEDS")
        }

    def put_feed_state(self, state: FeedState) -> None:
        row = asdict(state)
        self.table.put_item(Item={"pk": "FEEDS", "sk": row.pop("url"), **row})
