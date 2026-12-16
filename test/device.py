"""Exercise real WebAuthn PRF and Web Crypto using Chromium's virtual authenticator."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import PASSPHRASE, wait_saved, unlock

server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="public")
)
Thread(target=server.serve_forever, daemon=True).start()

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=which("google-chrome") or which("chromium"),
        args=["--no-sandbox"],
    )
    t = browser.new_page(viewport={"width": 390, "height": 840})
    t.set_default_timeout(10000)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    cdp = t.context.new_cdp_session(t)
    cdp.send("WebAuthn.enable")
    options = {
        "protocol": "ctap2", "ctap2Version": "ctap2_1", "transport": "internal",
        "hasResidentKey": True, "hasUserVerification": True,
        "isUserVerified": True, "hasPrf": True,
    }
    auth = cdp.send("WebAuthn.addVirtualAuthenticator", {"options": options})
    t.goto(f"http://localhost:{server.server_port}")

    def preferences():
        t.click("#preferences")
        t.click("#storage")

    def submit():
        t.click("#enable")
        t.wait_for_selector("#modal", state="hidden")

    def raw():
        return t.evaluate("JSON.stringify(localStorage)")

    t.click("#scratch")
    t.fill("[data-path=full]", "Private Device User")
    t.click("#setupNext")
    t.click("#setupStorage")
    t.check("#useDevice")
    assert not t.is_visible("#pass")
    t.check("#addRecovery")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    assert t.eval_on_selector("#modal", "e=>e.scrollWidth<=e.clientWidth")
    submit()
    t.wait_for_selector('#setupStorage[aria-pressed="true"]')
    assert "Passkey with recovery" in t.inner_text("#setupStorage")
    t.click("#setupNext")
    assert "Passkey or recovery passphrase" in t.inner_text("#setup dl")
    t.click("#setupNext")
    wait_saved(t)
    assert "Private Device User" not in raw() and PASSPHRASE not in raw()
    t.reload()
    t.click("#unlock")
    t.wait_for_selector("#modal", state="hidden")
    assert t.input_value("[data-path=full]") == "Private Device User"
    t.fill("[data-path=full]", "Updated Device User")
    wait_saved(t)
    t.reload()
    # A cancelled device prompt must stay locked and preserve the record.
    before = raw()
    t.evaluate("""() => {
        navigator.credentials.get = async () => { throw new DOMException("Cancelled", "NotAllowedError") };
    }""")
    t.click("#unlock")
    t.wait_for_selector("#privacyError:has-text('cancelled')")
    assert raw() == before and t.is_visible("#unlock")
    t.check("#useRecovery")
    t.fill("#currentPass", "wrong")
    t.click("#unlock")
    t.wait_for_selector("#privacyError:not(:empty)")
    assert "Updated Device User" not in t.inner_text("body")
    cdp.send("WebAuthn.removeVirtualAuthenticator", auth)
    unlock(t)
    assert t.input_value("[data-path=full]") == "Updated Device User"
    # A recovery unlock can replace a lost passkey. A failed enrollment
    # must leave the previous encryption and recovery path intact.
    preferences()
    t.click("#changePass")
    t.check("#useRecovery")
    t.fill("#currentPass", PASSPHRASE)
    t.check("#useDevice")
    before = raw()
    t.evaluate("""() => {
        navigator.credentials.create = async () => ({
            getClientExtensionResults: () => ({prf: {enabled: false}})
        });
    }""")
    t.click("#privacy .primary")
    t.wait_for_selector("#privacyError:has-text('compatible passkey')")
    assert raw() == before
    t.evaluate("() => { delete navigator.credentials.create; delete navigator.credentials.get; }")
    cdp.send("WebAuthn.addVirtualAuthenticator", {"options": options})
    t.click("#privacy .primary")
    t.wait_for_selector("#modal", state="hidden")
    assert "recovery" not in raw()
    t.reload()
    assert not t.is_visible("#useRecovery")
    t.click("#unlock")
    t.wait_for_selector("#modal", state="hidden")
    assert t.input_value("[data-path=full]") == "Updated Device User"
    preferences()
    t.check("#savePlain")
    t.check("#acceptRisk")
    before = raw()
    t.evaluate("""() => {
        navigator.credentials.get = async () => { throw new DOMException("Cancelled", "NotAllowedError") };
    }""")
    t.click("#enable")
    t.wait_for_selector("#privacyError:has-text('cancelled')")
    assert raw() == before
    t.evaluate("() => { delete navigator.credentials.get; }")
    submit()
    assert "Updated Device User" in raw()
    assert not errors, errors
    print("Device protection passed")
    browser.close()
