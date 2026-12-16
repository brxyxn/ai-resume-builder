"""Check privacy controls with real browser storage and Web Crypto."""


from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import start_blank, enable, unlock, wait_saved, PASSPHRASE

server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="public")
)
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=which("google-chrome") or which("chromium"),
        args=["--no-sandbox"],
    )
    t = b.new_context(viewport={"width": 1440, "height": 930}).new_page()
    t.set_default_timeout(30000)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.clock.install()
    t.goto(f"http://127.0.0.1:{server.server_port}")
    start_blank(t)
    t.on("dialog", lambda d: d.accept())
    t.fill("[data-path=full]", "Private Example")
    t.click("[data-tab=job]")
    t.fill("#posting", "Private posting")
    assert t.evaluate("localStorage.length + sessionStorage.length") == 0
    enable(t, jobs=False)
    raw = t.evaluate("JSON.stringify(localStorage)")
    assert all(x not in raw for x in ["Private", PASSPHRASE, "Alex Morgan"])
    t.click("#preferences")
    t.click("#storage")
    t.click("#lock")
    t.wait_for_selector("#unlock")
    assert "Private Example" not in t.inner_text("body")
    t.fill("#currentPass", "wrong")
    t.click("#unlock")
    t.wait_for_selector("#privacyError:not(:empty)")
    assert t.evaluate("JSON.stringify(localStorage)") == raw
    t.keyboard.press("Escape")
    assert t.is_visible("#unlock")
    t.click("#temporary")
    assert t.inner_text("#saved") == "Temporary session"
    t.fill("[data-path=full]", "Temporary Example")
    assert t.evaluate("JSON.stringify(localStorage)") == raw
    t.click("#preferences")
    t.click("#storage")
    unlock(t)
    assert t.input_value("[data-path=full]") == "Private Example"
    assert t.input_value("#posting") == ""
    t.click("#preferences")
    t.click("#storage")
    t.click("#changePass")
    t.fill("#currentPass", PASSPHRASE)
    new = "a second unique test password"
    t.fill("#pass", new)
    t.fill("#repeat", new)
    t.click("#privacy .primary")
    t.wait_for_selector("#privacy", state="hidden")
    t.clock.fast_forward(16 * 60 * 1000)
    assert not t.is_visible("#unlock")
    t.clock.fast_forward(14 * 60 * 1000 + 1)
    t.wait_for_selector("#unlock")
    t.fill("#currentPass", PASSPHRASE)
    t.click("#unlock")
    t.wait_for_selector("#privacyError:not(:empty)")
    unlock(t, new)
    assert t.input_value("[data-path=full]") == "Private Example"
    t.click("#preferences")
    t.click("#storage")
    assert t.input_value("#idleMinutes") == "30"
    t.select_option("#idleMinutes", "5")
    t.click("#enable")
    t.wait_for_selector("#modal", state="hidden")
    t.reload()
    unlock(t, new)
    t.clock.fast_forward(4 * 60 * 1000)
    t.fill("[data-path=full]", "Reset timer")
    wait_saved(t)
    t.clock.fast_forward(2 * 60 * 1000)
    assert not t.is_visible("#unlock")
    t.clock.fast_forward(3 * 60 * 1000 + 1)
    t.wait_for_selector("#unlock")
    unlock(t, new)
    assert t.input_value("[data-path=full]") == "Reset timer"
    t.click("#preferences")
    t.click("#storage")
    assert t.input_value("#idleMinutes") == "5"
    t.click("#erase")
    t.wait_for_selector("#scratch")
    assert t.evaluate("localStorage.length") == 0
    start_blank(t)
    t.click("#preferences")
    t.click("#storage")
    t.check("#saveResume")
    t.check("#saveJobs")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    t.evaluate("() => {Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}}")
    t.click("#enable")
    t.wait_for_selector("#privacyError:not(:empty)")
    assert t.evaluate("localStorage.length") == 0
    t.reload()
    start_blank(t)
    t.fill("[data-path=full]", "Stored profile")
    t.click("[data-tab=job]")
    t.fill("#posting", "Job text")
    enable(t)
    assert t.evaluate("Object.keys(localStorage)") == ["folio-vault-v1"]
    assert t.input_value("#posting") == "Job text"
    t.click("#preferences")
    t.click("#storage")
    t.uncheck("#saveJobs")
    t.click("#privacy .primary")
    t.wait_for_selector("#privacy", state="hidden")
    t.reload()
    unlock(t)
    assert t.input_value("[data-path=full]") == "Stored profile"
    assert t.input_value("#posting") == ""
    other = t.context.new_page()
    other.goto(t.url)
    unlock(other)
    other.click("#preferences")
    other.click("#settings")
    other.wait_for_selector("#provider")
    t.click("#preferences")
    t.click("#lockWorkspace")
    t.wait_for_selector("#unlock")
    other.wait_for_selector("#unlock")
    assert "Stored profile" not in other.inner_text("body")
    assert other.evaluate("localStorage.length") == 1
    unlock(t)
    unlock(other)
    t.fill("[data-path=full]", "First tab")
    wait_saved(t)
    other.fill("[data-path=full]", "Stale tab")
    other.wait_for_selector("#saved:has-text('Save failed')")
    t.reload()
    unlock(t)
    assert t.input_value("[data-path=full]") == "First tab"
    t.click("#preferences")
    t.click("#storage")
    t.click("#erase")
    other.wait_for_selector("#scratch")
    assert other.input_value("[data-path=full]") != "Stale tab"
    # Plain storage requires explicit consent and has independent job consent.
    start_blank(t)
    t.fill("[data-path=full]", "Local Example")
    t.click("[data-tab=job]")
    t.fill("#posting", "Temporary job")

    def preferences():
        t.click("#preferences")
        t.click("#storage")

    preferences()
    assert t.is_checked("#sessionOnly")
    t.check("#savePlain")
    t.click("#enable")
    assert t.is_visible("#acceptRisk")
    assert t.evaluate("localStorage.length") == 0
    t.set_viewport_size({"width": 320, "height": 740})
    assert t.eval_on_selector("#modal", "e=>e.scrollWidth<=e.clientWidth")
    t.set_viewport_size({"width": 1440, "height": 930})
    t.check("#acceptRisk")
    t.click("#enable")
    t.wait_for_selector('#saved:text-is("Saved locally")')
    assert "Temporary job" not in t.evaluate("JSON.stringify(localStorage)")
    t.reload()
    t.wait_for_selector('#saved:text-is("Saved locally")')
    assert t.input_value("[data-path=full]") == "Local Example"
    assert t.input_value("#posting") == ""
    preferences()
    assert t.is_checked("#savePlain")
    t.check("#saveJobs")
    t.click("#enable")
    t.click("[data-tab=job]")
    t.fill("#posting", "Remember this job")
    t.wait_for_selector('#saved:text-is("Saved locally")')
    assert "Remember this job" in t.evaluate("JSON.stringify(localStorage)")
    other.reload()
    other.wait_for_selector('#saved:text-is("Saved locally")')
    assert other.input_value("#posting") == "Remember this job"

    # Upgrading also removes the plaintext from the other tab.
    preferences()
    t.check("#saveResume")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    t.click("#enable")
    wait_saved(t)
    other.wait_for_selector("#unlock")
    raw = t.evaluate("JSON.stringify(localStorage)")
    assert "Local Example" not in raw and "Remember this job" not in raw
    preferences()
    t.check("#savePlain")
    t.check("#acceptRisk")
    t.fill("#currentPass", "wrong")
    t.click("#enable")
    t.wait_for_selector("#privacyError:not(:empty)")
    assert t.evaluate("JSON.stringify(localStorage)") == raw
    t.fill("#currentPass", PASSPHRASE)
    t.click("#enable")
    t.wait_for_selector('#saved:text-is("Saved locally")')
    t.reload()
    t.wait_for_selector('#saved:text-is("Saved locally")')
    assert t.input_value("#posting") == "Remember this job"
    preferences()
    t.check("#sessionOnly")
    t.click("#enable")
    t.wait_for_selector('#saved:text-is("Session only")')
    assert t.input_value("[data-path=full]") == "Local Example"
    t.fill("[data-path=full]", "No longer saved")
    assert t.evaluate("localStorage.length") == 0
    t.reload()
    t.wait_for_selector("#scratch")
    assert not errors, errors
    print("Privacy checks passed")
    b.close()
