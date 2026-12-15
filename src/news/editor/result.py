from dataclasses import dataclass
from typing import Literal

from openai.types.responses.response_format_text_json_schema_config_param import (
    ResponseFormatTextJSONSchemaConfigParam,
)
from pydantic import BaseModel, ConfigDict, Field, ValidationError


class InvalidResult(ValueError):
    pass


class StrictModel(BaseModel):
    model_config = ConfigDict(
        extra="forbid", strict=True, str_strip_whitespace=True, str_min_length=1
    )


class StoryDraft(StrictModel):
    headline: str = Field(max_length=90)
    summary: str
    why: str
    topic: Literal[
        "Models",
        "Research",
        "Tools & Products",
        "Hardware",
        "Policy & Safety",
        "Business",
    ]
    articles: list[int] = Field(min_length=1)


class Attachment(StrictModel):
    id: str
    articles: list[int] = Field(min_length=1)


class Response(StrictModel):
    stories: list[StoryDraft]
    attach: list[Attachment]
    skipped: list[int]


RESULT_SCHEMA: ResponseFormatTextJSONSchemaConfigParam = {
    "type": "json_schema",
    "name": "daily_news",
    "strict": True,
    "schema": Response.model_json_schema(),
}


@dataclass
class EditorResult:
    attach: dict[str, list[int]]
    stories: list[StoryDraft]
    skipped: list[int]


def validate_result(raw: dict, n_articles: int, story_ids: set[str]) -> EditorResult:
    try:
        response = Response.model_validate(raw)
    except ValidationError as exc:
        raise InvalidResult("Unexpected editor response structure") from exc
    attach: dict[str, list[int]] = {}
    for group in response.attach:
        if group.id not in story_ids or group.id in attach:
            raise InvalidResult("Unknown or repeated story ID")
        attach[group.id] = group.articles
    unused = set(range(1, n_articles + 1))
    for numbers in [
        response.skipped,
        *attach.values(),
        *(s.articles for s in response.stories),
    ]:
        for number in numbers:
            if number not in unused:
                raise InvalidResult("Invalid or repeated article number")
            unused.remove(number)
    return EditorResult(attach, response.stories, response.skipped + sorted(unused))
