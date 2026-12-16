from dataclasses import dataclass

from .articles import Store as ArticleStore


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


def decode(item: dict) -> NewStory:
    return NewStory(**{key: item[key] for key in NewStory.__dataclass_fields__})


class Store(ArticleStore):
    def list_days(self, before: str | None, limit: int) -> list[str]:
        return [row["sk"] for row in self._rows("DAYS", limit, before=before)]

    def stories_for_day(self, day: str) -> list[NewStory]:
        return [decode(row) for row in self._rows("DAY#" + day)][::-1]

    def get_story(self, id: str) -> NewStory | None:
        pointer = self.table.get_item(Key={"pk": "STORY#" + id, "sk": "S"}).get("Item")
        if not pointer:
            return None
        row = self.table.get_item(
            Key={"pk": "DAY#" + pointer["day"], "sk": pointer["story_sk"]}
        ).get("Item")
        return decode(row) if row else None
