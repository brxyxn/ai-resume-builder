import json

from openai import OpenAI

from .result import RESULT_SCHEMA, InvalidResult


def call_model(client: OpenAI, system: str, user: str) -> tuple[dict, int, int]:
    response = client.responses.create(
        model="gpt-6-luna",
        instructions=system,
        input=user,
        text={"format": RESULT_SCHEMA},
        max_output_tokens=12000,
        store=False,
    )
    usage = response.usage
    if response.status != "completed":
        raise InvalidResult("Incomplete response")
    return (
        json.loads(response.output_text),
        usage.input_tokens if usage else 0,
        usage.output_tokens if usage else 0,
    )
