"""Exercise the actual mouse, touch and keyboard paths for résumé sorting."""
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import load_fixture, reopen


def center(handle):
    box = handle.bounding_box()
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="public")
)
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=which("google-chrome") or which("chromium"),
        args=["--no-sandbox"],
    )
    t = browser.new_page(viewport={"width": 1440, "height": 930}, has_touch=True)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    url = f"http://127.0.0.1:{server.server_port}"
    t.goto(url)
    load_fixture(t)
    t.click("#sections")
    grips = t.locator("#sequence .grip")
    labels = t.locator("#sequence .spacer")
    original = labels.all_text_contents()
    t.evaluate("""() => {
        window.writes = 0;
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(...args) {
            writes++;
            return set.apply(this,args);
        };
    }""")
    for action in ("escape", "outside", "drop"):
        t.mouse.move(*center(grips.last))
        t.mouse.down()
        t.mouse.move(*center(grips.first), steps=8)
        t.wait_for_selector(".insertBefore")
        assert labels.all_text_contents() == original
        assert t.evaluate("writes") == 0
        if action == "escape":
            t.keyboard.press("Escape")
        elif action == "outside":
            t.mouse.move(1, 1)
        t.mouse.up()
        assert not t.locator(".dragLabel, .positionPicker:popover-open").count()
    assert labels.first.text_content() == original[-1]
    t.wait_for_function("writes === 1")
    t.click("#restoreOrder")
    assert labels.all_text_contents() == original
    t.click("#close")

    t.click("#section-experience summary")
    jobs = t.locator("#section-experience .grip")
    jobs.last.evaluate("e=>e.scrollIntoView({block:'center'})")
    x, y = center(jobs.last)
    edge = t.locator("#content").bounding_box()["y"] + 24
    t.mouse.move(x, y)
    t.mouse.down()
    t.mouse.move(x, edge, steps=6)
    t.wait_for_selector("#section-experience .entry:first-of-type.insertBefore")
    t.mouse.up()
    assert t.input_value('[data-path="experience.0.company"]') == "Studio North"
    assert t.is_visible('[data-path="experience.0.role"]')
    pages = t.inner_text("#pages")
    assert pages.index("Studio North") < pages.index("Linear")
    printed = t.evaluate("""async bytes => {
        const pdf = await import('./vendor/pdf.min.mjs');
        pdf.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
        const task = pdf.getDocument({data: Uint8Array.from(atob(bytes), c => c.charCodeAt(0))});
        const doc = await task.promise;
        const page = await doc.getPage(1);
        const text = (await page.getTextContent()).items.map(item => item.str).join("");
        await task.destroy();
        return text;
    }""", base64.b64encode(t.pdf(prefer_css_page_size=True)).decode())
    assert printed.index("Studio North") < printed.index("Linear")
    reopen(t)
    assert t.input_value('[data-path="experience.0.company"]') == "Studio North"

    t.set_viewport_size({"width": 360, "height": 760})
    t.tap("#sections")
    cdp = t.context.new_cdp_session(t)
    x, y = center(grips.first)
    end = center(grips.last)[1]
    for kind, points in [
        ("touchStart", [{"x": x, "y": y}]),
        ("touchMove", [{"x": x, "y": end}]),
        ("touchEnd", []),
    ]:
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})
    assert labels.last.text_content() == original[0]
    t.tap("#close")
    t.evaluate("localStorage.clear()")
    t.reload()
    t.click("#scratch")
    t.click("#section-education summary")
    t.click("[data-add=education]")
    assert not t.locator("#section-education .grip").count()
    t.fill('[data-path="education.0.degree"]', "First degree")
    t.click("[data-add=education]")
    t.fill('[data-path="education.1.degree"]', "Second degree")
    t.tap('[aria-label="Move Second degree"]')
    t.locator(".positionPicker button").first.tap()
    assert t.input_value('[data-path="education.0.degree"]') == "Second degree"
    for _ in range(3):
        t.click("#setupNext")
    t.click("#preferences")
    t.click("#storage")
    t.check("#savePlain")
    t.check("#acceptRisk")
    t.click("#enable")
    t.wait_for_selector('#saved:text-is("Saved locally")')
    t.reload()
    t.wait_for_selector('#saved:text-is("Saved locally")')
    assert t.input_value('[data-path="education.0.degree"]') == "Second degree"
    assert not errors, errors
    browser.close()
