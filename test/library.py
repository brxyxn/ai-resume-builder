"""Check copy isolation, switching, plain text and encrypted restoration."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import enable, reopen

server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="public")
)
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=which("google-chrome") or which("chromium"),
        args=["--no-sandbox"],
    )
    t = b.new_page(viewport={"width": 320, "height": 740})
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto(f"http://127.0.0.1:{server.server_port}")
    t.on("dialog", lambda d: d.accept())
    t.click("#scratch")
    t.fill("[data-path=full]", "Sam Lee")
    t.fill("#summary", "Original profile")
    for _ in range(3):
        t.click("#setupNext")
    t.fill("#summary", "Working version")
    t.click("#tailor")
    assert t.input_value("#copySource") == "0"
    t.fill("#copyName", "Design lead")
    t.click("#createCopy button")
    t.fill("#posting", "Design systems")
    t.click("[data-tab=edit]")
    assert t.input_value("#summary") == "Original profile"
    t.fill("#summary", "Team leadership")
    t.click("#library")
    assert t.eval_on_selector("dialog", "e=>e.scrollWidth<=e.clientWidth")
    t.click("#textView")
    assert "Team leadership" in t.input_value("#resumeText")
    assert "Design systems" not in t.input_value("#resumeText")
    t.click("#backLibrary")
    t.click("#duplicate")
    t.click("#createCopy button")
    assert t.input_value("#posting") == ""
    assert t.input_value("#summary") == "Team leadership"
    assert t.evaluate("localStorage.length + sessionStorage.length") == 0
    t.click("#rename")
    t.click('[data-delete-copy="3"]')
    assert t.input_value("#posting") == "Design systems"
    enable(t)
    reopen(t)
    assert t.inner_text("#rename span") == "Design lead"
    assert t.input_value("#posting") == "Design systems"
    assert "Design lead" not in t.evaluate("JSON.stringify(localStorage)")
    t.set_viewport_size({"width": 1366, "height": 850})
    t.click("#library")
    t.click('[data-document="0"]')
    assert t.is_visible("#baseNote")
    assert t.input_value("#summary") == "Original profile"
    t.fill("#summary", "Updated base")
    t.click("[data-tab=job]")
    t.wait_for_selector("#copyName")
    t.click("#close")
    t.click("#rename")
    t.click('[data-document="1"]')
    assert t.input_value("#summary") == "Working version"
    t.click("#rename")
    t.fill("#name", "General")
    t.click("#update")
    reopen(t)
    assert t.inner_text("#rename span") == "General"
    t.click("#library")
    t.click('[data-document="2"]')
    assert t.input_value("#summary") == "Team leadership"
    assert t.input_value("#posting") == "Design systems"
    t.click("#library")
    t.click("#promote")
    t.click("#library")
    t.click('[data-document="0"]')
    assert t.input_value("#summary") == "Team leadership"
    assert t.input_value("#posting") == ""
    assert not errors, errors
    print("Résumé library passed")
    b.close()
