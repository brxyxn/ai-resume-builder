"""Run in a fresh Linux ARM64 Python 3.13 container for each ZIP."""

import importlib
import os
import sys
import tempfile
import zipfile
from unittest.mock import Mock

name = sys.argv[1]
with (
    zipfile.ZipFile(f"/dist/{name}.zip") as archive,
    tempfile.TemporaryDirectory() as path,
):
    assert os.stat(archive.filename).st_size < 50 * 1024**2
    assert sum(item.file_size for item in archive.infolist()) < 250 * 1024**2
    archive.extractall(path)
    sys.path.insert(0, path)
    mod = importlib.import_module(f"news.{name}.handler")
    assert callable(mod.handler)
    if name == "fetcher":
        assert len(mod.load()) >= 15
    if name == "web":
        os.environ.update(TABLE_NAME="demo", ORIGIN_SECRET_PARAM="demo")
        mod.boto3 = Mock()
        mod.boto3.client.return_value.get_parameter.return_value = {
            "Parameter": {"Value": "local"}
        }
        mod.boto3.resource.return_value.Table.return_value.query.return_value = {
            "Items": []
        }

        def request(route):
            return mod.handler(
                {
                    "version": "2.0",
                    "headers": {"x-origin-secret": "local"},
                    "requestContext": {
                        "http": {
                            "method": "GET",
                            "path": route,
                            "sourceIp": "127.0.0.1",
                        }
                    },
                },
                None,
            )

        home = request("/")
        assert home["statusCode"] == 200
        stylesheet = home["body"].split('href="')[1].split('"')[0]
        assert request(stylesheet)["statusCode"] == 200
    print(name, "OK")
