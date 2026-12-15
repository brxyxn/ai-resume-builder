.PHONY: test lint dynamo-up dynamo-down
test:
	uv run --all-extras pytest
lint:
	uv run --all-extras ruff check
	uv run --all-extras ruff format --check
	uv run --all-extras mypy src
dynamo-up:
	@scripts/dynamo-local.sh
dynamo-down:
	@scripts/dynamo-local.sh stop
