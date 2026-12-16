#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
case "${1:-}" in
  editor|fetcher|web) function_name=$1 ;;
  *) echo "Usage: $0 editor|fetcher|web" >&2; exit 2 ;;
esac
[ "$function_name" != web ] || pnpm -C web build
mkdir -p build dist
work=$(mktemp -d "$PWD/build/$function_name.XXXXXX")
trap 'rm -rf "$work"' EXIT
stage="$work/package"
uv export --locked --no-dev --no-emit-project --extra "$function_name" -o "$work/requirements.txt" >/dev/null
uv pip install --target "$stage" --python-platform aarch64-manylinux2014 \
  --python-version 3.13 --only-binary :all: -r "$work/requirements.txt"
mkdir -p "$stage/news/store" "$stage/news/$function_name"
cp src/news/*.py "$stage/news/"
cp src/news/store/__init__.py src/news/store/articles.py "$stage/news/store/"
cp src/news/"$function_name"/*.py "$stage/news/$function_name/"
case "$function_name" in
  web) cp src/news/store/stories.py "$stage/news/store/"
       cp -R src/news/web/templates src/news/web/static "$stage/news/web/" ;;
  editor) cp src/news/store/editor.py src/news/store/stories.py "$stage/news/store/" ;;
  fetcher) cp src/news/fetcher/feeds.yaml "$stage/news/fetcher/" ;;
esac
(cd "$stage" && zip -qr "$work/function.zip" . -x '*.pyc' '*/__pycache__/*')
mv "$work/function.zip" "dist/$function_name.zip"
