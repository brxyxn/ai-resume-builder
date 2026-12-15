import json

import httpx
from openai import OpenAI

from news.editor.llm import call_model
from news.editor.result import RESULT_SCHEMA


def test_request():
    def reply(request):
        body = json.loads(request.content)
        assert body["text"]["format"] == RESULT_SCHEMA
        assert body["model"] == "gpt-6-luna"
        assert body["max_output_tokens"] == 12000
        assert body["instructions"] == "system" and body["input"] == "user"
        return httpx.Response(
            200,
            json={
                "id": "resp_1",
                "object": "response",
                "status": "completed",
                "output": [
                    {
                        "type": "message",
                        "role": "assistant",
                        "content": [{"type": "output_text", "text": "{}"}],
                    }
                ],
                "usage": {"input_tokens": 11, "output_tokens": 3},
            },
        )

    with OpenAI(
        api_key="test", http_client=httpx.Client(transport=httpx.MockTransport(reply))
    ) as client:
        assert call_model(client, "system", "user") == ({}, 11, 3)
