"""Check local onboarding, demo isolation, recommended layouts and unlock."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import PASSPHRASE, unlock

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
    t.click("#demo")
    assert t.input_value("[data-path=full]") == "Alex Morgan"
    t.fill("[data-path=full]", "Temporary")
    t.click("#preferences")
    assert t.is_disabled("#storage")
    t.keyboard.press("Escape")
    t.click("#createProfile")
    t.click("#scratch")
    assert t.input_value("[data-path=full]") == ""
    assert t.locator("#edit .entry").count() == 0
    t.reload()
    t.click("#setup details summary")
    t.fill("#paste", "Pat Jones\npat@example.org\nSkills\nPython")
    t.click("#parse")
    assert t.input_value("[data-path=full]") == "Pat Jones"
    t.reload()
    t.set_input_files("#file", "test/fixtures/sample.pdf")
    t.wait_for_selector("#career")
    assert t.input_value("[data-path=full]") == "Jordan Reed"
    t.fill("[data-path=full]", "Casey Reed")
    t.select_option("#career", "Postdoctoral researcher")
    t.click("#recommended")
    assert t.locator(".layoutCard strong").count() == 2
    t.click("[data-layout=post1]")
    assert "Casey Reed" in t.inner_text("#detail .paper")
    t.click("#useLayout")
    assert t.input_value("#career") == "Postdoctoral researcher"
    assert t.locator("#profileFields #section-publications textarea").count() == 1
    assert t.locator("#profileFields #section-research textarea").count() == 1
    t.click("#section-research summary")
    t.fill("#section-research textarea", "Studied sensor networks")
    t.click("#setupNext")
    t.click("#setupDesign")
    t.click("[data-layout=alumni]")
    t.click("#useLayout")
    t.click("#setupBack")
    assert t.locator("#profileFields #section-languages textarea").count() == 1
    assert t.locator("#profileFields #section-publications").count() == 0
    assert t.input_value("#section-research textarea") == "Studied sensor networks"
    assert t.input_value("[data-path=full]") == "Casey Reed"
    for step in ["Profile", "Preferences", "Done"]:
        assert t.inner_text('[aria-current="step"]') == step
        assert t.eval_on_selector("#setup", "e=> e.scrollWidth <= e.clientWidth")
        if step == "Done":
            break
        t.click("#setupNext")
    assert "Casey" in t.inner_text("#setup h1")
    assert t.evaluate("localStorage.length + sessionStorage.length") == 0
    t.click("#setupBack")
    t.click("#setupAI")
    t.wait_for_selector("#provider")
    t.click("#close")
    t.click("#setupStorage")
    t.check("#saveResume")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    t.click("#enable")
    t.wait_for_selector("#modal", state="hidden")
    t.click("#setupNext")
    t.click("#setupNext")
    assert "Original" in t.inner_text("#scores")
    assert "Casey" not in t.evaluate("JSON.stringify(localStorage)")
    t.reload()
    unlock(t)
    assert not t.is_visible("#setup")
    assert t.input_value("[data-path=full]") == "Casey Reed"
    assert "Original" in t.inner_text("#scores")
    assert not errors, errors
    print("Onboarding passed")
    b.close()
