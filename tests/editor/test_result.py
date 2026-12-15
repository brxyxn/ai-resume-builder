import pytest

from news.editor.result import InvalidResult, validate_result


def valid():
    return {
        "stories": [
            {
                "headline": "A new model",
                "summary": "A lab released a model. It reads text.",
                "why": "Readers can try it.",
                "topic": "Models",
                "articles": [2, 1],
            }
        ],
        "attach": [{"id": "old", "articles": [3]}],
        "skipped": [4],
    }


def test_valid():
    result = validate_result(valid(), 5, {"old"})
    assert result.stories[0].articles == [2, 1]
    assert result.attach == {"old": [3]}
    assert result.skipped == [4, 5]


@pytest.mark.parametrize(
    "change",
    [
        {"articles": [0]},
        {"articles": [6]},
        {"articles": []},
        {"articles": [True]},
        {"articles": [3]},
        {"articles": [4]},
        {"articles": [1, 1]},
        {"topic": "Other"},
        {"headline": "x" * 91},
        {"summary": " "},
        {"unexpected": 0},
    ],
)
def test_invalid_story(change):
    raw = valid()
    raw["stories"][0].update(change)
    with pytest.raises(InvalidResult):
        validate_result(raw, 5, {"old"})


def test_unknown_id():
    with pytest.raises(InvalidResult):
        validate_result(valid(), 5, set())
