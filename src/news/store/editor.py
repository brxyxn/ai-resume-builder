from dataclasses import asdict, dataclass

from .articles import Article
from .articles import Store as ArticleStore


@dataclass(frozen=True)
class StoryRef:
    id: str
    day: str
    headline: str


@dataclass
class NewStory:
    id: str
    day: str
    rank: int
    headline: str
    summary: str
    why: str
    topic: str
    created: str
    sources: list[dict]


@dataclass
class RunRecord:
    at: str
    status: str
    articles: int
    stories: int = 0
    attached: int = 0
    skipped: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    error: str = ""


def source(article: Article) -> dict[str, str]:
    return {"outlet": article.source, "title": article.title, "link": article.link}


class Store(ArticleStore):
    def latest_day_stories(self) -> list[StoryRef]:
        latest = next(self._rows("DAYS", 1), None)
        if not latest:
            return []
        day = latest["sk"]
        return [
            StoryRef(row["id"], day, row["headline"])
            for row in reversed(list(self._rows("DAY#" + day)))
        ]

    def _publish(self, story: NewStory) -> None:
        sk = f"STORY#{story.rank:03}#{story.id}"
        row = {"pk": "DAY#" + story.day, "sk": sk, **asdict(story)}
        pointer = {
            "pk": "STORY#" + story.id,
            "sk": "S",
            "day": story.day,
            "story_sk": sk,
        }
        # Never publish a story without its lookup pointer and day index.
        table = self.table.name
        self.table.meta.client.transact_write_items(
            TransactItems=[
                {
                    "Put": {
                        "TableName": table,
                        "Item": row,
                        "ConditionExpression": "attribute_not_exists(pk)",
                    }
                },
                {
                    "Put": {
                        "TableName": table,
                        "Item": pointer,
                        "ConditionExpression": "attribute_not_exists(pk)",
                    }
                },
                {
                    "Update": {
                        "TableName": table,
                        "Key": {"pk": "DAYS", "sk": story.day},
                        "UpdateExpression": "ADD stories :one",
                        "ExpressionAttributeValues": {":one": 1},
                    }
                },
            ]
        )

    def write_results(
        self,
        day: str,
        new: list[NewStory],
        attach: dict[str, list[Article]],
        done: list[Article],
    ) -> None:
        if any(s.day != day for s in new):
            raise ValueError("Story day does not match the run")
        for story in new:
            self._publish(story)
        for story_id, articles in attach.items():
            pointer = self.table.get_item(
                Key={"pk": "STORY#" + story_id, "sk": "S"}, ConsistentRead=True
            )["Item"]
            self.table.update_item(
                Key={"pk": "DAY#" + pointer["day"], "sk": pointer["story_sk"]},
                UpdateExpression="SET #sources = list_append(#sources, :items)",
                ExpressionAttributeNames={"#sources": "sources"},
                ExpressionAttributeValues={":items": [source(a) for a in articles]},
                ConditionExpression="attribute_exists(pk)",
            )
        # Only remove keys captured before the model call, never newer arrivals.
        with self.table.batch_writer() as batch:
            for article in done:
                batch.delete_item(Key={"pk": "PENDING", "sk": article.sk})

    def record_run(self, r: RunRecord) -> None:
        row = asdict(r)
        self.table.put_item(Item={"pk": "RUNS", "sk": row.pop("at"), **row})
