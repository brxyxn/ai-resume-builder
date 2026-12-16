"""Check ARM64 deployment archives on CI without executing their native code."""

import json
import zipfile
from pathlib import Path

PACKAGES = {
    "fetcher": {"news/fetcher/feeds.yaml", "feedparser/__init__.py"},
    "editor": {"news/store/editor.py", "news/store/stories.py", "openai/__init__.py"},
    "web": {
        "news/store/stories.py",
        "mangum/__init__.py",
        "news/web/static/manifest.json",
    },
}


def verify(name: str, required: set[str]) -> None:
    path = Path("dist") / f"{name}.zip"
    with zipfile.ZipFile(path) as archive:
        if (
            path.stat().st_size >= 50 * 1024**2
            or sum(item.file_size for item in archive.infolist()) >= 250 * 1024**2
        ):
            raise ValueError(f"{path} exceeds Lambda package limits")
        damaged = archive.testzip()
        if damaged:
            raise ValueError(f"{path} has corrupt file {damaged}")
        files = set(archive.namelist())
        expected = required | {f"news/{name}/handler.py", "news/store/articles.py"}
        if name == "web":
            manifest = json.loads(archive.read("news/web/static/manifest.json"))
            for asset in ("board.js", "board.css", "htmx.js", "inter.woff2"):
                expected.add("news/web/static/" + manifest[asset])
            expected.update("news/web/static/" + asset for asset in manifest.values())
            expected.update(
                str(p.relative_to("src"))
                for p in Path("src/news/web/templates").glob("*.html")
            )
        if missing := expected - files:
            raise ValueError(f"{path} missing {sorted(missing)}")
        for file in files:
            if file.endswith(".so"):
                with archive.open(file) as binary:
                    header = binary.read(20)
                # ELF64 little-endian, e_machine = EM_AARCH64.
                if header[:6] != b"\x7fELF\x02\x01" or header[18:20] != b"\xb7\x00":
                    raise ValueError(f"{path}: unexpected architecture in {file}")
        print(f"{path} passed")


if __name__ == "__main__":
    for function, dependencies in PACKAGES.items():
        verify(function, dependencies)
