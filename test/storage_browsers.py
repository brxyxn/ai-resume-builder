"""Run storage regressions against the built site with synthetic data."""

import argparse
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

from storage_helpers import PASSPHRASE, start_blank, unlock, wait_saved


class StaticSite(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, origin):
    context = browser.new_context(viewport={"width": 390, "height": 844})
    context.set_default_timeout(15000)
    errors = []
    context.on("weberror", lambda error: errors.append(str(error.error)))

    # Explicitly exercise the passphrase fallback, even on PRF-capable hosts.
    context.add_init_script("""
        Object.defineProperty(window, "PublicKeyCredential", {value: undefined});
    """)
    secret = "synthetic-provider-key"
    name = "Folio Browser Fixture"
    posting = "Private job fixture"
    requests = []

    def handle_request(route):
        req = route.request
        if req.url.startswith(origin + "/"):
            return route.continue_()
        if req.url == "https://api.openai.com/v1/models" and req.method == "GET":
            requests.append(req.headers.get("authorization"))
            return route.fulfill(json={"data": [{"id": "chat-test"}]})
        errors.append(f"Unexpected external request to {req.url}")
        route.abort()

    context.route("**/*", handle_request)
    page = context.new_page()

    def record():
        assert page.evaluate("sessionStorage.length") == 0
        assert page.evaluate("Object.keys(localStorage)") == ["folio-vault-v1"]
        return page.evaluate("localStorage.getItem('folio-vault-v1')")

    def preferences():
        page.click("#preferences")
        page.click("#storage")

    page.goto(origin)
    start_blank(page)
    page.fill("[data-path=full]", name)
    page.reload()
    start_blank(page)
    assert page.input_value("[data-path=full]") == ""
    page.fill("[data-path=full]", name)
    page.click("[data-tab=job]")
    page.fill("#posting", posting)
    page.click("#preferences")
    page.click("#settings")
    page.fill("#secret", secret)
    page.click("#loadModels")
    page.click("#model-option-0")
    page.click("#connect")
    page.wait_for_selector("#modal", state="hidden")
    assert requests == ["Bearer " + secret]
    assert page.evaluate("localStorage.length + sessionStorage.length") == 0

    preferences()
    page.check("#savePlain")
    page.check("#acceptRisk")
    page.click("#enable")
    page.wait_for_selector('#saved:text-is("Saved locally")')
    plain = record()
    assert name in plain and secret not in plain and posting not in plain

    preferences()
    page.check("#saveResume")
    page.wait_for_selector("#useDevice:disabled")
    page.fill("#pass", PASSPHRASE)
    page.fill("#repeat", PASSPHRASE)
    page.click("#enable")
    wait_saved(page)
    encrypted = record()
    assert all(value not in encrypted for value in [name, secret, PASSPHRASE, posting])
    # Inspect the actual payload too. Ciphertext alone cannot prove exclusion.
    payload = page.evaluate("""async password => {
        const {vaultKey, derive, decrypt} = await import('./vault.js');
        const raw = localStorage.getItem(vaultKey);
        return JSON.stringify(await decrypt(await derive(password, JSON.parse(raw).salt), raw));
    }""", PASSPHRASE)
    assert name in payload and all(v not in payload for v in [secret, posting, PASSPHRASE])

    other = context.new_page()
    other.goto(origin)
    unlock(other)
    assert other.input_value("[data-path=full]") == name
    assert other.input_value("#posting") == ""
    page.click("#preferences")
    page.click("#lockWorkspace")
    for tab in (page, other):
        tab.wait_for_selector("#unlock")
        assert not tab.is_visible("main")
        assert name not in tab.inner_text("body")
    other.close()
    assert record() == encrypted

    # Damage the test copy and confirm no automatic reset or plaintext fallback.
    data = json.loads(encrypted)
    text = data["ciphertext"]
    data["ciphertext"] = ("A" if text[0] != "A" else "B") + text[1:]
    damaged = json.dumps(data)
    page.evaluate("value => localStorage.setItem('folio-vault-v1', value)", damaged)
    page.reload()
    page.fill("#currentPass", PASSPHRASE)
    page.click("#unlock")
    page.wait_for_selector("#privacyError:not(:empty)")
    assert not page.is_visible("main") and record() == damaged
    page.click("#temporary")
    page.fill("[data-path=full]", "Unsaved edit")
    assert record() == damaged
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("engine", choices=["chromium", "firefox", "webkit"])
    engine = parser.parse_args().engine
    if not Path("dist/index.html").is_file():
        parser.error("Run pnpm build first.")
    handler = partial(StaticSite, directory="dist")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        options = {}
        if engine == "chromium":
            options["executable_path"] = which("google-chrome") or which("chromium")
        browser = getattr(pw, engine).launch(**options)
        try:
            check(browser, f"http://127.0.0.1:{server.server_port}")
            print(f"Storage checks passed in {engine} {browser.version}")
        finally:
            browser.close()
            server.shutdown()
