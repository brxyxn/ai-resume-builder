"""Check tour eligibility, interruption handling, placement and replay."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright
from storage_helpers import start_blank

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
    invite = t.locator("#tourInvite")
    t.click("#demo")
    t.fill("[data-path=full]", "Demo tester")
    t.wait_for_timeout(400)
    assert not invite.is_visible()
    t.press("[data-path=full]", "Tab")
    t.wait_for_timeout(400)
    assert not invite.is_visible()
    t.click('[data-rewrite=summary]')
    t.wait_for_selector("#provider")
    t.wait_for_timeout(400)
    assert t.locator("#tourInvite").get_attribute("hidden") is not None
    t.click("#close")
    invite.wait_for()
    t.click("#tourStart")
    for width, height in [(320, 740), (1366, 850), (740, 360)]:
        t.set_viewport_size({"width":width, "height":height})
        if width != 320:
            t.click("#help")
            t.click("#replayTour")
        for step, target in enumerate([
            "#library", "#templates", "[data-tab=job]",
            "[data-rewrite=summary]", "[data-tab=ats]", "#pdf"
        ], 1):
            assert t.inner_text("#tourProgress") == f"Step {step} of 6"
            bounds = t.locator(target).bounding_box()
            ring = t.locator("#spotlight").bounding_box()
            card = t.locator("#tourCard").bounding_box()
            assert abs(bounds["x"]-ring["x"]-4)<2 and abs(bounds["y"]-ring["y"]-4)<2, (width,step,bounds,ring)
            assert 0 <= card["x"] and card["x"] + card["width"] <= width
            assert 0 <= card["y"] and card["y"] + card["height"] <= height, (width,step,card)
            assert (card["y"] >= ring["y"] + ring["height"] or
                    card["y"] + card["height"] <= ring["y"] or
                    card["x"] >= ring["x"] + ring["width"] or
                    card["x"] + card["width"] <= ring["x"]), (width,step)
            assert t.eval_on_selector("#tourCard", "e=>e.scrollHeight<=e.clientHeight+1"), (width,step)
            if step == 2:
                t.click("#tourBack")
                assert t.is_disabled("#tourBack")
                t.click("#tourNext")
            t.click("#tourNext")
        t.wait_for_selector("#tour", state="hidden")
        assert t.input_value("[data-path=full]") == "Demo tester"
    t.click("[data-tab=job]")
    t.click("[data-tab=ats]")
    t.wait_for_timeout(400)
    assert not invite.is_visible()
    t.click("#help")
    t.click("#replayTour")
    t.keyboard.press("Escape")
    t.wait_for_selector("#ats")
    assert t.evaluate("localStorage.length + sessionStorage.length") == 0
    t.reload()
    t.set_viewport_size({"width": 1200, "height": 850})
    start_blank(t)
    t.select_option("#template", "Compact")
    t.click("[data-tab=job]")
    invite.wait_for()
    t.click("#tourLater")
    t.click("#help")
    t.click("#replayTour")
    t.click("#tourSkip")
    t.wait_for_selector("#job")
    t.reload()
    t.click("#demo")
    t.click("#section-education summary")
    t.click("[data-add=education]")
    t.click("#templates")
    t.click("[data-layout=post1]")
    t.click("#useLayout")
    invite.wait_for()
    t.click("#tourDismiss")
    t.click("[data-tab=job]")
    t.click("[data-tab=ats]")
    t.wait_for_timeout(400)
    assert not invite.is_visible()
    assert not errors, errors
    print("Workspace tour passed")
    b.close()
