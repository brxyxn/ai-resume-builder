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
    t.clock.fast_forward(15 * 60 * 1000 + 1)
    t.wait_for_selector("#unlock")
    t.fill("#currentPass", PASSPHRASE)
    t.click("#unlock")
    t.wait_for_selector("#privacyError:not(:empty)")
    unlock(t, new)
    assert t.input_value("[data-path=full]") == "Private Example"
    t.click("#preferences")
    t.click("#storage")
    t.click("#erase")
    t.wait_for_selector("#scratch")
    assert t.evaluate("localStorage.length") == 0
    t.evaluate("""async()=>{
        const {example}=await import('./resume.js');
        localStorage.setItem('folio-resume-v1',JSON.stringify({...example,full:'Migrated',posting:'Job text'}))
    }""")
    t.reload()
    t.check("#saveResume")
    t.check("#saveJobs")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    t.evaluate("() => {Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}}")
    t.click("#enable")
    t.wait_for_selector("#privacyError:not(:empty)")
    assert t.evaluate("Object.keys(localStorage)") == ["folio-resume-v1"]
    t.reload()
    t.click("#close")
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
    assert t.input_value("[data-path=full]") == "Migrated"
    assert t.input_value("#posting") == ""
    other = t.context.new_page()
    other.goto(t.url)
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
    assert not errors, errors
    print("Privacy checks passed")
    b.close()
