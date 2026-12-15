import re

from news.editor.ids import new_story_id
from news.editor.prompt import build_user_message
from news.store.editor import StoryRef

from .test_store import article


def test_prompt():
    prompt = build_user_message(
        "2026-12-14",
        [article(2), article(1)],
        [StoryRef("abcd", "yesterday", "Prior story")],
    )
    assert (
        "[1] Lab | Title 2 | first second\n[2] Lab | Title 1 | first second" in prompt
    )
    assert "[abcd] Prior story" in prompt
    assert re.fullmatch("[0-9a-hjkmnp-tv-z]{8}", new_story_id())
