from unittest.mock import Mock

from news.editor import handler

from .test_store import article


def test_handler_lazy_credentials_and_failure(table, monkeypatch):
    db = Mock()
    db.Table.return_value = table
    ssm = Mock()
    ssm.get_parameter.return_value = {"Parameter": {"Value": "test-key"}}
    sdk = Mock()
    sdk.return_value.responses.create.side_effect = TimeoutError
    report = Mock()
    monkeypatch.setenv("TABLE_NAME", table.name)
    monkeypatch.setattr(handler.boto3, "resource", lambda name: db)
    monkeypatch.setattr(handler.boto3, "client", lambda name: ssm)
    monkeypatch.setattr(handler, "OpenAI", sdk)
    monkeypatch.setattr(handler.sentry_sdk, "capture_message", report)
    handler.client.cache_clear()
    try:
        assert handler.handler({}, None)["status"] == "empty"
        ssm.get_parameter.assert_not_called()
        handler.Store(table).put_article_if_new(article(1))
        assert handler.handler({}, None)["status"] == "failed"
        ssm.get_parameter.assert_called_once_with(
            Name="/simplifaid/openai_api_key", WithDecryption=True
        )
        sdk.assert_called_once_with(api_key="test-key", max_retries=0, timeout=110)
        assert sdk.return_value.responses.create.call_count == 2
        report.assert_called_once()
    finally:
        handler.client.cache_clear()
